#!/usr/bin/env node
import fs from 'node:fs';
const residents=JSON.parse(fs.readFileSync('data/community/resident-dossiers.provisional.json','utf8'));
const graph=JSON.parse(fs.readFileSync('data/community/resident-relationships.provisional.json','utf8'));
const residentIds=new Set(residents.dossiers.map(x=>x.id)); const edgeIds=graph.edges.map(x=>x.id);
const checks=[
['both registries are provisional and runtime-ineligible',residents.status==='PROVISIONAL'&&graph.status==='PROVISIONAL'&&residents.runtime_eligible===false&&graph.runtime_eligible===false&&graph.edges.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['edge IDs are unique',new Set(edgeIds).size===edgeIds.length],
['all edge endpoints resolve to resident dossiers',graph.edges.every(x=>residentIds.has(x.from)&&residentIds.has(x.to)&&x.from!==x.to)],
['edge region matches both endpoint regions',graph.edges.every(x=>{const a=residents.dossiers.find(d=>d.id===x.from);const b=residents.dossiers.find(d=>d.id===x.to);return a&&b&&a.region===x.region&&b.region===x.region;})],
['every relationship is reciprocal and multidimensional',graph.edges.every(x=>x.reciprocal===true&&x.dimensions.length>0&&x.sharedBasis&&x.productiveTension)]
];
for(const [name,ok] of checks) console.log((ok?'PASS ':'FAIL ')+name);
if(checks.some(x=>!x[1])) process.exitCode=1;