(function(root){
  'use strict';
  const STORAGE_KEY='aster-audio-settings-v1';
  const CATEGORIES=['bgm','ambience','ui-se','voice','motif'];
  const CONTEXTS=['home','study','atlas','region','story','bond','reward','event','ui'];

  function normalize(value){
    const volumes={};
    CATEGORIES.forEach(category=>{
      const raw=Number(value&&value.volumes&&value.volumes[category]);
      volumes[category]=Number.isFinite(raw)?Math.min(1,Math.max(0,raw)):0.7;
    });
    return {muted:!!(value&&value.muted),volumes};
  }
  function safeTrack(track){
    return !!track&&typeof track==='object'&&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(track.audioId||'')&&
      CATEGORIES.includes(track.category)&&Array.isArray(track.contexts)&&track.contexts.length>0&&
      track.contexts.every(context=>CONTEXTS.includes(context))&&
      (!track.regionIds||(Array.isArray(track.regionIds)&&track.regionIds.length>0&&new Set(track.regionIds).size===track.regionIds.length&&track.regionIds.every(id=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))))&&
      (!track.locationIds||(Array.isArray(track.locationIds)&&track.locationIds.length>0&&Array.isArray(track.regionIds)&&track.regionIds.length>0&&new Set(track.locationIds).size===track.locationIds.length&&track.locationIds.every(id=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))))&&
      (!(track.regionIds||track.locationIds)||track.contexts.includes('region'))&&
      /^assets\/audio\/(?:[a-z0-9_-]+\/)*[a-z0-9][a-z0-9_-]*\.(mp3|ogg|wav|m4a|webm)$/.test(track.assetPath||'')&&
      ['mp3','ogg','wav','m4a','webm'].includes(track.format)&&track.assetPath.endsWith('.'+track.format)&&
      Number.isInteger(track.durationMs)&&track.durationMs>0&&track.durationMs<=3600000&&
      typeof track.defaultGain==='number'&&Number.isFinite(track.defaultGain)&&track.defaultGain>=0&&track.defaultGain<=0.5&&
      (!track.loop||(Number.isInteger(track.loop.startMs)&&Number.isInteger(track.loop.endMs)&&track.loop.startMs>=0&&track.loop.endMs>track.loop.startMs&&track.loop.endMs<=track.durationMs))&&
      track.rights&&track.rights.status==='cleared'&&track.review&&track.review.status==='approved';
  }
  function createController(options){
    options=options||{};
    const storage=options.storage||null;
    const audioFactory=options.audioFactory||function(src){return new Audio(src)};
    const onChange=options.onChange||function(){};
    let manifest=options.manifest||{schemaVersion:1,tracks:[]};
    let saved={};
    try{saved=JSON.parse(storage&&storage.getItem(STORAGE_KEY)||'{}')||{}}catch(error){saved={}}
    const settings=normalize(saved),players=new Map();
    const audioContextFactory=options.audioContextFactory||(function(){const C=root.AudioContext||root.webkitAudioContext;return C?new C():null});
    let homeSynth=null,atlasAmbience=null;
    let unlocked=false,destroyed=false,currentContext='home',currentRegionId=null,currentLocationId=null;
    function persist(){try{if(storage)storage.setItem(STORAGE_KEY,JSON.stringify(settings))}catch(error){}}
    function emit(){onChange(snapshot())}
    function snapshot(){const active=Array.from(players.keys());if(homeSynth&&active.indexOf('bgm')<0)active.push('bgm');if(atlasAmbience&&active.indexOf('ambience')<0)active.push('ambience');return {muted:settings.muted,volumes:Object.assign({},settings.volumes),unlocked,activeCategories:active,currentContext,currentRegionId,currentLocationId}}
    function findTrack(context,category){
      const candidates=(manifest.tracks||[]).filter(item=>item.category===category&&item.contexts&&item.contexts.includes(context)&&safeTrack(item));
      if(context!=='region')return candidates[0]||null;
      if(!currentRegionId)return candidates.find(item=>!item.regionIds&&!item.locationIds)||null;
      const locationMatch=currentLocationId&&candidates.find(item=>Array.isArray(item.regionIds)&&item.regionIds.includes(currentRegionId)&&Array.isArray(item.locationIds)&&item.locationIds.includes(currentLocationId));
      if(locationMatch)return locationMatch;
      const regionMatch=candidates.find(item=>Array.isArray(item.regionIds)&&item.regionIds.includes(currentRegionId)&&!item.locationIds);
      if(regionMatch)return regionMatch;
      return candidates.find(item=>!item.regionIds&&!item.locationIds)||null;
    }
    function stopHomeSynth(){if(!homeSynth)return;try{homeSynth.stop()}catch(error){}homeSynth=null;}
    function stopAtlasAmbience(){if(!atlasAmbience)return;try{atlasAmbience.stop()}catch(error){}atlasAmbience=null;}
    function startAtlasAmbience(){
      if(atlasAmbience||!unlocked||settings.muted||currentContext!=='atlas'||settings.volumes.ambience<=0)return false;
      const hasAsset=!!findTrack('atlas','ambience');
      if(hasAsset)return false;
      let ctx;try{ctx=audioContextFactory()}catch(error){return false}if(!ctx)return false;
      try{
        const master=ctx.createGain();master.gain.value=settings.volumes.ambience*0.055;master.connect(ctx.destination);
        const voices=[392,587.33,783.99].map((frequency,index)=>{
          const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=index===1?'triangle':'sine';osc.frequency.value=frequency;gain.gain.value=index===0?0.16:0.07;osc.connect(gain);gain.connect(master);osc.start();return osc;
        });
        if(ctx.state==='suspended'&&typeof ctx.resume==='function')ctx.resume().catch(function(){});
        atlasAmbience={setGain(value){master.gain.setTargetAtTime(value*0.055,ctx.currentTime,0.8)},stop(){voices.forEach(osc=>{try{osc.stop()}catch(error){}});try{ctx.close()}catch(error){}}};
        return true;
      }catch(error){try{ctx.close()}catch(ignore){}return false}
    }
    function startHomeSynth(){
      if(homeSynth||!unlocked||settings.muted||currentContext!=='home'||settings.volumes.bgm<=0)return false;
      let ctx;try{ctx=audioContextFactory()}catch(error){return false}if(!ctx)return false;
      try{
        const master=ctx.createGain();master.gain.value=settings.volumes.bgm*0.12;master.connect(ctx.destination);
        const voices=[130.81,164.81,196.00,246.94].map((frequency,index)=>{
          const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=index===0?'sine':'triangle';osc.frequency.value=frequency;gain.gain.value=index===0?0.22:0.105;osc.connect(gain);gain.connect(master);osc.start();return osc;
        });
        if(ctx.state==='suspended'&&typeof ctx.resume==='function')ctx.resume().catch(function(){});
        homeSynth={setGain(value){master.gain.setTargetAtTime(value*0.12,ctx.currentTime,0.8)},stop(){voices.forEach(osc=>{try{osc.stop()}catch(error){}});try{ctx.close()}catch(error){}}};
        return true;
      }catch(error){try{ctx.close()}catch(ignore){}return false}
    }
    function stop(category){
      const hadSynth=category==='bgm'?!!homeSynth:category==='ambience'?!!atlasAmbience:false;
      if(category==='bgm')stopHomeSynth();if(category==='ambience')stopAtlasAmbience();
      const player=players.get(category);
      if(!player){if(hadSynth)emit();return;}
      try{player.pause();player.currentTime=0}catch(error){}
      players.delete(category);emit();
    }
    function stopAll(){
      Array.from(players.keys()).forEach(stop);
      const hadSynth=!!homeSynth||!!atlasAmbience;
      stopHomeSynth();stopAtlasAmbience();
      if(hadSynth)emit();
    }
    function setMuted(value){
      settings.muted=!!value;
      players.forEach((player,category)=>{player.volume=settings.muted?0:settings.volumes[category]*player._asterGain});
      if(settings.muted){stopHomeSynth();stopAtlasAmbience();}
      else if(unlocked&&currentContext==='home'&&!findTrack('home','bgm'))startHomeSynth();
      else if(unlocked&&currentContext==='atlas'){if(findTrack('atlas','ambience'))playContext('atlas','ambience');else startAtlasAmbience();}
      else if(unlocked&&currentContext==='region'&&findTrack('region','ambience'))playContext('region','ambience');
      persist();emit();if(!settings.muted&&unlocked&&currentContext!=='ui')playContext(currentContext,'bgm');return settings.muted;
    }
    function setVolume(category,value){
      if(!CATEGORIES.includes(category))return false;
      const amount=Number(value);if(!Number.isFinite(amount))return false;
      settings.volumes[category]=Math.min(1,Math.max(0,amount));
      const player=players.get(category);if(player)player.volume=settings.muted?0:settings.volumes[category]*player._asterGain;
      if(category==='ambience'){
        if(settings.volumes.ambience<=0)stop('ambience');
        else if(atlasAmbience)atlasAmbience.setGain(settings.muted?0:settings.volumes.ambience);
        else if(unlocked&&!settings.muted&&currentContext==='atlas'){if(findTrack('atlas','ambience'))playContext('atlas','ambience');else startAtlasAmbience();}
        else if(unlocked&&!settings.muted&&currentContext==='region'&&findTrack('region','ambience'))playContext('region','ambience');
      }
      if(category==='bgm'){
        if(settings.volumes.bgm<=0)stop('bgm');
        else if(homeSynth)homeSynth.setGain(settings.muted?0:settings.volumes.bgm);
        else if(unlocked&&!settings.muted&&currentContext==='home'&&!findTrack('home','bgm'))startHomeSynth();
        else if(unlocked&&!settings.muted&&currentContext==='region'&&findTrack('region','bgm'))playContext('region','bgm');
      }
      persist();emit();return true;
    }
    function unlock(){if(destroyed)return false;unlocked=true;if(currentContext==='home'&&!settings.muted&&!(manifest.tracks||[]).some(item=>item.category==='bgm'&&item.contexts&&item.contexts.includes('home')&&safeTrack(item)))startHomeSynth();if(currentContext==='atlas'&&!settings.muted){if(findTrack('atlas','ambience'))playContext('atlas','ambience');else startAtlasAmbience();}if(currentContext==='region'&&!settings.muted&&findTrack('region','ambience'))playContext('region','ambience');emit();return true}
    function setManifest(value){if(!value||!Array.isArray(value.tracks))return false;manifest=value;emit();return true}
    async function playContext(context,category){
      category=category||'bgm';
      if(destroyed||!unlocked||settings.muted||!CONTEXTS.includes(context)||!CATEGORIES.includes(category))return false;
      currentContext=context;
      const track=findTrack(context,category);
      if(!track){if(category==='bgm'&&context==='home')return startHomeSynth();return false;}
      if(category==='bgm')stopHomeSynth();
      stop(category);
      let player;
      try{
        player=audioFactory('./'+track.assetPath.replace(/^\.\//,''));
        const rawGain=Number(track.defaultGain);const gain=Number.isFinite(rawGain)?Math.min(0.5,Math.max(0,rawGain)):0.35;
        player._asterGain=gain;player.preload='none';
        const hasSegment=track.loop&&Number.isFinite(track.loop.startMs)&&Number.isFinite(track.loop.endMs)&&track.loop.startMs>=0&&track.loop.endMs>track.loop.startMs&&track.loop.endMs<=track.durationMs;
        player.loop=!hasSegment&&(category==='bgm'||category==='ambience');
        player.volume=settings.volumes[category]*gain;
        if(hasSegment){
          const start=track.loop.startMs/1000,end=track.loop.endMs/1000;
          player.addEventListener('timeupdate',function(){
            if(player.currentTime>=end){try{player.currentTime=start}catch(error){}}
          });
          player.addEventListener('loadedmetadata',function(){if(player.currentTime<start)player.currentTime=start},{once:true});
        }
        players.set(category,player);
        await player.play();emit();return true;
      }catch(error){
        if(players.get(category)===player)players.delete(category);
        try{if(player)player.pause()}catch(ignore){}
        emit();return false;
      }
    }
    function setLocation(regionId,locationId){
      if(typeof regionId!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(regionId))return false;
      if(locationId!==null&&locationId!==undefined&&(typeof locationId!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(locationId)))return false;
      currentRegionId=regionId;currentLocationId=locationId||null;
      return setContext('region');
    }
    function setContext(context){
      if(!CONTEXTS.includes(context))return false;
      const contextChanged=currentContext!==context;
      currentContext=context;
      if(context!=='region'){currentRegionId=null;currentLocationId=null;}
      if(contextChanged||context==='region'){stop('bgm');stop('ambience');}
      if(context!=='home')stopHomeSynth();
      if(context==='ui'){stop('bgm');stop('ambience');emit();return false;}
      if(unlocked&&!settings.muted){
        if(context==='home'&&!findTrack('home','bgm')){const started=startHomeSynth();emit();return started;}
        if(context==='atlas'){
          if(findTrack('atlas','ambience'))playContext(context,'ambience');else startAtlasAmbience();
        }
        if(context==='region'&&findTrack('region','ambience'))playContext(context,'ambience');
        return playContext(context,'bgm');
      }
      emit();return false;
    }
    function destroy(){stopAll();stopHomeSynth();stopAtlasAmbience();destroyed=true;unlocked=false;emit()}
    emit();
    return {unlock,playContext,setContext,setLocation,setMuted,setVolume,setManifest,stop,stopAll,destroy,snapshot};
  }
  root.ASTERAudioControllerFactory=createController;
  root.ASTERAudioSafeTrack=safeTrack;

  function initUI(){
    if(!root.document)return;
    let manifest={schemaVersion:1,tracks:[]};
    const storage=(function(){try{return root.localStorage}catch(error){return null}})();
    const controls={
      muted:root.document.getElementById('audioMuted'),
      bgm:root.document.getElementById('audioVolumeBgm'),
      ambience:root.document.getElementById('audioVolumeAmbience'),
      ui:root.document.getElementById('audioVolumeUi'),
      status:root.document.getElementById('audioStatus'),
      enable:root.document.getElementById('audioEnable')
    };
    if(!controls.muted||!controls.bgm||!controls.ambience||!controls.ui)return;
    function update(state){
      controls.muted.checked=state.muted;
      controls.bgm.value=String(Math.round(state.volumes.bgm*100));
      controls.ambience.value=String(Math.round(state.volumes.ambience*100));
      controls.ui.value=String(Math.round(state.volumes['ui-se']*100));
      if(controls.status)controls.status.textContent=state.activeCategories.length?'音声を再生中':'音源は準備中。音量設定は保存されるよ。';
    }
    const controller=createController({storage,manifest,onChange:update});
    root.ASTER_AUDIO=controller;
    controls.muted.addEventListener('change',()=>controller.setMuted(controls.muted.checked));
    controls.bgm.addEventListener('input',()=>controller.setVolume('bgm',Number(controls.bgm.value)/100));
    controls.ambience.addEventListener('input',()=>controller.setVolume('ambience',Number(controls.ambience.value)/100));
    controls.ui.addEventListener('input',()=>controller.setVolume('ui-se',Number(controls.ui.value)/100));
    if(controls.enable)controls.enable.addEventListener('click',()=>{
      controller.unlock();
      controller.setContext(controller.snapshot().currentContext);
      if(controls.status)controls.status.textContent='音声の再生を許可したよ。対応環境ではホームの環境音が流れるよ。';
    });
    root.fetch('./data/audio/manifest.json').then(response=>response.ok?response.json():null).then(data=>{
      if(data&&Array.isArray(data.tracks))controller.setManifest(data)
    }).catch(()=>{});
    bindNavigation(controller,controls);
  }
  function bindNavigation(controller,controls){
    if(root.__asterAudioNavigationBound)return;
    if(typeof root.go!=='function')return;
    const original=root.go;
    root.go=function(id){
      const result=original.apply(this,arguments);
      const contexts={home:'home',record:'study',party:'bond',map:'atlas',quest:'event',calendar:'event',story:'story',settings:'ui',shop:'reward'};
      const context=contexts[id];
      if(context)controller.setContext(context);
      return result;
    };
    root.__asterAudioNavigationBound=true;
  }
  if(root.document){
    if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',initUI,{once:true});
    else initUI();
  }
})(typeof window!=='undefined'?window:globalThis);
