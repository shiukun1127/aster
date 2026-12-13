-- Integration tests for the ASTER account snapshot POC.
-- Run against a disposable Supabase local database after applying migrations:
--   supabase db reset
--   supabase test db
-- These tests use synthetic auth.users only. Never run against production data.

begin;
select plan(25);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '10000000-0000-4000-8000-000000000001',
    'authenticated', 'authenticated', 'aster-test-a@example.invalid', '',
    now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    'authenticated', 'authenticated', 'aster-test-b@example.invalid', '',
    now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

set local role authenticated;

-- Account A creates its own first snapshot.
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-4000-8000-000000000001',
  true
);
select is(
  (select status from public.commit_user_snapshot(
    null, 1, '{"records":[],"reports":[],"bosses":[],"homeBackground":"account-a"}'::jsonb,
    'a0000000-0000-4000-8000-000000000001'
  )),
  'committed',
  'account A can create its own snapshot'
);
select is(
  (select payload ->> 'homeBackground'
     from public.user_state_snapshots),
  'account-a',
  'account A reads its own snapshot'
);
select is(
  (select count(*)::integer from public.user_state_snapshots),
  1,
  'account A sees exactly one snapshot'
);

-- Nested validation rejects malformed data without changing revision or payload.
select throws_ok(
  $$ select * from public.commit_user_snapshot(
       1, 1,
       '{"records":[{"id":"bad-1","date":"2026-02-30","subject":"数学","content":"bad date","minutes":30}],"reports":[],"bosses":[]}'::jsonb,
       'a0000000-0000-4000-8000-000000000009'
     ) $$,
  '22023',
  'invalid study record fields',
  'invalid nested record dates are rejected by the database'
);
select is((select revision from public.user_state_snapshots), 1::bigint,
  'rejected nested payload leaves snapshot revision unchanged');
select is((select payload ->> 'homeBackground' from public.user_state_snapshots), 'account-a',
  'rejected nested payload leaves the prior snapshot intact');

-- Account B creates its own snapshot and cannot read A's row.
select set_config(
  'request.jwt.claim.sub',
  '20000000-0000-4000-8000-000000000002',
  true
);
select is(
  (select status from public.commit_user_snapshot(
    null, 1, '{"records":[],"reports":[],"bosses":[],"homeBackground":"account-b"}'::jsonb,
    'b0000000-0000-4000-8000-000000000002'
  )),
  'committed',
  'account B can create its own snapshot'
);
select is(
  (select payload ->> 'homeBackground'
     from public.user_state_snapshots),
  'account-b',
  'account B reads only its own snapshot'
);
select is(
  (select count(*)::integer from public.user_state_snapshots),
  1,
  'account B cannot enumerate account A snapshot'
);

-- Retry behavior, normal updates, and stale revision protection.
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-4000-8000-000000000001',
  true
);
select is(
  (select status from public.commit_user_snapshot(
    null, 1, '{"records":[],"reports":[],"bosses":[],"homeBackground":"account-a"}'::jsonb,
    'a0000000-0000-4000-8000-000000000001'
  )),
  'duplicate',
  'replaying the same operation returns duplicate'
);
select is(
  (select status from public.commit_user_snapshot(
    1, 1, '{"records":[],"reports":[],"bosses":[],"homeBackground":"account-a-updated"}'::jsonb,
    'a0000000-0000-4000-8000-000000000008'
  )),
  'committed',
  'a valid update commits against the current revision'
);
select is(
  (select revision from public.user_state_snapshots),
  2::bigint,
  'a valid update advances the revision to two'
);
select is(
  (select status from public.commit_user_snapshot(
    1, 1, '{"records":[],"reports":[],"bosses":[],"homeBackground":"stale-write"}'::jsonb,
    'a0000000-0000-4000-8000-000000000003'
  )),
  'conflict',
  'a stale expected revision is rejected after a newer commit'
);
select is(
  (select payload ->> 'homeBackground' from public.user_state_snapshots),
  'account-a-updated',
  'a stale write cannot overwrite the latest payload'
);

-- Direct table access is denied for every mutation and for the private ledger.
select throws_ok(
  $$ insert into public.user_state_snapshots
       (owner_id, schema_version, revision, payload)
     values (
       '10000000-0000-4000-8000-000000000001', 1, 99, '{}'::jsonb
     ) $$,
  '42501',
  'permission denied for table user_state_snapshots',
  'authenticated clients cannot insert snapshots directly'
);
select throws_ok(
  $$ update public.user_state_snapshots
        set payload = '{"marker":"bypass"}'::jsonb $$,
  '42501',
  'permission denied for table user_state_snapshots',
  'authenticated clients cannot update snapshots directly'
);
select throws_ok(
  $$ delete from public.user_state_snapshots $$,
  '42501',
  'permission denied for table user_state_snapshots',
  'authenticated clients cannot delete snapshots directly'
);
select throws_ok(
  $$ select count(*) from public.user_state_snapshot_operations $$,
  '42501',
  'permission denied for table user_state_snapshot_operations',
  'authenticated clients cannot read the private idempotency ledger'
);

select throws_ok(
  $$ select * from public.commit_user_snapshot(
       null, 1, '{"records":[],"reports":[],"bosses":[],"homeBackground":"different-request"}'::jsonb,
       'a0000000-0000-4000-8000-000000000001'
     ) $$,
  '22023',
  'operation_id reused with different request',
  'an operation ID cannot be reused for different content'
);

-- A missing JWT subject cannot invoke the authenticated write RPC.
select set_config('request.jwt.claim.sub', '', true);
select throws_ok(
  $$ select * from public.commit_user_snapshot(
       null, 1, '{"records":[],"reports":[],"bosses":[],"homeBackground":"unauthenticated"}'::jsonb,
       'a0000000-0000-4000-8000-000000000007'
     ) $$,
  '28000',
  'authentication required',
  'snapshot commits require an authenticated user'
);

-- Test the FK cascade as the database owner, not as an authenticated client.
reset role;
delete from auth.users
 where id = '10000000-0000-4000-8000-000000000001';
select is(
  (select count(*)::integer
     from public.user_state_snapshots
    where owner_id = '10000000-0000-4000-8000-000000000001'),
  0,
  'deleting an auth user cascades to its snapshot'
);
select is(
  (select count(*)::integer
     from public.user_state_snapshot_operations
    where owner_id = '10000000-0000-4000-8000-000000000001'),
  0,
  'deleting an auth user cascades to its idempotency ledger'
);

-- Re-enter the authenticated context to test envelope validation.
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '20000000-0000-4000-8000-000000000002',
  true
);
select throws_ok(
  $$ select * from public.commit_user_snapshot(
       null, 2, '{"marker":"bad-version"}'::jsonb,
       'b0000000-0000-4000-8000-000000000004'
     ) $$,
  '22023',
  'unsupported schema version',
  'unsupported schema versions are rejected'
);
select throws_ok(
  $$ select * from public.commit_user_snapshot(
       null, 1, '[]'::jsonb,
       'b0000000-0000-4000-8000-000000000005'
     ) $$,
  '22023',
  'payload must be a JSON object',
  'non-object payloads are rejected'
);
select throws_ok(
  $$ select * from public.commit_user_snapshot(
       null, 1, pg_catalog.jsonb_build_object('blob', pg_catalog.repeat('x', 1048577)),
       'b0000000-0000-4000-8000-000000000006'
     ) $$,
  '22023',
  'payload exceeds 1 MiB proof-of-concept limit',
  'payloads larger than 1 MiB are rejected'
);

select * from finish();
rollback;
