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
