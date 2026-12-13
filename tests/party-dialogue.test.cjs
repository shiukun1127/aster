const test=require('node:test');
const assert=require('node:assert/strict');
const {selectPartyRelationshipDialogue}=require('../js/party-dialogue.js');

const edge=(sourceId,targetId)=>({
  id:'relationship:'+sourceId+':'+targetId+':profile',
  sourceId,targetId,canonStatus:'CANON_SOURCE',direction:'authored-perspective'
});
const dialogue={lilia:{
  kael:'リリア「星図の続き見て！」 カイル「まずは足元を見ろ。」',
  nagi:'リリア「森の向こうにも続いてるかな？」 ナギ「行って確かめよう！」'
}};

test('selects an existing pair line when the party pair has an authored relationship edge',()=>{
  const result=selectPartyRelationshipDialogue([edge('lilia','kael')],['lilia','kael'],'lilia',dialogue);
  assert.equal(result.line,dialogue.lilia.kael);
  assert.equal(result.otherId,'kael');
  assert.equal(result.relationshipEdgeId,'relationship:lilia:kael:profile');
});

test('accepts an explicitly authored edge from the other perspective without making it reciprocal',()=>{
  const graph=[edge('kael','lilia')];
  const result=selectPartyRelationshipDialogue(graph,['lilia','kael'],'lilia',dialogue);
  assert.equal(result.line,dialogue.lilia.kael);
  assert.equal(graph.length,1);
  assert.equal(graph[0].sourceId,'kael');
});

test('falls back when no authored relationship exists for the selected pair',()=>{
  assert.equal(selectPartyRelationshipDialogue([],['lilia','kael'],'lilia',dialogue),null);
});

test('ignores party members outside the current party',()=>{
  assert.equal(selectPartyRelationshipDialogue([edge('lilia','kael')],['lilia','nagi'],'lilia',dialogue),null);
});

test('requires at least two valid party members and a present lead',()=>{
  assert.equal(selectPartyRelationshipDialogue([edge('lilia','kael')],['lilia'],'lilia',dialogue),null);
  assert.equal(selectPartyRelationshipDialogue([edge('lilia','kael')],['kael','nagi'],'lilia',dialogue),null);
});

test('rejects unverified edges and malformed inputs',()=>{
  assert.equal(selectPartyRelationshipDialogue([{...edge('lilia','kael'),canonStatus:'INFERRED'}],['lilia','kael'],'lilia',dialogue),null);
  assert.equal(selectPartyRelationshipDialogue(null,['lilia','kael'],'lilia',dialogue),null);
  assert.equal(selectPartyRelationshipDialogue([],null,'lilia',dialogue),null);
});

test('does not mutate party ids or graph state',()=>{
  const ids=['lilia','kael'],graph=[edge('lilia','kael')];
  const before=JSON.stringify({ids,graph});
  selectPartyRelationshipDialogue(graph,ids,'lilia',dialogue);
  assert.equal(JSON.stringify({ids,graph}),before);
});
