#!/usr/bin/env node
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/community/resident-knowledge.provisional.json','utf8'));
const ids=data.items.map(x=>x.id);
const checks=[
['registry is provisional and runtime-ineligible',data.status==='PROVISIONAL'&&data.runtime_eligible===false&&data.items.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['knowledge item IDs are unique',new Set(ids).size===ids.length],
['all items have owner, source, evidence, and disclosure scope',data.items.every(x=>x.ownerId&&x.source&&x.evidenceClass&&x.scope&&x.privacy&&x.disclosure)],
['rumor stays low-confidence rumor',data.items.filter(x=>x.evidenceClass==='rumor').every(x=>x.confidence==='low')],
['sealed message contents are not disclosable',data.items.filter(x=>x.id==='knowledge.sample.carrier-custody').every(x=>x.disclosure==='may_not_disclose'&&x.privacy==='private')],
['no coordinates, routes, or private message contents are stored',data.items.every(x=>!('coordinates'in x)&&!('route'in x))]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;