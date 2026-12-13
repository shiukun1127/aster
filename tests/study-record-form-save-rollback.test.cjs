const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function extract(name){const m=html.match(new RegExp('function '+name+'\\([^)]*\\)\\{[^\\n]*\\}'));assert.ok(m,name+' must exist');return m[0]}
test('deleteRecord restores original records and does not report success when save fails',()=>{const original=[{id:'r1'},{id:'r2'}],calls={render:0,toasts:[]};const ctx={db:{records:original},confirm:()=>true,save:()=>false,render:()=>calls.render++,toast:m=>calls.toasts.push(m)};vm.runInNewContext(extract('deleteRecord')+';deleteRecord("r1")',ctx);assert.equal(ctx.db.records,original);assert.deepEqual(JSON.parse(JSON.stringify(ctx.db.records)),[{id:'r1'},{id:'r2'}]);assert.equal(calls.render,0);assert.deepEqual(calls.toasts,[])});
test('deleteRecord confirms success only after persistence',()=>{const ctx={db:{records:[{id:'r1'},{id:'r2'}]},confirm:()=>true,save:()=>true,render:()=>{},toast:()=>{}};vm.runInNewContext(extract('deleteRecord')+';deleteRecord("r1")',ctx);assert.deepEqual(JSON.parse(JSON.stringify(ctx.db.records)),[{id:'r2'}])});
test('study record form rolls back and keeps form state when persistence fails',()=>{assert.match(html,/db\.records=nextRecords;if\(!save\(\)\)\{db\.records=previousRecords;return\}resetRecord\(\);render\(\)/)});
test('daily report form rolls back before render and success toast',()=>{assert.match(html,/db\.reports=nextReports;if\(!save\(\)\)\{db\.reports=previousReports;return\}render\(\);toast\('日報を保存したよ'\)/)});
test('mock result form rolls back before resetting form or rendering',()=>{assert.match(html,/db\.bosses=nextBosses;if\(!save\(\)\)\{db\.bosses=previousBosses;return\}e\.target\.reset\(\)/)});