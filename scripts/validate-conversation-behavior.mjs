#!/usr/bin/env node
import fs from 'node:fs';
const d=JSON.parse(fs.readFileSync('data/characters/conversation-behavior.provisional.json','utf8'));
const expected=['lilia','kael','nagi','theo','serena','ren','mira','haru','yuna','noel','itsuki','akari'];
const fields=['attention','decision','pace','questions','disagreement','humor','vulnerability','trust','apology','silence','shift','avoid'];
const checks=[
['all twelve existing character IDs appear exactly once',d.characters.length===12&&new Set(d.characters.map(x=>x.id)).size===12&&expected.every(id=>d.characters.some(x=>x.id===id))],
['registry and every profile remain provisional',d.status==='PROVISIONAL'&&d.runtime_eligible===false&&d.characters.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['all profiles define twelve conversational dimensions',d.characters.every(x=>fields.every(k=>typeof x[k]==='string'&&x[k].length>20))],
['each character has at least two distinct ordinary scene seeds',d.characters.every(x=>x.scenes.length>=2&&new Set(x.scenes).size===x.scenes.length)],
['every profile has explicit anti-flattening usage note',d.characters.every(x=>x.usage&&x.avoid))]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;