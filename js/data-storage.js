// Shared persistence-boundary helpers. Keep these side-effect free so the app can
// validate and migrate stored data without changing the live state prematurely.
function isSafeRecordId(id){return typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id)}
function hasSafeAsterRecordIds(data){
  if(!data||typeof data!=='object'||Array.isArray(data))return false;
  for(const key of ['records','bosses','studyTasks','mistakes','reviews','curricula']){
    const items=data[key];
    if(items===undefined&&key!=='records'&&key!=='bosses')continue;
    if(!Array.isArray(items))return false;
    for(const item of items){
      if(!item||typeof item!=='object'||Array.isArray(item)||!isSafeRecordId(item.id))return false;
      if(key==='curricula'){
        if(!Array.isArray(item.units))return false;
        for(const unit of item.units)if(!unit||typeof unit!=='object'||Array.isArray(unit)||!isSafeRecordId(unit.id))return false;
      }
    }
  }
  return true;
}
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

// Read a small auxiliary value without allowing blocked storage to break app startup.
// A missing key returns the caller's fallback; storage errors remain distinguishable.
function readAsterAuxiliary(storage, key, fallback = null) {
  if (!storage || typeof storage.getItem !== 'function' || typeof key !== 'string' || !key) {
    return { ok: false, value: fallback, error: 'invalid-input' };
  }
  try {
    const value = storage.getItem(key);
    return { ok: true, value: value === null ? fallback : value, error: null };
  } catch (error) {
    return { ok: false, value: fallback, error: 'read' };
  }
}

function persistAsterData(storage,key,data){
  try{
    storage.setItem(key,JSON.stringify(data));
    return true;
  }catch(error){
    return false;
  }
}

// A small repository boundary keeps application code independent of the storage API.
// It deliberately preserves the existing JSON format and delegates validation/migration
// to the existing helpers; this is an adapter, not a schema or storage rewrite.
const ASTER_SCHEMA_VERSION=1;

// Migrations are pure transformations. Version 0 is the existing unversioned format.
const ASTER_MIGRATIONS=Object.freeze({
  0(data){return {...data,_asterSchemaVersion:1}}
});

function migrateAsterData(data){
  if(!data||typeof data!=='object'||Array.isArray(data)){
    return {ok:false,error:'invalid-root',data:null};
  }
  const declared=data._asterSchemaVersion;
  const version=declared===undefined?0:declared;
  if(!Number.isInteger(version)||version<0){
    return {ok:false,error:'invalid-schema-version',data:null};
  }
  if(version>ASTER_SCHEMA_VERSION){
    return {ok:false,error:'future-schema-version',data:null,fromVersion:version,toVersion:ASTER_SCHEMA_VERSION};
  }
  let next;
  try{next=JSON.parse(JSON.stringify(data));}
  catch(error){return {ok:false,error:'clone-failed',data:null};}
  let current=version;
  try{
    while(current<ASTER_SCHEMA_VERSION){
      const migration=ASTER_MIGRATIONS[current];
      if(typeof migration!=='function')return {ok:false,error:'missing-migration',data:null,fromVersion:version,toVersion:ASTER_SCHEMA_VERSION};
      next=migration(next);
      current++;
      if(!next||typeof next!=='object'||Array.isArray(next)||next._asterSchemaVersion!==current){
        return {ok:false,error:'invalid-migration-result',data:null,fromVersion:version,toVersion:ASTER_SCHEMA_VERSION};
      }
    }
  }catch(error){return {ok:false,error:'migration-failed',data:null,fromVersion:version,toVersion:ASTER_SCHEMA_VERSION};}
  return {ok:true,data:next,fromVersion:version,toVersion:current,migrated:version!==current};
}

// Three-way merge preview: combine independent object-field edits, but never
// silently resolve concurrent edits to the same field or array.
// Three-way merge preview. Stable-ID collections can merge independent additions;
// unknown or malformed arrays remain atomic conflicts.
function createAsterThreeWayMerge(base,local,remote){
  const missing=Symbol('missing');
  const equal=(a,b)=>{
    if(a===missing||b===missing)return a===b;
    if(Object.is(a,b))return true;
    if(Array.isArray(a)||Array.isArray(b)){
      return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((value,index)=>equal(value,b[index]));
    }
    if(isPlainObject(a)||isPlainObject(b)){
      if(!isPlainObject(a)||!isPlainObject(b))return false;
      const aKeys=Object.keys(a).sort(),bKeys=Object.keys(b).sort();
      return aKeys.length===bKeys.length&&aKeys.every((key,index)=>key===bKeys[index]&&equal(a[key],b[key]));
    }
    return false;
  };
  const isPlainObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const collectionKey=(path)=>{
    const topLevel=path.match(/^\$\.(records|studyTasks|reports|bosses|mistakes|reviews|curricula)$/);
    if(topLevel)return topLevel[1]==='reports'?'date':'id';
    // Curriculum units are independently addressable and can be edited on
    // separate tabs/devices without treating the entire units array as a conflict.
    if(/^\$\.curricula\.\d+\.units$/.test(path))return 'id';
    return null;
  };
  const keyedArray=(value,key)=>{
    if(!Array.isArray(value))return null;
    const map=new Map();
    for(const item of value){
      if(!isPlainObject(item)||typeof item[key]!=='string'||!item[key].trim()||map.has(item[key]))return null;
      map.set(item[key],item);
    }
    return map;
  };
  const preservesBaseOrder=(baseMap,sideMap)=>{
    const baseOrder=[...baseMap.keys()].filter(id=>sideMap.has(id));
    const sideOrder=[...sideMap.keys()].filter(id=>baseMap.has(id));
    return baseOrder.every((id,index)=>id===sideOrder[index]);
  };
  const conflicts=[];
  const merge=(before,ours,theirs,path)=>{
    if(equal(ours,before))return theirs;
    if(equal(theirs,before))return ours;
    if(equal(ours,theirs))return ours;
    const key=collectionKey(path);
    if(key){
      const b=keyedArray(before,key),l=keyedArray(ours,key),r=keyedArray(theirs,key);
      if(b&&l&&r&&preservesBaseOrder(b,l)&&preservesBaseOrder(b,r)){
        const ids=[...new Set([...b.keys(),...l.keys(),...r.keys()])];
        const result=[];
        for(const id of ids){
          const oldItem=b.has(id)?b.get(id):missing;
          const localItem=l.has(id)?l.get(id):missing;
          const remoteItem=r.has(id)?r.get(id):missing;
          const localDeleted=oldItem!==missing&&localItem===missing&&remoteItem!==missing&&!equal(oldItem,remoteItem);
          const remoteDeleted=oldItem!==missing&&remoteItem===missing&&localItem!==missing&&!equal(oldItem,localItem);
          if(localDeleted||remoteDeleted){
            conflicts.push({path:path+'.'+result.length,base:oldItem,local:localItem===missing?undefined:localItem,remote:remoteItem===missing?undefined:remoteItem});
            if(remoteItem!==missing)result.push(remoteItem);
            continue;
          }
          const value=merge(oldItem,localItem,remoteItem,path+'.'+result.length);
          if(value!==missing)result.push(value);
        }
        return result;
      }
    }
    if(isPlainObject(before===missing?{}:before)&&isPlainObject(ours===missing?{}:ours)&&isPlainObject(theirs===missing?{}:theirs)){
      const result={};
      const keys=new Set([...Object.keys(before===missing?{}:before),...Object.keys(ours===missing?{}:ours),...Object.keys(theirs===missing?{}:theirs)]);
      for(const key of keys){
        const b=before!==missing&&Object.prototype.hasOwnProperty.call(before,key)?before[key]:missing;
        const l=ours!==missing&&Object.prototype.hasOwnProperty.call(ours,key)?ours[key]:missing;
        const r=theirs!==missing&&Object.prototype.hasOwnProperty.call(theirs,key)?theirs[key]:missing;
        const value=merge(b,l,r,path?path+'.'+key:key);
        if(value!==missing)result[key]=value;
      }
      return result;
    }
    conflicts.push({path,base:before===missing?undefined:before,local:ours===missing?undefined:ours,remote:theirs===missing?undefined:theirs});
    return theirs;
  };
  const value=merge(base,local,remote,'$');
  return {ok:conflicts.length===0,merged:value,conflicts};
}

function createAsterRepository(storage,key){
  let lastRaw=null;
  let hasBaseline=false;
  let lastError=null;
  return Object.freeze({
    read(fallback){
      const result=readAsterData(storage,key,fallback);
      if(result.error){lastError=result.error;hasBaseline=false;return result;}
      lastRaw=result.raw;
      hasBaseline=true;
      lastError=null;
      if(result.raw===null)return result;
      const migration=migrateAsterData(result.data);
      if(!migration.ok){lastError=migration.error;return {...result,error:migration.error,migration};}
      return {...result,data:migration.data,migration};
    },
    refresh(fallback){return this.read(fallback);},
    write(data){
      if(!hasBaseline){lastError='baseline-unavailable';return false;}
      const migration=migrateAsterData(data);
      if(!migration.ok){lastError=migration.error;return false;}
      let currentRaw;
      try{currentRaw=storage.getItem(key);}
      catch(error){lastError='read';return false;}
      if(currentRaw!==lastRaw){lastError='conflict';return false;}
      let serialized;
      try{serialized=JSON.stringify(migration.data);}
      catch(error){lastError='serialize';return false;}
      if(typeof serialized!=='string'){lastError='serialize';return false;}
      const restorePreviousRaw=()=>{
        try{
          if(storage.getItem(key)===currentRaw)return true;
          if(currentRaw===null){
            if(typeof storage.removeItem!=='function')return false;
            storage.removeItem(key);
          }else storage.setItem(key,currentRaw);
          return storage.getItem(key)===currentRaw;
        }catch(error){return false;}
      };
      try{
        storage.setItem(key,serialized);
      }catch(error){
        lastError=restorePreviousRaw()?'write':'rollback-failed';
        return false;
      }
      let verified=false;
      try{verified=storage.getItem(key)===serialized;}catch(error){verified=false;}
      if(!verified){
        lastError=restorePreviousRaw()?'write-unverified':'rollback-failed';
        return false;
      }
      lastRaw=serialized;
      lastError=null;
      return true;
    },
    getLastError(){return lastError;},
    readRaw(){
      try{return {raw:storage.getItem(key),error:null}}
      catch(error){return {raw:null,error:'read'}}
    },
    getConflictPreview(localData){
      if(!hasBaseline)return {ok:false,error:'baseline-unavailable',merge:null};
      let currentRaw;
      try{currentRaw=storage.getItem(key)}catch(error){return {ok:false,error:'read',merge:null}}
      let baseData,remoteData;
      try{baseData=lastRaw===null?{}:JSON.parse(lastRaw);remoteData=currentRaw===null?{}:JSON.parse(currentRaw)}
      catch(error){return {ok:false,error:'parse',merge:null}}
      return {ok:true,merge:createAsterThreeWayMerge(baseData,localData,remoteData)};
    },
    key
  });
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
  if(typeof raw!=='string'||!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function')return false;
  const baseKey=key+'-recovery-'+Date.now();
  try{
    let snapshotKey=baseKey,suffix=0;
    while(storage.getItem(snapshotKey)!==null){
      suffix++;
      snapshotKey=baseKey+'-'+suffix;
    }
    storage.setItem(snapshotKey,raw);
    return storage.getItem(snapshotKey)===raw;
  }catch(error){
    return false;
  }
}


function listAsterRecoverySnapshots(storage,key){
  const prefix=key+'-recovery-';
  const snapshots=[];
  try{
    for(let i=0;i<storage.length;i++){
      const candidate=storage.key(i);
      if(typeof candidate!=='string'||!candidate.startsWith(prefix))continue;
      const raw=storage.getItem(candidate);
      if(typeof raw==='string')snapshots.push({key:candidate,raw});
    }
    snapshots.sort((a,b)=>b.key.localeCompare(a.key));
    return {snapshots,error:null};
  }catch(error){
    return {snapshots:[],error:'read'};
  }
}


function validateAsterDataIntegrity(data){
  const issues=[];
  let checked=0;
  const add=(code,path,message)=>issues.push({code,path,message});
  if(!data||typeof data!=='object'||Array.isArray(data))return {healthy:false,checked:0,issues:[{code:'root.invalid',path:'$',message:'保存データの最上位がオブジェクトではありません。'}]};
  const collections=['records','reports','studyTasks','bosses','inventory','partyMembers'];
  for(const key of collections){
    if(!Array.isArray(data[key])){add('collection.invalid',key,'一覧データが配列ではありません。');continue;}
    checked+=data[key].length;
    data[key].forEach((item,index)=>{
      const path=key+'['+index+']';
      if(key==='inventory'||key==='partyMembers'){
        if(typeof item!=='string'||!item.trim())add('item.invalid',path,'識別子が空、または文字列ではありません。');
        return;
      }
      if(!item||typeof item!=='object'||Array.isArray(item)){add('item.invalid',path,'項目が正しいオブジェクトではありません。');return;}
      if(key==='records'){
        if(typeof item.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(item.date)||!Number.isFinite(new Date(item.date+'T12:00:00').getTime())||new Date(item.date+'T12:00:00').toISOString().slice(0,10)!==item.date)add('record.date',path+'.date','日付が正しい YYYY-MM-DD 形式ではありません。');
        if(!Number.isFinite(Number(item.minutes))||Number(item.minutes)<=0)add('record.minutes',path+'.minutes','勉強時間が正の数値ではありません。');
        if(typeof item.subject!=='string'||!item.subject.trim())add('record.subject',path+'.subject','科目が入力されていません。');
      }
      if(key==='studyTasks'){
        if(item.date!==undefined&&(typeof item.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(item.date)))add('task.date',path+'.date','予定日が YYYY-MM-DD 形式ではありません。');
        if(item.minutes!==undefined&&(!Number.isFinite(Number(item.minutes))||Number(item.minutes)<0))add('task.minutes',path+'.minutes','予定時間が数値として正しくありません。');
      }
    });
  }
  for(const key of ['claimed','equipped','companionStoryRead']){
    if(data[key]===undefined)continue;
    if(!data[key]||typeof data[key]!=='object'||Array.isArray(data[key]))add('object.invalid',key,'オブジェクト形式ではありません。');
  }
  if(data.goal!==undefined&&(!Number.isFinite(Number(data.goal))||Number(data.goal)<15||Number(data.goal)>1440))add('goal.invalid','goal','1日の目標時間が設定範囲外です。');
  // Keep live-data diagnostics aligned with the full backup schema. The validator
  // is loaded later in index.html, but this function is called after app boot.
  // Standalone tests and early boot contexts retain the local structural checks.
  if(typeof validateBackup==='function'){
    try{
      validateBackup(data);
    }catch(error){
      const detail=error&&typeof error.message==='string'?error.message:'unknown validation error';
      add('schema.invalid','root','Backup validation failed: '+detail);
    }
  }
  return {healthy:issues.length===0,checked,issues};
}


// Build a read-only repair proposal. No values are guessed and no source data is changed.
function createAsterRepairPlan(data,validation){
  const result=validation||validateAsterDataIntegrity(data);
  const readPath=(path)=>{
    const tokens=path.replace(/\[(\d+)\]/g,'.$1').split('.').map(token=>/^\d+$/.test(token)?Number(token):token);
    let value=data;
    for(const token of tokens){if(value===null||value===undefined)return undefined;value=value[token];}
    return value;
  };
  const describe=(value)=>{
    if(value===undefined)return '未設定';
    if(typeof value==='string')return value.length>100?value.slice(0,100)+'…':value;
    try{const text=JSON.stringify(value);return text.length>100?text.slice(0,100)+'…':text}catch(error){return String(value)}
  };
  const proposals=(result.issues||[]).map((issue,index)=>({
    id:'repair-review-'+index,
    code:issue.code,
    path:issue.path,
    message:issue.message,
    currentValue:describe(readPath(issue.path)),
    mode:'manual-review',
    proposedAction:'元データの意味を確認してから修正方法を決める。自動変更は行わない。',
    requiresUserInput:true
  }));
  return {
    createdAt:new Date().toISOString(),
    issueCount:proposals.length,
    automaticCount:0,
    manualCount:proposals.length,
    proposals
  };
}


// Apply a reviewed candidate with a backup-first, validate-before-and-after transaction.
// The caller must obtain explicit user approval before invoking this function.
function applyAsterRepairCandidate(storage,key,expectedRaw,candidate,validate){
  if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function')return {ok:false,stage:'storage',error:'storage-unavailable'};
  if(typeof expectedRaw!=='string'||typeof validate!=='function')return {ok:false,stage:'input',error:'invalid-arguments'};
  let currentRaw;
  try{currentRaw=storage.getItem(key)}catch(error){return {ok:false,stage:'read',error:'read-failed'}}
  if(currentRaw!==expectedRaw)return {ok:false,stage:'conflict',error:'source-changed'};
  let candidateRaw,savedCandidate;
  try{
    if(!validate(candidate))return {ok:false,stage:'validate-before',error:'candidate-invalid'};
    candidateRaw=JSON.stringify(candidate);
    if(typeof candidateRaw!=='string')return {ok:false,stage:'serialize',error:'candidate-not-serializable'};
    savedCandidate=JSON.parse(candidateRaw);
    if(!validate(savedCandidate))return {ok:false,stage:'validate-serialized',error:'serialized-candidate-invalid'};
  }catch(error){return {ok:false,stage:'validate-before',error:'candidate-invalid'}}
  const createdAt=new Date().toISOString();
  const baseKey=key+'-pre-repair-'+Date.now();
  let backupKey=baseKey;
  try{
    let suffix=0;
    while(storage.getItem(backupKey)!==null){suffix++;backupKey=baseKey+'-'+suffix}
    storage.setItem(backupKey,currentRaw);
    if(storage.getItem(backupKey)!==currentRaw)return {ok:false,stage:'backup-verify',error:'backup-verification-failed',backupKey};
  }catch(error){return {ok:false,stage:'backup',error:'backup-failed'}}
  try{
    if(storage.getItem(key)!==currentRaw)return {ok:false,stage:'conflict-after-backup',error:'source-changed',backupKey};
  }catch(error){return {ok:false,stage:'read-after-backup',error:'read-failed',backupKey}}
  try{
    storage.setItem(key,candidateRaw);
    const savedRaw=storage.getItem(key);
    if(savedRaw!==candidateRaw)throw new Error('write verification failed');
    const verifiedData=JSON.parse(savedRaw);
    if(!validate(verifiedData))throw new Error('post-write validation failed');
    return {ok:true,stage:'complete',backupKey,createdAt};
  }catch(error){
    let rolledBack=false;
    try{
      storage.setItem(key,currentRaw);
      rolledBack=storage.getItem(key)===currentRaw;
    }catch(rollbackError){rolledBack=false}
    return {ok:false,stage:'write-or-verify',error:'repair-failed',backupKey,rolledBack,createdAt};
  }
}


// Create an exact, read-only diff for a reviewed repair candidate.
// Values are references to the supplied snapshots; callers must treat them as immutable.
function createAsterRepairDiff(before,after){
  const changes=[];
  const isContainer=value=>value!==null&&typeof value==='object';
  const visit=(left,right,path)=>{
    if(Object.is(left,right))return;
    if(!isContainer(left)||!isContainer(right)||Array.isArray(left)!==Array.isArray(right)){
      changes.push({path,kind:'changed',before:left,after:right});
      return;
    }
    const leftKeys=Object.keys(left);
    const rightKeys=Object.keys(right);
    const keys=[...new Set([...leftKeys,...rightKeys])].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));
    for(const key of keys){
      const childPath=Array.isArray(left)?path+'['+key+']':(path==='$'?'$.'+key:path+'.'+key);
      const inLeft=Object.prototype.hasOwnProperty.call(left,key);
      const inRight=Object.prototype.hasOwnProperty.call(right,key);
      if(!inLeft)changes.push({path:childPath,kind:'added',before:undefined,after:right[key]});
      else if(!inRight)changes.push({path:childPath,kind:'removed',before:left[key],after:undefined});
      else visit(left[key],right[key],childPath);
    }
  };
  visit(before,after,'$');
  return {changeCount:changes.length,changes};
}


// Build metadata-only audit entries; raw user data remains in the separate backup.
function createAsterRepairHistoryEntry(result, metadata = {}) {
  if (!result || typeof result !== 'object' || typeof result.ok !== 'boolean') {
    return { ok: false, error: 'invalid-repair-result' };
  }
  const entry = {
    timestamp: Number.isFinite(metadata.timestamp) ? metadata.timestamp : Date.now(),
    status: result.ok ? 'completed' : (result.rolledBack ? 'rolled-back' : 'failed'),
    stage: typeof result.stage === 'string' ? result.stage : 'unknown',
    backupKey: typeof result.backupKey === 'string' ? result.backupKey : null,
    rolledBack: result.rolledBack === true,
    changeCount: Number.isInteger(metadata.changeCount) && metadata.changeCount >= 0 ? metadata.changeCount : null,
    reviewedByUser: metadata.reviewedByUser === true
  };
  return { ok: true, entry };
}

// Append without overwriting malformed or unreadable history. No automatic pruning.
function appendAsterRepairHistory(storage, historyKey, entry) {
  if (!storage || typeof historyKey !== 'string' || !historyKey ||
      !entry || typeof entry !== 'object' ||
      !Number.isFinite(entry.timestamp) ||
      !['completed', 'rolled-back', 'failed'].includes(entry.status) ||
      typeof entry.stage !== 'string') {
    return { ok: false, error: 'invalid-history-input' };
  }
  let existing;
  try {
    const raw = storage.getItem(historyKey);
    if (raw === null) existing = [];
    else {
      existing = JSON.parse(raw);
      if (!Array.isArray(existing) || existing.some(item =>
        !item || typeof item !== 'object' || !Number.isFinite(item.timestamp) ||
        !['completed', 'rolled-back', 'failed'].includes(item.status) ||
        typeof item.stage !== 'string'
      )) return { ok: false, error: 'history-invalid-preserved' };
    }
  } catch (error) {
    return { ok: false, error: 'history-read-failed' };
  }
  const next = existing.concat([entry]);
  let serialized;
  try { serialized = JSON.stringify(next); }
  catch (error) { return { ok: false, error: 'history-serialize-failed' }; }
  try {
    storage.setItem(historyKey, serialized);
    if (storage.getItem(historyKey) !== serialized) return { ok: false, error: 'history-write-unverified' };
    return { ok: true, count: next.length };
  } catch (error) {
    return { ok: false, error: 'history-write-failed' };
  }
}


// Read audit history without changing it; malformed history is reported, never reset.
function readAsterRepairHistory(storage, historyKey) {
  if (!storage || typeof historyKey !== 'string' || !historyKey) {
    return { ok: false, error: 'invalid-history-input', entries: [] };
  }
  let raw;
  try { raw = storage.getItem(historyKey); }
  catch (error) { return { ok: false, error: 'history-read-failed', entries: [] }; }
  if (raw === null) return { ok: true, entries: [] };
  let entries;
  try { entries = JSON.parse(raw); }
  catch (error) { return { ok: false, error: 'history-invalid-preserved', entries: [] }; }
  if (!Array.isArray(entries) || entries.some(item =>
    !item || typeof item !== 'object' || !Number.isFinite(item.timestamp) ||
    !['completed', 'rolled-back', 'failed'].includes(item.status) ||
    typeof item.stage !== 'string'
  )) return { ok: false, error: 'history-invalid-preserved', entries: [] };
  return { ok: true, entries };
}


// Run a repair only after explicit user review, then audit it independently.
// Audit failure never reverses or misreports an already verified repair.
function applyAsterRepairCandidateWithHistory(storage, key, expectedRaw, candidate, validate, historyKey, metadata = {}) {
  if (metadata.reviewedByUser !== true) {
    return {
      repair: { ok: false, stage: 'approval', error: 'explicit-review-required' },
      audit: { ok: false, error: 'approval-required' }
    };
  }
  const repair = applyAsterRepairCandidate(storage, key, expectedRaw, candidate, validate);
  const historyEntry = createAsterRepairHistoryEntry(repair, {
    timestamp: metadata.timestamp,
    changeCount: metadata.changeCount,
    reviewedByUser: true
  });
  const audit = historyEntry.ok
    ? appendAsterRepairHistory(storage, historyKey, historyEntry.entry)
    : historyEntry;
  return { repair, audit };
}


// Build a read-only repair proposal. No values are guessed and no source data is changed.


// Atomically update small auxiliary localStorage values. If any write or read-back
// verification fails, restore every touched key to its exact prior raw value.
function writeAsterAuxiliaryBatch(storage, entries) {
  if (!storage || typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function' || typeof storage.removeItem !== 'function' ||
      !Array.isArray(entries) || entries.length === 0) {
    return { ok: false, error: 'invalid-input', rollbackOk: true };
  }
  const seen = new Set();
  const before = [];
  try {
    for (const entry of entries) {
      if (!entry || typeof entry.key !== 'string' || !entry.key ||
          (entry.value !== null && typeof entry.value !== 'string') ||
          seen.has(entry.key)) {
        return { ok: false, error: 'invalid-entry', rollbackOk: true };
      }
      seen.add(entry.key);
      before.push({ key: entry.key, raw: storage.getItem(entry.key) });
    }
  } catch (error) {
    return { ok: false, error: 'read', rollbackOk: true };
  }
  const touched = [];
  try {
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      touched.push(before[index]);
      if (entry.value === null) storage.removeItem(entry.key);
      else storage.setItem(entry.key, entry.value);
      if (storage.getItem(entry.key) !== entry.value) throw new Error('write verification failed');
    }
    return { ok: true, error: null, rollbackOk: true };
  } catch (error) {
    let rollbackOk = true;
    for (const snapshot of touched.reverse()) {
      try {
        if (snapshot.raw === null) storage.removeItem(snapshot.key);
        else storage.setItem(snapshot.key, snapshot.raw);
        if (storage.getItem(snapshot.key) !== snapshot.raw) rollbackOk = false;
      } catch (rollbackError) {
        rollbackOk = false;
      }
    }
    return { ok: false, error: 'write', rollbackOk };
  }
}


// Only small, explicitly recognized app-owned localStorage state belongs in the
// portable JSON backup. Recovery snapshots are intentionally exported separately.
function isAsterAuxiliaryBackupKey(key) {
  if ([
    'aster-focus-timer-v1',
    'aster-data-repair-history-v1',
    'aster-home-goal-labels-v1',
    'aster-tutorial-seen',
    'aster-tutorial-complete'
  ].includes(key)) return true;
  const match = typeof key === 'string' && key.match(/^aster-home-goals-(\d{4}-\d{2}-\d{2})$/);
  if (!match) return false;
  const date = new Date(match[1] + 'T12:00:00');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === match[1];
}

function snapshotAsterAuxiliaryStorage(storage) {
  if (!storage || typeof storage.key !== 'function' ||
      typeof storage.getItem !== 'function' || !Number.isInteger(storage.length)) {
    return { ok: false, error: 'unavailable', entries: [] };
  }
  const entries = [];
  try {
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!isAsterAuxiliaryBackupKey(key)) continue;
      const value = storage.getItem(key);
      if (typeof value === 'string') entries.push({ key, value });
    }
  } catch (error) {
    return { ok: false, error: 'read', entries: [] };
  }
  entries.sort((a, b) => a.key.localeCompare(b.key));
  return { ok: true, error: null, entries };
}

function validateAsterAuxiliaryBackup(values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) return false;
  const keys = Object.keys(values);
  if (keys.length > 100) return false;
  let totalBytes = 0;
  for (const key of keys) {
    const raw = values[key];
    if (!isAsterAuxiliaryBackupKey(key) || typeof raw !== 'string' || raw.length > 1024 * 1024) return false;
    totalBytes += raw.length;
    if (totalBytes > 5 * 1024 * 1024) return false;
    if (key === 'aster-tutorial-seen' || key === 'aster-tutorial-complete') {
      if (raw !== '1') return false;
      continue;
    }
    let parsed;
    try { parsed = JSON.parse(raw); } catch (error) { return false; }
    if (key === 'aster-focus-timer-v1') {
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
          Object.keys(parsed).some(field => !['status', 'elapsed', 'startedAt', 'subject', 'content', 'pendingRecord', 'pendingMinutes'].includes(field)) ||
          !['idle', 'running', 'paused'].includes(parsed.status) ||
          !Number.isFinite(parsed.elapsed) || parsed.elapsed < 0 || parsed.elapsed > 365 * 24 * 60 * 60 * 1000 ||
          (parsed.subject !== undefined && (typeof parsed.subject !== 'string' || parsed.subject.length > 100)) ||
          (parsed.content !== undefined && (typeof parsed.content !== 'string' || parsed.content.length > 100)) ||
          (parsed.status === 'running' && (!Number.isFinite(parsed.startedAt) || parsed.startedAt <= 0)) ||
          (parsed.status !== 'running' && parsed.startedAt !== undefined) ||
          (parsed.pendingRecord !== undefined && typeof parsed.pendingRecord !== 'boolean') ||
          (parsed.pendingRecord === true && (parsed.status !== 'paused' || !Number.isInteger(parsed.pendingMinutes) || parsed.pendingMinutes < 1 || parsed.pendingMinutes > 1440)) ||
          (parsed.pendingRecord !== true && parsed.pendingMinutes !== undefined && parsed.pendingMinutes !== 0)) return false;
    } else if (key === 'aster-data-repair-history-v1') {
      if (!Array.isArray(parsed) || parsed.length > 5000) return false;
    } else if (key === 'aster-home-goal-labels-v1') {
      if (!Array.isArray(parsed) || parsed.length !== 3 ||
          parsed.some(value => typeof value !== 'string' || !value.trim() || value.length > 38)) return false;
    } else if (/^aster-home-goals-/.test(key)) {
      if (!Array.isArray(parsed) || parsed.length > 3 ||
          parsed.some(value => !Number.isInteger(value) || value < 0 || value > 2) ||
          new Set(parsed).size !== parsed.length) return false;
    }
  }
  return true;
}

function collectAsterAuxiliaryBackup(storage) {
  const snapshot = snapshotAsterAuxiliaryStorage(storage);
  if (!snapshot.ok) return { ok: false, error: snapshot.error, values: null };
  const values = {};
  for (const entry of snapshot.entries) values[entry.key] = entry.value;
  if (!validateAsterAuxiliaryBackup(values)) return { ok: false, error: 'invalid', values: null };
  return { ok: true, error: null, values };
}

function createAsterBackupEnvelope(data, auxiliary) {
  let dataCopy, auxiliaryCopy;
  try {
    dataCopy = JSON.parse(JSON.stringify(data));
    auxiliaryCopy = JSON.parse(JSON.stringify(auxiliary || {}));
  } catch (error) {
    return { ok: false, error: 'serialize', backup: null };
  }
  if (!dataCopy || typeof dataCopy !== 'object' || Array.isArray(dataCopy) ||
      !validateAsterAuxiliaryBackup(auxiliaryCopy)) {
    return { ok: false, error: 'invalid', backup: null };
  }
  return {
    ok: true,
    error: null,
    backup: {
      format: 'ASTER_BACKUP',
      version: 2,
      exportedAt: new Date().toISOString(),
      data: dataCopy,
      auxiliary: auxiliaryCopy
    }
  };
}

function normalizeAsterBackupEnvelope(value) {
  if (value && typeof value === 'object' && !Array.isArray(value) &&
      value.format === 'ASTER_BACKUP') {
    if (value.version !== 2 || !value.data || typeof value.data !== 'object' ||
        Array.isArray(value.data) || !validateAsterAuxiliaryBackup(value.auxiliary)) {
      return { ok: false, error: 'invalid-envelope', data: null, auxiliary: null };
    }
    return { ok: true, error: null, data: value.data, auxiliary: value.auxiliary };
  }
  // Legacy v1 backups stored the application database directly at the root.
  return { ok: true, error: null, data: value, auxiliary: null };
}


function restoreAsterBackupEnvelope(storage, auxiliary, applyPrimary) {
  if (typeof applyPrimary !== 'function') return { ok: false, error: 'invalid-primary-writer', rollbackOk: true };
  let previousEntries = [];
  let incomingKeys = [];
  let auxiliaryApplied = false;
  if (auxiliary !== null) {
    if (!validateAsterAuxiliaryBackup(auxiliary)) return { ok: false, error: 'invalid-auxiliary', rollbackOk: true };
    const snapshot = snapshotAsterAuxiliaryStorage(storage);
    if (!snapshot.ok) return { ok: false, error: 'auxiliary-snapshot', rollbackOk: true };
    previousEntries = snapshot.entries;
    const previousMap = new Map(previousEntries.map(entry => [entry.key, entry.value]));
    incomingKeys = Object.keys(auxiliary);
    const keys = new Set([...previousMap.keys(), ...incomingKeys]);
    const nextEntries = [...keys].map(key => ({
      key,
      value: Object.prototype.hasOwnProperty.call(auxiliary, key) ? auxiliary[key] : null
    }));
    if (nextEntries.length) {
      const write = writeAsterAuxiliaryBatch(storage, nextEntries);
      if (!write.ok) return { ok: false, error: 'auxiliary-write', rollbackOk: write.rollbackOk };
      auxiliaryApplied = true;
    }
  }
  const rollback = () => {
    if (!auxiliaryApplied) return { ok: true, rollbackOk: true };
    const previousMap = new Map(previousEntries.map(entry => [entry.key, entry.value]));
    const keys = new Set([...previousMap.keys(), ...incomingKeys]);
    const entries = [...keys].map(key => ({
      key,
      value: previousMap.has(key) ? previousMap.get(key) : null
    }));
    const result = entries.length
      ? writeAsterAuxiliaryBatch(storage, entries)
      : { ok: true, rollbackOk: true };
    auxiliaryApplied = false;
    return result;
  };
  try {
    if (applyPrimary() === true) return { ok: true, error: null, rollbackOk: true };
  } catch (error) {
    const restored = rollback();
    return { ok: false, error: 'primary-exception', rollbackOk: restored.rollbackOk };
  }
  const restored = rollback();
  return { ok: false, error: 'primary-write', rollbackOk: restored.rollbackOk };
}
