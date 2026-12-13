(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ASTERPartyDialogue=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  /**
   * Select an already-authored pair line only when the current party contains
   * both companions and the source-backed graph contains an authored edge
   * between them. The graph is read-only; no relationship is inferred.
   *
   * @param {Array<object>} graph
   * @param {string[]} partyIds
   * @param {string} leadId
   * @param {Record<string,Record<string,string>>} dialogueByPair
   * @returns {{line:string,otherId:string,relationshipEdgeId:string}|null}
   */
  function selectPartyRelationshipDialogue(graph,partyIds,leadId,dialogueByPair){
    if(!Array.isArray(graph)||!Array.isArray(partyIds)||typeof leadId!=='string'||
      !dialogueByPair||typeof dialogueByPair!=='object')return null;
    const ids=[...new Set(partyIds.filter(id=>typeof id==='string'&&id))];
    if(ids.length<2||!ids.includes(leadId))return null;
    const candidates=Object.keys(dialogueByPair[leadId]||{});
    for(const otherId of candidates){
      if(!ids.includes(otherId)||otherId===leadId)continue;
      const line=dialogueByPair[leadId][otherId];
      if(typeof line!=='string'||!line.trim())continue;
      const edge=graph.find(item=>item&&
        ((item.sourceId===leadId&&item.targetId===otherId)||
         (item.sourceId===otherId&&item.targetId===leadId))&&
        item.canonStatus==='CANON_SOURCE'&&item.direction==='authored-perspective');
      if(edge)return {line,otherId,relationshipEdgeId:edge.id};
    }
    return null;
  }

  return Object.freeze({selectPartyRelationshipDialogue});
});
