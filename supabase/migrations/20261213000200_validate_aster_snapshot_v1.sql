-- Validate the complete v1 ASTER snapshot at the database boundary.
-- This is a closed v1 contract: unknown top-level fields are rejected until a
-- deliberate schema-version migration documents how they are preserved.
-- Missing optional fields remain valid for legacy snapshots.

create or replace function public.aster_snapshot_valid_date(p_value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_value is null or p_value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    return false;
  end if;
  return pg_catalog.to_char(pg_catalog.to_date(p_value, 'YYYY-MM-DD'), 'YYYY-MM-DD') = p_value;
exception when others then
  return false;
end;
$$;

create or replace function public.aster_snapshot_number_in_range(
  p_value jsonb,
  p_min numeric,
  p_max numeric,
  p_integer boolean default false
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_number numeric;
begin
  if p_value is null or pg_catalog.jsonb_typeof(p_value) not in ('number', 'string') then
    return false;
  end if;
  if pg_catalog.btrim(p_value #>> '{}') = '' then
    return false;
  end if;
  v_number := (p_value #>> '{}')::numeric;
  return v_number between p_min and p_max
     and (not p_integer or pg_catalog.trunc(v_number) = v_number);
exception when others then
  return false;
end;
$$;

create or replace function public.validate_aster_snapshot_v1(p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_item jsonb;
  v_child jsonb;
  v_id text;
  v_ids text[];
  v_subject text;
  v_number numeric;
  v_inventory jsonb;
  v_equipped jsonb;
  v_allowed_subjects constant text[] := array['国語','数学','英語','日本史','倫理','理科基礎','情報'];
  v_allowed_party constant text[] := array[
    'lilia','kael','nagi','theo','serena','ren','mira','haru','yuna','noel','itsuki','akari'
  ];
  v_allowed_items constant text[] := array[
    'star_pin','owl_cape','title_cartographer','moon_crown'
  ];
  v_allowed_keys constant text[] := array[
    'records','reports','studyTasks','bosses','claimed','inventory','equipped',
    'partyMembers','goal','homeBackground','created','bonusGems','mockTargets',
    'mistakes','curricula','reviews','storyRead','companionBondScenes',
    'companionTalks','companionEpisodeIndex','favoriteCompanion','homeDialogueIndex',
    'archiveStoryRead'
  ];
begin
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) IS DISTINCT FROM 'object' then
    raise exception 'snapshot must be a JSON object' using errcode = '22023';
  end if;

  for v_key in select pg_catalog.jsonb_object_keys(p_payload) loop
    if not (v_key = any(v_allowed_keys)) then
      raise exception 'unsupported v1 snapshot field: %', v_key using errcode = '22023';
    end if;
  end loop;

  foreach v_key in array array['records','reports','bosses'] loop
    if pg_catalog.jsonb_typeof(p_payload -> v_key) IS DISTINCT FROM 'array' then
      raise exception '% must be an array', v_key using errcode = '22023';
    end if;
  end loop;

  foreach v_key in array array['studyTasks','mistakes','curricula','reviews','inventory','partyMembers','storyRead'] loop
    if p_payload ? v_key and pg_catalog.jsonb_typeof(p_payload -> v_key) IS DISTINCT FROM 'array' then
      raise exception '% must be an array', v_key using errcode = '22023';
    end if;
  end loop;

  foreach v_key in array array[
    'claimed','equipped','mockTargets','companionBondScenes',
    'companionTalks','companionEpisodeIndex','archiveStoryRead'
  ] loop
    if p_payload ? v_key and pg_catalog.jsonb_typeof(p_payload -> v_key) IS DISTINCT FROM 'object' then
      raise exception '% must be an object', v_key using errcode = '22023';
    end if;
  end loop;

  if pg_catalog.jsonb_array_length(p_payload->'records') > 20000
     or pg_catalog.jsonb_array_length(p_payload->'reports') > 5000
     or pg_catalog.jsonb_array_length(p_payload->'bosses') > 2000 then
    raise exception 'snapshot collection exceeds v1 limit' using errcode = '22023';
  end if;

  -- Study records: unique identity, real calendar date, known subject and bounded time.
  v_ids := array[]::text[];
  for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'records') loop
    if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
       or pg_catalog.btrim(v_item->>'id') = ''
       or pg_catalog.length(v_item->>'id') > 128 then
      raise exception 'invalid record identity' using errcode = '22023';
    end if;
    v_id := v_item->>'id';
    if v_id = any(v_ids) then raise exception 'duplicate record id' using errcode = '22023'; end if;
    v_ids := pg_catalog.array_append(v_ids, v_id);
    if not public.aster_snapshot_valid_date(v_item->>'date')
       or coalesce(v_item->>'subject','') <> all(v_allowed_subjects)
       or pg_catalog.jsonb_typeof(v_item->'content') IS DISTINCT FROM 'string'
       or pg_catalog.btrim(v_item->>'content') = ''
       or pg_catalog.length(v_item->>'content') > 100
       or not public.aster_snapshot_number_in_range(v_item->'minutes',1,1440,true) then
      raise exception 'invalid study record fields' using errcode = '22023';
    end if;
    if v_item ? 'difficulty' and coalesce(v_item->>'difficulty','') not in ('easy','normal','hard') then
      raise exception 'invalid record difficulty' using errcode = '22023';
    end if;
    if v_item ? 'memo' and pg_catalog.jsonb_typeof(v_item->'memo') IS DISTINCT FROM 'string' then
      raise exception 'invalid record memo' using errcode = '22023';
    end if;
    if v_item ? 'companions' then
      if pg_catalog.jsonb_typeof(v_item->'companions') IS DISTINCT FROM 'array' then
        raise exception 'record companions must be an array' using errcode = '22023';
      end if;
      for v_child in select value from pg_catalog.jsonb_array_elements(v_item->'companions') loop
        if pg_catalog.jsonb_typeof(v_child) IS DISTINCT FROM 'string'
           or coalesce(v_child #>> '{}','') <> all(v_allowed_party) then
          raise exception 'invalid record companion reference' using errcode = '22023';
        end if;
      end loop;
    end if;
  end loop;

  -- Daily reports.
  v_ids := array[]::text[];
  for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'reports') loop
    if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       or not public.aster_snapshot_valid_date(v_item->>'date')
       or not public.aster_snapshot_number_in_range(v_item->'focus',1,5,true)
       or not public.aster_snapshot_number_in_range(v_item->'motivation',1,5,true)
       or (v_item ? 'sleep' and pg_catalog.btrim(coalesce(v_item->>'sleep','')) <> '' and not public.aster_snapshot_number_in_range(v_item->'sleep',0,24,false))
       or pg_catalog.jsonb_typeof(v_item->'condition') IS DISTINCT FROM 'string'
       or pg_catalog.length(v_item->>'condition') > 40
       or pg_catalog.jsonb_typeof(v_item->'review') IS DISTINCT FROM 'string'
       or pg_catalog.length(v_item->>'review') > 2000
       or pg_catalog.jsonb_typeof(v_item->'tomorrow') IS DISTINCT FROM 'string'
       or pg_catalog.length(v_item->>'tomorrow') > 2000 then
      raise exception 'invalid daily report' using errcode = '22023';
    end if;
      end loop;

  -- Mock results / boss records.
  v_ids := array[]::text[];
  for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'bosses') loop
    if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
       or pg_catalog.btrim(v_item->>'id') = ''
       or not public.aster_snapshot_valid_date(v_item->>'date')
       or pg_catalog.jsonb_typeof(v_item->'name') IS DISTINCT FROM 'string'
       or pg_catalog.btrim(v_item->>'name') = ''
       or pg_catalog.length(v_item->>'name') > 100
       or not public.aster_snapshot_number_in_range(v_item->'score',0,1000000,false)
       or not public.aster_snapshot_number_in_range(v_item->'full',1,1000000,false)
       or (v_item->>'score')::numeric > (v_item->>'full')::numeric
       or pg_catalog.jsonb_typeof(v_item->'subjectScores') IS DISTINCT FROM 'object' then
      raise exception 'invalid mock result' using errcode = '22023';
    end if;
    v_id := v_item->>'id';
    if v_id = any(v_ids) then raise exception 'duplicate mock result id' using errcode = '22023'; end if;
    v_ids := pg_catalog.array_append(v_ids, v_id);
    for v_key in select pg_catalog.jsonb_object_keys(v_item->'subjectScores') loop
      if not (v_key = any(v_allowed_subjects))
         or not public.aster_snapshot_number_in_range(v_item->'subjectScores'->v_key,0,100,false) then
        raise exception 'invalid mock subject score' using errcode = '22023';
      end if;
    end loop;
    if v_item ? 'memo' and (pg_catalog.jsonb_typeof(v_item->'memo') IS DISTINCT FROM 'string' or pg_catalog.length(v_item->>'memo') > 2000) then
      raise exception 'invalid mock memo' using errcode = '22023';
    end if;
  end loop;

  -- Planned study tasks.
  if p_payload ? 'studyTasks' then
    v_ids := array[]::text[];
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'studyTasks') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'id') = ''
         or not public.aster_snapshot_valid_date(v_item->>'date')
         or coalesce(v_item->>'subject','') <> all(v_allowed_subjects)
         or pg_catalog.jsonb_typeof(v_item->'title') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'title') = ''
         or pg_catalog.length(v_item->>'title') > 200
         or not public.aster_snapshot_number_in_range(v_item->'minutes',5,600,true)
         or pg_catalog.jsonb_typeof(v_item->'done') IS DISTINCT FROM 'boolean' then
        raise exception 'invalid study task' using errcode = '22023';
      end if;
      v_id := v_item->>'id';
      if v_id = any(v_ids) then raise exception 'duplicate study task id' using errcode = '22023'; end if;
      v_ids := pg_catalog.array_append(v_ids, v_id);
    end loop;
  end if;

  -- Spaced reviews and their completion history.
  if p_payload ? 'reviews' then
    v_ids := array[]::text[];
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'reviews') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'id') = ''
         or coalesce(v_item->>'subject','') <> all(v_allowed_subjects)
         or pg_catalog.jsonb_typeof(v_item->'title') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'title') = ''
         or pg_catalog.length(v_item->>'title') > 100
         or not public.aster_snapshot_valid_date(v_item->>'dueDate')
         or not public.aster_snapshot_number_in_range(v_item->'step',0,4,true)
         or pg_catalog.jsonb_typeof(v_item->'completed') IS DISTINCT FROM 'boolean'
         or (v_item ? 'history' and pg_catalog.jsonb_typeof(v_item->'history') IS DISTINCT FROM 'array') then
        raise exception 'invalid review' using errcode = '22023';
      end if;
      v_id := v_item->>'id';
      if v_id = any(v_ids) then raise exception 'duplicate review id' using errcode = '22023'; end if;
      v_ids := pg_catalog.array_append(v_ids, v_id);
      if v_item ? 'history' then
        for v_child in select value from pg_catalog.jsonb_array_elements(v_item->'history') loop
          if pg_catalog.jsonb_typeof(v_child) IS DISTINCT FROM 'object'
             or not public.aster_snapshot_valid_date(v_child->>'date')
             or not public.aster_snapshot_valid_date(v_child->>'dueDate') then
            raise exception 'invalid review history entry' using errcode = '22023';
          end if;
        end loop;
      end if;
    end loop;
  end if;

  -- Mistake notebook.
  if p_payload ? 'mistakes' then
    v_ids := array[]::text[];
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'mistakes') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'id') = ''
         or coalesce(v_item->>'subject','') <> all(v_allowed_subjects)
         or pg_catalog.jsonb_typeof(v_item->'title') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'title') = ''
         or pg_catalog.length(v_item->>'title') > 100
         or pg_catalog.jsonb_typeof(v_item->'error') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'error') = ''
         or pg_catalog.length(v_item->>'error') > 1000
         or pg_catalog.jsonb_typeof(v_item->'solution') IS DISTINCT FROM 'string'
         or pg_catalog.length(v_item->>'solution') > 1500
         or not public.aster_snapshot_valid_date(v_item->>'dueDate')
         or pg_catalog.jsonb_typeof(v_item->'completed') IS DISTINCT FROM 'boolean' then
        raise exception 'invalid mistake entry' using errcode = '22023';
      end if;
      v_id := v_item->>'id';
      if v_id = any(v_ids) then raise exception 'duplicate mistake id' using errcode = '22023'; end if;
      v_ids := pg_catalog.array_append(v_ids, v_id);
    end loop;
  end if;

  -- Editable curricula and their units.
  if p_payload ? 'curricula' then
    v_ids := array[]::text[];
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'curricula') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'id') = ''
         or coalesce(v_item->>'subject','') <> all(v_allowed_subjects)
         or pg_catalog.jsonb_typeof(v_item->'name') IS DISTINCT FROM 'string'
         or pg_catalog.btrim(v_item->>'name') = ''
         or pg_catalog.length(v_item->>'name') > 60
         or pg_catalog.jsonb_typeof(v_item->'units') IS DISTINCT FROM 'array'
         or pg_catalog.jsonb_array_length(v_item->'units') > 100 then
        raise exception 'invalid curriculum' using errcode = '22023';
      end if;
      v_id := v_item->>'id';
      if v_id = any(v_ids) then raise exception 'duplicate curriculum id' using errcode = '22023'; end if;
      v_ids := pg_catalog.array_append(v_ids, v_id);
      v_ids := array[]::text[];
      for v_child in select value from pg_catalog.jsonb_array_elements(v_item->'units') loop
        if pg_catalog.jsonb_typeof(v_child) IS DISTINCT FROM 'object'
           or pg_catalog.jsonb_typeof(v_child->'id') IS DISTINCT FROM 'string'
           or pg_catalog.btrim(v_child->>'id') = ''
           or pg_catalog.jsonb_typeof(v_child->'name') IS DISTINCT FROM 'string'
           or pg_catalog.btrim(v_child->>'name') = ''
           or pg_catalog.length(v_child->>'name') > 100
           or pg_catalog.jsonb_typeof(v_child->'done') IS DISTINCT FROM 'boolean' then
          raise exception 'invalid curriculum unit' using errcode = '22023';
        end if;
        v_id := v_child->>'id';
        if v_id = any(v_ids) then raise exception 'duplicate curriculum unit id' using errcode = '22023'; end if;
        v_ids := pg_catalog.array_append(v_ids, v_id);
      end loop;
      v_ids := array[]::text[];
    end loop;
  end if;

  if p_payload ? 'goal' and not public.aster_snapshot_number_in_range(p_payload->'goal',15,1440,true) then
    raise exception 'invalid daily goal' using errcode = '22023';
  end if;
  if p_payload ? 'mockTargets' then
    for v_key in select pg_catalog.jsonb_object_keys(p_payload->'mockTargets') loop
      if not (v_key = any(v_allowed_subjects))
         or not public.aster_snapshot_number_in_range(p_payload->'mockTargets'->v_key,1,100,true) then
        raise exception 'invalid mock target' using errcode = '22023';
      end if;
    end loop;
  end if;

  if p_payload ? 'inventory' then
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'inventory') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'string'
         or not ((v_item #>> '{}') = any(v_allowed_items)) then
        raise exception 'invalid inventory item' using errcode = '22023';
      end if;
    end loop;
    if (select pg_catalog.count(*) from pg_catalog.jsonb_array_elements(p_payload->'inventory')) <>
       (select pg_catalog.count(distinct value #>> '{}') from pg_catalog.jsonb_array_elements(p_payload->'inventory')) then
      raise exception 'duplicate inventory item' using errcode = '22023';
    end if;
  end if;

  if p_payload ? 'partyMembers' then
    if pg_catalog.jsonb_array_length(p_payload->'partyMembers') < 1
       or pg_catalog.jsonb_array_length(p_payload->'partyMembers') > 3 then
      raise exception 'party size must be between one and three' using errcode = '22023';
    end if;
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'partyMembers') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'string'
         or not ((v_item #>> '{}') = any(v_allowed_party)) then
        raise exception 'invalid party member' using errcode = '22023';
      end if;
    end loop;
    if (select pg_catalog.count(*) from pg_catalog.jsonb_array_elements(p_payload->'partyMembers')) <>
       (select pg_catalog.count(distinct value #>> '{}') from pg_catalog.jsonb_array_elements(p_payload->'partyMembers')) then
      raise exception 'duplicate party member' using errcode = '22023';
    end if;
  end if;

  if p_payload ? 'equipped' then
    v_equipped := p_payload->'equipped';
    v_inventory := coalesce(p_payload->'inventory','[]'::jsonb);
    for v_key in select pg_catalog.jsonb_object_keys(v_equipped) loop
      if v_key not in ('badge','cloak','title','head') then
        raise exception 'invalid equipment slot' using errcode = '22023';
      end if;
      v_id := v_equipped->>v_key;
      if v_equipped->v_key <> 'null'::jsonb then
        if not (v_id = any(array['star_pin','owl_cape','title_cartographer','moon_crown']))
           or not (v_inventory @> pg_catalog.jsonb_build_array(v_id))
           or (v_key='badge' and v_id<>'star_pin')
           or (v_key='cloak' and v_id<>'owl_cape')
           or (v_key='title' and v_id<>'title_cartographer')
           or (v_key='head' and v_id<>'moon_crown') then
          raise exception 'equipped item must exist in matching inventory slot' using errcode = '22023';
        end if;
      end if;
    end loop;
  end if;

  if p_payload ? 'favoriteCompanion'
     and coalesce(p_payload->>'favoriteCompanion','') <> all(v_allowed_party) then
    raise exception 'invalid favorite companion' using errcode = '22023';
  end if;
  if p_payload ? 'storyRead' then
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'storyRead') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'string' or pg_catalog.length(v_item #>> '{}') > 128 then
        raise exception 'invalid story progress entry' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- Character archive episodes have a separate ID -> boolean read-state map.
  if p_payload ? 'archiveStoryRead' then
    for v_key in select pg_catalog.jsonb_object_keys(p_payload->'archiveStoryRead') loop
      v_item := p_payload->'archiveStoryRead'->v_key;
      if pg_catalog.btrim(v_key) = ''
         or pg_catalog.length(v_key) > 128
         or pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'boolean' then
        raise exception 'invalid archive story progress entry' using errcode = '22023';
      end if;
    end loop;
  end if;
  foreach v_key in array array['companionBondScenes','companionTalks','companionEpisodeIndex'] loop
    if p_payload ? v_key then
      for v_subject in select pg_catalog.jsonb_object_keys(p_payload->v_key) loop
        if not (v_subject = any(v_allowed_party)) then
          raise exception 'invalid companion progress key' using errcode = '22023';
        end if;
        if v_key='companionBondScenes' then
          if pg_catalog.jsonb_typeof(p_payload->v_key->v_subject) IS DISTINCT FROM 'array' then
            raise exception 'bond scenes must be arrays' using errcode = '22023';
          end if;
          for v_child in select value from pg_catalog.jsonb_array_elements(p_payload->v_key->v_subject) loop
            if not public.aster_snapshot_number_in_range(v_child,2,10,true)
               or (v_child #>> '{}')::integer not in (2,4,6,8,10) then
              raise exception 'invalid bond scene level' using errcode = '22023';
            end if;
          end loop;
        elsif not public.aster_snapshot_number_in_range(p_payload->v_key->v_subject,0,1000000,true) then
          raise exception 'invalid companion progress counter' using errcode = '22023';
        end if;
      end loop;
    end if;
  end loop;

  if p_payload ? 'homeBackground'
     and (pg_catalog.jsonb_typeof(p_payload->'homeBackground') IS DISTINCT FROM 'string'
          or pg_catalog.length(p_payload->>'homeBackground') > 80) then
    raise exception 'invalid home background preference' using errcode = '22023';
  end if;
  if p_payload ? 'homeDialogueIndex'
     and not public.aster_snapshot_number_in_range(p_payload->'homeDialogueIndex',0,1000000,true) then
    raise exception 'invalid home dialogue index' using errcode = '22023';
  end if;
  if p_payload ? 'bonusGems'
     and not public.aster_snapshot_number_in_range(p_payload->'bonusGems',-100000,100000,true) then
    raise exception 'invalid bonus gem balance' using errcode = '22023';
  end if;
  if p_payload ? 'created'
     and (pg_catalog.jsonb_typeof(p_payload->'created') IS DISTINCT FROM 'string'
          or pg_catalog.length(p_payload->>'created') > 64) then
    raise exception 'invalid snapshot creation metadata' using errcode = '22023';
  end if;
  if p_payload ? 'claimed' then
    for v_key in select pg_catalog.jsonb_object_keys(p_payload->'claimed') loop
      v_item := p_payload->'claimed'->v_key;
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or not public.aster_snapshot_number_in_range(v_item->'exp',0,1000000,true)
         or not public.aster_snapshot_number_in_range(v_item->'coins',0,1000000,true) then
        raise exception 'invalid claimed reward entry' using errcode = '22023';
      end if;
    end loop;
  end if;
end;
$$;

create or replace function public.enforce_aster_snapshot_v1()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.schema_version <> 1 then
    raise exception 'unsupported ASTER snapshot schema version' using errcode = '22023';
  end if;
  perform public.validate_aster_snapshot_v1(new.payload);
  return new;
end;
$$;

drop trigger if exists enforce_aster_snapshot_v1 on public.user_state_snapshots;
create trigger enforce_aster_snapshot_v1
before insert or update of schema_version, payload
on public.user_state_snapshots
for each row execute function public.enforce_aster_snapshot_v1();

revoke all on function public.aster_snapshot_valid_date(text) from public, anon, authenticated;
revoke all on function public.aster_snapshot_number_in_range(jsonb,numeric,numeric,boolean) from public, anon, authenticated;
revoke all on function public.validate_aster_snapshot_v1(jsonb) from public, anon, authenticated;
revoke all on function public.enforce_aster_snapshot_v1() from public, anon, authenticated;

comment on function public.validate_aster_snapshot_v1(jsonb) is
  'Closed version-1 ASTER snapshot validation. Unknown top-level fields are rejected; optional known fields may be absent for legacy payloads.';
comment on trigger enforce_aster_snapshot_v1 on public.user_state_snapshots is
  'Validates every inserted or updated snapshot before changing the stored revision or payload.';
