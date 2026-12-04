'use strict';
const Mock=(()=>{
const KEY='sat-mock-v1',HISTORY='sat-mock-history-v1';
const app=document.getElementById('mock-app'),modal=document.getElementById('modal');
let manifest=[],exam=null,state=null,screen='home',hiddenTimer=false,renderToken=0,lastTick=Date.now(),pendingSelection=null;
const pageCache=new Map(),warmedFonts=new Set();
let warming=null;
const initView=new URLSearchParams(location.search).get('view');
let optionRegionsPromise,catalogView=['full','rw','math','ranking'].includes(initView)?initView:'full',yearFilter='all',statusFilter='all',sortBy='num-desc',rankSection='both',rankSiteOnly=false,difficulty=null;
const diffMap=new Map();
const scopeLabel=s=>s==='rw'?'Verbal 单科':s==='math'?'Math 单科':'完整模考';
function prediction(st){if(st.scope==='rw'||st.scope==='math'){const p=SatScore.fromSectionModules(st.scope,st.results);return p?{version:p.version,[st.scope]:p}:null}return SatScore.fromModules(st.results)}
function recordScore(st){const p=prediction(st);if(st.scope==='rw'||st.scope==='math')return `${scopeLabel(st.scope)} ${p?.[st.scope]?.center??'—'} / 800 · 答对 ${st[st.scope]??0}/${st.scope==='rw'?54:44}`;return `${p?`预测总分 ${p.total.center} / 1600 · `:''}Verbal ${st.rw}/54 · 数学 ${st.math}/44`}
function selectCatalog(view){if(!['full','rw','math','ranking'].includes(view))return;catalogView=view;home();document.getElementById('practice-catalog').scrollIntoView({block:'start'})}
function setYear(y){yearFilter=y;home()}
function setStatus(s){statusFilter=s;home()}
function setSort(s){sortBy=s;home()}
function setRankSection(s){rankSection=s;home()}
function toggleRankSiteOnly(){rankSiteOnly=!rankSiteOnly;home()}
function diffTier(rank){return rank<=19?['hard','较难']:rank<=38?['mid','适中']:['easy','偏易']}
function diffBadges(id,scope){
 const d=diffMap.get(id);
 if(!d)return '';
 const row=(sec,label)=>{
  const x=d[sec];if(!x)return '';
  const [cls,tier]=diffTier(x.rank);
  return `<div class="diff-row"><span class="diff-sec">${label}</span><span class="diff-val"><span class="diff-tier tier-${cls}">${tier}</span><span class="diff-num">#${x.rank} · ${x.score.toFixed(1)}</span></span></div>`;
 };
 if(scope==='rw')return `<div class="paper-diff">${row('rw','Verbal')}</div>`;
 if(scope==='math')return `<div class="paper-diff">${row('math','Math')}</div>`;
 return `<div class="paper-diff">${row('rw','Verbal')}${row('math','Math')}</div>`;
}
function rankingMarkup(){
 if(!difficulty)return '<p class="muted">正在加载难度排行…</p>';
 const siteIds=new Set(manifest.map(m=>m.id));
 const table=(sec,title)=>{
  const rows=difficulty[sec].filter(r=>!rankSiteOnly||siteIds.has(r.id));
  return `<section class="rank-card"><div class="rank-card-head"><h3>${title}</h3><span class="muted">共 ${rows.length} 套</span></div><div class="rank-table-wrap"><table class="rank-table"><thead><tr><th>名次</th><th>套卷</th><th>考期 / 编号</th><th>难度分</th><th>操作</th></tr></thead><tbody>${rows.map(r=>{
   const onSite=siteIds.has(r.id);
   const [cls,tier]=diffTier(r.rank);
   return `<tr class="${onSite?'':'is-ref'}"><td class="num">#${r.rank}</td><td>${onSite?`<strong>Practice ${esc(r.id.slice(1))}</strong>`:`<span class="rank-ref-name">${esc(r.label)}</span> <span class="rank-ref-tag">官方参照</span>`}</td><td>${esc(onSite?r.label:r.id)}</td><td class="num"><span class="diff-tier tier-${cls}">${tier}</span> <strong>${r.score.toFixed(2)}</strong></td><td class="rank-ops">${onSite?`<button type="button" class="rank-act primary" onclick="Mock.setup('${r.id}','full')">整卷</button><button type="button" class="rank-act" onclick="Mock.setup('${r.id}','${sec}')">单科</button>`:'<span class="muted">—</span>'}</td></tr>`;
  }).join('')}</tbody></table></div></section>`;
 };
 return `<div class="rank-note"><strong>评分方法（${esc(difficulty.updated)}）</strong>：${esc(difficulty.method)}<br><span class="muted">${esc(difficulty.note)}</span></div>
  <div class="rank-controls">
   <div class="filter-pills">${[['both','双科对照'],['rw','读写 Verbal'],['math','数学 Math']].map(([k,lbl])=>`<button type="button" aria-pressed="${rankSection===k}" onclick="Mock.setRankSection('${k}')">${lbl}</button>`).join('')}</div>
   <label class="rank-check"><input type="checkbox"${rankSiteOnly?' checked':''} onchange="Mock.toggleRankSiteOnly()"><span>仅看站内可考 ${manifest.length} 套</span></label>
  </div>
  <div class="rank-grid${rankSection==='both'?'':' single'}">${rankSection!=='math'?table('rw','读写 Verbal 难度排行'):''}${rankSection!=='rw'?table('math','数学 Math 难度排行'):''}</div>`;
}
function catalogMarkup(){
 const attempts=read(HISTORY,[]);
 const draft=read(KEY,null);
 const info=(id,scope)=>{
  const ongoing=!!(draft && draft.phase!=='done' && draft.exam===id && (draft.scope||'full')===scope);
  const lastIndex=attempts.findIndex(a=>a.exam===id && (a.scope||'full')===scope);
  const stateKey=ongoing?'ongoing':lastIndex>=0?'done':'new';
  let scoreNote='';
  if(lastIndex>=0){
   const p=prediction(attempts[lastIndex]);
   if(scope==='full'&&p?.total?.center)scoreNote='最近 '+p.total.center+' / 1600';
   else if((scope==='rw'||scope==='math')&&p?.[scope]?.center)scoreNote=(scope==='rw'?'Verbal ':'Math ')+p[scope].center+' / 800';
  }
  return {ongoing,lastIndex,stateKey,scoreNote};
 };
 const card=(id,scope,order)=>{
  const paper=manifest.find(m=>m.id===id);
  const [year,month]=paper.examMonth.split('-');
  const {ongoing,lastIndex,stateKey,scoreNote}=info(id,scope);
  const status=ongoing?'进行中':lastIndex>=0?'已完成':'未开始';
  return `<article class="card paper-card"><div class="paper-head"><small class="paper-status is-${stateKey}">${status}</small>${scoreNote?`<span class="paper-score">${scoreNote}</span>`:''}</div><span class="card-kicker">Practice · <time datetime="${paper.examMonth}">${year}年${Number(month)}月</time>${paper.fixedHarder?' · 固定较难第二模块':''}${order?' · 顺序 '+String(order).padStart(2,'0'):''}</span><h2 class="practice-name" aria-label="${esc(practiceName(id))}">Practice ${esc(id.slice(1))}</h2>${diffBadges(id,scope)}<button class="primary" onclick="Mock.setup('${id}','${scope}')" aria-label="开始 ${esc(practiceName(id))}${scope==='full'?'':' '+scopeLabel(scope)}">${scope==='full'?'开始模考':'开始单科'} →</button>${ongoing?'<button onclick="Mock.resume()">继续上次模考</button>':''}${lastIndex>=0?`<button onclick="Mock.history(${lastIndex})">最近一次成绩</button>`:''}</article>`;
 };
 const tabs=`<div class="catalog-tabs" role="group" aria-label="套卷类型">${[['full',`全部${manifest.length}套 · 完整模考`],['rw','Verbal 精选15套'],['math','Math 精选15套'],...(difficulty?[['ranking',`难度排行 (${difficulty.total}套)`]]:[])].map(([id,label])=>`<button aria-pressed="${catalogView===id}" onclick="Mock.selectCatalog('${id}')">${label}</button>`).join('')}</div>`;
 if(catalogView==='ranking'&&difficulty)return tabs+rankingMarkup();
 if(catalogView==='full'){
  const metric=(id,sec)=>diffMap.get(id)?.[sec]?.score??0;
  const all=[...manifest].sort((a,b)=>{
   if(sortBy==='rw-hard')return metric(b.id,'rw')-metric(a.id,'rw')||b.number-a.number;
   if(sortBy==='rw-easy')return metric(a.id,'rw')-metric(b.id,'rw')||b.number-a.number;
   if(sortBy==='math-hard')return metric(b.id,'math')-metric(a.id,'math')||b.number-a.number;
   if(sortBy==='math-easy')return metric(a.id,'math')-metric(b.id,'math')||b.number-a.number;
   return b.number-a.number;
  });
  const years=[...new Set(manifest.map(x=>x.examMonth.split('-')[0]))].sort((a,b)=>Number(b)-Number(a));
  const filtered=all.filter(x=>{
   if(yearFilter!=='all'&&!x.examMonth.startsWith(yearFilter+'-'))return false;
   if(statusFilter!=='all'&&info(x.id,'full').stateKey!==statusFilter)return false;
   return true;
  });
  const sortOptions=[['num-desc','按卷号（新 → 旧）'],...(difficulty?[['rw-hard','Verbal 难度（难 → 易）'],['rw-easy','Verbal 难度（易 → 难）'],['math-hard','Math 难度（难 → 易）'],['math-easy','Math 难度（易 → 难）']]:[])];
  const filterBar=`<div class="catalog-filters" role="group" aria-label="筛选套卷"><div class="filter-pills">${[['all','全部'],['new','未开始'],['ongoing','进行中'],['done','已完成']].map(([k,lbl])=>`<button type="button" aria-pressed="${statusFilter===k}" onclick="Mock.setStatus('${k}')">${lbl}</button>`).join('')}</div><select class="filter-year" aria-label="按年份筛选" onchange="Mock.setYear(this.value)"><option value="all">全部年份</option>${years.map(y=>`<option value="${y}"${yearFilter===y?' selected':''}>${y} 年</option>`).join('')}</select><select class="filter-sort" aria-label="排序方式" onchange="Mock.setSort(this.value)">${sortOptions.map(([k,lbl])=>`<option value="${k}"${sortBy===k?' selected':''}>${lbl}</option>`).join('')}</select><span class="filter-count">显示 ${filtered.length} / ${all.length} 套</span></div>`;
  const grid=filtered.length?`<div class="cards">${filtered.map(x=>card(x.id,'full')).join('')}</div>`:`<div class="card filter-empty"><p class="muted">当前筛选条件下没有匹配的套卷。</p><button type="button" onclick="Mock.setStatus('all');Mock.setYear('all')">重置筛选</button></div>`;
  return tabs+filterBar+grid;
 }
 const plan=MockPlans[catalogView];return tabs+`<p class="catalog-note">${catalogView==='rw'?'Verbal · 54 题 · 64 分钟':'Math · 44 题 · 70 分钟'} · 两个 Module，自适应分流。按 01–15 顺序练习；阶段为本站学习建议。</p><p class="muted catalog-note">按对应科目筛选低重合套卷，不保证零重复。</p>`+[0,5,10].map(i=>`<section class="practice-stage"><h3>${esc(plan[i].stage)} <small>${String(i+1).padStart(2,'0')}–${i+5}</small></h3><div class="cards">${plan.slice(i,i+5).map(x=>card(x.id,catalogView,x.order)).join('')}</div></section>`).join('');
}
function loadOptionRegions(){return optionRegionsPromise??=(fetch("mock-data/math-option-regions.json?v=20261027-option-click").then(r=>{if(!r.ok)throw Error("Unable to load answer areas. Please retry.");return r.json()}).catch(e=>{optionRegionsPromise=null;throw e}))}
const practiceName=id=>String(id??'').replace(/^A(\d+)$/, 'Practice$1');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock=s=>{s=Math.max(0,Math.ceil(s));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(MG.key(key)))??fallback}catch{return fallback}};
function write(key,value){try{localStorage.setItem(MG.key(key),JSON.stringify(value));return true}catch{document.getElementById('storage-note').textContent='Your browser could not save your progress. Keep this page open and export your results when finished.';return false}}
function save(){if(state)write(KEY,state)}
const module=()=>exam.modules[state.module];
const question=()=>module().questions[state.pos];
function numeric(s){s=String(s).trim().replace(/−/g,'-');if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:\/[+-]?(?:\d+(?:\.\d*)?|\.\d+))?$/.test(s))return NaN;const p=s.split('/').map(Number);return p.length===2?(p[1]===0?NaN:p[0]/p[1]):p[0]}
// Persist the grading rule at exam start so archived attempts keep their original score.
const duplicateChoiceVersion='20261124-identical-choices';
const duplicateChoices=Object.freeze({'A17-3-18':'B','A25-2-20':'D','A57-2-18':'C'});
const correctedMathVersion='20261124-practice13-math';
const practice21MathVersion='20261124-practice21-math';
const practice24MathVersion='20261125-practice24-math';
const practice25ReadingVersion='20261125-practice25-reading';
const practice25MathVersion='20261125-practice25-math';
const practice26MathVersion='20261125-practice26-math';
const practice28ReadingVersion='20261125-practice28-reading';
const decemberRevision='20261204-question-review';
const decemberFollowup='20261204-question-review-2';
const editorialReview='20261204-editorial-review';
const remainingReview='20261204-remaining-review';
const scoringVersions=[duplicateChoiceVersion,correctedMathVersion,practice21MathVersion,practice24MathVersion,practice25ReadingVersion,practice25MathVersion,practice26MathVersion,practice28ReadingVersion,decemberRevision,decemberFollowup,editorialReview,remainingReview];
function usesScoringRule(version){
 return scoringVersions.indexOf(state?.scoringVersion)>=scoringVersions.indexOf(version);
}
function primaryAnswer(q){
 if(q.id==='A28-2-11' && !usesScoringRule(practice28ReadingVersion))return 'A';
 if(q.id==='A26-4-14' && !usesScoringRule(practice26MathVersion))return '1950';
 if(q.id==='A25-4-15' && !usesScoringRule(practice25MathVersion))return 'D';
 if(q.previousAnswer && !usesScoringRule(practice25ReadingVersion))return q.previousAnswer;
 if(q.id==='A24-4-5' && !usesScoringRule(practice24MathVersion))return 'C';
 if(q.id==='A21-4-7' && !usesScoringRule(practice21MathVersion))return 'A';
 if(!usesScoringRule(correctedMathVersion)){
  if(q.id==='A13-4-7')return 'A';
  if(q.id==='A13-5-15')return '35';
 }
 return q.answer;
}
function alternateAnswer(q){
 if(usesScoringRule(remainingReview))return undefined;
 if(q.id==='A25-4-21' && usesScoringRule(practice25MathVersion))return 'B';
 if(q.id==='A24-4-5' && usesScoringRule(practice24MathVersion))return 'B';
 if(q.id==='A21-4-10' && usesScoringRule(practice21MathVersion))return 'B';
 return usesScoringRule(duplicateChoiceVersion)?duplicateChoices[q.id]:undefined;
}
function answerKey(q){
 const alternate=alternateAnswer(q);
 return alternate?[primaryAnswer(q),alternate].sort().join(' or '):primaryAnswer(q);
}
function correct(q,a){if(a==null||String(a).trim()==='')return false;if(q.kind==='choice')return a===primaryAnswer(q)||a===alternateAnswer(q);const v=numeric(a);if(!Number.isFinite(v))return false;return primaryAnswer(q).replace(/,/g,'').split(/\s+or\s+|[;；]/i).some(k=>{const n=numeric(k);return Number.isFinite(n)&&Math.abs(n-v)<=1e-9*Math.max(1,Math.abs(n))})}
const count=m=>m.questions.filter(q=>correct(q,state.answers[q.id])).length;
const visitedQuestions=()=>state.visited.flatMap(i=>exam.modules[i].questions.map(q=>({...q,module:i})));
function dialog(title,body){modal.classList.remove('zoom-dialog','reference-dialog');modal.innerHTML=`<div class="dialog-title"><h2>${title}</h2><button onclick="Mock.close()" aria-label="Close">✕</button></div>${body}`;if(!modal.open)modal.showModal()}
function close(){modal.close();modal.classList.remove('zoom-dialog','reference-dialog')}
async function readExam(id){const r=await fetch(`mock-data/${id}.json?v=20261204-remaining-review`);if(!r.ok)throw Error('Unable to load the test. Check your connection and try again.');const data=await r.json();if(data.fixedHarder){
 const [rw,rwHard,math,mathHard]=data.modules;
 if(data.modules.length!==4||[rw,rwHard,math,mathHard].some((m,i)=>m.section!==(i<2?'rw':'math')||m.branch!==(i%2?'harder':'routing')))throw Error('Invalid fixed-route test.');
 // Keep existing attempt, scoring and review module IDs for the two harder paths.
 data.modules=[rw,null,rwHard,math,null,mathHard];
}
if(data.modules.length!==6||data.modules.some((m,i)=>m===null?!(data.fixedHarder&&(i===1||i===4)):m.questions.length!==(i<3?27:22)))throw Error('Test validation failed.');return data}
let preparedExam;
function load(id){
 if(preparedExam?.id!==id){
  const entry={id};
  entry.data=Promise.all([readExam(id),loadOptionRegions()]).then(([data,regions])=>{
   for(const m of data.modules.filter(Boolean))for(const q of m.questions)q.optionRegions=regions[q.id]||[];
   return data;
  }).catch(error=>{
   if(preparedExam===entry)preparedExam=null;
   throw error;
  });
  preparedExam=entry;
 }
 return preparedExam.data;
}
// Rebuild historical attempts from the item wording and key used before this revision.
async function loadSavedExam(attempt){
 const current=await load(attempt.exam);
 if(usesScoringRule(remainingReview))return current;
 const archived=structuredClone(current);
 for(const mod of archived.modules.filter(Boolean)){
  for(const q of mod.questions){
   if(q.beforeRemainingReview)Object.assign(q,q.beforeRemainingReview);
   if(q.beforeEditorialReview && !usesScoringRule(editorialReview))Object.assign(q,q.beforeEditorialReview);
   if(q.beforeDec4Followup && !usesScoringRule(decemberFollowup))Object.assign(q,q.beforeDec4Followup);
   if(q.beforeDec4 && !usesScoringRule(decemberRevision))Object.assign(q,q.beforeDec4);
  }
 }
 return archived;
}
function home(){warming=null;endFigureWait();document.body.classList.remove('in-exam');screen='home';calc(false);document.body.classList.remove('in-exam');const draft=read(KEY,null),history=read(HISTORY,[]);app.innerHTML=`<div class="landing catalog-page" lang="zh-CN"><div class="brand"><div class="brand-left"><a class="mg-identity" href="index.html?s=sat"><img class="mg-mark" src="assets/mg-mark.svg?v=20261127-ka4" alt="MG"><span><strong class="mg-name">MG Prep Lab</strong><span class="mg-subtitle">SAT 模考中心</span></span></a><nav class="sub-programs" aria-label="切换板块"><a class="sub-prog is-sat" href="index.html?s=sat" aria-current="page"><span class="dot"></span>SAT</a><a class="sub-prog is-act" href="index.html?s=act"><span class="dot"></span>ACT</a><a class="sub-prog is-math" href="index.html?s=math"><span class="dot"></span>数学</a></nav></div><nav class="lab-links" aria-label="SAT 导航"><a class="lab-link current" href="mock.html" aria-current="page">SAT 模考</a><a class="lab-link" href="sat.html">专题练习</a><a class="lab-link" href="index.html?s=sat#lessons">课件</a><a class="lab-link" href="v2/account.html">我的成绩</a></nav></div><div class="hero"><span class="tag">DIGITAL SAT · PRACTICE TESTS</span><h1>SAT 模考</h1><p class="hero-stats"><span><b>${manifest.length}</b> 套完整模考</span><span>每套 <b>98</b> 题</span><span><b>2 小时 14 分钟</b> + 10 分钟休息</span><span>含自适应及固定路线</span></p></div><details class="exam-outline"><summary>考试流程与模块时长</summary><ol class="mg-timeline" aria-label="考试流程"><li><small>Verbal</small><strong>Module 1 · 32 分钟</strong><span>Verbal · 27 题</span></li><li><small>Verbal</small><strong>Module 2 · 32 分钟</strong><span>Verbal · 27 题</span></li><li class="break"><small>Break</small><strong>休息 10 分钟</strong></li><li class="math"><small>Math</small><strong>Module 1 · 35 分钟</strong><span>数学 · 22 题</span></li><li class="math"><small>Math</small><strong>Module 2 · 35 分钟</strong><span>数学 · 22 题</span></li></ol><p class="mg-timeline-note">每部分完成 Module 1 后自动进入 Module 2，Practice56–60 使用原卷的较难第二模块，其余套卷按第一模块表现分流。本站为独立练习平台，非 College Board 官方考试。</p></details>${draft&&draft.phase!=='done'?`<div class="resume"><div><strong>${esc(practiceName(draft.exam))} · ${scopeLabel(draft.scope)} · 有未完成的练习</strong><br><span class="muted">${draft.mode==='down'?'倒计时离开页面后仍继续。':'正计时只记录在页面上作答的时间。'}</span></div><button class="primary" onclick="Mock.resume()">继续模考 →</button></div>`:''}<section id="practice-catalog"><div class="list-head"><h2>选择套卷 · Practice Tests</h2></div>${catalogMarkup()}</section><div class="history"><h2>模考记录</h2><p class="muted">${MG.user?'新成绩会同步到当前账号；点击顶部「我的成绩」查看跨设备记录。':'访客记录只保存在当前浏览器。开始前登录，可同步之后的新成绩。'}</p>${history.map((h,i)=>`<div class="history-item"><span><strong>${esc(practiceName(h.exam))}</strong> · ${new Date(h.finished).toLocaleString('zh-CN')} · ${h.mode==='down'?'倒计时模考':'正计时训练'}</span><span>${recordScore(h)}</span><button onclick="Mock.history(${i})">查看成绩</button></div>`).join('')||'<p class="muted">完成模考后，可在这里查看成绩、错题和逐题用时。</p>'}</div><p class="muted">独立备考平台，非 College Board 官方网站或 Bluebook 产品。</p></div>`}
function setup(id,scope='full'){if(!['full','rw','math'].includes(scope))return;load(id).then(data=>{if(preparedExam?.id===id&&modal.open)warmModule(data,scope==='math'?3:0)}).catch(()=>{});const draft=read(KEY,null);dialog(practiceName(id)+' · '+scopeLabel(scope),`<p>${scope==='full'?'包含 Verbal 与 Math，共 98 题。':scope==='rw'?'仅做 Verbal，共 54 题，64 分钟。':'仅做 Math，共 44 题，70 分钟。'}${manifest.find(m=>m.id===id)?.fixedHarder?'每科按原卷顺序进入较难的 Module 2。':'每科完成 Module 1 和系统分配的一个 Module 2。'}</p><label for="mode">计时方式</label> <select id="mode"><option value="down">倒计时 · 模拟考试 Timed Test</option><option value="up">正计时 · 自主训练 Practice</option></select><p class="notice">倒计时在切换页面、关闭或刷新后仍继续；已完成的 Module 不能返回。交卷后可查看答案。</p>${draft&&draft.phase!=='done'?'<p class="error">开始新练习会替换尚未完成的这一次。已完成的成绩不受影响。</p>':''}<div class="actions"><button onclick="Mock.close()">取消</button><button class="primary" onclick="Mock.start('${id}',document.getElementById('mode').value,'${scope}')">准备开始 →</button></div>`)}
async function start(id,mode,scope='full'){if(!['full','rw','math'].includes(scope))return;await MG.ready;close();app.innerHTML='<p class="loading">Loading test…</p>';try{exam=await load(id);state={id:crypto.randomUUID(),accountId:MG.user?.id||null,version:2,scoringVersion:remainingReview,routing:exam.fixedHarder?null:MockRouting.create(id),exam:id,mode,scope,phase:'ready',module:scope==='math'?3:0,pos:0,visited:[scope==='math'?3:0],answers:{},flags:{},excluded:{},notes:{},times:{},results:[],started:Date.now(),elapsed:0};save();screen='exam';ready()}catch(e){home();dialog('Unable to Load',`<p>${esc(e.message)}</p>`)}}
function ready(){warmModule(exam,state.module);const math=state.scope==='math',full=!state.scope||state.scope==='full';document.body.classList.add('in-exam');app.innerHTML=`<div class="center-screen"><span class="tag">${esc(practiceName(state.exam))} · ${full?'FULL-LENGTH PRACTICE':'SECTION PRACTICE'}</span><h1>${math?'Math':'Verbal'}</h1><p>Module 1 · ${math?'22 questions · 35 minutes':'27 questions · 32 minutes'}</p><ul>${math?'<li>Solve each problem and select the best answer, or enter a student-produced response.</li>':'<li>Read each passage and select the best answer.</li>'}<li>Within a module, you can move between questions, eliminate answer choices, and mark questions for review.</li><li>In countdown mode, the next module begins when time expires. You cannot return to a completed module.</li><li>A graphing calculator is available for Math. For student-produced responses, enter an integer, decimal, or fraction.</li></ul><div class="steps">${!math?'<span>Verbal 1</span><span>Verbal 2</span>':''}${full?'<span>10-minute break</span>':''}${full||math?'<span>Math 1</span><span>Math 2</span>':''}</div><p class="muted">${state.mode==='down'?'Timed Test':'Count-up Practice'} · Results include a predicted score and an estimated range</p><div class="actions"><button onclick="Mock.home()">Back</button><button class="primary" onclick="Mock.begin()">Begin Test</button></div></div>`}
function enterModule(index,at=Date.now()){state.phase='module';state.module=index;state.pos=0;state.moduleStarted=at;state.deadline=at+(index<3?32:35)*60000;state.elapsed=0;if(!state.visited.includes(index))state.visited.push(index);lastTick=Date.now();save()}
function begin(){enterModule(state.scope==='math'?3:0);render()}
async function resume(){await MG.ready;document.body.classList.add('in-exam');app.innerHTML='<p class="loading">Restoring test…</p>';try{state=read(KEY,null);if(!state)return home();exam=await loadSavedExam(state);if(!exam.fixedHarder){if(!state.routing){if(state.version!==1)throw Error('Test settings are missing. Please start a new test.');state.routing=MockRouting.legacy(state.exam)}MockRouting.validate(state.routing,state.exam)}save();screen='exam';lastTick=Date.now();settle();render()}catch(e){home();dialog('Unable to Resume',`<p>${esc(e.message)}</p>`)}}
function finishModule(at=Date.now()){endFigureWait();const m=module(),score=count(m);state.results.push({module:state.module,correct:score,total:m.questions.length,seconds:state.mode==='down'?Math.max(0,Math.min((at-state.moduleStarted)/1000,(state.module<3?32:35)*60)):state.elapsed});const i=state.module;if(i===0||i===3){enterModule(i+(exam.fixedHarder||MockRouting.next(state.routing,m.section,score,m.questions.length)==='harder'?2:1),at)}else if(i<3&&state.scope!=='rw'){state.phase='break';state.breakDeadline=at+600000;state.pos=0;save()}else complete(at)}
function settle(){creditFigureWait();if(!state||state.phase==='ready'||state.phase==='done')return false;let changed=false;const now=Date.now();for(let i=0;i<6;i++){if(state.phase==='module'&&state.mode==='down'&&now>=state.deadline){finishModule(state.deadline);changed=true}else if(state.phase==='break'&&now>=state.breakDeadline){enterModule(3,state.breakDeadline);changed=true}else break}return changed}
function uploadResult(){if(!MG.user||state.accountId!==MG.user.id||!state.id)return;const row={id:state.id,kind:'sat-mock',exam:state.exam,started:new Date(state.started).toISOString(),submitted:new Date(state.finished).toISOString(),mode:state.mode,summary:{scope:state.scope||'full',rw:state.rw,math:state.math,modules:state.results,prediction:prediction(state)},items:visitedQuestions().map(q=>({id:q.id,number:q.number,section:(q.module<3?'Verbal':'Math')+' Module '+(q.module%3===0?1:2),answer:state.answers[q.id]||null,expected:answerKey(q),correct:correct(q,state.answers[q.id]),seconds:Math.round(state.times[q.id]||0)}))};MG.submit(row).catch(e=>{document.getElementById('storage-note').textContent=e.message})}
function complete(at=Date.now()){state.phase='done';state.finished=at;state.rw=state.scope==='math'?null:state.results.filter(r=>r.module<3).reduce((a,r)=>a+r.correct,0);state.math=state.scope==='rw'?null:state.results.filter(r=>r.module>=3).reduce((a,r)=>a+r.correct,0);const history=read(HISTORY,[]);if(!history.some(h=>h.started===state.started&&h.exam===state.exam)){history.unshift({...state});write(HISTORY,history.slice(0,40))}save();calc(false);uploadResult()}
function tick(){const now=Date.now();const waiting=!!figureWait;creditFigureWait(now);const dt=Math.max(0,Math.min(5,(now-lastTick)/1000));lastTick=now;if(screen!=='exam'||!state)return;if(settle()){modal.close();render();return}if(state.phase==='module'&&!document.hidden&&!waiting){state.elapsed+=dt;const q=question();state.times[q.id]=(state.times[q.id]||0)+dt;save()}const el=document.getElementById('timer');if(el){const seconds=state.phase==='break'?(state.breakDeadline-now)/1000:state.mode==='down'?(state.deadline-now)/1000:state.elapsed;el.textContent=clock(seconds);if(state.phase==='module'&&state.mode==='down'&&seconds<=300&&hiddenTimer){hiddenTimer=false;el.classList.remove('hidden');document.querySelector('.clock button').textContent='Hide timer'}el.parentElement.classList.toggle('warning',state.mode==='down'&&seconds<300)} }
function header(){const m=module();return `<header class="exam-header"><div class="section-heading"><strong>Section ${m.section==='rw'?1:2}, Module ${m.branch==='routing'?1:2}: ${m.section==='rw'?'Verbal':'Math'}</strong><button onclick="Mock.directions()">Directions ⌄</button></div><div class="clock"><output id="timer" class="${hiddenTimer?'hidden':''}">${clock(state.mode==='down'?(state.deadline-Date.now())/1000:state.elapsed)}</output><button onclick="Mock.hideTimer()">${hiddenTimer?'Show':'Hide'}</button></div><div class="exam-tools">${m.section==='math'?`<button onclick="Mock.calc(true,'graphing')">Desmos</button><button onclick="Mock.calc(true,'scientific')">▦ Calculator</button><button onclick="Mock.reference()">Reference</button>`:`<details class="bb-tool-menu"><summary onmousedown="event.preventDefault()">✎ Highlights</summary><div class="bb-dropdown"><button onmousedown="event.preventDefault()" onclick="Mock.annotate('yellow')">Highlight Text</button><button onmousedown="event.preventDefault()" onclick="Mock.annotate('underline')">Underline Text</button><button onclick="Mock.clearNotes()">Clear Annotations</button></div></details>`}<details class="bb-tool-menu"><summary>⋮ More</summary><div class="bb-dropdown">${(question().visual&&!question().mathHtml)||question().passageVisual?'<button onclick="Mock.zoom()">Enlarge Question</button>':''}<button onclick="Mock.fullscreen()">Full Screen</button><button onclick="Mock.leave()">Save and Exit</button></div></details></div></header><div class="practice-ribbon">THIS IS A PRACTICE TEST</div>`}
function loadFigure(path){
 if(!pageCache.has(path)){
  const request=fetch('mock-data/'+path+'?v=20261123-rw-proof').then(response=>{
   if(!response.ok)throw Error('Unable to load figure');
   return response.text();
  }).then(source=>{
   for(const [,family] of source.matchAll(/font-family="(Source[a-f0-9]+)"/g)){
    if(!warmedFonts.has(family)){
     warmedFonts.add(family);
     document.fonts.load('16px '+family).catch(()=>warmedFonts.delete(family));
    }
   }
   return source;
  }).catch(error=>{pageCache.delete(path);throw error});
  pageCache.set(path,request);
 }
 return pageCache.get(path);
}
function prefetchFigures(questions){
 for(const q of questions){
  const parts=q.passageVisual||(!q.mathHtml&&q.visual)||[];
  for(const part of parts)loadFigure(part.file).catch(()=>{});
 }
}
function warmModule(data,index){
 if(warming?.data===data&&warming.index===index)return;
 const job=warming={data,index};
 const current=data.modules[index].questions;
 const branches=index===0||index===3?[data.modules[index+1],data.modules[index+2]].filter(Boolean):[];
 // Prepare both possible openings while the student is still in Module 1.
 const ordered=[...current.slice(0,4),...branches.flatMap(m=>m.questions.slice(0,4)),...current];
 const paths=new Set();
 for(const q of ordered){
  for(const part of q.passageVisual||(!q.mathHtml&&q.visual)||[])paths.add(part.file);
 }
 const queue=paths.values();
 async function worker(){
  while(warming===job){
   const {value:path,done}=queue.next();
   if(done)return;
   try{await loadFigure(path)}catch{/* Foreground rendering retries failed downloads. */}
  }
 }
 worker();worker();
}
let figureWait=null;
function creditFigureWait(now=Date.now()){
 if(!figureWait)return;
 if(figureWait.state===state&&state.phase==='module'&&state.module===figureWait.module&&!figureWait.hidden){
  const delay=Math.max(0,now-figureWait.since);
  state.deadline+=delay;
  state.moduleStarted+=delay;
  lastTick=now;
 }
 figureWait.since=now;
}
function endFigureWait(){
 if(!figureWait)return;
 creditFigureWait();
 figureWait=null;
 save();
}
async function loadQuestionImages(token){
 const images=Array.from(app.querySelectorAll('.workspace img'));
 try{await Promise.all(images.map(image=>image.decode()))}
 catch{
  if(token!==renderToken)return;
  const notice=document.createElement('div');
  notice.className='error';notice.setAttribute('role','alert');
  notice.innerHTML='A question image could not load. <button type="button" onclick="Mock.retry()">Retry</button>';
  app.querySelector('.question-pane')?.prepend(notice);
 }
}
function vectorMarkup(parts){return parts.map((p,i)=>`<div class="vector" data-vector="${esc(p.file)}" data-box="${p.box.join(' ')}"><p class="muted">Loading figures and equations…</p></div>`).join('')}
function answerMarkup(q,review=false){const a=state.answers[q.id];if(q.kind==='number')return `<label for="numeric-answer">Your answer</label><p><input class="numeric" id="numeric-answer" inputmode="text" autocomplete="off" maxlength="24" placeholder="e.g., 3/4" value="${esc(a||'')}" ${review?'readonly':'oninput="Mock.answer(this.value)"'}></p><p class="numeric-help">Enter an integer, decimal, or fraction. Do not include units or an equals sign. A minus sign is allowed. Use / for fractions.</p>`;return (q.options||'ABCD'.split('').map(letter=>({letter,html:''}))).map(o=>`<div class="choice-row"><button ${review?'disabled':''} data-letter="${o.letter}" class="choice ${a===o.letter?'selected':''} ${(state.excluded[q.id]||[]).includes(o.letter)?'excluded':''}" onclick="Mock.answer('${o.letter}')" aria-pressed="${a===o.letter}"><b>${o.letter}</b><span>${o.html||`Option ${o.letter}`}</span></button>${review?'':`<button class="eliminate" aria-label="Eliminate option ${o.letter}" onclick="Mock.exclude('${o.letter}')">⊘</button>`}</div>`).join('')}
function render(){endFigureWait();if(!state)return home();if(state.phase==='ready')return ready();if(state.phase==='done')return results();if(state.phase==='break')return breakScreen();screen='exam';const q=question(),m=module();const math=m.section==='math';const qbar=`<div class="qbar"><span class="qnum">${state.pos+1}</span><button onclick="Mock.flag()" aria-pressed="${!!state.flags[q.id]}">${state.flags[q.id]?'⚑ Marked for Review':'⚐ Mark for Review'}</button><span class="qbar-tool" title="Use the crossed-circle buttons to eliminate choices">A̶B̶C̶</span></div>`;app.innerHTML=header()+`<div class="workspace split-question ${math?'math':''}"><section class="pane question-pane" aria-label="Question">${qbar}<div id="passage">${math?(q.mathHtml?`<div class="reading-text math-typeset">${q.mathHtml}</div>`:vectorMarkup(q.visual)):q.passageVisual?vectorMarkup(q.passageVisual):`<div class="reading-text">${q.passage}</div>`}</div>${math?'':`<div class="stem">${q.stem}</div>`}</section><section class="pane answer-pane" aria-label="Answer choices"><p class="answer-instruction">${q.kind==='number'?'Enter your answer.':'Select the best answer.'}</p><div class="math-answer">${answerMarkup(q)}</div></section></div><footer class="exam-footer"><div><strong>MG SAT Prep Lab</strong><small>${esc(practiceName(state.exam))} · ${state.mode==='down'?'Timed Practice':'Count-up Practice'}</small></div><button class="question-menu" onclick="Mock.menu()">Question ${state.pos+1} of ${m.questions.length} ⌃</button><div class="nav-actions"><button ${state.pos===0?'disabled':''} onclick="Mock.jump(${state.pos-1})">Back</button>${state.pos===m.questions.length-1?'<button class="primary" onclick="Mock.menu()">Review</button>':`<button class="primary" onclick="Mock.jump(${state.pos+1})">Next</button>`}</div></footer>`;const token=++renderToken;
 if(app.querySelector('[data-vector], .workspace img'))figureWait={state,module:state.module,since:Date.now(),hidden:document.hidden};
 Promise.all([hydrate(token),loadQuestionImages(token)]).then(()=>{
  if(token!==renderToken||screen!=='exam')return;
  if(!app.querySelector('.workspace .error'))endFigureWait();
  restoreNotes();
 });
 prefetchFigures(m.questions.slice(state.pos+1,state.pos+4));
 warmModule(exam,state.module);}
function mountSourceChoices(el,path,box){
 if(screen!=='exam'||state?.phase!=='module'||module().section!=='math')return;
 const q=question();if(q.kind!=='choice'||q.mathHtml||q.options?.length)return;
 const regions=(q.optionRegions||[]).filter(r=>r.file===path);if(!regions.length)return;
 el.classList.add('source-options');
 for(const r of regions){
  const button=document.createElement('button'),[x,y,w,h]=r.box;
  button.type='button';button.className='source-choice';button.dataset.letter=r.letter;
  button.setAttribute('aria-label',`Select answer ${r.letter}`);button.setAttribute('aria-pressed',String(state.answers[q.id]===r.letter));
  button.classList.toggle('is-excluded',(state.excluded[q.id]||[]).includes(r.letter));
  Object.assign(button.style,{left:`${100*(x-box[0])/box[2]}%`,top:`${100*(y-box[1])/box[3]}%`,width:`${100*w/box[2]}%`,height:`${100*h/box[3]}%`});
  button.addEventListener('click',()=>{if(screen==='exam'&&state.phase==='module'&&question().id===q.id)answer(r.letter)});
  el.append(button);
 }
}
async function hydrate(token){await Promise.all([...document.querySelectorAll('[data-vector]')].map(async(el,i)=>{try{const path=el.dataset.vector;const text=await loadFigure(path);if(token!==renderToken)return;const doc=new DOMParser().parseFromString(text,'image/svg+xml');if(doc.querySelector('parsererror'))throw Error('Invalid figure file');const svg=doc.documentElement;const prefix=`v${token}-${i}-`;svg.querySelectorAll('[id]').forEach(n=>n.id=prefix+n.id);svg.querySelectorAll('*').forEach(n=>[...n.attributes].forEach(a=>{if(a.value.includes('url(#'))n.setAttribute(a.name,a.value.replace(/url\(#/g,`url(#${prefix}`));else if((a.name==='href'||a.name==='xlink:href')&&a.value.startsWith('#'))n.setAttribute(a.name,'#'+prefix+a.value.slice(1))}));svg.setAttribute('viewBox',el.dataset.box);const box=el.dataset.box.split(' ').map(Number);svg.setAttribute('width',box[2]);svg.setAttribute('height',box[3]);svg.setAttribute('aria-label','Original test equations, figures, and text');el.replaceChildren(document.importNode(svg,true));const mounted=el.querySelector('svg'),sizes=new Map();for(const text of mounted.querySelectorAll('text')){try{const bounds=text.getBBox(),matrix=text.transform.baseVal.consolidate()?.matrix;const tx=matrix?matrix.a*bounds.x+matrix.c*bounds.y+matrix.e:bounds.x,ty=matrix?matrix.b*bounds.x+matrix.d*bounds.y+matrix.f:bounds.y;const size=parseFloat(text.getAttribute('font-size'))*(matrix?Math.hypot(matrix.c,matrix.d):1);if(size>=7&&size<=24&&tx<box[0]+box[2]&&tx+bounds.width>box[0]&&ty<box[1]+box[3]&&ty+bounds.height>box[1])sizes.set(size,(sizes.get(size)||0)+text.textContent.length)}catch{}}const bodySize=[...sizes].sort((a,b)=>b[1]-a[1])[0]?.[0]||14;el.style.width=`calc(var(--question-font-size) * ${box[2]/bodySize})`;if(path.startsWith('real-2026/'))el.style.maxWidth='100%';el.classList.add('normalized-vector');mountSourceChoices(el,path,box)}catch(e){el.innerHTML='<p class="error">The figure could not load. This question is incomplete. Check your connection.</p><button onclick="Mock.retry()">Retry</button>'}}));}
function zoom(){
 const vectors=[...document.querySelectorAll('.workspace .vector > svg')];
 if(!vectors.length)return;
 dialog('Zoom',`<p class="muted">Scroll horizontally or vertically to view the question. Redrawn figures stay clear as you zoom in.</p><label>Zoom level <input type="range" min="100" max="250" value="150" oninput="document.getElementById('zoom-content').style.width=this.value+'%'" aria-label="Question zoom level"></label><div class="zoom-scroll"><div id="zoom-content" style="width:150%"></div></div>`);
 modal.classList.add('zoom-dialog');
 const host=document.getElementById('zoom-content');
 for(const [i,svg] of vectors.entries()){
  const copy=svg.cloneNode(true),prefix='zoom-'+i+'-';
  copy.querySelectorAll('[id]').forEach(n=>n.id=prefix+n.id);
  copy.querySelectorAll('*').forEach(n=>[...n.attributes].forEach(a=>{if(a.value.includes('url(#'))n.setAttribute(a.name,a.value.replace(/url\(#/g,'url(#'+prefix));else if((a.name==='href'||a.name==='xlink:href')&&a.value.startsWith('#'))n.setAttribute(a.name,'#'+prefix+a.value.slice(1))}));
  copy.style.width='100%';copy.style.height='auto';host.append(copy);
 }
}
let currentReview=null;
function retry(){if(screen==='review'&&currentReview)return review(currentReview.index,currentReview.missedOnly);render()}
function guarded(){if(screen!=='exam'||state.phase!=='module')return false;if(settle()){render();return false}return true}
function refreshChoiceState(q){
 const excluded=state.excluded[q.id]||[];
 for(const button of app.querySelectorAll('.workspace button[data-letter]')){
  const letter=button.dataset.letter, selected=state.answers[q.id]===letter;
  const onFigure=button.classList.contains('source-choice');
  button.setAttribute('aria-pressed',String(selected));
  button.classList.toggle(onFigure?'is-excluded':'excluded',excluded.includes(letter));
  if(!onFigure)button.classList.toggle('selected',selected);
 }
}
function answer(a){
 if(!guarded())return;
 const q=question();
 state.answers[q.id]=a;
 if(q.kind==='choice'){
  state.excluded[q.id]=(state.excluded[q.id]||[]).filter(letter=>letter!==a);
  refreshChoiceState(q);
 }
 save();
}
function jump(i){if(!guarded()||i<0||i>=module().questions.length)return;state.pos=i;save();close();render()}
function flag(){if(!guarded())return;const q=question();state.flags[q.id]=!state.flags[q.id];save();document.querySelector('.qbar button').textContent=state.flags[q.id]?'⚑ Marked':'⚐ Mark for Review'}
function exclude(letter){if(!guarded())return;const q=question();let xs=state.excluded[q.id]||[];if(xs.includes(letter))xs=xs.filter(x=>x!==letter);else{xs.push(letter);if(state.answers[q.id]===letter)delete state.answers[q.id]}state.excluded[q.id]=xs;save();refreshChoiceState(q)}
function menu(){if(!guarded())return;const qs=module().questions,n=qs.filter(q=>!state.answers[q.id]).length;dialog('Question Menu',`<p>${module().section==='rw'?'Verbal':'Math'} · Module ${module().branch==='routing'?1:2}</p><p class="muted">Blue: Answered · ⚑: Marked for Review · Yellow border: Current Question</p><div class="grid">${qs.map((q,i)=>`<button class="${state.answers[q.id]?'answered':''} ${state.flags[q.id]?'flagged':''} ${i===state.pos?'current':''}" onclick="Mock.jump(${i})">${i+1}</button>`).join('')}</div><p>${n?`You have ${n} unanswered questions.`:'You have answered all questions in this module.'}</p><div class="actions"><button onclick="Mock.close()">Continue Review</button><button class="primary" onclick="Mock.confirmNext()">End Module</button></div>`)}
function confirmNext(){if(!guarded())return;const n=module().questions.filter(q=>!state.answers[q.id]).length;dialog('End Module?',`<p>${n?`You have ${n} unanswered questions. Unanswered questions are counted as incorrect. `:''}You cannot return to this module after submitting.</p><div class="actions"><button onclick="Mock.menu()">Continue Review</button><button class="primary" onclick="Mock.next()">Submit and Continue</button></div>`)}
function next(){if(!guarded())return;close();finishModule();render()}
function breakScreen(){warmModule(exam,3);calc(false);app.innerHTML=`<div class="center-screen"><span class="tag">${esc(practiceName(state.exam))}</span><h1>Time for a break</h1><p>You have finished Verbal. Math begins after the break. Have your scratch paper ready.</p><div class="big-clock" id="timer">${clock((state.breakDeadline-Date.now())/1000)}</div><p>Math Module 1 begins automatically when the break ends. In countdown mode, you will have 35 minutes.</p><div class="actions"><button onclick="Mock.leave()">Save and Exit</button><button class="primary" onclick="Mock.skipBreak()">Skip Break</button></div></div>`}
function skipBreak(){if(state.phase!=='break')return;enterModule(3);render()}
function hideTimer(){hiddenTimer=!hiddenTimer;document.getElementById('timer').classList.toggle('hidden',hiddenTimer);document.querySelector('.clock button').textContent=hiddenTimer?'Show timer':'Hide timer'}
function leave(){dialog('Save and Exit',`<p>Your answers have been saved in this browser. ${state.mode==='down'?'The countdown will continue, and the module will end when time expires. ':'The count-up timer pauses when you leave the test. '}The break countdown continues while you are away.</p><div class="actions"><button onclick="Mock.close()">Resume Test</button><button class="primary" onclick="Mock.close();Mock.home()">Return to Test List</button></div>`)}
function directions(){dialog('Directions',`<p>Select the best answer to each question. You can review any question within the current module. You cannot return after completing it.</p><p>Verbal: 32 minutes and 27 questions per module. Math: 35 minutes and 22 questions per module.</p><p>${exam.fixedHarder?'This test uses the original harder Module 2 in both sections.':'Module 2 is assigned automatically.'} ${state.mode==='down'?'The timer pauses while a question figure loads on screen.':'You are using count-up practice mode.'}</p><p>Keyboard shortcuts: A–D to select an answer; ← → to move between questions. Shortcuts are disabled while typing in an input field.</p>`)}
function reference(){dialog('Reference Sheet',`<div class="reference-controls"><label for="reference-scale">Zoom</label> <select id="reference-scale" onchange="document.getElementById('reference-image').style.width=this.value"><option value="100%">Fit to window</option><option value="1340px">100%</option><option value="2010px">150%</option></select></div><div class="reference-scroll" tabindex="0" aria-label="Math reference sheet. Scroll to view when zoomed in."><img id="reference-image" src="mock-data/math-reference.png?v=20261027-a-series" width="1340" height="692" alt="Math reference sheet: circle, rectangle, triangle, right triangle, special right triangles, rectangular prism, cylinder, sphere, cone, and rectangular pyramid, with their formulas." onerror="this.hidden=true;document.getElementById('reference-error').hidden=false"></div><p id="reference-error" class="error" hidden>Unable to load the reference sheet. Check your connection and reopen Reference.</p><div class="sr-only">Circle: A = πr²; C = 2πr. Rectangle: A = lw. Triangle: A = bh/2. Right triangle: c² = a² + b². A 30–60–90 triangle has side lengths x, x√3, and 2x. A 45–45–90 triangle has side lengths s, s, and s√2. Rectangular prism: V = lwh. Cylinder: V = πr²h. Sphere: V = 4πr³/3. Cone: V = πr²h/3. Rectangular pyramid: V = lwh/3. A full circle measures 360 degrees or 2π radians. Triangle angles sum to 180 degrees.</div>`);modal.classList.add('reference-dialog')}
function calc(open,type='graphing'){const box=document.getElementById('calculator');box.hidden=!open;if(!open)return;const kind=type==='scientific'?'scientific':'graphing',url=kind==='scientific'?'https://www.desmos.com/scientific?lang=en':'https://www.desmos.com/calculator?lang=en';box.querySelectorAll('iframe').forEach(frame=>{const active=frame.dataset.calc===kind;frame.hidden=!active;if(active&&frame.getAttribute('src')==='about:blank')frame.src=url});box.querySelectorAll('.calculator-tabs button').forEach(button=>button.setAttribute('aria-pressed',button.dataset.calc===kind?'true':'false'));document.getElementById('calculator-title').textContent=kind==='scientific'?'Scientific Calculator':'Desmos · Graphing Calculator';document.getElementById('calculator-external').href=url;}

function fullscreen(){if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>{})}
function captureSelection(){const selection=window.getSelection(),root=document.getElementById('passage');if(!root||!selection.rangeCount||selection.isCollapsed)return;const r=selection.getRangeAt(0);if(!root.contains(r.startContainer)||!root.contains(r.endContainer))return;const pre=document.createRange();pre.selectNodeContents(root);pre.setEnd(r.startContainer,r.startOffset);pendingSelection={start:pre.toString().length,end:pre.toString().length+r.toString().length,id:state?.phase==='module'?question().id:null};}
function annotate(type){captureSelection();if(!guarded()||!pendingSelection||pendingSelection.id!==question().id)return;const q=question();(state.notes[q.id]??=[]).push({...pendingSelection,type});save();window.getSelection().removeAllRanges();pendingSelection=null;restoreNotes()}
function restoreNotes(){if(!globalThis.CSS?.highlights||!globalThis.Highlight)return;CSS.highlights.delete('mock-yellow');CSS.highlights.delete('mock-underline');if(state?.phase!=='module')return;const root=document.getElementById('passage');if(!root)return;const nodes=[],walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n,offset=0;while(n=walker.nextNode()){nodes.push({n,start:offset,end:offset+n.length});offset+=n.length}for(const type of ['yellow','underline']){const ranges=[];for(const note of state.notes[question().id]||[]){if(note.type!==type)continue;const a=nodes.find(x=>x.end>note.start),b=nodes.find(x=>x.end>=note.end);if(!a||!b)continue;const r=document.createRange();r.setStart(a.n,note.start-a.start);r.setEnd(b.n,note.end-b.start);ranges.push(r)}CSS.highlights.set('mock-'+type,new Highlight(...ranges))}}
function clearNotes(){if(!guarded())return;state.notes[question().id]=[];save();restoreNotes()}
function missedQuestions(){
  return visitedQuestions().filter(q=>!correct(q,state.answers[q.id]));
}
function results(){const missed=missedQuestions().length;const predicted=prediction(state);uploadResult();document.body.classList.remove('in-exam');screen='result';calc(false);app.innerHTML=`<div class="landing catalog-page" lang="zh-CN"><div class="brand"><div class="brand-left"><a class="mg-identity" href="index.html?s=sat"><img class="mg-mark" src="assets/mg-mark.svg?v=20261127-ka4" alt="MG"><span><strong class="mg-name">MG Prep Lab</strong><span class="mg-subtitle">SAT 模考成绩</span></span></a><nav class="sub-programs" aria-label="切换板块"><a class="sub-prog is-sat" href="index.html?s=sat" aria-current="page"><span class="dot"></span>SAT</a><a class="sub-prog is-act" href="index.html?s=act"><span class="dot"></span>ACT</a><a class="sub-prog is-math" href="index.html?s=math"><span class="dot"></span>数学</a></nav></div><nav class="lab-links" aria-label="SAT 导航"><a class="lab-link current" href="mock.html" aria-current="page">SAT 模考</a><a class="lab-link" href="sat.html">专题练习</a><a class="lab-link" href="v2/account.html">我的成绩</a><button onclick="Mock.home()">返回套卷列表</button></nav></div><div class="hero"><span class="tag">TEST RESULTS · ${esc(practiceName(state.exam))}</span><h1>${esc(practiceName(state.exam))} · 模考成绩</h1><p>${state.mode==='down'?'倒计时模考':'正计时训练'} · ${scopeLabel(state.scope)} · ${visitedQuestions().length} 题 · ${new Date(state.finished).toLocaleString('zh-CN')}</p></div><div class="score-grid ordered-sat-scores">${['rw','math'].filter(k=>!state.scope||state.scope==='full'||state.scope===k).map(k=>`<div class="score">${k==='rw'?'Verbal':'Math'}<strong>${predicted?.[k]?.center??'—'}<small> / 800</small></strong>答对 ${state[k]} / ${k==='rw'?54:44}${predicted?.[k]?`<p>预估区间 ${predicted[k].low}–${predicted[k].high}</p>`:''}</div>`).join('')}${!state.scope||state.scope==='full'?`<div class="score total-prediction">总分 · Predicted Total<strong>${predicted?.total?.center??'—'}<small> / 1600</small></strong>${predicted?.total?`<p>预估区间 ${predicted.total.low}–${predicted.total.high}</p>`:'<p>缺少完整模块数据，暂无法预估。</p>'}</div>`:''}</div><p class="notice">预测分依据 MG 经验换分表（2026 年 9 月 25 日校准），按两个 Module 的错题数计算。区间仅供备考规划参考，不是统计置信区间，也不是 College Board 官方分数。</p><div class="module-performance"><table class="result-table"><thead><tr><th>Module</th><th>答对 / 总题数</th><th>错题（含未作答）</th><th>未作答</th><th>用时</th></tr></thead><tbody>${state.results.map(r=>`<tr><td>${r.module<3?'Verbal':'Math'} · Module ${r.module%3===0?1:2}</td><td>${r.correct} / ${r.total}</td><td>${r.total-r.correct}</td><td>${exam.modules[r.module].questions.filter(q=>state.answers[q.id]==null||String(state.answers[q.id]).trim()==='').length}</td><td>${clock(r.seconds)}</td></tr>`).join('')}</tbody></table></div><div class="actions"><button onclick="Mock.exportResult()">导出成绩</button>${missed?`<button class="primary" onclick="Mock.review(0,true)">订正 ${missed} 道错题 →</button>`:''}<button onclick="Mock.review(0)">逐题回顾 →</button></div><h2>逐题详情</h2><table class="result-table"><thead><tr><th>套卷 / Module / 题号</th><th>作答</th><th>答案</th><th>用时</th><th>结果</th></tr></thead><tbody>${visitedQuestions().map((q,i)=>`<tr><td><button onclick="Mock.review(${i})">${esc(practiceName(state.exam))} · ${q.module<3?'Verbal':'Math'} Module ${q.module%3===0?1:2} · ${q.number}</button></td><td>${esc(state.answers[q.id]||'未作答')}</td><td>${esc(answerKey(q))}</td><td>${clock(state.times[q.id]||0)}</td><td class="${correct(q,state.answers[q.id])?'correct':'incorrect'}">${correct(q,state.answers[q.id])?'✓':'✕'}</td></tr>`).join('')}</tbody></table><p class="muted">逐题用时只计算页面可见时的作答时间。${MG.user?'成绩已加入云端同步队列，可在顶部账号栏或「我的成绩」查看。':'访客成绩只保存在当前浏览器。'}</p></div>`}
async function history(i){const h=read(HISTORY,[])[i];if(!h)return;app.innerHTML='<p class="loading">正在加载成绩…</p>';try{state=h;exam=await loadSavedExam(h);results()}catch(e){home();dialog('Unable to Load',`<p>${esc(e.message)}</p>`)}}
function review(i,missedOnly=false){const qs=missedOnly?missedQuestions():visitedQuestions();if(i<0||i>=qs.length)return;screen='review';currentReview={index:i,missedOnly};const q=qs[i],math=q.module>=3;app.innerHTML=`<div class="review-banner">${esc(practiceName(state.exam))} · ${math?'Math':'Verbal'} · Module ${q.module%3===0?1:2} · Question ${q.number} · PDF page ${q.page} · <strong>Correct Answer ${esc(answerKey(q))}</strong></div><div class="workspace split-question ${math?'math':''}" style="height:calc(100dvh - 130px)"><section class="pane question-pane" aria-label="Question">${math?(q.mathHtml?`<div class="reading-text math-typeset">${q.mathHtml}</div>`:vectorMarkup(q.visual)):q.passageVisual?vectorMarkup(q.passageVisual):`<div class="reading-text">${q.passage}</div>`}${math?'':`<div class="stem">${q.stem}</div>`}</section><section class="pane answer-pane" aria-label="Answer choices">${answerMarkup(q,true)}<p>Your answer: ${esc(state.answers[q.id]||'Unanswered')} · ${correct(q,state.answers[q.id])?'Correct':'Incorrect'}</p><p class="muted">Check your response against the original answer key.</p><div id="question-reflection"></div></section></div><footer class="exam-footer"><button onclick="Mock.results()">Back to Results</button><span>${missedOnly?'错题 ':''}${i+1} / ${qs.length}</span><div class="nav-actions"><button ${i===0?'disabled':''} onclick="Mock.review(${i-1},${missedOnly})">${missedOnly?'上一道错题':'Back'}</button>${missedOnly&&i===qs.length-1?'<button onclick="Mock.results()">返回成绩</button>':`<button ${i===qs.length-1?'disabled':''} onclick="Mock.review(${i+1},${missedOnly})">${missedOnly?'下一道错题':'Next'}</button>`}</div></footer>`;hydrate(++renderToken);loadQuestionImages(renderToken);MGReflection.mount(document.getElementById('question-reflection'),{student:state.accountId,attempt:state.id,item:{id:q.id}})}
function exportResult(){const p=prediction(state);const rows=[['Exam','Scope','Section','Module','Question','Response','Answer','Correct','Active seconds','Predicted total','Predicted RW','Predicted Math','Total lower estimate','Total upper estimate','Score model'],...visitedQuestions().map(q=>[state.exam,scopeLabel(state.scope),q.module<3?'Verbal':'Math',exam.modules[q.module].branch,q.number,state.answers[q.id]||'',answerKey(q),correct(q,state.answers[q.id])?1:0,Math.round(state.times[q.id]||0),p?.total?.center??'',p?.rw?.center??'',p?.math?.center??'',p?.total?.low??'',p?.total?.high??'',p?.version??''])];const csv='\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+@]/,m=>"'"+m).replace(/"/g,'""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`${esc(practiceName(state.exam))}${state.scope==='rw'?'-Verbal':state.scope==='math'?'-Math':''}-result.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
document.addEventListener('selectionchange',captureSelection);document.addEventListener('keydown',e=>{if(screen!=='exam'||state?.phase!=='module'||modal.open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;if(e.key==='ArrowRight'){e.preventDefault();jump(state.pos+1)}else if(e.key==='ArrowLeft'){e.preventDefault();jump(state.pos-1)}else if(/^[a-d]$/i.test(e.key)&&question().kind==='choice'){e.preventDefault();answer(e.key.toUpperCase())}});document.addEventListener('visibilitychange',()=>{creditFigureWait();if(figureWait){figureWait.hidden=document.hidden;save()}lastTick=Date.now();if(screen==='exam'&&settle())render()});window.addEventListener('pagehide',()=>{creditFigureWait();if(screen==='exam')save()});setInterval(tick,1000);
Promise.all([
 fetch('mock-data/manifest.json?v=20261120-months').then(r=>{if(!r.ok)throw Error();return r.json()}),
 fetch('mock-data/difficulty.json?v=20261127-diff1').then(r=>r.ok?r.json():null).catch(()=>null)
]).then(([x,diff])=>{
 manifest=x;
 if(diff){
  difficulty=diff;
  for(const sec of ['rw','math'])for(const r of diff[sec]||[]){const entry=diffMap.get(r.id)||{};entry[sec]=r;diffMap.set(r.id,entry);}
 }
 MG.ready.then(home);
}).catch(()=>{app.innerHTML='<p class="loading error">Unable to load the test list. Please refresh and try again.<br><a href="sat.html">Back to Topic Practice</a></p>'});
return {home,selectCatalog,setYear,setStatus,setSort,setRankSection,toggleRankSiteOnly,setup,start,ready,begin,resume,close,answer,jump,flag,exclude,menu,confirmNext,next,skipBreak,hideTimer,leave,directions,reference,calc,fullscreen,annotate,clearNotes,results,history,review,exportResult,retry,zoom,correct,numeric};
})();
