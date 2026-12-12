#!/usr/bin/env node
/**
 * Validate ASTER's provisional lore artifact registry.
 * Usage: node scripts/validate-artifact-registry.mjs
 * No dependencies; this checks structural and canon-boundary invariants.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const registryPath = path.join(root, "data/lore/artifacts.provisional.json");
const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
const errors = [];
const ids = new Set();
const required = [
  "id", "status", "content_stage", "runtime_eligible", "title",
  "artifact_type", "creator", "audience", "purpose", "origin",
  "date_range", "medium", "condition", "transcription", "draft_fragment",
  "claims", "limits", "provenance", "discovery", "knowledge_rules",
  "continuity_refs"
];

if (registry.schema_version !== 1) errors.push("schema_version must equal 1");
if (registry.registry_status !== "PROVISIONAL_SOURCE_DATA") errors.push("registry_status must remain PROVISIONAL_SOURCE_DATA");
if (!Array.isArray(registry.artifacts)) errors.push("artifacts must be an array");

for (const [index, item] of (registry.artifacts || []).entries()) {
  const label = `artifacts[${index}]`;
  for (const key of required) {
    if (!(key in item)) errors.push(`${label}: missing ${key}`);
  }
  if (!/^artifact_[a-z0-9]+(?:_[a-z0-9]+)*$/.test(item.id || "")) errors.push(`${label}: invalid stable ID format`);
  if (ids.has(item.id)) errors.push(`${label}: duplicate ID ${item.id}`);
  ids.add(item.id);
  if (!["CANON", "PROVISIONAL", "MYSTERY", "BRANCH", "RETIRED"].includes(item.status)) errors.push(`${label}: invalid lore status`);
  if (item.status === "PROVISIONAL" && item.runtime_eligible !== false) errors.push(`${label}: PROVISIONAL content cannot be runtime eligible`);
  if (item.content_stage === "design_sample" && (item.runtime_eligible !== false || item.transcription !== null)) {
    errors.push(`${label}: design samples must remain non-runtime and have null transcription`);
  }
  if (!Array.isArray(item.limits) || item.limits.length === 0) errors.push(`${label}: at least one limit is required`);
  if (!Array.isArray(item.continuity_refs) || item.continuity_refs.length === 0) errors.push(`${label}: at least one continuity reference is required`);
  if (item.runtime_eligible === true && item.status !== "CANON") errors.push(`${label}: only reviewed CANON content may be runtime eligible`);
}
if (errors.length) {
  console.error("Artifact registry validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exitCode = 1;
} else {
  console.log(`Artifact registry valid: ${registry.artifacts.length} records; all provisional samples remain excluded from runtime.`);
}
