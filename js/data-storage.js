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
function createAsterThreeWayMerge(base,local,remote){
  const missing=Symbol('missing');
  const equal=(a,b)=>{
    if(a===missing||b===missing)return a===b;
    if(Object.is(a,b))return true;
    try{return JSON.stringify(a)===JSON.stringify(b)}catch(error){return false}
  };
  const isPlainObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const conflicts=[];
  const merge=(before,ours,theirs,path)=>{
    if(equal(ours,before))return theirs;
    if(equal(theirs,before))return ours;
    if(equal(ours,theirs))return ours;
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
  const value=merge(base,local,remote,'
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
      try{
        storage.setItem(key,serialized);
        if(storage.getItem(key)!==serialized){lastError='write-unverified';return false;}
      }catch(error){lastError='write';return false;}
      lastRaw=serialized;
      lastError=null;
      return true;
    },
    getConflictPreview(localData){
      if(!hasBaseline){return {ok:false,error:'baseline-unavailable'};}
      let remoteRaw;
      try{remoteRaw=storage.getItem(key);}
      catch(error){return {ok:false,error:'read'};}
      if(remoteRaw===lastRaw)return {ok:false,error:'no-conflict'};
      const parseVersioned=(raw)=>{
        if(raw===null)return {ok:true,data:{}};
        let parsed;
        try{parsed=JSON.parse(raw)}catch(error){return {ok:false,error:'parse'};}
        const migrated=migrateAsterData(parsed);
        return migrated.ok?{ok:true,data:migrated.data}:{ok:false,error:migrated.error};
      };
      const base=parseVersioned(lastRaw),remote=parseVersioned(remoteRaw),local=migrateAsterData(localData);
      if(!base.ok||!remote.ok||!local.ok)return {ok:false,error:base.error||remote.error||local.error||'migration'};
      return {
        ok:true,
        base:base.data,
        local:local.data,
        remote:remote.data,
        merge:createAsterThreeWayMerge(base.data,local.data,remote.data)
      };
    },
    getLastError(){return lastError;},
    readRaw(){
      try{return {raw:storage.getItem(key),error:null}}
      catch(error){return {raw:null,error:'read'}}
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
  if(typeof raw!=='string')return false;
  try{
    storage.setItem(key+'-recovery-'+Date.now(),raw);
    return true;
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
      add('schema.invalid','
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
,'詳細な保存データ検証に失敗しました：'+detail);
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
);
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
      try{
        storage.setItem(key,serialized);
        if(storage.getItem(key)!==serialized){lastError='write-unverified';return false;}
      }catch(error){lastError='write';return false;}
      lastRaw=serialized;
      lastError=null;
      return true;
    },
    getLastError(){return lastError;},
    readRaw(){
      try{return {raw:storage.getItem(key),error:null}}
      catch(error){return {raw:null,error:'read'}}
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
  if(typeof raw!=='string')return false;
  try{
    storage.setItem(key+'-recovery-'+Date.now(),raw);
    return true;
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
      add('schema.invalid','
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
,'詳細な保存データ検証に失敗しました：'+detail);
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
