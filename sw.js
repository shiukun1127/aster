const CACHE='aster-shell-v97';
const CACHE_PREFIX='aster-shell-';
const FILES=['./','./index.html','./manifest.json','./styles.css','./js/photo-archive.js','./js/focus-timer.js','./js/study-tasks.js','./js/spaced-review.js','./js/curriculum.js','./js/learning-insights.js','./js/companions-data.js','./js/companions.js','./js/progression.js','./js/quests-calendar.js','./js/story.js','./js/backup-validation.js','./js/data-storage.js','./js/app-boot.js','./icon.svg','./assets/home-scenes.webp','./assets/lilia.webp'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CACHE).map(key=>caches.delete(key))
  )));
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    const cached=await cache.match(event.request);
    if(cached)return cached;
    try{
      const response=await fetch(event.request);
      const url=new URL(event.request.url);
      const local=url.origin===self.location.origin;
      const issueImage=event.request.destination==='image'&&(
        url.hostname==='github.com'&&url.pathname.startsWith('/user-attachments/assets/')||
        url.hostname==='private-user-images.githubusercontent.com'||
        url.hostname==='user-images.githubusercontent.com'
      );
      if((local||issueImage)&&(response.ok||response.type==='opaque')){
        try{await cache.put(event.request,response.clone())}
        catch(error){/* Cache failures must not discard successful network responses. */}
      }
      return response;
    }catch(error){
      if(event.request.mode==='navigate'){
        const fallback=await cache.match('./index.html');
        if(fallback)return fallback;
      }
      return Response.error();
    }
  }).catch(async()=>{
    try{
      if(event.request.mode==='navigate'){
        const fallback=await caches.match('./index.html');
        if(fallback)return fallback;
      }
      return await fetch(event.request);
    }catch(error){return Response.error()}
  }));
});
