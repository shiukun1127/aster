(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ASTERHomeAtmosphere=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function finiteNumber(value,fallback){
    const number=Number(value);
    return Number.isFinite(number)?number:fallback;
  }
  function getHomeAtmosphereContext(input){
    if(!input||typeof input!=='object')input={};
    const hour=Math.max(0,Math.min(23,Math.floor(finiteNumber(input.hour,12))));
    const studiedMinutes=Math.max(0,finiteNumber(input.studiedMinutes,0));
    const goalMinutes=Math.max(1,finiteNumber(input.goalMinutes,180));
    const partyIds=Array.isArray(input.partyIds)
      ? [...new Set(input.partyIds.filter(id=>typeof id==='string'&&id.trim()).map(id=>id.trim()))].slice(0,3)
      : [];
    const leadId=typeof input.leadId==='string'&&partyIds.includes(input.leadId)
      ? input.leadId : (partyIds[0]||'');
    const timeBand=hour>=5&&hour<10?'morning':hour>=10&&hour<16?'day':hour>=16&&hour<20?'evening':'night';
    const studyState=studiedMinutes>=goalMinutes?'goal-reached':studiedMinutes>0?'in-progress':'not-started';
    return Object.freeze({timeBand,studyState,studiedMinutes,goalMinutes,partySize:partyIds.length,partyKey:partyIds.join('|'),leadId});
  }
  return Object.freeze({getHomeAtmosphereContext});
});
