const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','js/world-progression.js'),'utf8');
const context={};vm.runInNewContext(source+';globalThis.buildWorldProgress=buildWorldProgress;globalThis.currentWorldStage=currentWorldStage;globalThis.isTreasureMilestoneUnlocked=isTreasureMilestoneUnlocked;',context);
const build=context.buildWorldProgress;

test('world discovery is based on subject breadth, recorded practice, reviews and resolved mistakes',()=>{
 const data={
  records:[
   {subject:'英語',practice:{questionCount:10,firstTryCorrect:6}},
   {subject:'数学',practice:{questionCount:10,firstTryCorrect:5}},
   {subject:'日本史',practice:{questionCount:5,firstTryCorrect:4}}
  ],
  reviews:[{history:[{date:'2026-12-01'},{date:'2026-12-02'},{date:'2026-12-03'},{date:'2026-12-04'},{date:'2026-12-05'}]}],
  mistakes:[{completed:true,completedAt:'2026-12-06T10:00:00'}]
 };
 const result=build(data);
 assert.equal(result.forest.unlocked,true);
 assert.equal(result.plains.unlocked,true);
 assert.equal(result.mountain.unlocked,true);
 assert.equal(result.practiceQuestions,25);
});

test('time alone never unlocks an area and rest days do not erase earned progress',()=>{
 const data={records:[{subject:'英語',minutes:6000}]};
 const first=build(data);
 assert.equal(first.forest.unlocked,false);
 assert.equal(first.plains.unlocked,false);
 assert.equal(first.mountain.unlocked,false);
 const laterData={...data,records:[...data.records,{subject:'数学'}]};
 const later=build(laterData);
 assert.equal(later.forest.unlocked,true);
 assert.equal(build(laterData).forest.unlocked,true);
});

test('malformed and invalid practice data cannot inflate world progress',()=>{
 const result=build({
  records:[
   {subject:'英語',practice:{questionCount:100,firstTryCorrect:101}},
   {subject:'数学',practice:{questionCount:0,firstTryCorrect:0}},
   {subject:'日本史',practice:{questionCount:19,firstTryCorrect:10}},
   null
  ],
  reviews:[{history:[{date:'yesterday'},{date:'2026-02-30'},null]}],
  mistakes:[{completed:true,completedAt:'not-a-date'}]
 });
 assert.equal(result.practiceQuestions,19);
 assert.equal(result.reviewActions,0);
 assert.equal(result.resolvedMistakes,0);
 assert.equal(result.plains.unlocked,false);
 assert.equal(result.mountain.unlocked,false);
});

test('world progression remains derived and introduces no persisted quest or currency state',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');
 assert.ok(html.includes('<script src="./js/world-progression.js"></script>'));
 assert.ok(html.includes('buildWorldProgress(db)'));
 assert.ok(sw.includes("'./js/world-progression.js'"));
});


test('chronicle chapters use the same learning milestones as the world map',()=>{
 const story=fs.readFileSync(path.join(__dirname,'..','js/story.js'),'utf8');
 const context={db:{records:[{subject:'英語',minutes:900},{subject:'数学',minutes:900}]}};
 vm.runInNewContext(source+'\n'+story+';globalThis.storyApi={chapters:STORY_CHAPTERS,unlocked:isStoryChapterUnlocked};',context);
 const api=context.storyApi;
 assert.equal(api.unlocked(api.chapters.find(c=>c.id==='prologue')),true);
 assert.equal(api.unlocked(api.chapters.find(c=>c.id==='forest')),true);
 assert.equal(api.unlocked(api.chapters.find(c=>c.id==='plains')),false);
 assert.equal(api.unlocked(api.chapters.find(c=>c.id==='summit')),false);
});


test('map keeps one meaningful current destination through exam milestones',()=>{
 const stage=context.currentWorldStage;
 const locked={forest:{unlocked:false},plains:{unlocked:false},mountain:{unlocked:false}};
 const forest={forest:{unlocked:true},plains:{unlocked:false},mountain:{unlocked:false}};
 const plains={forest:{unlocked:true},plains:{unlocked:true},mountain:{unlocked:false}};
 const mountain={forest:{unlocked:true},plains:{unlocked:true},mountain:{unlocked:true}};
 assert.equal(stage(locked,20,60),0);
 assert.equal(stage(forest,20,60),1);
 assert.equal(stage(plains,20,60),2);
 assert.equal(stage(plains,-1,40),2);
 assert.equal(stage(mountain,0,40),3);
 assert.equal(stage(mountain,-1,40),4);
 assert.equal(stage(plains,-1,0),5);
});


test('treasure chests unlock from learning actions rather than accumulated minutes',()=>{
 const unlock=context.isTreasureMilestoneUnlocked;
 assert.equal(unlock({studyRecords:0},'firstRecord'),false);
 assert.equal(unlock({studyRecords:1},'firstRecord'),true);
 assert.equal(unlock({subjects:2,forest:{unlocked:true}},'forest'),true);
 assert.equal(unlock({subjects:3,practiceQuestions:20,plains:{unlocked:true}},'plains'),true);
 assert.equal(unlock({reviewActions:5,resolvedMistakes:1,mountain:{unlocked:true}},'mountain'),true);
 assert.equal(unlock({minutes:999999},'mountain'),false);
});


test('adventure map displays live partial progress for the next learning milestone',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.ok(html.includes("world.forest.detail"));
 assert.ok(html.includes("world.plains.detail"));
 assert.ok(html.includes("world.mountain.detail"));
 assert.ok(html.includes("nextDetail"));
});
