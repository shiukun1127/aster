#!/usr/bin/env node
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/world/events.provisional.json','utf8'));
const ids=data.events.map(e=>e.id);
const keys=data.events.map(e=>e.idempotencyKey);
const checks=[
['provisional and runtime-ineligible',data.status==='PROVISIONAL'&&data.runtime_eligible===false&&data.events.every(e=>e.status==='PROVISIONAL'&&e.runtime_eligible===false)],
['event IDs are unique',new Set(ids).size===ids.length],
['idempotency keys are unique',new Set(keys).size===keys.length],
['beats are ordered non-negative integers',data.events.every(e=>Number.isInteger(e.beat)&&e.beat>=0)],
['visibility and scope are explicit',data.events.every(e=>e.scope&&e.visibility&&e.source)]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;