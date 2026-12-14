#!/usr/bin/env node
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/characters/interiority.provisional.json','utf8'));
const expected=['lilia','kael','nagi','theo','serena','ren','mira','haru','yuna','noel','itsuki','akari'];
const ids=data.characters.map(x=>x.characterId); const lines=data.characters.flatMap(x=>x.dialogueSeeds.map(y=>y.id));
const checks=[
['exactly twelve existing character IDs are covered',data.characters.length===12&&expected.every(id=>ids.includes(id))&&new Set(ids).size===12],
['all profiles remain provisional and runtime-ineligible',data.status==='PROVISIONAL'&&data.runtime_eligible===false&&data.characters.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['each profile has internal tension, values, strengths, and blind spots',data.characters.every(x=>x.coreTension&&x.values.length>=3&&x.strengths.length>=2&&x.blindSpots.length>=2)],
['each profile defines stress, recovery, humor, speech, boundary, growth, and private need',data.characters.every(x=>x.stressPattern&&x.recovery&&x.humor&&x.speech&&x.boundary&&x.growth&&x.privateNeed)],
['dialogue seed IDs are unique and explicitly non-canon calibration samples',new Set(lines).size===lines.length&&data.characters.every(x=>x.dialogueSeeds.length>=3&&x.dialogueSeeds.every(y=>y.status==='PROVISIONAL'&&y.usage.includes('not canon')))]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;