const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function extract(name){const m=html.match(new RegExp('function '+name+'\\([^)]*\\)\\{[^\\n]*\\}'));assert.ok(m,name+' must exist');return m[0]}
function harness(name,saveResult=false){
 const db={storyRead:['chapter-old'],companionStoryRead:{episodeOld:true},companionEpisodeIndex:{lilia:0},homeDialogueIndex:2,favoriteCompanion:'lilia'};
 const calls={save:0,archive:0,story:0,modal:0,toast:[]};
 const elements={storyEyebrow:{textContent:''},storyTitle:{textContent:''},storyText:{textContent:''},storyModal:{classList:{add:()=>calls.modal++}},homeSpeaker:{textContent:''},homeDialogue:{textContent:''}};
 const context={db,STORY_CHAPTERS:[{id:'chapter-new',unlock:0,name:'Chapter',eyebrow:'E',text:'T'}],PARTY:[{id:'lilia',name:'Lilia',unlock:0}],COMPANION_EPISODES:{lilia:[{id:'episode-new',unlock:0,title:'Episode',eyebrow:'E2',text:'T2'}]},total:()=>100,save:()=>{calls.save++;return saveResult},renderStory:()=>calls.story++,renderStoryArchive:()=>calls.archive++,toast:m=>calls.toast.push(m),partyMembers:()=>['lilia'],homeDialogueLines:()=>['Hello'],document:{getElementById:id=>elements[id]}};
 const fn=vm.runInNewContext(extract(name)+'; '+name,context);return {context,db,calls,elements,fn};
}
test('openStory does not mark chapter read or open modal when save fails',()=>{const h=harness('openStory');h.fn('chapter-new');assert.deepEqual(Array.from(h.context.db.storyRead),['chapter-old']);assert.equal(h.calls.modal,0);assert.equal(h.calls.story,0)});
test('openArchiveEpisode uses separate persisted companion read map and does not open on save failure',()=>{const h=harness('openArchiveEpisode');h.fn('lilia',0);assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.companionStoryRead)),{episodeOld:true});assert.equal(h.calls.modal,0);assert.equal(h.calls.archive,0)});
test('openCompanionStory restores episode index and does not open modal when save fails',()=>{const h=harness('openCompanionStory');h.fn('lilia');assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.companionEpisodeIndex)),{lilia:0});assert.equal(h.calls.modal,0)});
test('homePartyTalk restores dialogue index and does not update UI when save fails',()=>{const h=harness('homePartyTalk');h.fn();assert.equal(h.context.db.homeDialogueIndex,2);assert.equal(h.elements.homeSpeaker.textContent,'');assert.equal(h.elements.homeDialogue.textContent,'')});
test('openStory saves chapter progress before opening story modal',()=>{const h=harness('openStory',true);h.fn('chapter-new');assert.deepEqual(Array.from(h.context.db.storyRead),['chapter-old','chapter-new']);assert.equal(h.calls.modal,1);assert.equal(h.calls.story,1)});