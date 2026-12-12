// Shared persistence-boundary helpers. Keep these side-effect free so the app can
// validate and migrate stored data without changing the live state prematurely.
function normalizeStoryProgress(data){
  let next={...data};
  if(!Array.isArray(next.storyRead)){
    let legacy=next.storyRead&&typeof next.storyRead==='object'&&!Array.isArray(next.storyRead)?next.storyRead:{};
    let current=next.companionStoryRead&&typeof next.companionStoryRead==='object'&&!Array.isArray(next.companionStoryRead)?next.companionStoryRead:{};
    next.companionStoryRead={...legacy,...current};
    next.storyRead=[];
  }
  if(!next.companionStoryRead||typeof next.companionStoryRead!=='object'||Array.isArray(next.companionStoryRead))next.companionStoryRead={};
  return next;
}

function persistAsterData(storage,key,data){
  try{
    storage.setItem(key,JSON.stringify(data));
    return true;
  }catch(error){
    return false;
  }
}

function readAsterData(storage,key,fallback){
  let raw;
  try{
    raw=storage.getItem(key);
  }catch(error){
    return {data:fallback(),raw:null,error:'read'};
  }
  if(raw===null)return {data:fallback(),raw:null,error:null};
  try{
    const parsed=JSON.parse(raw);
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('invalid stored root');
    return {data:parsed,raw,error:null};
  }catch(error){
    return {data:fallback(),raw,error:'parse'};
  }
}

function preserveAsterRecoveryData(storage,key,raw){
  if(typeof raw!=='string')return false;
  try{
    storage.setItem(key+'-recovery-'+Date.now(),raw);
    return true;
  }catch(error){
    return false;
  }
}
