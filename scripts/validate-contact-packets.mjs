#!/usr/bin/env node
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('data/world/contact-packets.provisional.json','utf8'));
const checks=[
['provisional and runtime-ineligible',data.status==='PROVISIONAL'&&data.runtime_eligible===false&&data.packets.every(x=>x.status==='PROVISIONAL'&&x.runtime_eligible===false)],
['unique packet IDs',new Set(data.packets.map(x=>x.id)).size===data.packets.length],
['no physical geography assertions',data.packets.every(x=>Array.isArray(x.geography_assertions)&&x.geography_assertions.length===0)],
['source, claim, and transmission present',data.packets.every(x=>x.source&&x.claim&&x.transmission.length>0)],
['rumor remains explicitly rumor',data.packets.filter(x=>x.channel==='rumor').every(x=>x.scope==='rumor'&&x.confidence==='low')],
['private letter is recipient-only and not yet accepted',data.packets.filter(x=>x.channel==='carried_message').every(x=>x.privacy==='recipient_only'&&x.transmission[0].state==='created')]
]; for(const [n,ok] of checks) console.log((ok?'PASS ':'FAIL ')+n); if(checks.some(x=>!x[1])) process.exitCode=1;