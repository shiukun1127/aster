-- ASTER account snapshot proof of concept.
-- Apply only to a disposable Supabase project. This is not production-ready:
-- payload validation is intentionally envelope-level until the app schema is finalized.

create table if not exists public.user_state_snapshots (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null check (schema_version > 0),
  revision bigint not null check (revision > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.user_state_snapshot_operations (
  owner_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  expected_revision bigint,
  schema_version integer not null,
  request_payload jsonb not null,
  result_revision bigint not null,
  committed_at timestamptz not null default clock_timestamp(),
  primary key (owner_id, operation_id)
);

alter table public.user_state_snapshots enable row level security;
alter table public.user_state_snapshot_operations enable row level security;

-- Authenticated users may read only their own snapshot. Mutations go through
-- the RPC below so clients cannot bypass revision checks.
drop policy if exists "read own ASTER snapshot" on public.user_state_snapshots;
create policy "read own ASTER snapshot"
  on public.user_state_snapshots
  for select
  to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on table public.user_state_snapshots from anon, authenticated;
grant select on table public.user_state_snapshots to authenticated;
revoke all on table public.user_state_snapshot_operations from anon, authenticated;

create or replace function public.commit_user_snapshot(
  p_expected_revision bigint,
  p_schema_version integer,
  p_payload jsonb,
  p_operation_id uuid
)
returns table (
  status text,
  revision bigint,
  committed_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_current_revision bigint;
  v_committed_at timestamptz;
  v_existing public.user_state_snapshot_operations%rowtype;
begin
  v_owner := auth.uid();
  if v_owner is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;

  if p_operation_id is null then
    raise exception 'operation_id is required' using errcode = '22023';
  end if;

  if p_schema_version is distinct from 1 then
    raise exception 'unsupported schema version' using errcode = '22023';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception 'payload must be a JSON object' using errcode = '22023';
  end if;

  if pg_catalog.octet_length(p_payload::text) > 1048576 then
    raise exception 'payload exceeds 1 MiB proof-of-concept limit' using errcode = '22023';
  end if;

  -- Serialize all snapshot commits for this owner, including first-write races.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_owner::text, 0)
  );

  -- Idempotent retry: same operation ID and exact request returns the original
  -- commit result. Reusing an ID for different content is rejected.
  select *
    into v_existing
    from public.user_state_snapshot_operations
   where owner_id = v_owner
     and operation_id = p_operation_id;

  if found then
    if v_existing.expected_revision is distinct from p_expected_revision
       or v_existing.schema_version is distinct from p_schema_version
       or v_existing.request_payload is distinct from p_payload then
      raise exception 'operation_id reused with different request'
        using errcode = '22023';
    end if;

    return query
      select 'duplicate'::text,
             v_existing.result_revision,
             v_existing.committed_at;
    return;
  end if;

  select s.revision
    into v_current_revision
    from public.user_state_snapshots as s
   where s.owner_id = v_owner
   for update;

  if not found then
    if p_expected_revision is not null then
      return query select 'conflict'::text, 0::bigint, null::timestamptz;
      return;
    end if;

    insert into public.user_state_snapshots (
      owner_id, schema_version, revision, payload, updated_at
    ) values (
      v_owner, p_schema_version, 1, p_payload, clock_timestamp()
    )
    returning updated_at into v_committed_at;

    v_current_revision := 1;
  else
    if p_expected_revision is null
       or p_expected_revision <> v_current_revision then
      select s.updated_at
        into v_committed_at
        from public.user_state_snapshots as s
       where s.owner_id = v_owner;

      return query
        select 'conflict'::text, v_current_revision, v_committed_at;
      return;
    end if;

    update public.user_state_snapshots as s
       set schema_version = p_schema_version,
           revision = v_current_revision + 1,
           payload = p_payload,
           updated_at = clock_timestamp()
     where s.owner_id = v_owner
    returning s.updated_at into v_committed_at;

    v_current_revision := v_current_revision + 1;
  end if;

  insert into public.user_state_snapshot_operations (
    owner_id, operation_id, expected_revision, schema_version,
    request_payload, result_revision, committed_at
  ) values (
    v_owner, p_operation_id, p_expected_revision, p_schema_version,
    p_payload, v_current_revision, v_committed_at
  );

  return query
    select 'committed'::text, v_current_revision, v_committed_at;
end;
$$;

revoke all on function public.commit_user_snapshot(bigint, integer, jsonb, uuid)
  from public, anon;
grant execute on function public.commit_user_snapshot(bigint, integer, jsonb, uuid)
  to authenticated;

comment on table public.user_state_snapshots is
  'ASTER per-account snapshot POC. Owner is derived from auth.uid(); writes use commit_user_snapshot.';
comment on table public.user_state_snapshot_operations is
  'ASTER idempotency ledger for snapshot commits. Retention/compaction must be designed before production.';
comment on function public.commit_user_snapshot(bigint, integer, jsonb, uuid) is
  'Atomic owner-scoped snapshot commit with revision conflict detection and idempotent retries. POC envelope validation only.';
