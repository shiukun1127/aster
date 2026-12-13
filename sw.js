const CACHE='aster-shell-v96';
const FILES=['./','./index.html','./manifest.json','./styles.css','./js/photo-archive.js','./js/focus-timer.js','./js/study-tasks.js','./js/spaced-review.js','./js/curriculum.js','./js/learning-insights.js','./js/companions-data.js','./js/companions.js','./js/progression.js','./js/quests-calendar.js','./js/story.js','./js/backup-validation.js','./js/data-storage.js','./js/audio-controller.js','./data/audio/manifest.json','./js/app-boot.js','./icon.svg','./assets/home-scenes.webp','./assets/lilia.webp'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 e.respondWith(caches.match(e.request).then(cached=>{
  if(cached)return cached;
  return fetch(e.request).then(res=>{
   const url=new URL(e.request.url);
   const local=url.origin===self.location.origin;
   const issueImage=e.request.destination==='image'&&(
    url.hostname==='github.com'&&url.pathname.startsWith('/user-attachments/assets/')||
    url.hostname==='private-user-images.githubusercontent.com'||
    url.hostname==='user-images.githubusercontent.com'
   );
   if((local||issueImage)&&(res.ok||res.type==='opaque')){
    const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));
   }
   return res;
  }).catch(()=>{
   if(e.request.mode==='navigate')return caches.match('./index.html');
   return Response.error();
  });
 }));
});