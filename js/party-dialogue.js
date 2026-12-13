(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ASTERPartyDialogue=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  function hasAuthoredEdge(graph,a,b){
    return graph.some(edge=>edge&&
      ((edge.sourceId===a&&edge.targetId===b)||(edge.sourceId===b&&edge.targetId===a))&&
      edge.canonStatus==='CANON_SOURCE'&&edge.direction==='authored-perspective');
  }

  /**
   * Return every existing pair exchange supported by the current party and
   * the source-backed relationship graph. In a three-member party this lets
   * the home dialogue cycle through both lead/member exchanges. It does not
   * invent a direct relationship between the two non-lead members.
   */
  function selectPartyRelationshipDialogues(graph,partyIds,leadId,dialogueByPair){
    if(!Array.isArray(graph)||!Array.isArray(partyIds)||typeof leadId!=='string'||
      !dialogueByPair||typeof dialogueByPair!=='object')return [];
    const ids=[...new Set(partyIds.filter(id=>typeof id==='string'&&id))];
    if(ids.length<2||!ids.includes(leadId))return [];
    const pairs=dialogueByPair[leadId]||{};
    return ids.filter(id=>id!==leadId&&Object.prototype.hasOwnProperty.call(pairs,id))
      .filter(otherId=>typeof pairs[otherId]==='string'&&pairs[otherId].trim()&&hasAuthoredEdge(graph,leadId,otherId))
      .map(otherId=>{
        const edge=graph.find(item=>item&&
          ((item.sourceId===leadId&&item.targetId===otherId)||(item.sourceId===otherId&&item.targetId===leadId))&&
          item.canonStatus==='CANON_SOURCE'&&item.direction==='authored-perspective');
        return {line:pairs[otherId],otherId,relationshipEdgeId:edge.id};
      });
  }

  function selectPartyRelationshipDialogue(graph,partyIds,leadId,dialogueByPair){
    return selectPartyRelationshipDialogues(graph,partyIds,leadId,dialogueByPair)[0]||null;
  }

  return Object.freeze({selectPartyRelationshipDialogue,selectPartyRelationshipDialogues});
});
