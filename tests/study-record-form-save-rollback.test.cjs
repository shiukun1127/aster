const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');

function submitHandler(formId,successMarker){
  const marker="document.getElementById('"+formId+"').addEventListener('submit',e=>{";
  const start=html.indexOf(marker);
  const success=html.indexOf(successMarker,start);
  const end=html.indexOf("});",success);
  assert.ok(start>=0&&success>=0&&end>=0,formId+' submit handler must exist');
  return html.slice(start,end+3);
}

test('study record form restores the full snapshot before any reset, render, or success notice',()=>{
  const source=submitHandler('recordForm',"toast(id?'記録を更新したよ':'記録完了！ +'+expOf(r)+' 経験値')");
  assert.match(source,/previousState=JSON\.stringify\(db\)/);
  assert.match(source,/if\(!save\(\)\)\{db=JSON\.parse\(previousState\);return\}/);
  assert.ok(source.indexOf('if(!save())')<source.indexOf('resetRecord()'));
  assert.ok(source.indexOf('if(!save())')<source.indexOf('render()'));
  assert.ok(source.indexOf('if(!save())')<source.indexOf('showLevelUp('));
  assert.ok(source.indexOf('if(!save())')<source.indexOf('sendNotice('));
});

test('daily report form restores the full snapshot before render and success toast',()=>{
  const source=submitHandler('reportForm',"toast('日報を保存したよ')");
  assert.match(source,/previous=JSON\.stringify\(db\)/);
  assert.match(source,/if\(!save\(\)\)\{db=JSON\.parse\(previous\);return\}/);
  assert.ok(source.indexOf('if(!save())')<source.indexOf('render()'));
  assert.ok(source.indexOf('if(!save())')<source.indexOf("toast('日報を保存したよ')"));
});

test('mock result form restores the full snapshot before resetting or rendering',()=>{
  const source=submitHandler('bossForm',"toast('ボス戦の結果を登録したよ')");
  assert.match(source,/previous=JSON\.stringify\(db\)/);
  assert.match(source,/if\(!save\(\)\)\{db=JSON\.parse\(previous\);return\}/);
  assert.ok(source.indexOf('if(!save())')<source.indexOf('e.target.reset()'));
  assert.ok(source.indexOf('if(!save())')<source.indexOf('render()'));
  assert.ok(source.indexOf('if(!save())')<source.indexOf("toast('ボス戦の結果を登録したよ')"));
});
