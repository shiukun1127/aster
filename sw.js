const CACHE='aster-shell-v85';
const CACHE_PREFIX='aster-shell-';
const FILES=['./','./index.html','./manifest.json','./icon.svg','./assets/home-scenes.webp','./assets/lilia.webp','./assets/profile-scenes/archive-ambient.svg','./assets/characters/kael/profile.png','./assets/profile-scenes/kael.webp','./assets/characters/nagi/profile.png','./assets/profile-scenes/nagi.webp','./assets/characters/lilia/profile.png','./assets/profile-scenes/lilia.webp','./assets/characters/theo/profile.png','./assets/profile-scenes/theo.webp','./assets/characters/ren/profile.png','./assets/profile-scenes/ren.webp','./assets/characters/mira/profile.png','./assets/profile-scenes/mira.webp','./assets/characters/haru/profile.png','./assets/profile-scenes/haru.webp','./assets/characters/yuna/profile.png','./assets/profile-scenes/yuna.webp','./vendor/jszip-3.10.1.min.js'];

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
