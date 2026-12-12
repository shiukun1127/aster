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
