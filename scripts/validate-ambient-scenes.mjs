#!/usr/bin/env node
import fs from 'node:fs';
const residents=JSON.parse(fs.readFileSync('data/community/resident-dossiers.provisional.json','utf8'));
const scenes=JSON.parse(fs.readFileSync('data/community/ambient-scenes.provisional.json','utf8'));
const ids=new Set(residents.dossiers.map(x=>x.id)); const sceneIds=scenes.scenes.map(x=>x.id);
const checks=[
['scene registry remains provisional and runtime-ineligible',scenes.status==='PROVISIONAL'&&scenes.runtime_eligible===false&&scenes.scenes.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['scene IDs are unique',new Set(sceneIds).size===sceneIds.length],
['participants resolve to resident dossiers',scenes.scenes.every(x=>x.participants.length>=2&&x.participants.every(id=>ids.has(id)))],
['scene regions match all participants',scenes.scenes.every(x=>x.participants.every(id=>residents.dossiers.find(d=>d.id===id)?.region===x.region))],
['scene rendering has no state effect',scenes.scenes.every(x=>x.stateEffect==='none_on_render')],
['knowledge boundaries and privacy are explicit',scenes.scenes.every(x=>x.knowledgeBoundaries.length>=2&&x.privacy&&x.playerRole)]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;