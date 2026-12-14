-- Version-1 ASTER snapshot validation. Additive migration: no client data is rewritten.
-- Unknown top-level keys are rejected; optional documented legacy fields may be absent.
-- Opaque forward-compatible data must live under the bounded "extensions" object.

create or replace function public.aster_snapshot_is_date(p_value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_value is null or p_value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    return false;
  end if;
  return pg_catalog.to_char(p_value::date, 'YYYY-MM-DD') = p_value;
exception when others then
  return false;
end;
$$;

create or replace function public.aster_snapshot_is_timestamp(p_value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $
begin
  if p_value is null or pg_catalog.length(p_value) > 64 then return false; end if;
  perform p_value::timestamptz;
  return true;
exception when others then
  return false;
end;
$;

create or replace function public.validate_aster_snapshot(p_payload jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_sub jsonb;
  v_key text;
  v_id text;
  v_ids text[];
  v_unit_ids text[];
  v_subjects text[] := array['国語','数学','英語','日本史','倫理','理科基礎','情報'];
  v_party text[] := array['lilia','kael','nagi','theo','serena','ren','mira','haru','yuna','noel','itsuki','akari'];
  v_items text[] := array['star_pin','owl_cape','title_cartographer','moon_crown'];
  v_slots text[] := array['badge','cloak','title','head'];
  v_date text;
  v_num numeric;
  v_count integer;
begin
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) IS DISTINCT FROM 'object' then
    raise exception 'snapshot must be a JSON object' using errcode = '22023';
  end if;

  -- Explicit v1 top-level contract. New fields require a schema-version change;
  -- optional legacy fields are defaulted by the client adapter, not by this RPC.
  for v_key in select pg_catalog.jsonb_object_keys(p_payload) loop
    if v_key <> all(array[
      'records','reports','studyTasks','bosses','claimed','inventory','equipped',
      'partyMembers','goal','homeBackground','created','mistakes','curricula',
      'reviews','mockTargets','bonusGems','favoriteCompanion','companionBondScenes',
      'companionTalks','companionEpisodeIndex','homeDialogueIndex','storyRead','extensions'
    ]) then
      raise exception 'unknown snapshot field: %', v_key using errcode = '22023';
    end if;
  end loop;

  foreach v_key in array array['records','reports','bosses'] loop
    if pg_catalog.jsonb_typeof(p_payload->v_key) IS DISTINCT FROM 'array' then
      raise exception '% must be an array', v_key using errcode = '22023';
    end if;
  end loop;

  -- Study records.
  v_ids := array[]::text[];
  for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'records') loop
    if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
       or pg_catalog.length(v_item->>'id') = 0
       or (v_item->>'id') = any(v_ids)
       or not public.aster_snapshot_is_date(v_item->>'date')
       or v_item->>'subject' is null or v_item->>'subject' is null or not ((v_item->>'subject') = any(v_subjects))
       or pg_catalog.jsonb_typeof(v_item->'content') IS DISTINCT FROM 'string'
       or pg_catalog.length(pg_catalog.btrim(v_item->>'content')) = 0
       or pg_catalog.length(v_item->>'content') > 100
       or pg_catalog.jsonb_typeof(v_item->'minutes') IS DISTINCT FROM 'number'
       or (v_item->>'minutes')::numeric <> pg_catalog.trunc((v_item->>'minutes')::numeric)
       or (v_item->>'minutes')::numeric < 1 or (v_item->>'minutes')::numeric > 1440 then
      raise exception 'invalid study record' using errcode = '22023';
    end if;
    v_ids := pg_catalog.array_append(v_ids, v_item->>'id');
    if v_item ? 'difficulty' and ((v_item->>'difficulty') is null or (v_item->>'difficulty') not in ('easy','normal','hard')) then
      raise exception 'invalid record difficulty' using errcode = '22023';
    end if;
    if v_item ? 'memo' and pg_catalog.jsonb_typeof(v_item->'memo') IS DISTINCT FROM 'string' then
      raise exception 'invalid record memo' using errcode = '22023';
    end if;
    if v_item ? 'companions' then
      if pg_catalog.jsonb_typeof(v_item->'companions') IS DISTINCT FROM 'array'
         or pg_catalog.jsonb_array_length(v_item->'companions') > 3 then
        raise exception 'invalid record companions' using errcode = '22023';
      end if;
      v_unit_ids := array[]::text[];
      for v_sub in select value from pg_catalog.jsonb_array_elements(v_item->'companions') loop
        v_id := v_sub #>> '{}';
        if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'string' or not (v_id = any(v_party))
           or v_id = any(v_unit_ids) then
          raise exception 'invalid record companion reference' using errcode = '22023';
        end if;
        v_unit_ids := pg_catalog.array_append(v_unit_ids, v_id);
      end loop;
    end if;
  end loop;

  -- Daily reports: one row per date; user-entered text remains plain text.
  v_ids := array[]::text[];
  for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'reports') loop
    v_date := v_item->>'date';
    if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       or not public.aster_snapshot_is_date(v_date)
       or v_date = any(v_ids) then
      raise exception 'invalid or duplicate report date' using errcode = '22023';
    end if;
    v_ids := pg_catalog.array_append(v_ids, v_date);
    foreach v_key in array array['sleep','focus','condition','motivation','review','tomorrow'] loop
      if v_item ? v_key and pg_catalog.jsonb_typeof(v_item->v_key) IS DISTINCT FROM 'string' then
        raise exception 'invalid report field: %', v_key using errcode = '22023';
      end if;
    end loop;
    if v_item ? 'sleep' and (v_item->>'sleep') <> ''
       and ((v_item->>'sleep') !~ '^[0-9]{1,2}(\.[0-9])?$'
         or (v_item->>'sleep')::numeric < 0 or (v_item->>'sleep')::numeric > 24) then
      raise exception 'invalid report sleep value' using errcode = '22023';
    end if;
    foreach v_key in array array['focus','motivation'] loop
      if v_item ? v_key and (v_item->>v_key) <> ''
         and ((v_item->>v_key) !~ '^[1-5]$') then
        raise exception 'invalid report rating: %', v_key using errcode = '22023';
      end if;
    end loop;
  end loop;

  -- Mock results.
  v_ids := array[]::text[];
  for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'bosses') loop
    if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
       or pg_catalog.length(v_item->>'id') = 0
       or (v_item->>'id') = any(v_ids)
       or pg_catalog.jsonb_typeof(v_item->'name') IS DISTINCT FROM 'string'
       or pg_catalog.length(pg_catalog.btrim(v_item->>'name')) = 0
       or not public.aster_snapshot_is_date(v_item->>'date')
       or pg_catalog.jsonb_typeof(v_item->'score') IS DISTINCT FROM 'number'
       or pg_catalog.jsonb_typeof(v_item->'full') IS DISTINCT FROM 'number'
       or (v_item->>'score')::numeric < 0
       or (v_item->>'full')::numeric <= 0
       or (v_item->>'score')::numeric > (v_item->>'full')::numeric
       or (v_item ? 'subjectScores' and pg_catalog.jsonb_typeof(v_item->'subjectScores') IS DISTINCT FROM 'object') then
      raise exception 'invalid mock result' using errcode = '22023';
    end if;
    v_ids := pg_catalog.array_append(v_ids, v_item->>'id');
    if v_item ? 'judge' and pg_catalog.jsonb_typeof(v_item->'judge') IS DISTINCT FROM 'string' then
      raise exception 'invalid mock judge' using errcode = '22023';
    end if;
    if v_item ? 'memo' and pg_catalog.jsonb_typeof(v_item->'memo') IS DISTINCT FROM 'string' then
      raise exception 'invalid mock memo' using errcode = '22023';
    end if;
    for v_key in select pg_catalog.jsonb_object_keys(coalesce(v_item->'subjectScores','{}'::jsonb)) loop
      if not (v_key = any(v_subjects))
         or pg_catalog.jsonb_typeof(v_item->'subjectScores'->v_key) IS DISTINCT FROM 'number'
         or (v_item->'subjectScores'->>v_key)::numeric < 0
         or (v_item->'subjectScores'->>v_key)::numeric > 100 then
        raise exception 'invalid mock subject score' using errcode = '22023';
      end if;
    end loop;
  end loop;

  -- Planned study tasks.
  if p_payload ? 'studyTasks' then
    if pg_catalog.jsonb_typeof(p_payload->'studyTasks') IS DISTINCT FROM 'array' then
      raise exception 'studyTasks must be an array' using errcode = '22023';
    end if;
    v_ids := array[]::text[];
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'studyTasks') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
         or pg_catalog.length(v_item->>'id') = 0
         or (v_item->>'id') = any(v_ids)
         or not public.aster_snapshot_is_date(v_item->>'date')
         or not ((v_item->>'subject') = any(v_subjects))
         or pg_catalog.jsonb_typeof(v_item->'title') IS DISTINCT FROM 'string'
         or pg_catalog.length(pg_catalog.btrim(v_item->>'title')) = 0
         or pg_catalog.jsonb_typeof(v_item->'minutes') IS DISTINCT FROM 'number'
         or (v_item->>'minutes')::numeric <> pg_catalog.trunc((v_item->>'minutes')::numeric)
         or (v_item->>'minutes')::numeric < 5 or (v_item->>'minutes')::numeric > 600
         or pg_catalog.jsonb_typeof(v_item->'done') IS DISTINCT FROM 'boolean' then
        raise exception 'invalid study task' using errcode = '22023';
      end if;
      v_ids := pg_catalog.array_append(v_ids, v_item->>'id');
      if v_item ? 'createdAt' and (pg_catalog.jsonb_typeof(v_item->'createdAt') IS DISTINCT FROM 'string' or not public.aster_snapshot_is_timestamp(v_item->>'createdAt')) then
        raise exception 'invalid study task createdAt' using errcode = '22023';
      end if;
      if v_item ? 'completedAt' and v_item->'completedAt' <> 'null'::jsonb
         and (pg_catalog.jsonb_typeof(v_item->'completedAt') IS DISTINCT FROM 'string' or not public.aster_snapshot_is_timestamp(v_item->>'completedAt')) then
        raise exception 'invalid study task completedAt' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- Mistake notebook.
  if p_payload ? 'mistakes' then
    if pg_catalog.jsonb_typeof(p_payload->'mistakes') IS DISTINCT FROM 'array' then
      raise exception 'mistakes must be an array' using errcode = '22023';
    end if;
    v_ids := array[]::text[];
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'mistakes') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
         or pg_catalog.length(v_item->>'id') = 0
         or (v_item->>'id') = any(v_ids)
         or not ((v_item->>'subject') = any(v_subjects))
         or pg_catalog.jsonb_typeof(v_item->'title') IS DISTINCT FROM 'string'
         or pg_catalog.length(pg_catalog.btrim(v_item->>'title')) = 0
         or pg_catalog.length(v_item->>'title') > 100
         or pg_catalog.jsonb_typeof(v_item->'error') IS DISTINCT FROM 'string'
         or pg_catalog.length(pg_catalog.btrim(v_item->>'error')) = 0
         or pg_catalog.length(v_item->>'error') > 1000
         or pg_catalog.jsonb_typeof(v_item->'solution') IS DISTINCT FROM 'string'
         or pg_catalog.length(v_item->>'solution') > 1500
         or not public.aster_snapshot_is_date(v_item->>'dueDate')
         or pg_catalog.jsonb_typeof(v_item->'completed') IS DISTINCT FROM 'boolean' then
        raise exception 'invalid mistake item' using errcode = '22023';
      end if;
      v_ids := pg_catalog.array_append(v_ids, v_item->>'id');
    end loop;
  end if;

  -- Curriculum courses and their unit identities.
  if p_payload ? 'curricula' then
    if pg_catalog.jsonb_typeof(p_payload->'curricula') IS DISTINCT FROM 'array' then
      raise exception 'curricula must be an array' using errcode = '22023';
    end if;
    v_ids := array[]::text[];
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'curricula') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
         or pg_catalog.length(v_item->>'id') = 0
         or (v_item->>'id') = any(v_ids)
         or not ((v_item->>'subject') = any(v_subjects))
         or pg_catalog.jsonb_typeof(v_item->'name') IS DISTINCT FROM 'string'
         or pg_catalog.length(pg_catalog.btrim(v_item->>'name')) = 0
         or pg_catalog.length(v_item->>'name') > 60
         or pg_catalog.jsonb_typeof(v_item->'units') IS DISTINCT FROM 'array'
         or pg_catalog.jsonb_array_length(v_item->'units') > 100 then
        raise exception 'invalid curriculum' using errcode = '22023';
      end if;
      v_ids := pg_catalog.array_append(v_ids, v_item->>'id');
      v_unit_ids := array[]::text[];
      for v_sub in select value from pg_catalog.jsonb_array_elements(v_item->'units') loop
        if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'object'
           or pg_catalog.jsonb_typeof(v_sub->'id') IS DISTINCT FROM 'string'
           or pg_catalog.length(v_sub->>'id') = 0
           or (v_sub->>'id') = any(v_unit_ids)
           or pg_catalog.jsonb_typeof(v_sub->'name') IS DISTINCT FROM 'string'
           or pg_catalog.length(pg_catalog.btrim(v_sub->>'name')) = 0
           or pg_catalog.length(v_sub->>'name') > 100
           or pg_catalog.jsonb_typeof(v_sub->'done') IS DISTINCT FROM 'boolean' then
          raise exception 'invalid curriculum unit' using errcode = '22023';
        end if;
        v_unit_ids := pg_catalog.array_append(v_unit_ids, v_sub->>'id');
      end loop;
    end loop;
  end if;

  -- Spaced repetition and its history.
  if p_payload ? 'reviews' then
    if pg_catalog.jsonb_typeof(p_payload->'reviews') IS DISTINCT FROM 'array' then
      raise exception 'reviews must be an array' using errcode = '22023';
    end if;
    v_ids := array[]::text[];
    for v_item in select value from pg_catalog.jsonb_array_elements(p_payload->'reviews') loop
      if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_item->'id') IS DISTINCT FROM 'string'
         or pg_catalog.length(v_item->>'id') = 0
         or (v_item->>'id') = any(v_ids)
         or not ((v_item->>'subject') = any(v_subjects))
         or pg_catalog.jsonb_typeof(v_item->'title') IS DISTINCT FROM 'string'
         or pg_catalog.length(pg_catalog.btrim(v_item->>'title')) = 0
         or pg_catalog.length(v_item->>'title') > 100
         or not public.aster_snapshot_is_date(v_item->>'dueDate')
         or pg_catalog.jsonb_typeof(v_item->'step') IS DISTINCT FROM 'number'
         or (v_item->>'step')::numeric <> pg_catalog.trunc((v_item->>'step')::numeric)
         or (v_item->>'step')::integer < 0 or (v_item->>'step')::integer > 4
         or pg_catalog.jsonb_typeof(v_item->'completed') IS DISTINCT FROM 'boolean' then
        raise exception 'invalid review item' using errcode = '22023';
      end if;
      v_ids := pg_catalog.array_append(v_ids, v_item->>'id');
      if v_item ? 'history' then
        if pg_catalog.jsonb_typeof(v_item->'history') IS DISTINCT FROM 'array' then
          raise exception 'review history must be an array' using errcode = '22023';
        end if;
        for v_sub in select value from pg_catalog.jsonb_array_elements(v_item->'history') loop
          if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'object'
             or not public.aster_snapshot_is_date(v_sub->>'date')
             or not public.aster_snapshot_is_date(v_sub->>'dueDate') then
            raise exception 'invalid review history entry' using errcode = '22023';
          end if;
        end loop;
      end if;
    end loop;
  end if;

  -- Reward ledger values and inventory references.
  if p_payload ? 'claimed' then
    if pg_catalog.jsonb_typeof(p_payload->'claimed') IS DISTINCT FROM 'object' then
      raise exception 'claimed must be an object' using errcode = '22023';
    end if;
    for v_key in select pg_catalog.jsonb_object_keys(p_payload->'claimed') loop
      v_sub := p_payload->'claimed'->v_key;
      if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'object'
         or pg_catalog.jsonb_typeof(v_sub->'exp') IS DISTINCT FROM 'number'
         or pg_catalog.jsonb_typeof(v_sub->'coins') IS DISTINCT FROM 'number'
         or (v_sub->>'exp')::numeric < 0 or (v_sub->>'coins')::numeric < 0
         or (v_sub->>'exp')::numeric > 1000000 or (v_sub->>'coins')::numeric > 1000000 then
        raise exception 'invalid claimed reward' using errcode = '22023';
      end if;
    end loop;
  end if;

  if p_payload ? 'inventory' then
    if pg_catalog.jsonb_typeof(p_payload->'inventory') IS DISTINCT FROM 'array' then
      raise exception 'inventory must be an array' using errcode = '22023';
    end if;
    v_ids := array[]::text[];
    for v_sub in select value from pg_catalog.jsonb_array_elements(p_payload->'inventory') loop
      v_id := v_sub #>> '{}';
      if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'string' or not (v_id = any(v_items))
         or v_id = any(v_ids) then
        raise exception 'invalid or duplicate inventory item' using errcode = '22023';
      end if;
      v_ids := pg_catalog.array_append(v_ids, v_id);
    end loop;
  end if;

  if p_payload ? 'equipped' then
    if pg_catalog.jsonb_typeof(p_payload->'equipped') IS DISTINCT FROM 'object' then
      raise exception 'equipped must be an object' using errcode = '22023';
    end if;
    for v_key in select pg_catalog.jsonb_object_keys(p_payload->'equipped') loop
      v_id := p_payload->'equipped'->>v_key;
      if not (v_key = any(v_slots))
         or (p_payload->'equipped'->v_key <> 'null'::jsonb and
             (not (v_id = any(v_items)) or not (v_id = any(array(select jsonb_array_elements_text(coalesce(p_payload->'inventory','[]'::jsonb))))))) then
        raise exception 'invalid equipped item reference' using errcode = '22023';
      end if;
      if v_id is not null and not (
        (v_key = 'badge' and v_id = 'star_pin') or
        (v_key = 'cloak' and v_id = 'owl_cape') or
        (v_key = 'title' and v_id = 'title_cartographer') or
        (v_key = 'head' and v_id = 'moon_crown')
      ) then
        raise exception 'equipped item does not match slot' using errcode = '22023';
      end if;
    end loop;
  end if;

  if p_payload ? 'partyMembers' then
    if pg_catalog.jsonb_typeof(p_payload->'partyMembers') IS DISTINCT FROM 'array'
       or pg_catalog.jsonb_array_length(p_payload->'partyMembers') < 1
       or pg_catalog.jsonb_array_length(p_payload->'partyMembers') > 3 then
      raise exception 'partyMembers must contain one to three members' using errcode = '22023';
    end if;
    v_ids := array[]::text[];
    for v_sub in select value from pg_catalog.jsonb_array_elements(p_payload->'partyMembers') loop
      v_id := v_sub #>> '{}';
      if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'string' or not (v_id = any(v_party))
         or v_id = any(v_ids) then
        raise exception 'invalid party member reference' using errcode = '22023';
      end if;
      v_ids := pg_catalog.array_append(v_ids, v_id);
    end loop;
  end if;

  if p_payload ? 'goal' then
    if pg_catalog.jsonb_typeof(p_payload->'goal') IS DISTINCT FROM 'number'
       or (p_payload->>'goal')::numeric < 15 or (p_payload->>'goal')::numeric > 1440 then
      raise exception 'invalid daily goal' using errcode = '22023';
    end if;
  end if;
  if p_payload ? 'homeBackground' and ((p_payload->>'homeBackground') is null or (p_payload->>'homeBackground') not in ('royal','academy','garden')) then
    raise exception 'invalid home background' using errcode = '22023';
  end if;
  if p_payload ? 'created' and pg_catalog.jsonb_typeof(p_payload->'created') IS DISTINCT FROM 'string' then
    raise exception 'invalid created timestamp' using errcode = '22023';
  end if;
  if p_payload ? 'mockTargets' then
    if pg_catalog.jsonb_typeof(p_payload->'mockTargets') IS DISTINCT FROM 'object' then
      raise exception 'mockTargets must be an object' using errcode = '22023';
    end if;
    for v_key in select pg_catalog.jsonb_object_keys(p_payload->'mockTargets') loop
      if not (v_key = any(v_subjects))
         or pg_catalog.jsonb_typeof(p_payload->'mockTargets'->v_key) IS DISTINCT FROM 'number'
         or (p_payload->'mockTargets'->>v_key)::numeric < 1
         or (p_payload->'mockTargets'->>v_key)::numeric > 100
         or (p_payload->'mockTargets'->>v_key)::numeric <> pg_catalog.trunc((p_payload->'mockTargets'->>v_key)::numeric) then
        raise exception 'invalid mock target' using errcode = '22023';
      end if;
    end loop;
  end if;
  if p_payload ? 'bonusGems' and (
    pg_catalog.jsonb_typeof(p_payload->'bonusGems') IS DISTINCT FROM 'number'
    or (p_payload->>'bonusGems')::numeric <> pg_catalog.trunc((p_payload->>'bonusGems')::numeric)
    or (p_payload->>'bonusGems')::numeric < -1000000
    or (p_payload->>'bonusGems')::numeric > 1000000
  ) then
    raise exception 'invalid bonusGems counter' using errcode = '22023';
  end if;

  foreach v_key in array array['favoriteCompanion'] loop
    if p_payload ? v_key and ((p_payload->>v_key) is null or not ((p_payload->>v_key) = any(v_party))) then
      raise exception 'invalid favorite companion' using errcode = '22023';
    end if;
  end loop;
  foreach v_key in array array['homeDialogueIndex'] loop
    if p_payload ? v_key and (
      pg_catalog.jsonb_typeof(p_payload->v_key) IS DISTINCT FROM 'number'
      or (p_payload->>v_key)::numeric <> pg_catalog.trunc((p_payload->>v_key)::numeric)
      or (p_payload->>v_key)::numeric < 0
    ) then
      raise exception 'invalid dialogue counter' using errcode = '22023';
    end if;
  end loop;

  if p_payload ? 'storyRead' then
    if pg_catalog.jsonb_typeof(p_payload->'storyRead') IS DISTINCT FROM 'array' then
      raise exception 'storyRead must be an array' using errcode = '22023';
    end if;
    v_ids := array[]::text[];
    for v_sub in select value from pg_catalog.jsonb_array_elements(p_payload->'storyRead') loop
      v_id := v_sub #>> '{}';
      if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'string' or pg_catalog.length(v_id) = 0
         or v_id <> all(array['prologue','forest','plains','summit']) or v_id = any(v_ids) then
        raise exception 'invalid storyRead entry' using errcode = '22023';
      end if;
      v_ids := pg_catalog.array_append(v_ids, v_id);
    end loop;
  end if;

  -- Character-keyed progress maps are restricted to known companion IDs.
  foreach v_key in array array['companionBondScenes','companionTalks','companionEpisodeIndex'] loop
    if p_payload ? v_key then
      if pg_catalog.jsonb_typeof(p_payload->v_key) IS DISTINCT FROM 'object' then
        raise exception '% must be an object', v_key using errcode = '22023';
      end if;
      for v_id in select pg_catalog.jsonb_object_keys(p_payload->v_key) loop
        if not (v_id = any(v_party)) then
          raise exception 'unknown companion progress key' using errcode = '22023';
        end if;
        v_sub := p_payload->v_key->v_id;
        if v_key = 'companionBondScenes' then
          if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'array' then
            raise exception 'invalid companion bond scenes' using errcode = '22023';
          end if;
          for v_item in select value from pg_catalog.jsonb_array_elements(v_sub) loop
            if pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'number'
               or (v_item #>> '{}')::numeric not in (2,4,6,8,10) then
              raise exception 'invalid companion bond scene level' using errcode = '22023';
            end if;
          end loop;
        else
          if pg_catalog.jsonb_typeof(v_sub) IS DISTINCT FROM 'number'
             or (v_sub #>> '{}')::numeric <> pg_catalog.trunc((v_sub #>> '{}')::numeric)
             or (v_sub #>> '{}')::numeric < 0
             or (v_sub #>> '{}')::numeric > 100000 then
            raise exception 'invalid companion progress counter' using errcode = '22023';
          end if;
        end if;
      end loop;
    end if;
  end loop;

  if p_payload ? 'extensions' and (
    pg_catalog.jsonb_typeof(p_payload->'extensions') IS DISTINCT FROM 'object'
    or pg_catalog.octet_length((p_payload->'extensions')::text) > 65536
  ) then
    raise exception 'extensions must be an object no larger than 64 KiB' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.aster_snapshot_is_date(text) from public, anon, authenticated;\nrevoke all on function public.aster_snapshot_is_timestamp(text) from public, anon, authenticated;
revoke all on function public.validate_aster_snapshot(jsonb) from public, anon, authenticated;

-- Validate before acquiring the owner lock or writing either the snapshot or ledger.
create or replace function public.commit_user_snapshot(
  p_expected_revision bigint,
  p_schema_version integer,
  p_payload jsonb,
  p_operation_id uuid
)
returns table (status text, revision bigint, committed_at timestamptz)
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
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) IS DISTINCT FROM 'object' then
    raise exception 'payload must be a JSON object' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(p_payload::text) > 1048576 then
    raise exception 'payload exceeds 1 MiB proof-of-concept limit' using errcode = '22023';
  end if;

  perform public.validate_aster_snapshot(p_payload);

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_owner::text, 0));

  select * into v_existing
    from public.user_state_snapshot_operations
   where owner_id = v_owner and operation_id = p_operation_id;
  if found then
    if v_existing.expected_revision is distinct from p_expected_revision
       or v_existing.schema_version is distinct from p_schema_version
       or v_existing.request_payload is distinct from p_payload then
      raise exception 'operation_id reused with different request' using errcode = '22023';
    end if;
    return query select 'duplicate'::text, v_existing.result_revision, v_existing.committed_at;
    return;
  end if;

  select s.revision into v_current_revision
    from public.user_state_snapshots as s
   where s.owner_id = v_owner for update;

  if not found then
    if p_expected_revision is not null then
      return query select 'conflict'::text, 0::bigint, null::timestamptz;
      return;
    end if;
    insert into public.user_state_snapshots(owner_id,schema_version,revision,payload,updated_at)
    values(v_owner,p_schema_version,1,p_payload,clock_timestamp())
    returning updated_at into v_committed_at;
    v_current_revision := 1;
  else
    if p_expected_revision is null or p_expected_revision <> v_current_revision then
      select s.updated_at into v_committed_at
        from public.user_state_snapshots as s where s.owner_id = v_owner;
      return query select 'conflict'::text, v_current_revision, v_committed_at;
      return;
    end if;
    update public.user_state_snapshots as s
       set schema_version=p_schema_version, revision=v_current_revision+1,
           payload=p_payload, updated_at=clock_timestamp()
     where s.owner_id=v_owner
    returning s.updated_at into v_committed_at;
    v_current_revision := v_current_revision + 1;
  end if;

  insert into public.user_state_snapshot_operations(
    owner_id,operation_id,expected_revision,schema_version,request_payload,result_revision,committed_at
  ) values(v_owner,p_operation_id,p_expected_revision,p_schema_version,p_payload,v_current_revision,v_committed_at);

  return query select 'committed'::text,v_current_revision,v_committed_at;
end;
$$;

revoke all on function public.commit_user_snapshot(bigint, integer, jsonb, uuid) from public, anon;
grant execute on function public.commit_user_snapshot(bigint, integer, jsonb, uuid) to authenticated;
comment on function public.validate_aster_snapshot(jsonb) is
  'Strict version-1 ASTER snapshot validator. Unknown top-level keys are rejected; bounded extensions are preserved.';
comment on function public.commit_user_snapshot(bigint, integer, jsonb, uuid) is
  'Atomic owner-scoped snapshot commit with strict v1 nested validation, revision conflicts, and idempotent retries.';
