const test=require('node:test');
const assert=require('node:assert/strict');
const {getHomeAtmosphereContext}=require('../js/home-atmosphere.js');
test('classifies local-time atmosphere bands and boundaries',()=>{
  for(const [hour,band] of [[4,'night'],[5,'morning'],[9,'morning'],[10,'day'],[15,'day'],[16,'evening'],[19,'evening'],[20,'night'],[23,'night']])assert.equal(getHomeAtmosphereContext({hour}).timeBand,band);
});
test('classifies study progress and goal completion',()=>{
  assert.equal(getHomeAtmosphereContext({studiedMinutes:0,goalMinutes:180}).studyState,'not-started');
  assert.equal(getHomeAtmosphereContext({studiedMinutes:1,goalMinutes:180}).studyState,'in-progress');
  assert.equal(getHomeAtmosphereContext({studiedMinutes:179,goalMinutes:180}).studyState,'in-progress');
  assert.equal(getHomeAtmosphereContext({studiedMinutes:180,goalMinutes:180}).studyState,'goal-reached');
});
test('normalizes invalid numbers and positive goal limits',()=>{
  const result=getHomeAtmosphereContext({hour:NaN,studiedMinutes:-20,goalMinutes:0});
  assert.equal(result.timeBand,'day');assert.equal(result.studiedMinutes,0);assert.equal(result.goalMinutes,1);assert.equal(result.studyState,'not-started');
});
test('captures party size, order, unique members, and valid leader',()=>{
  const result=getHomeAtmosphereContext({partyIds:['lilia','kael','lilia','nagi','ren'],leadId:'kael'});
  assert.equal(result.partySize,3);assert.equal(result.partyKey,'lilia|kael|nagi');assert.equal(result.leadId,'kael');
});
test('falls back to first party member when leader is outside party',()=>{
  assert.equal(getHomeAtmosphereContext({partyIds:['lilia','kael'],leadId:'ren'}).leadId,'lilia');
});
test('handles malformed party data without mutating input',()=>{
  const partyIds=['lilia','kael','lilia'],before=JSON.stringify(partyIds);
  assert.equal(getHomeAtmosphereContext({partyIds,leadId:'lilia'}).partySize,2);
  assert.equal(JSON.stringify(partyIds),before);
  assert.equal(getHomeAtmosphereContext({partyIds:'lilia'}).partySize,0);
});
test('returns immutable context',()=>assert.equal(Object.isFrozen(getHomeAtmosphereContext({hour:12})),true));
