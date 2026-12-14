(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ASTERCompanionRelationships=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  /**
   * Build directional relationship references from profile-authored prose.
   * This deliberately does not infer relationship categories or reciprocal edges.
   *
   * @param {Record<string,{relationships?:string}>} profiles
   * @param {Array<{id:string,name:string}>} companions
   * @returns {Array<{id:string,sourceId:string,targetId:string,sourceField:string,sourceText:string,canonStatus:string,direction:string}>}
   */
  function buildCompanionRelationshipGraph(profiles,companions){
    if(!profiles||typeof profiles!=='object'||Array.isArray(profiles))return [];
    if(!Array.isArray(companions))return [];

    const known=companions
      .filter(ch=>ch&&typeof ch.id==='string'&&ch.id.trim()&&typeof ch.name==='string'&&ch.name.trim())
      .map(ch=>({id:ch.id.trim(),name:ch.name.trim()}));
    const knownIds=new Set(known.map(ch=>ch.id));
    const edges=[];
    const edgeIds=new Set();

    for(const source of known){
      const profile=profiles[source.id];
      const raw=profile&&typeof profile.relationships==='string'?profile.relationships.trim():'';
      if(!raw)continue;

      const sentences=raw.match(/[^。！？!?]+[。！？!?]?/g)||[];
      for(const rawSentence of sentences){
        const sentence=rawSentence.trim();
        if(!sentence)continue;
        const mentions=known
          .filter(target=>target.id!==source.id&&knownIds.has(target.id))
          .map(target=>({target,index:sentence.indexOf(target.name)}))
          .filter(item=>item.index>=0)
          .sort((a,b)=>a.index-b.index);

        for(const {target} of mentions){
          const id='relationship:'+source.id+':'+target.id+':profile';
          if(edgeIds.has(id))continue;
          edgeIds.add(id);
          edges.push({
            id,
            sourceId:source.id,
            targetId:target.id,
            sourceField:'COMPANION_PROFILES.'+source.id+'.relationships',
            sourceText:sentence,
            canonStatus:'CANON_SOURCE',
            direction:'authored-perspective'
          });
        }
      }
    }
    return edges;
  }

  function getCompanionRelationshipsFor(graph,companionId){
    if(!Array.isArray(graph)||typeof companionId!=='string')return [];
    return graph.filter(edge=>edge&&edge.sourceId===companionId);
  }

  return Object.freeze({buildCompanionRelationshipGraph,getCompanionRelationshipsFor});
});
