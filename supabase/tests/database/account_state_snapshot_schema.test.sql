-- Full snapshot contract tests. Synthetic Auth users only; local disposable DB only.
begin;
select plan(18);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '30000000-0000-4000-8000-000000000003',
  'authenticated', 'authenticated', 'aster-schema-c@example.invalid', '',
  now(), '{}'::jsonb, '{}'::jsonb, now(), now()
), (
  '40000000-0000-4000-8000-000000000004',
  'authenticated', 'authenticated', 'aster-schema-legacy@example.invalid', '',
  now(), '{}'::jsonb, '{}'::jsonb, now(), now()
);

set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);

-- A representative current v1 payload is accepted.
select is(
  (select status from public.commit_user_snapshot(
    null, 1,
    '{
      "records":[{"id":"record-1","date":"2026-12-13","subject":"数学","content":"青チャート","minutes":45,"difficulty":"normal","companions":["lilia"]}],
      "reports":[{"date":"2026-12-13","sleep":"7.5","focus":"4","condition":"普通","motivation":"4","review":"","tomorrow":"数学"}],
      "bosses":[{"id":"mock-1","name":"共テ模試","date":"2026-12-13","judge":"B","score":720,"full":1000,"subjectScores":{"数学":75},"memo":""}],
      "studyTasks":[{"id":"task-1","date":"2026-12-13","subject":"数学","title":"二次関数","minutes":30,"done":false,"createdAt":"2026-12-13T06:00:00.000Z"}],
      "reviews":[{"id":"review-1","subject":"数学","title":"二次関数","dueDate":"2026-12-14","step":0,"completed":false,"history":[]}],
      "mistakes":[{"id":"mistake-1","subject":"数学","title":"計算ミス","dueDate":"2026-12-14","error":"符号","solution":"式を確認","completed":false}],
      "curricula":[{"id":"course-1","subject":"数学","name":"青チャート","units":[{"id":"unit-1","name":"二次関数","done":false}]}],
      "claimed":{},"inventory":["star_pin"],"partyMembers":["lilia"],
      "equipped":{"badge":"star_pin","cloak":null,"title":null,"head":null},
      "goal":180,"mockTargets":{"数学":80},"favoriteCompanion":"lilia",
      "companionBondScenes":{"lilia":[2]},"companionTalks":{"lilia":1},
      "companionEpisodeIndex":{"lilia":1},"storyRead":[],"bonusGems":0,
      "homeBackground":"royal","homeDialogueIndex":0,"archiveStoryRead":{"lilia-episode-1":true},"created":"2026-12-13T06:00:00.000Z"
    }'::jsonb,
    'c1000000-0000-4000-8000-000000000001'
  )),
  'committed',
  'a representative current v1 snapshot is accepted'
);
select is(
  (select revision from public.user_state_snapshots
    where owner_id='30000000-0000-4000-8000-000000000003'),
  1::bigint,
  'valid snapshot creates revision one'
);

-- A documented legacy v1 payload with only the three required collections is accepted.
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000004',true);
select is(
  (select status from public.commit_user_snapshot(
    null,1,'{"records":[],"reports":[],"bosses":[]}'::jsonb,
    'c2000000-0000-4000-8000-000000000001'
  )),
  'committed',
  'legacy payload with absent optional fields is accepted'
);
select is(
  (select revision from public.user_state_snapshots
    where owner_id='40000000-0000-4000-8000-000000000004'),
  1::bigint,
  'legacy payload creates its initial revision'
);
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);

select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[{"id":"bad-subject","date":"2026-12-13","subject":"物理","content":"x","minutes":20}],"reports":[],"bosses":[]}'::jsonb,
    'c1000000-0000-4000-8000-000000000002'
  ) $$,
  '22023','invalid study record fields',
  'unknown study subjects are rejected'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[{"id":"dup","date":"2026-12-13","subject":"数学","content":"x","minutes":20},{"id":"dup","date":"2026-12-13","subject":"数学","content":"y","minutes":20}],"reports":[],"bosses":[]}'::jsonb,
    'c1000000-0000-4000-8000-000000000003'
  ) $$,
  '22023','duplicate record id',
  'duplicate study record identities are rejected'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[{"date":"2026-12-13","sleep":"","focus":"9","condition":"普通","motivation":"3","review":"","tomorrow":""}],"bosses":[]}'::jsonb,
    'c1000000-0000-4000-8000-000000000004'
  ) $$,
  '22023','invalid daily report',
  'out-of-range report scores are rejected'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[{"id":"mock-1","name":"模試","date":"2026-12-13","score":101,"full":100,"subjectScores":{}}]}'::jsonb,
    'c1000000-0000-4000-8000-000000000005'
  ) $$,
  '22023','invalid mock result',
  'mock scores cannot exceed their maximum'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[],"studyTasks":[{"id":"task-1","date":"2026-12-13","subject":"数学","title":"課題","minutes":900,"done":false}]}'::jsonb,
    'c1000000-0000-4000-8000-000000000006'
  ) $$,
  '22023','invalid study task',
  'study task durations are bounded'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[],"reviews":[{"id":"review-1","subject":"数学","title":"復習","dueDate":"2026-02-31","step":0,"completed":false}]}'::jsonb,
    'c1000000-0000-4000-8000-000000000007'
  ) $$,
  '22023','invalid review',
  'impossible review dates are rejected'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[],"mistakes":[{"id":"m1","subject":"数学","title":"ミス","dueDate":"2026-12-14","error":"誤り","solution":"","completed":"false"}]}'::jsonb,
    'c1000000-0000-4000-8000-000000000008'
  ) $$,
  '22023','invalid mistake entry',
  'mistake completion state must be boolean'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[],"curricula":[{"id":"c1","subject":"数学","name":"教材","units":[{"id":"u1","name":"単元1","done":false},{"id":"u1","name":"単元2","done":true}]}]}'::jsonb,
    'c1000000-0000-4000-8000-000000000009'
  ) $$,
  '22023','duplicate curriculum unit id',
  'duplicate curriculum unit identities are rejected'
);
select throws_ok(
  $$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[],"archiveStoryRead":{"lilia-episode-1":"yes"}}'::jsonb,
    'c1000000-0000-4000-8000-000000000013'
  ) $$,
  '22023','invalid archive story progress entry',
  'archive episode read-state values must be boolean'
);
select throws_ok(
  $$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[],"futureField":true}'::jsonb,
    'c1000000-0000-4000-8000-000000000010'
  ) $$,
  '22023','unsupported v1 snapshot field: futureField',
  'unknown top-level fields require a schema-version change'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[],"inventory":["star_pin"],"equipped":{"badge":"moon_crown"}}'::jsonb,
    'c1000000-0000-4000-8000-000000000011'
  ) $$,
  '22023','equipped item must exist in matching inventory slot',
  'equipment references must match owned items and slots'
);
select throws_ok(
  $$$ select * from public.commit_user_snapshot(
    1,1,
    '{"records":[],"reports":[],"bosses":[],"partyMembers":["lilia","lilia"]}'::jsonb,
    'c1000000-0000-4000-8000-000000000012'
  ) $$,
  '22023','duplicate party member',
  'party membership cannot contain duplicate characters'
);

select is(
  (select revision from public.user_state_snapshots
    where owner_id='30000000-0000-4000-8000-000000000003'),
  1::bigint,
  'all rejected candidates leave the existing revision unchanged'
);
select is(
  (select payload->'records'->0->>'id' from public.user_state_snapshots
    where owner_id='30000000-0000-4000-8000-000000000003'),
  'record-1',
  'all rejected candidates preserve the last known-good payload'
);

reset role;
delete from auth.users where id in ('30000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000004');
select * from finish();
rollback;
