#!/usr/bin/env node
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/community/resident-dossiers.provisional.json','utf8'));
const ids=data.dossiers.map(x=>x.id);
const checks=[
['registry is provisional and runtime-ineligible',data.status==='PROVISIONAL'&&data.runtime_eligible===false&&data.dossiers.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['all identities remain anonymous',data.dossiers.every(x=>x.identity.displayName===null&&x.identity.personalDetails==='withheld_until_canon_approval')],
['dossier IDs are unique',new Set(ids).size===ids.length],
['only blueprint regions are used',data.dossiers.every(x=>['lumina','windwait'].includes(x.region))],
['every dossier has concern, practice, strengths, limits, and knowledge boundary',data.dossiers.every(x=>x.independentConcern&&x.independentPractice&&x.strengths.length&&x.limitations.length&&x.knowledgeBoundary&&x.lifeOutsidePlayer)],
['no exact schedules, coordinates, or routes are introduced',data.dossiers.every(x=>!('schedule'in x)&&!('coordinates'in x)&&!('route'in x)&&!('age'in x)&&!('family'in x))]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;