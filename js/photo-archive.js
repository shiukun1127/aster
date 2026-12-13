let photoDB=null,photoItems=[],photoUrls=new Map(),photoOffset=0;
let photoDBPromise=null;
const MAX_PHOTO_IMPORT_BYTES=100*1024*1024;
function photoImportBudget(estimate){
 const quota=Number(estimate&&estimate.quota)||0;
 const usage=Number(estimate&&estimate.usage)||0;
 if(!quota)return MAX_PHOTO_IMPORT_BYTES;
 return Math.min(MAX_PHOTO_IMPORT_BYTES,Math.max(0,Math.floor(quota*0.85)-usage));
}
function createPhotoArchiveId(){
 if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();
 return 'photo-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
}
function createUniquePhotoExportName(name,usedNames){
 let safe=String(name||'photo').replace(/\\/g,'/').split('/').pop()||'photo';
 let dot=safe.lastIndexOf('.'),base=dot>0?safe.slice(0,dot):safe,ext=dot>0?safe.slice(dot):'';
 let candidate=safe,index=2;
 while(usedNames.has(candidate.toLocaleLowerCase())){
  candidate=base+' ('+index+')'+ext;
  index++;
 }
 usedNames.add(candidate.toLocaleLowerCase());
 return candidate;
}
function openPhotoDB(){
 if(photoDB)return Promise.resolve(photoDB);
 if(photoDBPromise)return photoDBPromise;
 if(!window.indexedDB)return Promise.reject(new Error('このブラウザは写真保存に対応していないよ'));
 photoDBPromise=new Promise((resolve,reject)=>{
  let req;
  try{req=indexedDB.open('aster-photo-archive',2)}catch(e){photoDBPromise=null;reject(e);return}
  req.onupgradeneeded=event=>{
   let d=req.result,tx=req.transaction;
   if(!d.objectStoreNames.contains('photos'))d.createObjectStore('photos',{keyPath:'name'});
   if(!d.objectStoreNames.contains('photosById')){
    let target=d.createObjectStore('photosById',{keyPath:'id'});
    if(event.oldVersion<2&&d.objectStoreNames.contains('photos')){
     let cursor=tx.objectStore('photos').openCursor();
     cursor.onsuccess=()=>{
      let item=cursor.result;
      if(!item)return;
      let record=item.value;
      if(record&&typeof record.name==='string'&&record.blob){
       target.put({...record,id:'legacy:'+record.name});
      }
      item.continue();
     };
    }
   }
  };
  req.onblocked=()=>{let status=document.getElementById('photoImportStatus');if(status)status.textContent='写真データベースを別の画面が使用中だよ。ほかのASTER画面を閉じてね。'};
  req.onerror=()=>{photoDBPromise=null;reject(req.error||new Error('写真データベースを開けなかったよ'))};
  req.onsuccess=()=>{photoDB=req.result;photoDB.onversionchange=()=>{photoDB.close();photoDB=null;photoDBPromise=null};photoDB.onclose=()=>{photoDB=null;photoDBPromise=null};photoDBPromise=null;resolve(photoDB)};
 });
 return photoDBPromise;
}
function photoTransaction(mode='readonly'){if(!photoDB)throw new Error('写真データベースが開いていないよ');return photoDB.transaction('photosById',mode).objectStore('photosById')}
function photoStoreRequest(method,mode='readonly',value){
 return new Promise((resolve,reject)=>{
  let tx,req,result,settled=false;
  const fail=e=>{if(settled)return;settled=true;reject(e instanceof Error?e:new Error('写真データベースの処理に失敗したよ'))};
  try{let store=photoTransaction(mode);req=value===undefined?store[method]():store[method](value);tx=store.transaction}catch(e){fail(e);return}
  req.onsuccess=()=>{result=req.result};
  req.onerror=()=>fail(req.error||new Error('写真データの要求に失敗したよ'));
  tx.oncomplete=()=>{if(!settled){settled=true;resolve(result)}};
  tx.onabort=()=>fail(tx.error||req.error||new Error('写真データの保存が中断されたよ'));
  tx.onerror=()=>{};
 });
}

// Full-backup ZIP contract. Paths are generated internally and never trusted from user filenames.
const ASTER_FULL_BACKUP_MAX_PHOTOS=500;
const ASTER_FULL_BACKUP_MAX_BYTES=100*1024*1024;
const ASTER_FULL_BACKUP_MAX_PHOTO_BYTES=18*1024*1024;
function validateAsterFullBackupManifest(manifest,zipFiles){
 if(!manifest||typeof manifest!=='object'||Array.isArray(manifest)||manifest.format!=='ASTER_FULL_BACKUP'||manifest.version!==1||!Array.isArray(manifest.photos)||manifest.photos.length>ASTER_FULL_BACKUP_MAX_PHOTOS)return {ok:false,error:'manifest'};
 const ids=new Set(),paths=new Set();let total=0;
 for(const item of manifest.photos){
  if(!item||typeof item!=='object'||typeof item.id!=='string'||!/^[A-Za-z0-9:_-]{1,120}$/.test(item.id)||ids.has(item.id)||typeof item.name!=='string'||!item.name.trim()||item.name.length>180||/[\x00-\x1f]/.test(item.name)||item.name.includes('/')||item.name.includes('\\')||typeof item.path!=='string'||!/^photos\/\d{6}\.bin$/.test(item.path)||paths.has(item.path)||!['image/jpeg','image/png','image/webp','image/gif'].includes(item.type)||!Number.isInteger(item.size)||item.size<1||item.size>ASTER_FULL_BACKUP_MAX_PHOTO_BYTES)return {ok:false,error:'photo-entry'};
  ids.add(item.id);paths.add(item.path);total+=item.size;
  if(total>ASTER_FULL_BACKUP_MAX_BYTES)return {ok:false,error:'total-size'};
 }
 if(manifest.photoCount!==manifest.photos.length)return {ok:false,error:'photo-count'};
 if(zipFiles){
  const actual=new Set(Object.keys(zipFiles).filter(name=>!zipFiles[name].dir));
  if(!actual.has('manifest.json')||!actual.has('backup.json'))return {ok:false,error:'required-file'};
  if(actual.size!==manifest.photos.length+2)return {ok:false,error:'unexpected-file'};
  for(const path of paths)if(!actual.has(path))return {ok:false,error:'missing-photo'};
 }
 return {ok:true,error:null,totalBytes:total};
}
async function createAsterFullBackupZip(envelope,photos){
 if(!window.JSZip)throw new Error('ZIP機能を読み込めていないよ');
 if(!envelope||envelope.format!=='ASTER_BACKUP'||envelope.version!==2)throw new Error('invalid backup envelope');
 const items=Array.isArray(photos)?photos:[];
 if(items.length>ASTER_FULL_BACKUP_MAX_PHOTOS)throw new Error('too many photos');
 const zip=new JSZip(),manifest={format:'ASTER_FULL_BACKUP',version:1,exportedAt:new Date().toISOString(),photoCount:items.length,photos:[]};
 let total=0;
 for(let i=0;i<items.length;i++){
  const item=items[i],blob=item&&item.blob;
  if(!item||typeof item.id!=='string'||!(blob instanceof Blob)||!['image/jpeg','image/png','image/webp','image/gif'].includes(item.type||blob.type||'image/jpeg')||!Number.isInteger(blob.size)||blob.size<1||blob.size>ASTER_FULL_BACKUP_MAX_PHOTO_BYTES)throw new Error('invalid photo');
  total+=blob.size;if(total>ASTER_FULL_BACKUP_MAX_BYTES)throw new Error('photo archive too large');
  const path='photos/'+String(i+1).padStart(6,'0')+'.bin',type=item.type||blob.type||'image/jpeg';
  const backupId='backup-photo-'+String(i+1).padStart(6,'0');
  const backupName=String(item.name||'photo').replace(/\\/g,'/').split('/').pop().replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,180)||'photo';
  manifest.photos.push({id:backupId,name:backupName,path,type,size:blob.size});
  const photoBytes=new Uint8Array(await blob.arrayBuffer());
  zip.file(path,photoBytes,{compression:'STORE'});
 }
 const checked=validateAsterFullBackupManifest(manifest);
 if(!checked.ok)throw new Error('invalid photo manifest');
 const backupText=JSON.stringify(envelope,null,2);
 if(backupText.length>10*1024*1024)throw new Error('backup data too large');
 zip.file('manifest.json',JSON.stringify(manifest));
 zip.file('backup.json',backupText);
 const archiveBytes=await zip.generateAsync({type:'uint8array'});
 return new Blob([archiveBytes],{type:'application/zip'});
}
async function readAsterFullBackupZip(file){
 if(!window.JSZip)throw new Error('ZIP機能を読み込めていないよ');
 if(!file||!Number.isFinite(file.size)||file.size>112*1024*1024)throw new Error('archive too large');
 const zip=await JSZip.loadAsync(file,{checkCRC32:false}),manifestEntry=zip.file('manifest.json'),backupEntry=zip.file('backup.json');
 if(!manifestEntry||!backupEntry)throw new Error('required file missing');
 const manifestSize=manifestEntry._data&&manifestEntry._data.uncompressedSize,backupSize=backupEntry._data&&backupEntry._data.uncompressedSize;
 if((Number.isFinite(manifestSize)&&manifestSize>1024*1024)||(Number.isFinite(backupSize)&&backupSize>10*1024*1024))throw new Error('backup component too large');
 const manifestText=await manifestEntry.async('string');
 if(manifestText.length>1024*1024)throw new Error('manifest too large');
 const manifest=JSON.parse(manifestText),checked=validateAsterFullBackupManifest(manifest,zip.files);
 if(!checked.ok)throw new Error('invalid manifest: '+checked.error);
 const backupText=await backupEntry.async('string');
 if(backupText.length>10*1024*1024)throw new Error('backup data too large');
 const backup=JSON.parse(backupText),photos=[];
 for(const item of manifest.photos){
  const entry=zip.file(item.path);
  if(!entry)throw new Error('photo missing');
  const declared=entry._data&&entry._data.uncompressedSize;
  if(Number.isFinite(declared)&&declared!==item.size)throw new Error('photo size mismatch');
  const bytes=await entry.async('uint8array');
  if(bytes.byteLength!==item.size||bytes.byteLength>ASTER_FULL_BACKUP_MAX_PHOTO_BYTES)throw new Error('photo size mismatch');
  const blob=new Blob([bytes],{type:item.type});
  photos.push({id:item.id,name:item.name,blob,type:item.type,addedAt:Date.now()});
 }
 return {backup,photos};
}
async function readPhotoArchiveSnapshot(){
 await openPhotoDB();
 const all=await photoStoreRequest('getAll');
 return Array.isArray(all)?all:[];
}
async function replacePhotoArchive(records){
 await openPhotoDB();
 if(!Array.isArray(records)||records.length>ASTER_FULL_BACKUP_MAX_PHOTOS)throw new Error('invalid photo replacement');
 const ids=new Set(),normalizedRecords=[];
 for(const record of records){
  const type=record&&(record.type||record.blob&&record.blob.type)||'image/jpeg';
  if(!record||typeof record.id!=='string'||!record.id||ids.has(record.id)||typeof record.name!=='string'||!(record.blob instanceof Blob)||!['image/jpeg','image/png','image/webp','image/gif'].includes(type)||record.blob.size<1||record.blob.size>ASTER_FULL_BACKUP_MAX_PHOTO_BYTES)throw new Error('invalid photo record');
  ids.add(record.id);normalizedRecords.push({...record,type});
 }
 return new Promise((resolve,reject)=>{
  let tx;
  try{
   tx=photoDB.transaction('photosById','readwrite');
   const store=tx.objectStore('photosById');store.clear();
   for(const record of normalizedRecords)store.put(record);
   const verify=store.getAllKeys();
   verify.onsuccess=()=>{
    const keys=verify.result||[];
    if(keys.length!==ids.size||keys.some(id=>!ids.has(id)))tx.abort();
   };
  }catch(error){reject(error);return}
  tx.oncomplete=()=>resolve(true);
  tx.onabort=()=>reject(tx.error||new Error('photo archive transaction aborted or verification failed'));
  tx.onerror=()=>{};
 });
}

function photoStatus(message){let el=document.getElementById('photoImportStatus');if(el)el.textContent=message}
async function loadPhotos(){try{await openPhotoDB();let all=await photoStoreRequest('getAll');photoItems=Array.isArray(all)?all:[];renderPhotos();photoStatus('写真アーカイブ：'+photoItems.length+'枚を読み込み済み（通常のJSONバックアップには含まれないけど、完全バックアップZIPには含められるよ）')}catch(e){console.warn('photo archive unavailable',e);photoStatus('写真アーカイブを開けなかったよ。ブラウザの保存領域を確認してね。')}}
function renderPhotos(){for(let u of photoUrls.values())URL.revokeObjectURL(u);photoUrls.clear();let wall=document.getElementById('photoWall'),count=document.getElementById('photoCount');if(!wall)return;if(count)count.textContent=photoItems.length+' PHOTOS';if(!photoItems.length){wall.innerHTML='<div class="photo-empty">写真を読み込むと、ここがASTERのアルバムになる ✦<br>設定から写真.zipを選んでね。</div>';return}let n=Math.min(3,photoItems.length),tiles=[];for(let i=0;i<n;i++){let item=photoItems[(photoOffset+i)%photoItems.length],url=URL.createObjectURL(item.blob);photoUrls.set(item.id||item.name,url);tiles.push('<div class="photo-tile"><img loading="lazy" src="'+url+'" alt="ASTER photo"></div>')}wall.innerHTML=tiles.join('')}
function shufflePhotos(){if(photoItems.length<2)return toast('写真を2枚以上読み込むと入れ替えられるよ');photoOffset=(photoOffset+3)%photoItems.length;renderPhotos();toast('アルバムを入れ替えたよ ✦')}
async function importPhotoZip(inputId='photoZip'){
 let input=document.getElementById(inputId),file=input&&input.files&&input.files[0],btn=document.getElementById('importPhotos');
 if(!file)return toast('先に写真.zipを選んでね');
 if(!window.JSZip){let msg='ZIP読み込み機能を読み込めていないよ。通信状態を確認して再読み込みしてね。';photoStatus(msg);return toast(msg)}
 if(btn){btn.disabled=true;btn.textContent='写真を読み込み中…'}photoStatus('ZIPを展開しているよ…（1回最大100MB、保存領域に余裕を残して取り込むよ）');
 try{
  await openPhotoDB();
  let zip=await JSZip.loadAsync(file,{checkCRC32:false}),entries=Object.values(zip.files).filter(f=>!f.dir&&!f.name.startsWith('__MACOSX/')&&!f.name.split('/').pop().startsWith('._')&&/\.(jpe?g|png|webp|gif)$/i.test(f.name));
  let estimate=null;
  try{if(typeof navigator!=='undefined'&&navigator.storage&&typeof navigator.storage.estimate==='function')estimate=await navigator.storage.estimate()}catch(e){}
  const importBudget=photoImportBudget(estimate);
  let added=0,failed=0,addedBytes=0,quotaSkipped=0;
  for(let i=0;i<entries.length;i++){
   if(importBudget===0){failed+=entries.length-i;quotaSkipped+=entries.length-i;break}
   let entry=entries[i];
   try{
    let blob=await entry.async('blob');
    if(blob.size>18*1024*1024){failed++;continue}
    if(addedBytes+blob.size>importBudget){failed++;quotaSkipped++;continue}
    let name=entry.name.split('/').pop(),record={id:createPhotoArchiveId(),name,blob,type:blob.type||'image/jpeg',addedAt:Date.now()};
    await photoStoreRequest('put','readwrite',record);added++;addedBytes+=blob.size;
   }catch(e){failed++;console.warn('photo import item failed',entry.name,e);if(e&&e.name==='QuotaExceededError'){quotaSkipped+=entries.length-i-1;break}}
   if((i+1)%5===0||i===entries.length-1)photoStatus('写真を保存中… '+(i+1)+' / '+entries.length+'（成功 '+added+'・失敗 '+failed+'）');
  }
  let all=await photoStoreRequest('getAll');photoItems=Array.isArray(all)?all:[];photoOffset=0;renderPhotos();
  let summary=entries.length?added+'枚を保存したよ'+(failed?'（'+failed+'枚は保存できなかったよ）':'')+(quotaSkipped?'（保存領域の安全枠に達したため一部をスキップ）':'')+'。合計 '+photoItems.length+'枚':'ZIP内に取り込める画像が見つからなかったよ';
  photoStatus('写真アーカイブ：'+summary+' 通常のJSONバックアップには含まれないけど、完全バックアップZIPには含められるよ。');toast(added+'枚の写真を保存したよ ✦');
 }catch(e){console.error(e);photoStatus('写真の読み込みに失敗したよ。保存領域やZIPファイルを確認してね。');toast('写真を保存できなかったよ')}
 finally{if(btn){btn.disabled=false;btn.textContent='ZIPから写真を取り込む ✦'}if(input)input.value=''}
}
async function exportPhotoZip(){
 let btn=document.getElementById('exportPhotos');if(!window.JSZip){photoStatus('ZIP機能を読み込めていないよ。通信状態を確認してね。');return toast('ZIP機能が使えないよ')}
 if(btn){btn.disabled=true;btn.textContent='書き出し中…'}
 try{
  await openPhotoDB();let all=await photoStoreRequest('getAll');if(!all.length){photoStatus('書き出せる写真がまだないよ。');return toast('写真がまだないよ')}
  let zip=new JSZip(),usedNames=new Set();for(let item of all){if(item&&item.blob instanceof Blob&&typeof item.name==='string')zip.file(createUniquePhotoExportName(item.name,usedNames),item.blob,{compression:'STORE'})}
  let blob=await zip.generateAsync({type:'blob'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='aster-photo-archive-'+iso(new Date())+'.zip';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  photoStatus('写真 '+all.length+'枚のZIP書き出しを開始したよ。ダウンロード先でファイルを確認してね。');toast('写真アーカイブの書き出しを開始したよ ✦');
 }catch(e){console.error(e);photoStatus('写真の書き出しに失敗したよ。保存領域や空き容量を確認してね。');toast('写真を書き出せなかったよ')}
 finally{if(btn){btn.disabled=false;btn.textContent='写真アーカイブを書き出す'} }
}
async function clearPhotos(){
 if(!confirm('ASTERに取り込んだ写真をすべて削除する？先に写真ZIPを書き出したか確認してね。'))return;
 let btn=document.getElementById('clearPhotos');
 if(btn){btn.disabled=true;btn.textContent='削除中…'}
 try{await openPhotoDB();await photoStoreRequest('clear','readwrite');photoItems=[];photoOffset=0;renderPhotos();photoStatus('写真アーカイブを削除したよ。');toast('写真を削除したよ')}
 catch(e){console.error(e);photoStatus('写真を削除できなかったよ。データは変更されていない可能性があるよ。');toast('削除できなかったよ')}
 finally{if(btn){btn.disabled=false;btn.textContent='写真アーカイブを削除'}}
}
