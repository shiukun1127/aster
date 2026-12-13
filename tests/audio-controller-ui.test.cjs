const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(new URL('../js/audio-controller.js',require('node:url').pathToFileURL(__filename)),'utf8');
const context={console,Map,Set,Array,Number,Math,JSON,globalThis:null};
context.globalThis=context;vm.runInNewContext(source,context);
const create=context.ASTERAudioControllerFactory;
const track={audioId:'home-theme',category:'bgm',assetPath:'assets/audio/home/theme.mp3',format:'mp3',contexts:['home'],defaultGain:.4,durationMs:120000,rights:{status:'cleared'},review:{status:'approved'}};
function setup(manifest){const saved=new Map(),players=[];const storage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)};const controller=create({storage,manifest:manifest||{tracks:[track]},audioFactory:src=>{const player={src,volume:1,currentTime:0,paused:true,play:async function(){this.paused=false},pause:function(){this.paused=true},addEventListener(){}};players.push(player);return player}});return {controller,players,saved}}
test('requires explicit unlock and only plays approved local audio',async()=>{const {controller,players}=setup();assert.equal(await controller.playContext('home'),false);controller.unlock();assert.equal(await controller.playContext('home'),true);assert.equal(players.length,1)});
test('rejects traversal and uncleared assets',()=>{assert.equal(context.ASTERAudioSafeTrack(track),true);assert.equal(context.ASTERAudioSafeTrack({...track,assetPath:'assets/audio/../x.mp3'}),false);assert.equal(context.ASTERAudioSafeTrack({...track,rights:{status:'unknown'}}),false);assert.equal(context.ASTERAudioSafeTrack({...track,format:'ogg'}),false)});
test('persists mute and category volume independently',async()=>{const {controller,players,saved}=setup();controller.unlock();await controller.playContext('home');controller.setVolume('bgm',.25);assert.equal(players[0].volume,.1);controller.setMuted(true);assert.equal(players[0].volume,0);assert.equal(JSON.parse(saved.get('aster-audio-settings-v1')).muted,true)});
test('missing tracks and blocked playback fail safely',async()=>{const {controller}=setup({tracks:[]});controller.unlock();assert.equal(await controller.playContext('home'),false);const broken=create({manifest:{tracks:[track]},audioFactory:()=>({play:async()=>{throw Error('blocked')},pause(){}})});broken.unlock();assert.equal(await broken.playContext('home'),false);assert.equal(broken.snapshot().activeCategories.length,0)});
test('stop and destroy release active media',async()=>{const {controller,players}=setup();controller.unlock();await controller.playContext('home');controller.stop('bgm');assert.equal(players[0].paused,true);await controller.playContext('home');controller.destroy();assert.equal(players[1].paused,true);assert.equal(controller.snapshot().unlocked,false)});

test('zero track gain remains silent instead of applying a fallback gain',async()=>{const {controller,players}=setup({tracks:[{...track,defaultGain:0}]});controller.unlock();assert.equal(await controller.playContext('home'),true);assert.equal(players[0].volume,0)});

function fakeAudioContextFactory(log){
  return function(){
    const ctx={state:'running',currentTime:0,destination:{},createGain(){return {gain:{value:0,setTargetAtTime(value){this.value=value}},connect(){}}},createOscillator(){return {type:'sine',frequency:{value:0},started:false,stopped:false,connect(){},start(){this.started=true;log.started++},stop(){this.stopped=true;log.stopped++}}},resume:async()=>{},close(){log.closed++}};
    return ctx;
  };
}
test('starts original home ambient only after explicit unlock',()=>{
  const log={started:0,stopped:0,closed:0};
  const controller=create({manifest:{tracks:[]},audioContextFactory:fakeAudioContextFactory(log)});
  assert.equal(log.started,0);
  controller.unlock();
  assert.equal(log.started,4);
  assert.ok(controller.snapshot().activeCategories.includes('bgm'));
  controller.destroy();
  assert.equal(log.stopped,4);
  assert.equal(log.closed,1);
});
test('home ambient respects mute and BGM volume',()=>{
  const log={started:0,stopped:0,closed:0};
  const controller=create({manifest:{tracks:[]},audioContextFactory:fakeAudioContextFactory(log)});
  controller.unlock();
  controller.setVolume('bgm',0);
  assert.equal(log.stopped,4);
  controller.setVolume('bgm',0.6);
  assert.equal(log.started,8);
  controller.setMuted(true);
  assert.equal(log.stopped,8);
  controller.destroy();
});
test('home ambient stops when leaving home context',()=>{
  const log={started:0,stopped:0,closed:0};
  const controller=create({manifest:{tracks:[]},audioContextFactory:fakeAudioContextFactory(log)});
  controller.unlock();
  controller.setContext('study');
  assert.equal(log.stopped,4);
  assert.equal(controller.snapshot().currentContext,'study');
  controller.destroy();
});

test('world atlas ambience starts after unlock and follows context, mute and volume',()=>{
  const log={started:0,stopped:0,closed:0};
  const controller=create({manifest:{tracks:[]},audioContextFactory:fakeAudioContextFactory(log)});
  assert.equal(log.started,0);
  controller.unlock();
  controller.setContext('atlas');
  assert.equal(log.started,7);
  assert.ok(controller.snapshot().activeCategories.includes('ambience'));
  controller.setVolume('ambience',0);
  assert.equal(log.stopped,7);
  controller.setVolume('ambience',0.5);
  assert.equal(log.started,10);
  controller.setMuted(true);
  assert.equal(log.stopped,10);
  controller.setMuted(false);
  assert.equal(log.started,13);
  controller.setContext('study');
  assert.equal(log.stopped,13);
  assert.ok(!controller.snapshot().activeCategories.includes('ambience'));
  controller.destroy();
  assert.equal(log.closed,4);
});
test('approved atlas ambience asset takes priority over procedural ambience',async()=>{
  const ambience={...track,audioId:'atlas-air',category:'ambience',contexts:['atlas']};
  const log={started:0,stopped:0,closed:0},players=[];
  const controller=create({manifest:{tracks:[ambience]},audioContextFactory:fakeAudioContextFactory(log),audioFactory:src=>{const player={src,volume:1,currentTime:0,paused:false,play:async()=>{},pause(){this.paused=true},addEventListener(){}};players.push(player);return player}});
  controller.setContext('atlas');
  controller.unlock();
  assert.equal(log.started,0);
  assert.equal(players.length,1);
  controller.setContext('study');
  assert.equal(players[0].paused,true);
  controller.destroy();
});

test('stopAll releases procedural home and atlas layers and updates active state',()=>{
  const log={started:0,stopped:0,closed:0};
  const controller=create({manifest:{tracks:[]},audioContextFactory:fakeAudioContextFactory(log)});
  controller.unlock();
  assert.equal(log.started,4);
  controller.stopAll();
  assert.equal(log.stopped,4);
  assert.equal(controller.snapshot().activeCategories.length,0);
  controller.destroy();
  assert.equal(log.closed,1);
});

test('region audio selects location override before approved region fallback',async()=>{
  const regionTrack={...track,audioId:'amber-coast-theme',contexts:['region'],regionIds:['amber-coast'],assetPath:'assets/audio/regions/amber-coast.mp3'};
  const locationTrack={...track,audioId:'amber-harbor-theme',contexts:['region'],regionIds:['amber-coast'],locationIds:['harbor'],assetPath:'assets/audio/locations/amber-harbor.mp3'};
  const {controller,players}=setup({tracks:[regionTrack,locationTrack]});
  controller.unlock();
  await controller.setLocation('amber-coast','harbor');
  assert.equal(players.at(-1).src,'./assets/audio/locations/amber-harbor.mp3');
  await controller.setLocation('amber-coast','old-town');
  assert.equal(players.at(-1).src,'./assets/audio/regions/amber-coast.mp3');
  assert.equal(controller.snapshot().currentRegionId,'amber-coast');
  assert.equal(controller.snapshot().currentLocationId,'old-town');
});
test('region selectors require stable slug IDs and valid region context',()=>{
  const regional={...track,contexts:['region'],regionIds:['amber-coast']};
  assert.equal(context.ASTERAudioSafeTrack(regional),true);
  assert.equal(context.ASTERAudioSafeTrack({...regional,regionIds:['Amber Coast']}),false);
  assert.equal(context.ASTERAudioSafeTrack({...regional,regionIds:undefined,locationIds:['harbor']}),false);
  assert.equal(context.ASTERAudioSafeTrack({...regional,contexts:['home']}),false);
  const {controller}=setup({tracks:[]});
  assert.equal(controller.setLocation('../outside','harbor'),false);
  assert.equal(controller.setLocation('amber-coast','Harbor'),false);
  assert.equal(controller.snapshot().currentContext,'home');
});

test('region-scoped audio never plays before a region is selected',async()=>{
  const regional={...track,audioId:'amber-coast-theme',contexts:['region'],regionIds:['amber-coast']};
  const {controller,players}=setup({tracks:[regional]});
  controller.unlock();
  await controller.setContext('region');
  assert.equal(await controller.playContext('region','bgm'),false);
  assert.equal(players.length,0);
});
test('audio manifest schema declares constrained region and location selectors',()=>{
  const schema=JSON.parse(fs.readFileSync(new URL('../schemas/audio-manifest.schema.json',require('node:url').pathToFileURL(__filename)),'utf8'));
  const properties=schema.$defs.track.properties;
  assert.equal(properties.regionIds.type,'array');
  assert.equal(properties.regionIds.uniqueItems,true);
  assert.equal(properties.locationIds.type,'array');
  assert.equal(properties.locationIds.uniqueItems,true);
  assert.ok(schema.$defs.track.allOf.some(rule=>rule.if&&rule.if.required&&rule.if.required.includes('locationIds')&&rule.then.required.includes('regionIds')));
});

test('regional ambience stops at zero volume and resumes when restored',async()=>{
  const regionalBgm={...track,audioId:'amber-coast-theme',contexts:['region'],regionIds:['amber-coast']};
  const regionalAir={...track,audioId:'amber-coast-air',category:'ambience',contexts:['region'],regionIds:['amber-coast'],assetPath:'assets/audio/regions/amber-coast-air.mp3'};
  const {controller,players}=setup({tracks:[regionalBgm,regionalAir]});
  controller.unlock();
  await controller.setLocation('amber-coast',null);
  const air=players.find(player=>player.src.endsWith('amber-coast-air.mp3'));
  assert.ok(air);
  controller.setVolume('ambience',0);
  assert.equal(air.paused,true);
  controller.setVolume('ambience',0.4);
  assert.equal(players.filter(player=>player.src.endsWith('amber-coast-air.mp3')).length,2);
});
