const CACHE='aster-shell-v102';
const CACHE_PREFIX='aster-shell-';
const IMAGE_CACHE='aster-images-v1';
const IMAGE_CACHE_PREFIX='aster-images-';
const MAX_RUNTIME_IMAGES=30;

// The application shell is required for a usable offline launch.
// Artwork is optional: one missing image must not cancel the entire SW install.
const REQUIRED_FILES=['./','./index.html','./manifest.json','./styles.css','./vendor/jszip/jszip.min.js','./js/photo-archive.js','./js/focus-timer.js','./js/study-tasks.js','./js/spaced-review.js','./js/curriculum.js','./js/learning-insights.js','./js/companions-data.js','./js/companions.js','./js/progression.js','./js/quests-calendar.js','./js/story.js','./js/backup-validation.js','./js/data-storage.js','./js/audio-controller.js','./data/audio/manifest.json','./js/app-boot.js','./icon.svg'];
const OPTIONAL_FILES=['./assets/home-scenes.webp','./assets/lilia.webp'];

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    // Fail installation if core application code cannot be cached.
    await cache.addAll(REQUIRED_FILES);
    // Cache optional artwork independently so a missing asset cannot block
    // the new worker or strand an otherwise complete offline application.
    await Promise.all(OPTIONAL_FILES.map(async file=>{
      try{await cache.addAll([file])}catch(error){/* Optional art may load online later. */}
    }));
  })());
});

// A waiting worker activates only after the user explicitly chooses to update.
self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='ASTER_SKIP_WAITING'){
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>
      key.startsWith(CACHE_PREFIX)&&key!==CACHE||
      key.startsWith(IMAGE_CACHE_PREFIX)&&key!==IMAGE_CACHE
    ).map(key=>caches.delete(key))
  )));
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  event.respondWith((async()=>{
    const url=new URL(event.request.url);
    const issueImage=event.request.destination==='image'&&(
      url.hostname==='github.com'&&url.pathname.startsWith('/user-attachments/assets/')||
      url.hostname==='private-user-images.githubusercontent.com'||
      url.hostname==='user-images.githubusercontent.com'
    );
    const cacheName=issueImage?IMAGE_CACHE:CACHE;
    try{
      const cache=await caches.open(cacheName);
      const cached=await cache.match(event.request);
      if(cached)return cached;
      try{
        const response=await fetch(event.request);
        const local=url.origin===self.location.origin;
        if((local||issueImage)&&(response.ok||response.type==='opaque')){
          try{
            await cache.put(event.request,response.clone());
            if(issueImage){
              const keys=await cache.keys();
              const excess=keys.length-MAX_RUNTIME_IMAGES;
              if(excess>0)await Promise.all(keys.slice(0,excess).map(key=>cache.delete(key)));
            }
          }catch(error){/* Cache failures must not discard successful network responses. */}
        }
        return response;
      }catch(error){
        if(event.request.mode==='navigate'){
          const fallback=await caches.open(CACHE).then(shell=>shell.match('./index.html'));
          if(fallback)return fallback;
        }
        return Response.error();
      }
    }catch(error){
      try{
        if(event.request.mode==='navigate'){
          const fallback=await caches.match('./index.html');
          if(fallback)return fallback;
        }
        return await fetch(event.request);
      }catch(fallbackError){return Response.error()}
    }
  })());
});
