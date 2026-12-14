#!/usr/bin/env node
import fs from 'node:fs';
const residents=JSON.parse(fs.readFileSync('data/community/resident-dossiers.provisional.json','utf8'));
const work=JSON.parse(fs.readFileSync('data/community/work-cycles.provisional.json','utf8'));
const traces=JSON.parse(fs.readFileSync('data/world/local-history-traces.provisional.json','utf8'));
const events=JSON.parse(fs.readFileSync('data/world/events.provisional.json','utf8'));
const residentIds=new Set(residents.dossiers.map(x=>x.id)); const eventIds=new Set(events.events.map(x=>x.id));
const checks=[
['work cycles remain provisional and player-independent',work.status==='PROVISIONAL'&&work.runtime_eligible===false&&work.cycles.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false&&x.playerRequired===false)],
['work cycle IDs are unique',new Set(work.cycles.map(x=>x.id)).size===work.cycles.length],
['work participants resolve and match region',work.cycles.every(x=>x.participants.every(id=>residentIds.has(id)&&residents.dossiers.find(d=>d.id===id)?.region===x.region))],
['work cycles have bounded steps and non-punitive fallback',work.cycles.every(x=>x.steps.length>=3&&['defer_with_record','delegate_if_willing','remain_unresolved','revise_plan'].includes(x.failurePolicy))],
['history traces remain provisional',traces.status==='PROVISIONAL'&&traces.runtime_eligible===false&&traces.traces.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['trace IDs are unique and event references resolve',new Set(traces.traces.map(x=>x.id)).size===traces.traces.length&&traces.traces.every(x=>eventIds.has(x.originatingEventId))],
['private trace remains private and unresolved',traces.traces.filter(x=>x.id==='trace.sample.private-message').every(x=>x.visibility==='private'&&x.traceStatus==='unconfirmed')],
['trace links refer only to trace IDs',traces.traces.every(x=>[...x.supports,...x.conflicts].every(id=>traces.traces.some(t=>t.id===id)))]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;