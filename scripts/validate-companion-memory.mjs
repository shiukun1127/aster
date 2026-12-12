#!/usr/bin/env node
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/characters/memory-cards.provisional.json','utf8'));
const valid=['lilia','kael','nagi','theo','serena','ren','mira','haru','yuna','noel','itsuki','akari'];
const ids=data.cards.map(x=>x.id);
const checks=[
['memory registry is provisional and runtime-ineligible',data.status==='PROVISIONAL'&&data.runtime_eligible===false&&data.cards.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['memory IDs are unique',new Set(ids).size===ids.length],
['all memory owners are existing characters',data.cards.every(x=>valid.includes(x.ownerCharacterId))],
['all cards separate source, perspective, and interpretation',data.cards.every(x=>x.sourceRef&&x.summary&&x.perspective&&x.interpretation&&x.confidence)],
['all cards define privacy and disclosure',data.cards.every(x=>x.privacy&&x.disclosure)],
['private unresolved memories are not public',data.cards.filter(x=>x.privacy==='private').every(x=>x.disclosure==='participants_only'||x.disclosure==='may_not_disclose')],
['revision references are explicit or null',data.cards.every(x=>x.revisionOf===null||typeof x.revisionOf==='string')]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;