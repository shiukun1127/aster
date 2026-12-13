const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','js/companions.js'),'utf8');
const context={};vm.runInNewContext(source+';globalThis.companionDailyContext=companionDailyContext;',context);
const summarize=context.companionDailyContext;

test('companion context recognizes only today’s valid practice, review and mistake actions',()=>{
 const result=summarize({
  records:[
   {date:'2026-12-13',practice:{questionCount:12,firstTryCorrect:8}},
   {date:'2026-12-12',practice:{questionCount:50,firstTryCorrect:40}},
   {date:'2026-12-13',practice:{questionCount:10,firstTryCorrect:11}}
  ],
  reviews:[{history:[{date:'2026-12-13'},{date:'2026-12-12'}]}],
  mistakes:[
   {completed:true,completedAt:'2026-12-13T10:00:00'},
   {completed:true,completedAt:'2026-12-12T10:00:00'}
  ]
 },'2026-12-13');
 assert.deepEqual(JSON.parse(JSON.stringify(result)),{
  studyRecords:2,practiceQuestions:12,reviewActions:1,resolvedMistakes:1
 });
});

test('companion context stays empty on rest days and ignores malformed records',()=>{
 const result=summarize({
  records:[null,{date:'2026-12-12',subject:'英語',minutes:120}],
  reviews:[{history:[{date:'yesterday'}]}],
  mistakes:[{completed:true,completedAt:'not-a-date'}]
 },'2026-12-13');
 assert.deepEqual(JSON.parse(JSON.stringify(result)),{
  studyRecords:0,practiceQuestions:0,reviewActions:0,resolvedMistakes:0
 });
});


test('home companion dialogue reacts to learning context without naming the subject',()=>{
 const today='2026-12-13';
 const sandbox={
  db:{goal:180,records:[{date:today,subject:'英語',practice:{questionCount:12,firstTryCorrect:8}}]},
  iso:()=>today,
  mins:()=>0,
  partyMembers:()=>['lilia'],
  PARTY:[{id:'lilia',name:'リリア'}]
 };
 vm.runInNewContext(source+';globalThis.dialogueApi=homeDialogueLines;',sandbox);
 const lines=sandbox.dialogueApi({id:'lilia'});
 assert.ok(lines.some(line=>line.includes('演習')));
 assert.ok(lines.every(line=>!line.includes('英語')));
});
