// Phase 3: derive world discovery from meaningful learning actions.
// This module is intentionally pure and local-first: no new persisted fields,
// timers, streak requirements, or reward claims are introduced.
function isValidWorldDate(value){
  if(typeof value!=='string'||! /^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const parsed=new Date(value+'T12:00:00Z');
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}
function currentWorldStage(progress,toCommon,toHokudai){
  if(!progress||!progress.forest||!progress.forest.unlocked)return 0;
  if(!progress.plains||!progress.plains.unlocked)return 1;
  if(toCommon===0)return 3;
  if(toCommon<0&&toHokudai>0&&progress.mountain&&progress.mountain.unlocked)return 4;
  if(toHokudai<=0)return 5;
  return 2;
}
function buildWorldProgress(data){
  const source=data&&typeof data==='object'?data:{};
  const records=Array.isArray(source.records)?source.records:[];
  const validRecords=records.filter(r=>r&&typeof r==='object'&&!Array.isArray(r)&&typeof r.subject==='string'&&r.subject.trim());
  const subjects=new Set(validRecords.map(r=>r.subject.trim()));
  const practiceRecords=validRecords.filter(r=>{
    const p=r.practice;
    return p&&Number.isInteger(p.questionCount)&&p.questionCount>0&&
      Number.isInteger(p.firstTryCorrect)&&p.firstTryCorrect>=0&&p.firstTryCorrect<=p.questionCount;
  });
  const practiceQuestions=practiceRecords.reduce((sum,r)=>sum+r.practice.questionCount,0);
  const reviews=Array.isArray(source.reviews)?source.reviews:[];
  const reviewActions=reviews.reduce((sum,item)=>sum+(item&&Array.isArray(item.history)
    ?item.history.filter(h=>h&&isValidWorldDate(h.date)).length:0),0);
  const mistakes=Array.isArray(source.mistakes)?source.mistakes:[];
  const resolvedMistakes=mistakes.filter(m=>m&&m.completed===true&&typeof m.completedAt==='string'&&isValidWorldDate(m.completedAt.slice(0,10))).length;
  const forest={unlocked:subjects.size>=2,progress:Math.min(subjects.size,2),goal:2,detail:subjects.size+' / 2 科目',next:'もう1科目の学習を記録しよう'};
  const plains={unlocked:subjects.size>=3&&practiceQuestions>=20,progress:Math.min(subjects.size,3)+Math.min(practiceQuestions,20)/20,goal:4,detail:subjects.size+' / 3 科目 · '+practiceQuestions+' / 20 問',next:subjects.size<3?'3科目の学習記録を作ろう':'演習結果を合計20問記録しよう'};
  const mountain={unlocked:reviewActions>=5&&resolvedMistakes>=1,progress:Math.min(reviewActions,5)+Math.min(resolvedMistakes,1),goal:6,detail:reviewActions+' / 5 回の復習 · '+resolvedMistakes+' 件の解き直し',next:reviewActions<5?'復習をあと'+(5-reviewActions)+'回進めよう':resolvedMistakes<1?'間違いノートを1件解き直そう':'解放済み'};
  return {studyRecords:validRecords.length,subjects:subjects.size,practiceQuestions,reviewActions,resolvedMistakes,forest,plains,mountain};
}

function isTreasureMilestoneUnlocked(progress,milestone){
  if(!progress||typeof milestone!=='string')return false;
  if(milestone==='firstRecord')return progress.studyRecords>0;
  return !!(progress[milestone]&&progress[milestone].unlocked);
}
