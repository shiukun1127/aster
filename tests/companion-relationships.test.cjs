const test=require('node:test');
const assert=require('node:assert/strict');
const {
  buildCompanionRelationshipGraph,
  getCompanionRelationshipsFor
}=require('../js/companion-relationships.js');

const companions=[
  {id:'lilia',name:'リリア'},
  {id:'kael',name:'カイル'},
  {id:'theo',name:'テオ'},
  {id:'mira',name:'ミラ'}
];

test('extracts only profile-authored directional edges with source text',()=>{
  const graph=buildCompanionRelationshipGraph({
    lilia:{relationships:'カイルには無茶を止められがち。テオとは研究仲間。'},
    kael:{relationships:'リリアの発見を信じている。'}
  },companions);
  assert.deepEqual(graph.map(edge=>[edge.sourceId,edge.targetId]),[
    ['lilia','kael'],['lilia','theo'],['kael','lilia']
  ]);
  assert.equal(graph[0].sourceField,'COMPANION_PROFILES.lilia.relationships');
  assert.equal(graph[0].sourceText,'カイルには無茶を止められがち。');
  assert.equal(graph[0].direction,'authored-perspective');
});

test('does not invent a reciprocal edge when only one profile mentions the other',()=>{
  const graph=buildCompanionRelationshipGraph({
    lilia:{relationships:'カイルには無茶を止められがち。'},
    kael:{relationships:''}
  },companions);
  assert.deepEqual(graph.map(edge=>[edge.sourceId,edge.targetId]),[['lilia','kael']]);
});

test('ignores missing relationship fields and unknown entities such as Lux',()=>{
  const graph=buildCompanionRelationshipGraph({
    mira:{title:'司書'},
    lilia:{relationships:'ルクスとは仲良し。'}
  },companions);
  assert.deepEqual(graph,[]);
});

test('does not create self edges and deduplicates repeated mentions',()=>{
  const graph=buildCompanionRelationshipGraph({
    lilia:{relationships:'リリアはカイルと話した。カイルとは研究もする。'}
  },companions);
  assert.equal(graph.length,1);
  assert.equal(graph[0].targetId,'kael');
});

test('preserves distinct source sentences for distinct targets',()=>{
  const graph=buildCompanionRelationshipGraph({
    lilia:{relationships:'カイルには無茶を止められがち。テオとは研究仲間。'}
  },companions);
  assert.equal(graph[0].sourceText,'カイルには無茶を止められがち。');
  assert.equal(graph[1].sourceText,'テオとは研究仲間。');
});

test('returns an empty graph for invalid inputs',()=>{
  assert.deepEqual(buildCompanionRelationshipGraph(null,companions),[]);
  assert.deepEqual(buildCompanionRelationshipGraph({},null),[]);
});

test('queries only relationships authored from the requested companion perspective',()=>{
  const graph=buildCompanionRelationshipGraph({
    lilia:{relationships:'カイルには無茶を止められがち。'},
    kael:{relationships:'リリアの発見を信じている。'}
  },companions);
  assert.deepEqual(getCompanionRelationshipsFor(graph,'lilia').map(edge=>edge.targetId),['kael']);
  assert.deepEqual(getCompanionRelationshipsFor(graph,'unknown'),[]);
});
