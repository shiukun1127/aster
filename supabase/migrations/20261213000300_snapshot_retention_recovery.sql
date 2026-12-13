-- Snapshot retention, durable idempotency tombstones, and account-scoped recovery.
-- Apply only to the disposable local Supabase POC until the production policy is approved.

create extension if not exists pgcrypto with schema extensions;

alter table public.user_state_snapshot_operations
  alter column request_payload drop not null,
  add column if not exists request_digest bytea,
  add column if not exists compacted_at timestamptz;

-- Preserve the semantic identity of restore requests after their source history
-- is pruned. Ordinary commits and restores must never share an operation ID.
alter table public.user_state_snapshot_operations
  add column if not exists operation_kind text not null default 'commit'
    check (operation_kind in ('commit', 'restore')),
  add column if not exists restore_target_revision bigint;

update public.user_state_snapshot_operations
   set request_digest = extensions.digest(
     convert_to(
       pg_catalog.jsonb_build_object(
         'expected_revision', expected_revision,
         'schema_version', schema_version,
         'payload', request_payload
       )::text,
       'UTF8'
     ),
     'sha256'
   )
 where request_digest is null;

alter table public.user_state_snapshot_operations
  alter column request_digest set not null;

comment on column public.user_state_snapshot_operations.request_payload is
  'Retained for 30 days for operational inspection; then nulled while the immutable digest tombstone remains.';
comment on column public.user_state_snapshot_operations.request_digest is
  'SHA-256 over canonical JSONB request metadata and payload; retained for the lifetime of the account to prevent operation-ID reuse.';

create index if not exists user_state_snapshot_operations_compaction_idx
  on public.user_state_snapshot_operations (committed_at)
  where request_payload is not null;

create table if not exists public.user_state_snapshot_history (
  owner_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  schema_version integer not null check (schema_version > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  snapshot_updated_at timestamptz not null,
  archived_at timestamptz not null default clock_timestamp(),
  primary key (owner_id, revision)
);

create index if not exists user_state_snapshot_history_retention_idx
  on public.user_state_snapshot_history (owner_id, revision desc);

alter table public.user_state_snapshot_history enable row level security;
revoke all on table public.user_state_snapshot_history from public, anon, authenticated;

create or replace function public.archive_aster_snapshot_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.revision is distinct from new.revision
     or old.payload is distinct from new.payload
     or old.schema_version is distinct from new.schema_version then
    insert into public.user_state_snapshot_history (
      owner_id, revision, schema_version, payload, snapshot_updated_at
    ) values (
      old.owner_id, old.revision, old.schema_version, old.payload, old.updated_at
    )
    on conflict (owner_id, revision) do nothing;

    -- Keep at most five prior revisions and never retain history older than 90 days.
    delete from public.user_state_snapshot_history h
     where h.owner_id = old.owner_id
       and (
         h.archived_at < clock_timestamp() - interval '90 days'
         or h.revision not in (
           select recent.revision
             from public.user_state_snapshot_history recent
            where recent.owner_id = old.owner_id
            order by recent.revision desc
            limit 5
         )
       );
  end if;
  return new;
end;
$$;

drop trigger if exists archive_aster_snapshot_revision on public.user_state_snapshots;
create trigger archive_aster_snapshot_revision
before update on public.user_state_snapshots
for each row execute function public.archive_aster_snapshot_revision();

revoke all on function public.archive_aster_snapshot_revision() from public, anon, authenticated;

create or replace function public.maintain_user_snapshot_retention(
  p_before timestamptz default (clock_timestamp() - interval '30 days')
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_compacted bigint := 0;
  v_history_deleted bigint := 0;
begin
  update public.user_state_snapshot_operations
     set request_payload = null,
         compacted_at = clock_timestamp()
   where request_payload is not null
     and committed_at < p_before;
  get diagnostics v_compacted = row_count;

  with ranked as (
    select owner_id, revision,
           row_number() over (partition by owner_id order by revision desc) as position
      from public.user_state_snapshot_history
  )
  delete from public.user_state_snapshot_history h
   where h.archived_at < clock_timestamp() - interval '90 days'
      or exists (
        select 1 from ranked r
         where r.owner_id = h.owner_id
           and r.revision = h.revision
           and r.position > 5
      );
  get diagnostics v_history_deleted = row_count;

  return v_compacted + v_history_deleted;
end;
$$;

revoke all on function public.maintain_user_snapshot_retention(timestamptz)
  from public, anon, authenticated;
grant execute on function public.maintain_user_snapshot_retention(timestamptz)
  to service_role;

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
  v_request_digest bytea;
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

  v_request_digest := extensions.digest(
    convert_to(
      pg_catalog.jsonb_build_object(
        'expected_revision', p_expected_revision,
        'schema_version', p_schema_version,
        'payload', p_payload
      )::text,
      'UTF8'
    ),
    'sha256'
  );

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_owner::text, 0)
  );

  -- Per-account opportunistic compaction ensures active accounts do not need a
  -- separate scheduler to enforce the 30-day request-payload window.
  update public.user_state_snapshot_operations as ops
     set request_payload = null,
         compacted_at = clock_timestamp()
   where ops.owner_id = v_owner
     and ops.request_payload is not null
     and ops.committed_at < clock_timestamp() - interval '30 days';

  select * into v_existing
    from public.user_state_snapshot_operations
   where owner_id = v_owner and operation_id = p_operation_id;

  if found then
    if v_existing.operation_kind <> 'commit'
       or v_existing.request_digest is distinct from v_request_digest
       or (v_existing.request_payload is not null
           and v_existing.request_payload is distinct from p_payload) then
      raise exception 'operation_id reused with different request'
        using errcode = '22023';
    end if;
    return query
      select 'duplicate'::text, v_existing.result_revision, v_existing.committed_at;
    return;
  end if;

  select s.revision into v_current_revision
    from public.user_state_snapshots s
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
    ) returning updated_at into v_committed_at;
    v_current_revision := 1;
  else
    if p_expected_revision is null or p_expected_revision <> v_current_revision then
      select s.updated_at into v_committed_at
        from public.user_state_snapshots s where s.owner_id = v_owner;
      return query select 'conflict'::text, v_current_revision, v_committed_at;
      return;
    end if;
    update public.user_state_snapshots s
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
    request_payload, request_digest, result_revision, committed_at
  ) values (
    v_owner, p_operation_id, p_expected_revision, p_schema_version,
    p_payload, v_request_digest, v_current_revision, v_committed_at
  );

  return query select 'committed'::text, v_current_revision, v_committed_at;
end;
$$;

revoke all on function public.commit_user_snapshot(bigint, integer, jsonb, uuid)
  from public, anon;
grant execute on function public.commit_user_snapshot(bigint, integer, jsonb, uuid)
  to authenticated;

create or replace function public.restore_user_snapshot(
  p_target_revision bigint,
  p_expected_revision bigint,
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
  v_payload jsonb;
  v_schema_version integer;
  v_existing public.user_state_snapshot_operations%rowtype;
  v_result record;
begin
  v_owner := auth.uid();
  if v_owner is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_target_revision is null or p_target_revision <= 0 then
    raise exception 'target revision is required' using errcode = '22023';
  end if;
  if p_operation_id is null then
    raise exception 'operation_id is required' using errcode = '22023';
  end if;

  -- Serialize restore identity checks with all other operations for this owner.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_owner::text, 0)
  );

  -- Check the durable operation ledger BEFORE reading history. A retry must
  -- still succeed after the source revision has expired from recovery history.
  select * into v_existing
    from public.user_state_snapshot_operations
   where owner_id = v_owner and operation_id = p_operation_id;

  if found then
    if v_existing.operation_kind = 'restore'
       and v_existing.restore_target_revision = p_target_revision
       and v_existing.expected_revision is not distinct from p_expected_revision then
      return query select 'duplicate'::text,
                           v_existing.result_revision,
                           v_existing.committed_at;
      return;
    end if;
    raise exception 'operation_id reused with different request'
      using errcode = '22023';
  end if;

  select h.payload, h.schema_version
    into v_payload, v_schema_version
    from public.user_state_snapshot_history h
   where h.owner_id = v_owner
     and h.revision = p_target_revision;

  if not found then
    raise exception 'recoverable snapshot revision not found'
      using errcode = 'P0002';
  end if;
  if v_schema_version <> 1 then
    raise exception 'unsupported recovery schema version'
      using errcode = '22023';
  end if;

  select * into v_result
    from public.commit_user_snapshot(
      p_expected_revision, v_schema_version, v_payload, p_operation_id
    );

  if v_result.status = 'committed' then
    update public.user_state_snapshot_operations
       set operation_kind = 'restore',
           restore_target_revision = p_target_revision
     where owner_id = v_owner
       and operation_id = p_operation_id;
  end if;

  return query select v_result.status, v_result.revision, v_result.committed_at;
end;
$$;

revoke all on function public.restore_user_snapshot(bigint, bigint, uuid)
  from public, anon;
grant execute on function public.restore_user_snapshot(bigint, bigint, uuid)
  to authenticated;

comment on table public.user_state_snapshot_history is
  'Private owner-scoped recovery history. Keeps at most five previous revisions and no history older than 90 days; restore creates a new current revision.';
comment on function public.restore_user_snapshot(bigint, bigint, uuid) is
  'Restores an owner-only prior revision through the normal compare-and-swap path. Restore operation identity is retained independently of source-history retention, so exact retries remain idempotent after the source revision is pruned; revision numbers never move backwards.';
comment on function public.maintain_user_snapshot_retention(timestamptz) is
  'Service-role maintenance: compacts request payloads older than 30 days while retaining SHA-256 idempotency tombstones, and enforces five-revision/90-day history retention.';
