const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','js/progression.js'),'utf8');
function harness({inventory=[],bonusGems=5,saveResult=true}={}){
 const notices=[];
 const message={textContent:''};
 const context={
  db:{inventory:inventory.slice(),bonusGems},
  starGems:()=>10,
  save:()=>saveResult,
  toast:value=>notices.push(value),
  render(){},
  document:{getElementById(id){return id==='gachaMessage'?message:null}},
  coins:()=>0
 };
 vm.runInNewContext(source+';globalThis.economyApi={items:SHOP_ITEMS,next:nextStarGemReward,draw:drawGacha};',context);
 return {api:context.economyApi,db:context.db,notices,message};
}

test('star-gem exchange grants the next unowned cosmetic in a fixed order',()=>{
 const h=harness();
 assert.equal(h.api.next().id,'star_pin');
 h.api.draw();
 assert.deepEqual(Array.from(h.db.inventory),['star_pin']);
 assert.equal(h.db.bonusGems,0);
 assert.match(h.notices[0],/確定交換/);
 assert.equal(h.api.next().id,'owl_cape');
});

test('star-gem exchange never awards duplicates or spends currency after collection completion',()=>{
 const h=harness({inventory:['star_pin','owl_cape','title_cartographer','moon_crown'],bonusGems:9});
 assert.equal(h.api.next(),null);
 h.api.draw();
 assert.equal(h.db.bonusGems,9);
 assert.equal(h.db.inventory.length,4);
 assert.match(h.notices[0],/完成済み/);
});

test('failed persistence rolls back both currency and inventory',()=>{
 const h=harness({inventory:[],bonusGems:5,saveResult:false});
 h.api.draw();
 assert.equal(h.db.bonusGems,5);
 assert.deepEqual(Array.from(h.db.inventory),[]);
 assert.equal(h.notices.length,0);
});


test('shop previews the next guaranteed item and disables exchange when unavailable',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.ok(html.includes('id="starGemExchange"'));
 assert.ok(html.includes('次の未所持アイテムを交換。ランダム・重複なし。'));
 assert.ok(source.includes("exchangeButton.disabled=starGems()<5||!nextReward"));
});
