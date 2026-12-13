const test=require('node:test');
const assert=require('node:assert/strict');
const {selectPartyRelationshipDialogue,selectPartyRelationshipDialogues}=require('../js/party-dialogue.js');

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

test('three-member parties cycle through each supported lead/member exchange in party order',()=>{
  const result=selectPartyRelationshipDialogues([edge('lilia','kael'),edge('nagi','lilia')],['lilia','nagi','kael'],'lilia',dialogue);
  assert.deepEqual(result.map(item=>item.otherId),['nagi','kael']);
  assert.deepEqual(result.map(item=>item.line),[dialogue.lilia.nagi,dialogue.lilia.kael]);
});

test('a relationship between two non-lead members cannot unlock a lead dialogue by itself',()=>{
  const result=selectPartyRelationshipDialogues([edge('kael','nagi')],['lilia','nagi','kael'],'lilia',dialogue);
  assert.deepEqual(result,[]);
});
test('supported lead exchanges do not add or rewrite graph edges',()=>{
  const graph=[edge('lilia','kael'),edge('lilia','nagi')];
  const before=JSON.stringify(graph);
  const result=selectPartyRelationshipDialogues(graph,['lilia','nagi','kael'],'lilia',dialogue);
  assert.equal(result.length,2);
  assert.deepEqual(result.map(item=>item.relationshipEdgeId),[
    'relationship:lilia:nagi:profile','relationship:lilia:kael:profile'
  ]);
  assert.equal(JSON.stringify(graph),before);
});

test('accepts an explicitly authored edge from the other perspective without making it reciprocal',()=>{
  const graph=[edge('kael','lilia')];
  const result=selectPartyRelationshipDialogue(graph,['lilia','kael'],'lilia',dialogue);
  assert.equal(result.line,dialogue.lilia.kael);
  assert.equal(graph.length,1);
  assert.equal(graph[0].sourceId,'kael');
});

test('falls back when no authored relationship exists for the selected pair',()=>{
  assert.deepEqual(selectPartyRelationshipDialogues([],['lilia','kael'],'lilia',dialogue),[]);
});

test('ignores party members outside the current party',()=>{
  assert.deepEqual(selectPartyRelationshipDialogues([edge('lilia','kael')],['lilia','nagi'],'lilia',dialogue),[]);
});

test('requires at least two valid party members and a present lead',()=>{
  assert.deepEqual(selectPartyRelationshipDialogues([edge('lilia','kael')],['lilia'],'lilia',dialogue),[]);
  assert.deepEqual(selectPartyRelationshipDialogues([edge('lilia','kael')],['kael','nagi'],'lilia',dialogue),[]);
});

test('rejects unverified edges and malformed inputs',()=>{
  assert.deepEqual(selectPartyRelationshipDialogues([{...edge('lilia','kael'),canonStatus:'INFERRED'}],['lilia','kael'],'lilia',dialogue),[]);
  assert.deepEqual(selectPartyRelationshipDialogues(null,['lilia','kael'],'lilia',dialogue),[]);
  assert.deepEqual(selectPartyRelationshipDialogues([],null,'lilia',dialogue),[]);
});

test('does not mutate party ids or graph state',()=>{
  const ids=['lilia','kael','nagi'],graph=[edge('lilia','kael'),edge('lilia','nagi')];
  const before=JSON.stringify({ids,graph});
  selectPartyRelationshipDialogues(graph,ids,'lilia',dialogue);
  assert.equal(JSON.stringify({ids,graph}),before);
});
