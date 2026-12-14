#!/usr/bin/env node
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/characters/pair-scenes.provisional.json','utf8'));
const ids=data.scenes.map(x=>x.id);
const checks=[
['exactly twelve pair scenes are present',data.scenes.length===12],
['scene IDs are unique',new Set(ids).size===ids.length],
['all scenes remain provisional and writing-only',data.status==='PROVISIONAL'&&data.runtime_eligible===false&&data.scenes.every(x=>x.runtime_eligible===false&&x.canonStatus==='writing_seed_only')],
['each scene references two distinct existing characters',data.scenes.every(x=>x.participants.length===2&&x.participants[0]!==x.participants[1]&&x.existingLinkOnly===true)],
['each scene has tension, repair attempt, and unresolved boundary',data.scenes.every(x=>x.tension&&x.repairAttempt&&x.unresolvedBoundary)],
['no scene changes relationship state by default',data.scenes.every(x=>x.relationshipChangeDefault==='none')],
['all scenes preserve player choice and offscreen fallback',data.scenes.every(x=>x.playerRole.includes('leave')&&x.offscreenFallback&&x.knowledgeRule)]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;