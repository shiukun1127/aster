#!/usr/bin/env node
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/characters/goal-directions.provisional.json','utf8'));
const expected=['lilia','kael','nagi','theo','serena','ren','mira','haru','yuna','noel','itsuki','akari']; const ids=data.arcs.map(x=>x.characterId);
const checks=[
['provisional and runtime-ineligible',data.status==='PROVISIONAL'&&data.runtime_eligible===false&&data.arcs.every(x=>x.status==='PROVISIONAL')],
['all twelve existing IDs exactly once',ids.length===12&&new Set(ids).size===12&&expected.every(x=>ids.includes(x))],
['all direction fields present',data.arcs.every(x=>x.establishedConcern&&x.independentPractice&&x.productivePressure&&x.possibleReconsideration)],
['non-binary outcomes available',data.arcs.every(x=>x.outcomes.includes('pause_without_penalty')&&x.outcomes.includes('unresolved')&&x.outcomes.includes('changed_interpretation'))]
]; for(const [n,ok] of checks) console.log((ok?'PASS ':'FAIL ')+n); if(checks.some(x=>!x[1])) process.exitCode=1;