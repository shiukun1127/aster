#!/usr/bin/env node
/**
 * Local-only concurrency proof for commit_user_snapshot.
 * Uses separate psql processes (therefore separate PostgreSQL sessions).
 * Refuses non-loopback DATABASE_URL values and uses synthetic Auth users only.
 */
import { spawn } from "node:child_process";
import test from "node:test";
import { strict as assert } from "node:assert";

const databaseUrl = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const parsedUrl = new URL(databaseUrl);
if (!["127.0.0.1", "localhost", "::1"].includes(parsedUrl.hostname)) {
  throw new Error(`Refusing to run concurrency tests against non-local host: ${parsedUrl.hostname}`);
}

const ownerA = "31000000-0000-4000-8000-000000000001";
const ownerB = "32000000-0000-4000-8000-000000000002";
const operationIds = [
  "a1000000-0000-4000-8000-000000000001",
  "a1000000-0000-4000-8000-000000000002",
  "a2000000-0000-4000-8000-000000000001",
  "a2000000-0000-4000-8000-000000000002",
  "b1000000-0000-4000-8000-000000000001",
  "b2000000-0000-4000-8000-000000000002",
];

function psql(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn("psql", [
      "--no-psqlrc", "--set", "ON_ERROR_STOP=1", "--tuples-only",
      "--no-align", "--field-separator=|", "--dbname", databaseUrl,
      "--command", sql,
    ], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", code => {
      if (code !== 0) reject(new Error(`psql exited ${code}: ${stderr}\n${stdout}`));
      else resolve(stdout.trim().split(/\r?\n/).filter(Boolean));
    });
  });
}

async function authenticatedCommit(owner, expectedRevision, marker, operationId) {
  const expected = expectedRevision === null ? "NULL" : String(expectedRevision);
  const backgrounds = { "first-left": "royal", "first-right": "academy", "update-left": "garden", "update-right": "royal", "independent-a": "academy", "independent-b": "garden" };
  const background = backgrounds[marker];
  assert.ok(background, `unknown synthetic marker: ${marker}`);
  const payload = JSON.stringify({ records: [], reports: [], bosses: [], homeBackground: background });
  const sql = `
    begin;
    set local role authenticated;
    select set_config('request.jwt.claim.sub', '${owner}', true);
    select pg_catalog.pg_sleep(0.5);
    select 'RESULT|' || status || '|' || revision
      from public.commit_user_snapshot(
        ${expected}, 1, '${payload.replaceAll("'", "''")}'::jsonb, '${operationId}'
      );
    commit;
  `;
  const lines = await psql(sql);
  const resultLine = lines.find(line => line.startsWith("RESULT|"));
  assert.ok(resultLine, `RPC result missing; psql output: ${lines.join("\n")}`);
  const [, status, revision] = resultLine.split("|");
  return { status, revision: Number(revision), marker: background };
}

async function race(requests) {
  // Start independent PostgreSQL sessions together. Each holds its transaction
  // open during the short barrier delay before entering the RPC.
  return Promise.all(requests.map(request => authenticatedCommit(...request)));
}

async function assertSameOwnerRace(label, requests, expectedRevision) {
  const results = await race(requests);
  assert.equal(results.filter(x => x.status === "committed").length, 1, `${label}: exactly one commit`);
  assert.equal(results.filter(x => x.status === "conflict").length, 1, `${label}: exactly one conflict`);
  const committed = results.find(x => x.status === "committed");
  const conflict = results.find(x => x.status === "conflict");
  assert.equal(committed.revision, expectedRevision, `${label}: winner revision`);
  assert.equal(conflict.revision, expectedRevision, `${label}: loser sees current revision`);
  return committed;
}

async function main() {
  await psql(`delete from auth.users where id in ('${ownerA}', '${ownerB}');`);
  await psql(`
    insert into auth.users (
      id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values
      ('${ownerA}', 'authenticated', 'authenticated', 'aster-race-a@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
      ('${ownerB}', 'authenticated', 'authenticated', 'aster-race-b@example.invalid', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now())
    on conflict (id) do nothing;
  `);

  try {
    const firstWinner = await assertSameOwnerRace("same-account simultaneous first write", [
      [ownerA, null, "first-left", operationIds[0]],
      [ownerA, null, "first-right", operationIds[1]],
    ], 1);

    const firstState = await psql(`
      select revision::text || '|' || (payload->>'homeBackground')
        from public.user_state_snapshots where owner_id = '${ownerA}';
    `);
    assert.equal(firstState[0], `1|${firstWinner.marker}`, "first-write winner payload is stored intact");

    const updateWinner = await assertSameOwnerRace("same-account simultaneous update", [
      [ownerA, 1, "update-left", operationIds[2]],
      [ownerA, 1, "update-right", operationIds[3]],
    ], 2);

    const updatedState = await psql(`
      select revision::text || '|' || (payload->>'homeBackground')
        from public.user_state_snapshots where owner_id = '${ownerA}';
    `);
    assert.equal(updatedState[0], `2|${updateWinner.marker}`, "update winner payload is stored intact");

    const independent = await race([
      [ownerA, 2, "independent-a", operationIds[4]],
      [ownerB, null, "independent-b", operationIds[5]],
    ]);
    assert.deepEqual(independent.map(x => x.status).sort(), ["committed", "committed"],
      "different accounts can commit independently");
    assert.deepEqual(independent.map(x => x.revision).sort((a, b) => a - b), [1, 3],
      "each account advances only its own revision");

    console.log("PASS: same-account first-write race => one commit, one conflict");
    console.log("PASS: same-account update race => one commit, one conflict");
    console.log("PASS: winning payloads are stored intact and revisions advance once");
    console.log("PASS: independent account commits both succeed");
  } finally {
    await psql(`delete from auth.users where id in ('${ownerA}', '${ownerB}');`);
  }
}

test("snapshot RPC concurrency uses independent local PostgreSQL sessions", { skip: process.env.ASTER_RUN_DB_CONCURRENCY !== "1" }, async () => {
  await main();
});
