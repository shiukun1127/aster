#!/usr/bin/env node
/**
 * Dependency-free integrity checks for provisional character-life dossiers.
 * Run from repository root: node scripts/validate-character-life.mjs
 * This is not a full JSON Schema validator.
 */
import fs from "node:fs";
const file = "data/characters/life-dossiers.provisional.json";
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const checks = [];
const add = (label, ok) => checks.push([label, Boolean(ok)]);
const ids = new Set();
let valid = true;
let provisional = true;
let loopsUnique = true;
let relationshipRefs = true;
for (const c of data.characters) {
  if (ids.has(c.characterId)) valid = false;
  ids.add(c.characterId);
  provisional &&= c.status === "PROVISIONAL";
  const loopIds = new Set();
  for (const loop of c.ongoingLoops) {
    if (loopIds.has(loop.id)) loopsUnique = false;
    loopIds.add(loop.id);
    provisional &&= loop.status === "PROVISIONAL";
  }
}
const expected = ["lilia","kael","nagi","theo","serena","ren","mira","haru","yuna","noel","itsuki","akari"];
add("top-level is provisional and runtime-ineligible", data.status === "PROVISIONAL" && data.runtime_eligible === false);
add("exactly the twelve existing character IDs are represented", data.characters.length === 12 && expected.every((id) => ids.has(id)));
add("character IDs are unique", valid);
add("all dossiers and life loops remain provisional", provisional);
add("each character has at least two independent life pillars and loops", data.characters.every((c) => c.independentLifePillars.length >= 2 && c.ongoingLoops.length >= 2));
add("all loop IDs are unique", loopsUnique);
add("existing relationship links reference known characters", data.existingRelationships.every((r) => ids.has(r.from) && ids.has(r.to) && r.status === "ESTABLISHED_PROFILE_LINK"));
add("relationship IDs are unique", new Set(data.existingRelationships.map((r) => r.id)).size === data.existingRelationships.length);
for (const [label, ok] of checks) console.log((ok ? "PASS " : "FAIL ") + label);
if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
else console.log("Character life integrity checks passed: " + checks.length);
