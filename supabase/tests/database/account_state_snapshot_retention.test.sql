-- Snapshot retention and recovery tests. Synthetic Auth users; disposable local DB only.
begin;
select plan(19);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '50000000-0000-4000-8000-000000000005',
  'authenticated', 'authenticated', 'aster-retention@example.invalid', '',
  now(), '{}'::jsonb, '{}'::jsonb, now(), now()
);

set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000005',true);

select is(
  (select status from public.commit_user_snapshot(
    null,1,'{"records":[],"reports":[],"bosses":[],"homeBackground":"royal"}'::jsonb,
    'd1000000-0000-4000-8000-000000000001'
  )),
  'committed','first snapshot commit is recorded'
);
select is(
  (select status from public.commit_user_snapshot(
    1,1,'{"records":[],"reports":[],"bosses":[],"homeBackground":"academy"}'::jsonb,
    'd1000000-0000-4000-8000-000000000002'
  )),
  'committed','second snapshot commit is recorded'
);
select is(
  (select status from public.commit_user_snapshot(
    2,1,'{"records":[],"reports":[],"bosses":[],"homeBackground":"garden"}'::jsonb,
    'd1000000-0000-4000-8000-000000000003'
  )),
  'committed','third snapshot commit is recorded'
);
-- Recovery history is intentionally private. Prove the authenticated role
-- cannot inspect it directly; use the database-owner test context only for
-- fixture assertions, then return to authenticated for the public restore RPC.
select throws_ok(
  $history_access$ select count(*) from public.user_state_snapshot_history
      where owner_id='50000000-0000-4000-8000-000000000005' $history_access$,
  '42501',
  'permission denied for table user_state_snapshot_history',
  'authenticated clients cannot read private recovery history directly'
);

reset role;
select is(
  (select count(*) from public.user_state_snapshot_history
    where owner_id='50000000-0000-4000-8000-000000000005'),
  2::bigint,'prior revisions are archived before replacement'
);

-- A second authenticated subject must not be able to restore the first
-- subject's private history, even when it guesses a valid revision number.
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '60000000-0000-4000-8000-000000000006',
  'authenticated', 'authenticated', 'aster-other-account@example.invalid', '',
  now(), '{}'::jsonb, '{}'::jsonb, now(), now()
);
set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000006',true);
select throws_ok(
  $cross_account$ select * from public.restore_user_snapshot(
    1,null,'d3000000-0000-4000-8000-000000000001'
  ) $cross_account$,
  'P0002','recoverable snapshot revision not found',
  'another account cannot restore a revision it does not own'
);
reset role;
delete from auth.users where id='60000000-0000-4000-8000-000000000006';

set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000005',true);
select is(
  (select status from public.restore_user_snapshot(
    1,3,'d2000000-0000-4000-8000-000000000001'
  )),
  'committed','restore commits through the regular CAS path'
);
select is(
  (select revision from public.user_state_snapshots
    where owner_id='50000000-0000-4000-8000-000000000005'),
  4::bigint,'restore advances revision rather than rolling it backwards'
);
select is(
  (select payload->>'homeBackground' from public.user_state_snapshots
    where owner_id='50000000-0000-4000-8000-000000000005'),
  'royal','restored payload matches the selected prior revision'
);
select throws_ok(
  $$ select * from public.commit_user_snapshot(
    3,1,'{"records":[],"reports":[],"bosses":[],"homeBackground":"royal"}'::jsonb,
    'd2000000-0000-4000-8000-000000000001'
  ) $$,
  '22023','operation_id reused with different request',
  'restore operation IDs cannot be replayed through the ordinary commit endpoint'
);

reset role;
update public.user_state_snapshot_operations
   set committed_at = clock_timestamp() - interval '31 days'
 where owner_id='50000000-0000-4000-8000-000000000005'
   and operation_id='d1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$ select public.maintain_user_snapshot_retention(clock_timestamp()) $$,
  'retention maintenance compacts aged operation payloads'
);
select is(
  (select request_payload is null and octet_length(request_digest)=32
     from public.user_state_snapshot_operations
    where owner_id='50000000-0000-4000-8000-000000000005'
      and operation_id='d1000000-0000-4000-8000-000000000001'),
  true,'compaction preserves a SHA-256 tombstone'
);

set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000005',true);
select is(
  (select status from public.commit_user_snapshot(
    null,1,'{"records":[],"reports":[],"bosses":[],"homeBackground":"royal"}'::jsonb,
    'd1000000-0000-4000-8000-000000000001'
  )),
  'duplicate','same request remains idempotent after payload compaction'
);
select throws_ok(
  $$ select * from public.commit_user_snapshot(
    null,1,'{"records":[],"reports":[],"bosses":[],"homeBackground":"academy"}'::jsonb,
    'd1000000-0000-4000-8000-000000000001'
  ) $$,
  '22023','operation_id reused with different request',
  'compacted operation IDs cannot be reused with different content'
);

reset role;

-- Exercise the hard history count bound independently of the trigger path.
insert into public.user_state_snapshot_history (
  owner_id, revision, schema_version, payload, snapshot_updated_at, archived_at
)
select
  '50000000-0000-4000-8000-000000000005',
  g, 1, '{"records":[],"reports":[],"bosses":[]}'::jsonb,
  clock_timestamp(), clock_timestamp()
from generate_series(10,15) as g
on conflict (owner_id, revision) do nothing;
select public.maintain_user_snapshot_retention(clock_timestamp());
select is(
  (select count(*) from public.user_state_snapshot_history
    where owner_id='50000000-0000-4000-8000-000000000005'),
  5::bigint,'history maintenance keeps no more than five prior revisions'
);

update public.user_state_snapshot_history
   set archived_at = clock_timestamp() - interval '91 days'
 where owner_id='50000000-0000-4000-8000-000000000005';
select public.maintain_user_snapshot_retention(clock_timestamp());
select is(
  (select count(*) from public.user_state_snapshot_history
    where owner_id='50000000-0000-4000-8000-000000000005'),
  0::bigint,'history maintenance removes revisions older than 90 days'
);
select is(
  (select status from public.restore_user_snapshot(
    1,3,'d2000000-0000-4000-8000-000000000001'
  )),
  'duplicate','restore retry remains idempotent after its source history expires'
);
select throws_ok(
  $$ select * from public.restore_user_snapshot(
    2,3,'d2000000-0000-4000-8000-000000000001'
  ) $$,
  '22023','operation_id reused with different request',
  'restore operation ID cannot be reused for a different source revision'
);

delete from auth.users where id='50000000-0000-4000-8000-000000000005';
select is(
  (select
    (select count(*) from public.user_state_snapshots where owner_id='50000000-0000-4000-8000-000000000005')
    + (select count(*) from public.user_state_snapshot_history where owner_id='50000000-0000-4000-8000-000000000005')
    + (select count(*) from public.user_state_snapshot_operations where owner_id='50000000-0000-4000-8000-000000000005')
  ),
  0::bigint,'account deletion cascades current state, recovery history and idempotency tombstones'
);

select * from finish();
rollback;
