const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function extract(name) { const re = new RegExp('function ' + name + '\\([^)]*\\)\\{[^\\n]*\\}'); const m = html.match(re); assert.ok(m, name + ' must exist'); return m[0]; }
function harness(name, saveResult=false) {
 const db={inventory:['old'],bonusGems:10,claimed:{existing:{exp:1}},partyMembers:['a'],favoriteCompanion:'a'};
 const calls={render:0,party:0,toasts:[],notices:0,saves:0};
 const context={db,SHOP_ITEMS:[{id:'new',name:'New Item',price:2}],TREASURE_CHESTS:[{minutes:10,exp:4,coins:2,name:'Chest'}],PARTY:[{id:'a',name:'A',unlock:0},{id:'b',name:'B',unlock:0}],
 coins:()=>10,starGems:()=>10,total:()=>100,save:()=>{calls.saves++;return saveResult;},render:()=>calls.render++,renderParty:()=>calls.party++,toast:m=>calls.toasts.push(m),sendNotice:()=>calls.notices++,
 partyMembers:()=>context.db.partyMembers||['a'],weeklyEvent:()=>({done:true,key:'weekly',exp:5,coins:2}),dailyEvent:()=>({done:true,key:'daily',exp:3,coins:1}),
 Math,document:{getElementById:()=>({textContent:''})}};
 const fn=vm.runInNewContext(extract(name)+'; '+name,context); return {context,db,calls,fn};
}
test('buyItem rolls back inventory and suppresses success on failed save',()=>{const h=harness('buyItem');h.fn('new');assert.equal(JSON.stringify(h.context.db.inventory),JSON.stringify(['old']));assert.equal(h.calls.render,0);assert.deepEqual(h.calls.toasts,[]);});
test('drawGacha restores currency and inventory on failed save',()=>{const h=harness('drawGacha');h.fn();assert.equal(h.context.db.bonusGems,10);assert.equal(JSON.stringify(h.context.db.inventory),JSON.stringify(['old']));assert.equal(h.calls.render,0);assert.deepEqual(h.calls.toasts,[]);});
test('claimTreasure restores claimed rewards on failed save',()=>{const h=harness('claimTreasure');h.fn(10);assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.claimed)),{existing:{exp:1}});assert.equal(h.calls.render,0);assert.deepEqual(h.calls.toasts,[]);});
test('questClaim restores claimed rewards and sends no notice on failed save',()=>{const h=harness('questClaim');h.fn('quest',{exp:5,coins:2});assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.claimed)),{existing:{exp:1}});assert.equal(h.calls.notices,0);assert.equal(h.calls.render,0);});
test('claimWeeklyEvent restores claim state on failed save',()=>{const h=harness('claimWeeklyEvent');h.fn();assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.claimed)),{existing:{exp:1}});assert.equal(h.calls.render,0);});
test('claimDailyEvent restores claim state on failed save',()=>{const h=harness('claimDailyEvent');h.fn();assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.claimed)),{existing:{exp:1}});assert.equal(h.calls.render,0);});
test('togglePartyMember restores roster and leader on failed save',()=>{const h=harness('togglePartyMember');h.fn('b');assert.equal(JSON.stringify(h.context.db.partyMembers),JSON.stringify(['a']));assert.equal(h.context.db.favoriteCompanion,'a');assert.equal(h.calls.party,0);});
test('chooseCompanion restores roster and leader on failed save',()=>{const h=harness('chooseCompanion');h.fn('b');assert.equal(JSON.stringify(h.context.db.partyMembers),JSON.stringify(['a']));assert.equal(h.context.db.favoriteCompanion,'a');assert.equal(h.calls.party,0);});