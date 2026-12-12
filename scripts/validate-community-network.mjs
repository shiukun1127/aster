#!/usr/bin/env node
/**
 * Dependency-free integrity checks for provisional community-network data.
 * Run from repository root: node scripts/validate-community-network.mjs
 * This does not validate against a full JSON Schema engine.
 */
import fs from "node:fs";

const file = "data/community/networks.provisional.json";
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const checks = [];
const add = (label, ok) => checks.push([label, Boolean(ok)]);
add("top-level status remains PROVISIONAL", data.status === "PROVISIONAL");
add("runtime eligibility is explicitly false", data.runtime_eligible === false);
add("schema version is supported", data.schemaVersion === 1);
add("both initial regions are present", ["lumina", "windwait"].every((id) => data.regions.some((r) => r.regionId === id)));

const globalIds = new Set();
let referencesValid = true;
let regionStatusValid = true;
let noNamedNpcFields = true;
let noRuntimePromotion = true;

for (const region of data.regions) {
  regionStatusValid &&= region.status === "PROVISIONAL";
  const roleIds = new Set(region.roles.map((role) => role.id));
  for (const role of region.roles) {
    if (globalIds.has(role.id)) referencesValid = false;
    globalIds.add(role.id);
    regionStatusValid &&= role.status === "PROVISIONAL";
    noNamedNpcFields &&= !("name" in role) && !("biography" in role) && !("characterId" in role);
  }
  for (const edge of region.relationships) {
    if (globalIds.has(edge.id)) referencesValid = false;
    globalIds.add(edge.id);
    referencesValid &&= roleIds.has(edge.fromRole) && roleIds.has(edge.toRole);
    regionStatusValid &&= edge.status === "PROVISIONAL";
  }
  for (const event of region.events) {
    if (globalIds.has(event.id)) referencesValid = false;
    globalIds.add(event.id);
    referencesValid &&= event.roles.every((id) => roleIds.has(id));
    regionStatusValid &&= event.status === "PROVISIONAL";
    noRuntimePromotion &&= !("schedule" in event) && !("coordinates" in event) && !("route" in event);
  }
}
add("all role, relationship, and event IDs are unique", referencesValid && globalIds.size > 0);
add("all relationship and event role references resolve", referencesValid);
add("every region, role, edge, and event stays PROVISIONAL", regionStatusValid);
add("role slots do not create named NPC biographies", noNamedNpcFields);
add("events do not introduce schedules, coordinates, or routes", noRuntimePromotion);

for (const [label, ok] of checks) console.log((ok ? "PASS " : "FAIL ") + label);
const failed = checks.filter(([, ok]) => !ok);
if (failed.length) process.exitCode = 1;
else console.log("Community network integrity checks passed: " + checks.length);
