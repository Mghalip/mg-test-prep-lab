'use strict';
const ACTLab=(()=>{
const VERSION='20261204-coin-review',KEY='mg-act-draft-v1',HISTORY='mg-act-history-v1';
const app=document.getElementById('act-app'),modal=document.getElementById('act-dialog');
const NS='http://www.w3.org/2000/svg',cache=new Map();
let manifest=[],exam=null,state=null,screen='home',token=0,hiddenTimer=false,zoom=1,mask=false,lineReader=false,lastTick=Date.now(),reviewSection=0,reviewPos=0,eliminator=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock=n=>{n=Math.max(0,Math.ceil(n));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`};
function itemClock(seconds){
 const n=Math.max(0,Math.ceil(seconds));
 return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(part=>String(part).padStart(2,'0')).join(':');
}
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(MG.key(key)))??fallback}catch{return fallback}};
function write(key,value){try{localStorage.setItem(MG.key(key),JSON.stringify(value));return true}catch{document.getElementById('storage-note').textContent='Browser storage is unavailable. Keep this page open and export your results before leaving.';return false}}
const save=()=>{if(state)write(KEY,state)};
const section=()=>exam.sections[state.section];
const question=()=>section().questions[state.pos];
function dialog(title,body){modal.innerHTML=`<div class="dialog-heading"><h2 id="dialog-title">${title}</h2><button onclick="ACTLab.close()" aria-label="Close">×</button></div>${body}`;if(!modal.open)modal.showModal()}
function close(){if(modal.open)modal.close()}
let toastTimer;function notify(s){const el=document.getElementById('act-toast');el.textContent=s;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),5000)}
function scoreSection(sec,answers){const attempted=sec.questions.some(q=>answers[q.id]);const raw=sec.questions.filter(q=>q.scored&&answers[q.id]===q.answer).length;return {id:sec.id,title:sec.title,raw,scored:sec.questions.filter(q=>q.scored).length,correct:sec.questions.filter(q=>answers[q.id]===q.answer).length,total:sec.questions.length,scale:attempted?sec.curve[raw]:null}}
function score(data,st){const sections=st.order.map(i=>scoreSection(data.sections[i],st.answers));const subjects=data.format==='historical'?['english','math','reading','science']:['english','math','reading'];const core=subjects.map(k=>sections.find(s=>s.id===k)?.scale);return {sections,format:data.format,composite:core.every(x=>Number.isFinite(x))?Math.round(core.reduce((a,b)=>a+b,0)/core.length):null}}
async function svgFile(file){if(!cache.has(file))cache.set(file,fetch(`${file}?v=${VERSION}`).then(r=>{if(!r.ok)throw Error('Question content could not be loaded.');return r.text()}).catch(e=>{cache.delete(file);throw e}));return cache.get(file)}
async function load(id,attempt){const r=await fetch(`act-data/${id}.json?v=${VERSION}`);if(!r.ok)throw Error('Unable to load this test. Please check your connection.');const d=await r.json();if(d.sections.length!==4||d.sections.some((s,i)=>s.id!==['english','math','reading','science'][i]||s.questions.length!==(d.format==='historical'?[75,60,40,40]:d.format==='released-scored'?[40,41,27,34]:[50,45,36,40])[i]||s.minutes!==(d.format==='historical'?[45,60,35,35]:d.format==='released-scored'?[28,45.5,30,34]:[35,50,40,40])[i]||s.questions.some(q=>q.options.length!==(d.format==='historical'&&s.id==='math'?5:4)||!q.options.some(o=>o.letter===q.answer))))throw Error('Test data failed validation.');
 if(attempt && !attempt.coinReview){
  for(const section of d.sections)for(const q of section.questions)if(q.priorAnswer)q.answer=q.priorAnswer;
 }
 return d}
function brand(){return `<div class="brand"><div class="brand-left"><a class="identity" href="index.html?s=act"><img src="assets/mg-mark.svg?v=20261127-ka4" alt="MG"><span><strong>MG Prep Lab</strong><small>ACT 模考中心</small></span></a><nav class="sub-programs" aria-label="切换板块"><a class="sub-prog is-sat" href="index.html?s=sat"><span class="dot"></span>SAT</a><a class="sub-prog is-act" href="index.html?s=act" aria-current="page"><span class="dot"></span>ACT</a><a class="sub-prog is-math" href="index.html?s=math"><span class="dot"></span>数学</a></nav></div><nav class="lab-links" aria-label="ACT 导航"><a class="lab-link current" href="act.html" aria-current="page">ACT 模考</a><a class="lab-link" href="index.html?s=act#lessons">课件</a><a class="lab-link" href="v2/account.html">我的成绩</a></nav></div>`}
function duration(minutes,english=false){const m=Math.floor(minutes),seconds=Math.round((minutes-m)*60);return english?`${m} min${seconds?' '+seconds+' sec':''}`:`${m} 分钟${seconds?' '+seconds+' 秒':''}`}
function testSpecs(t){return {counts:t.counts||[50,45,36,40],minutes:t.minutes||[35,50,40,40]}}
function testSchedule(t){const {counts,minutes}=testSpecs(t);return ['English','Math','Reading','Science'].map((name,i)=>`<span>${name} ${counts[i]} 题 · ${duration(minutes[i])}</span>`).join('')}
function testCard(t){const {minutes}=testSpecs(t),core=minutes.slice(0,3).reduce((a,b)=>a+b,0),released=t.format==='released-scored';return `<article class="test-card"><span class="eyebrow">${t.format==='historical'?'HISTORICAL ACT':released?'RELEASED ACT TEST':'ENHANCED ACT'}</span><h2>${esc(t.title)}</h2><p>原卷号 ${esc(t.form)} · ${t.format==='historical'?'历年真题 · 四科综合分':released?'真题计分题版':'官方新版练习'}</p><div class="schedule">${testSchedule(t)}</div><p>三科 ${duration(core)}；含科推 ${duration(core+minutes[3])}<br><small>以上均不含 15 分钟休息${released?'；按原卷调整练习时长':''}</small></p><button class="primary" onclick="ACTLab.setup('${t.id}')">选择模考模式 →</button></article>`}
function home(){dismissCalculator();document.body.classList.remove('in-exam');screen='home';token++;document.body.classList.remove('review-mode');removeReader();const draft=read(KEY,null),history=read(HISTORY,[]);app.innerHTML=`<div class="landing catalog-page act-catalog">${brand()}<section class="hero"><div class="eyebrow">ACT · PRACTICE TESTS</div><h1>ACT 模考</h1><p>按各套原卷的题量与时间完成练习。选择完整模考或单科训练，历年卷按原卷四科计综合分。</p></section><ol class="mg-timeline act-timeline" aria-label="考试流程"><li><small>English</small><strong>35 min</strong><span>语法 · 50 题</span></li><li><small>Mathematics</small><strong>50 min</strong><span>数学 · 45 题</span></li><li class="break"><small>Break</small><strong>15 min</strong></li><li class="math"><small>Reading</small><strong>40 min</strong><span>阅读 · 36 题</span></li><li class="math"><small>Science · 可选</small><strong>40 min</strong><span>科推 · 40 题</span></li></ol><p class="mg-timeline-note">上方为新版标准练习卷流程；J08/J01 使用原卷计分题版题量与时长，详见套卷卡片。完整模考默认倒计时；正计时训练可以暂停。本期不含作文。</p><div class="list-head"><h2>选择套卷 · Practice Tests</h2><p>完整模考或单科训练</p></div>${draft&&draft.phase!=='done'?`<div class="resume"><div><strong>${esc(draft.title)} · 有未完成的练习</strong><p class="muted">${draft.mode==='timed'?'倒计时离开页面后仍继续。':'训练进度保存在当前浏览器。'}</p></div><button class="primary" onclick="ACTLab.resume()">继续练习 →</button></div>`:''}<div class="test-cards">${manifest.map(testCard).join('')}</div><section class="history"><h2>模考记录</h2><p class="muted">${MG.user?'新成绩会同步到当前账号；点击顶部「我的成绩」查看跨设备记录。':'访客记录只保存在当前浏览器。开始前登录，可同步之后的新成绩。'}</p>${history.length?history.map((h,i)=>`<div class="history-item"><span><strong>${esc(h.title)}</strong><br><small>${new Date(h.finished).toLocaleString('zh-CN')} · ${h.mode==='timed'?'倒计时模考':'正计时训练'}</small></span><span>${h.summary.composite==null?'分科练习成绩':'综合练习分 '+h.summary.composite+' / 36'}</span><button onclick="ACTLab.history(${i})">查看成绩</button></div>`).join(''):'<p class="muted">完成练习后，可在这里查看成绩、错题和逐题用时。</p>'}</section><p class="footer-note">独立备考平台，非 ACT 官方考试系统。包含官方练习卷及已发行真题计分题版；评分依据各卷答案与换分表（25MC2–25MC4 使用 PrepSharp 整理表）。<a href="https://www.act.org/content/act/en/products-and-services/the-act/test-preparation/free-act-test-prep.html" target="_blank" rel="noopener">官方来源</a></p></div>`}
function setup(id){const t=manifest.find(t=>t.id===id),draft=read(KEY,null);dialog(t.title,`<p>原卷号 ${t.form}。请选择本次练习范围与计时方式。</p><div class="schedule">${testSchedule(t)}</div>${t.format==='released-scored'?'<p>本卷仅含发行的计分题，按原卷建议时长练习。</p>':t.format==='scanned-practice'?'<p>文字题支持拖选高亮；扫描区域可放大查看。</p>':''}<label class="field">练习范围<select id="scope"><option value="full">完整模考 · English / Math / Reading${t.format==='historical'?' / Science':''}</option><option value="english">English · 语法</option><option value="math">Mathematics · 数学</option><option value="reading">Reading · 阅读</option><option value="science">Science · 科推</option></select></label><label class="check"><input id="science" type="checkbox" checked ${t.format==='historical'?'disabled':''}>完整模考加入 Science 科推</label><label class="field">计时方式<select id="timer-mode"><option value="timed">倒计时 · 模拟考试</option><option value="practice">正计时 · 自主训练，可暂停</option></select></label><p class="muted">倒计时模式离开页面后仍继续，到时自动提交该科，不能返回已结束的科目。数学后的 15 分钟休息可提前结束，直接进入阅读。</p>${draft&&draft.phase!=='done'?'<p class="error">开始新练习会替换尚未完成的这一次。已完成的成绩不受影响。</p>':''}<div class="actions"><button onclick="ACTLab.close()">取消</button><button class="primary" onclick="ACTLab.start('${id}',document.getElementById('scope').value,document.getElementById('science').checked,document.getElementById('timer-mode').value)">准备开始 →</button></div>`);document.getElementById('scope').onchange=e=>document.getElementById('science').closest('label').hidden=e.target.value!=='full'}
async function start(id,scope='full',science=true,mode='timed'){await MG.ready;close();app.innerHTML='<p class="loading">Loading test and preparing content…</p>';try{exam=await load(id);const order=scope==='full'?[0,1,2,...(science||exam.format==='historical'?[3]:[])]:[exam.sections.findIndex(s=>s.id===scope)];if(order.some(i=>i<0))throw Error('Invalid section.');const files=new Set();for(const i of order){for(const q of exam.sections[i].questions){if(!q.stemHtml)files.add(q.visual.file);const passage=exam.passages[q.passage];if(passage && !passage.html)for(const part of passage.parts)files.add(part.file)}}await Promise.all([...files].map(svgFile));state={version:1,coinReview:true,accountId:MG.user?.id||null,id:crypto.randomUUID(),exam:id,title:exam.title,form:exam.form,mode,scope,order,orderPos:0,section:order[0],pos:0,phase:'ready',answers:{},flags:{},excluded:{},notes:{},times:{},results:[],started:Date.now(),elapsed:0,paused:false};save();screen='exam';ready()}catch(e){home();dialog('Unable to Start',`<p class="error">${esc(e.message)}</p>`)}}
function ready(){document.body.classList.add('in-exam');screen='exam';app.innerHTML=`<section class="center" lang="en"><span class="eyebrow">${esc(state.title)} · ${state.form}</span><h1>Before You Begin</h1><p>${state.scope==='full'?(exam.format==='released-scored'?'Released Scored-Item Practice':'Full-Length Practice'):section().title+' Section Practice'} · ${state.mode==='timed'?'Timed Test':'Count-up Practice'}</p><p>${state.order.map(i=>`${exam.sections[i].title}: ${exam.sections[i].questions.length} questions · ${duration(exam.sections[i].minutes,true)}`).join('<br>')}</p><ul><li>Work only in the current section. You cannot return to a section after it ends.</li><li>Select an answer, eliminate choices, and flag questions to review.</li><li>${exam.format==='historical'?'Use the booklet page selector to view adjoining passages and figures.':exam.format==='scanned-practice'?'You can highlight selectable text and zoom in on scanned material.':'Text can be selected and highlighted.'} Use Zoom to enlarge text, formulas, and figures.</li><li>A calculator is permitted for Mathematics only. Have your permitted calculator ready.</li>${state.order.includes(1)&&state.order.includes(2)?'<li>A 15-minute break follows Mathematics.</li>':''}<li>Answers and scores are shown after your selected test is complete.</li><li>${state.mode==='timed'?'The timer keeps running when the page is hidden or closed. It starts on the section directions screen.':'Practice time counts while this page is visible. You can pause practice.'}</li></ul><p class="muted">Independent ACT practice simulation. ${MG.user?'Your completed results sync to your account; unfinished work stays on this device.':'Guest work is saved only in this browser.'}</p><div class="actions"><button onclick="ACTLab.home()">Back to Tests</button><button class="primary" onclick="ACTLab.begin()">Begin Test</button></div></section>`}
function enter(orderPos,at=Date.now()){state.orderPos=orderPos;state.section=state.order[orderPos];state.pos=0;state.phase='section';state.elapsed=0;state.paused=false;state.sectionStarted=at;state.deadline=at+section().minutes*60000;state.warned=false;state.showDirections=true;hiddenTimer=false;lastTick=Date.now();save()}
function begin(){if(state?.phase!=='ready')return;enter(0);render()}
function endSection(at=Date.now()){dismissCalculator();const s=section();state.results.push({section:state.section,seconds:state.mode==='timed'?Math.max(0,Math.min((at-state.sectionStarted)/1000,s.minutes*60)):state.elapsed});if(state.orderPos+1>=state.order.length){complete(at);return}if(state.section===1&&state.order[state.orderPos+1]===2){state.phase='break';state.breakDeadline=at+900000;state.showDirections=false;state.paused=false}else enter(state.orderPos+1,at);save()}
function uploadResult(){if(!MG.user||state.accountId!==MG.user.id)return;const row={id:state.id,kind:'act-mock',exam:state.form,started:new Date(state.started).toISOString(),submitted:new Date(state.finished).toISOString(),mode:state.mode,summary:{...state.summary,scope:state.scope},items:state.order.flatMap(i=>exam.sections[i].questions.map(q=>({id:q.id,number:q.number,section:exam.sections[i].title,answer:state.answers[q.id]||null,expected:q.answer,correct:state.answers[q.id]===q.answer,seconds:Math.round(state.times[q.id]||0),scored:q.scored})))};MG.submit(row).catch(e=>{document.getElementById('storage-note').textContent=e.message})}
function complete(at){state.phase='done';state.finished=at;state.summary=score(exam,state);const hs=read(HISTORY,[]);if(!hs.some(h=>h.id===state.id)){hs.unshift(JSON.parse(JSON.stringify(state)));write(HISTORY,hs.slice(0,20))}save();uploadResult()}
function settle(now=Date.now()){if(!state)return false;let changed=false;for(let i=0;i<6;i++){if(state.phase==='section'&&state.mode==='timed'&&now>=state.deadline){endSection(state.deadline);changed=true}else if(state.phase==='break'&&now>=state.breakDeadline){enter(state.orderPos+1,state.breakDeadline);changed=true}else break}return changed}
function tick(){const now=Date.now(),dt=Math.max(0,Math.min(2,(now-lastTick)/1000));lastTick=now;if(!state||screen!=='exam')return;if(settle(now)){close();render();return}if(state.phase==='section'&&!state.paused&&!document.hidden){state.elapsed+=dt;if(!state.showDirections)state.times[question().id]=(state.times[question().id]||0)+dt;save()}const el=document.getElementById('timer');if(el){const remaining=state.phase==='break'?(state.breakDeadline-now)/1000:state.mode==='timed'?(state.deadline-now)/1000:state.elapsed;el.textContent=el.hasAttribute('data-item-clock')?itemClock(remaining):clock(remaining);el.closest('.clock')?.classList.toggle('warning',state.mode==='timed'&&remaining<=300);if(state.phase==='section'&&state.mode==='timed'&&remaining<=300&&!state.warned){state.warned=true;hiddenTimer=false;el.classList.remove('hidden');notify('5 minutes remaining in this section.');save()}}}
function guard(){if(screen!=='exam'||state?.phase!=='section'||state.paused||state.showDirections)return false;if(settle()){render();return false}return true}
function instructions(){const s=section();return `<h2>${s.title} Test</h2><p><strong>${s.questions.length} questions · ${duration(s.minutes,true)}</strong></p><p>${s.id==='english'?'Read each passage and select the alternative that best answers each question. For questions referring to an underlined portion, “No Change” keeps the original text.':s.id==='math'?'Solve each problem and select the correct answer. Figures are not necessarily drawn to scale. Unless stated otherwise, figures lie in a plane, a line is straight, and average means arithmetic mean. A permitted calculator may be used.':s.id==='reading'?'Read each passage and select the best answer to each question. You may refer to the passages as often as necessary.':'Read the scientific information, tables, and figures, then select the best answer. You may refer to the information as often as necessary. A calculator is not permitted.'}</p><p>There is no penalty for guessing. Answer every question. Use Nav or the question numbers to review your answers within this section.</p>`}
function header(){return `<header class="exam-header" lang="en"><div class="exam-brand" title="MG ACT Prep Lab"><strong>MG <em>ACT</em></strong></div><div class="head-nav"><button onclick="ACTLab.jump(${state.pos-1})" ${state.pos===0||state.showDirections?'disabled':''}>Prev</button><button onclick="ACTLab.nextQuestion()" ${state.showDirections?'disabled':''}>Next</button><button onclick="ACTLab.menu()" ${state.showDirections?'disabled':''}>Nav</button></div><span class="exam-context">${section().title}</span>${state.showDirections?'':tools()}<button class="clock" onclick="ACTLab.hideTimer()" aria-label="Show or hide timer"><strong id="timer" class="${hiddenTimer?'hidden':''}">${clock(state.mode==='timed'?(state.deadline-Date.now())/1000:state.elapsed)}</strong></button></header>`}
function mathTools(){
 const scanned=exam.format==='scanned-practice' && !question().stemHtml;
 return `<div class="exam-tools math-tools"><details class="tools-menu"><summary aria-label="Tools" title="Tools" onmousedown="event.preventDefault()">⚒ ▾</summary>
 <div class="tools-dropdown" onclick="this.closest('details').open=false">
 <button aria-pressed="${eliminator}" onclick="ACTLab.toggleEliminator()">Answer Eliminator</button>
 <button aria-pressed="${mask}" onclick="ACTLab.toggleMask()">Answer Masking</button>
 <button onclick="ACTLab.calculator()">Desmos Graphing Calculator</button>
 <button ${scanned?'disabled':''} onmousedown="event.preventDefault()" onclick="ACTLab.annotate('highlight')">Highlighter</button>
 <button aria-pressed="${lineReader}" onclick="ACTLab.toggleReader()">Line Reader</button>
 <button onclick="ACTLab.zoomBy(.1)">Magnifier</button></div></details></div>`;
}
function tools(){const scannedOnly = exam.format==='scanned-practice' && !question().stemHtml && !exam.passages[question().passage]?.html;return `<div class="exam-tools"><details class="tools-menu"><summary onmousedown="event.preventDefault()">Tools ▾</summary><div class="tools-dropdown"><button onclick="ACTLab.zoomBy(.1)">Magnifier</button><button onclick="ACTLab.zoomBy(-.1)">Zoom out</button><button onclick="ACTLab.zoomBy(0)">Reset zoom</button><button onclick="ACTLab.clearNotes()">Clear Highlight</button><button ${scannedOnly?'disabled title="Text selection is unavailable on scanned pages."':''} onmousedown="event.preventDefault()" onclick="ACTLab.annotate('highlight')">Highlighter</button><button ${scannedOnly?'disabled title="Text selection is unavailable on scanned pages."':''} onmousedown="event.preventDefault()" onclick="ACTLab.annotate('underline')">Underline</button><button aria-pressed="${lineReader}" onclick="ACTLab.toggleReader()">Line Reader</button><button aria-pressed="${eliminator}" onclick="ACTLab.toggleEliminator()">Answer Eliminator</button><button aria-pressed="${mask}" onclick="ACTLab.toggleMask()">Answer Masking</button><hr><button onclick="ACTLab.directions()">Directions</button>${section().id==='math'?'<button onclick="ACTLab.calculator()">Calculator</button>':''}${state.mode==='practice'?'<button onclick="ACTLab.pause()">Pause Practice</button>':''}<button onclick="ACTLab.fullscreen()">Full Screen</button><button onclick="ACTLab.leave()">Save & Exit</button></div></details><div class="zoom-controls"><button onclick="ACTLab.zoomBy(-.1)" aria-label="Zoom out">−</button><button onclick="ACTLab.zoomBy(0)" aria-label="Reset zoom">↻</button><button onclick="ACTLab.zoomBy(.1)" aria-label="Zoom in">+</button></div><button onclick="ACTLab.clearNotes()">Clear Highlight</button><button onclick="ACTLab.confirmEnd()">✖ End Section</button></div>`}
function toggleEliminator(){eliminator=!eliminator;render(scrollState());notify(eliminator?'Answer Eliminator: click an option to cross it out.':'Answer selection restored.')}
function sourceParts(parts,area){return parts.map((p,i)=>`<div class="source-part${p.raster?' raster':''}${p.wide?' wide':''}" style="--pw:${p.box[2]}" data-area="${area}" data-part="${i}"><p class="muted">Loading ${area==='passage'?'passage':'question'}…</p></div>`).join('')}
function passageContent(q,parts) {
 if(exam.format==='historical'){
   const sec=exam.sections.find(s=>s.id===q.passage);
   const pages=Array.from({length:sec.lastPage-sec.firstPage+1},(_,i)=>sec.firstPage+i);
   const imagePath=page=>'act-data/'+exam.id+'/page-'+String(page).padStart(2,'0')+'.jpg';
   return `<label>Original booklet · <select aria-label="Booklet page" onchange="this.parentElement.nextElementSibling.src=this.value">${pages.map(page=>`<option value="${imagePath(page)}" ${page===q.bookPage?'selected':''}>Page ${page-sec.firstPage+1} / ${pages.length}</option>`).join('')}</select></label><img class="booklet-page" alt="${sec.title} original booklet" src="${imagePath(q.bookPage)}">`;
 }
 const html=exam.passages[q.passage]?.html;
 const legacyNotes=(state.notes[q.id]||[]).some(note=>note.area==='passage' && Array.isArray(note.rects));
 if(!html || legacyNotes)return sourceParts(parts,'passage');
 return `<article class="native-passage" data-area="passage" data-part="0">${html}</article>`;
}
function questionContent(q, review=false) {
 // Retain the original coordinate system for highlights in earlier saved attempts.
 const legacyNotes=(state.notes[q.id]||[]).some(note=>note.area==='question' && Array.isArray(note.rects));
 if (!q.stemHtml || legacyNotes) return sourceParts([q.visual],'question')+response(q,review);
 const choices=q.options.map(o=>{
  const selected=state.answers[q.id]===o.letter;
  const crossed=(state.excluded[q.id]||[]).includes(o.letter);
  return `<button type="button" class="native-option ${crossed?'eliminated':''}" data-letter="${o.letter}" aria-pressed="${selected}" ${review?'disabled':''} onclick="ACTLab.pick('${o.letter}')"><b>${o.letter}</b><span>${o.html}</span></button>`;
 }).join('');
 return `<div class="native-item" data-area="question" data-part="0"><div class="native-stem">${q.stemHtml}</div><div class="native-options ${mask?'masked':''}" role="group" aria-label="Answer choices">${choices}</div></div>`;
}
function pick(letter){if(eliminator)exclude(letter);else answer(letter)}
function nativeNotes(host,q){
 if(!CSS.highlights)return;
 const nodes=[],walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);
 for(let node;node=walker.nextNode();)nodes.push(node);
 for(const type of ['highlight','underline']){
  const highlights=new Highlight();
  for(const note of state.notes[q.id]||[]){
   if(note.area!==host.dataset.area||note.type!==type||!Number.isInteger(note.start))continue;
   let offset=0;
   for(const node of nodes){
    const end=offset+node.length;
    if(note.start<end&&note.end>offset){
     const range=document.createRange();
     range.setStart(node,Math.max(0,note.start-offset));
     range.setEnd(node,Math.min(node.length,note.end-offset));
     highlights.add(range);
    }
    offset=end;
   }
  }
  CSS.highlights.set((host.dataset.area==='passage'?'act-passage-':'act-')+type,highlights);
 }
}
function response(q,review=false){return `<div class="response-tools" role="group" aria-label="Answer choices">${q.options.map(o=>`<div class="response-option"><button ${review?'disabled':''} class="${state.answers[q.id]===o.letter?'selected':''} ${(state.excluded[q.id]||[]).includes(o.letter)?'eliminated':''}" aria-label="Select answer ${o.letter}" aria-pressed="${state.answers[q.id]===o.letter}" onclick="ACTLab.answer('${o.letter}')">${o.letter}</button>${review?'':`<button class="exclude" aria-label="Eliminate ${o.letter}" aria-pressed="${(state.excluded[q.id]||[]).includes(o.letter)}" onclick="ACTLab.exclude('${o.letter}')">×</button>`}</div>`).join('')}</div>`}
function footer(review=false){return `<footer class="exam-footer" lang="en">${review?'<button onclick="ACTLab.results()">Back to Results</button>':'<button onclick="ACTLab.menu()">Nav</button>'}<div class="question-strip">${(review?exam.sections[reviewSection]:section()).questions.map((q,i)=>`<button class="${state.answers[q.id]?'answered ':''}${(review?reviewPos:state.pos)===i?'current ':''}${state.flags[q.id]?'flagged':''}" onclick="ACTLab.${review?'review('+reviewSection+',':'jump('}${i})" aria-label="Question ${i+1}${state.flags[q.id]?', flagged':''}">${i+1}</button>`).join('')}</div>${review?'':`<button onclick="ACTLab.flag()">${state.flags[question().id]?'⚑ Flagged':'⚐ Flag'}</button>`}</footer>`}
function flowReading(pane){
 let paragraph;
 for(const line of pane.querySelectorAll('.source-line')){
   if(!paragraph || line.classList.contains('line-start') || line.previousElementSibling!==paragraph){
     paragraph=document.createElement('p');
     line.before(paragraph);
   }
   const span=document.createElement('span');
   span.title='Line '+line.dataset.line;
   while(line.firstChild)span.append(line.firstChild);
   const last=span.lastChild;
   if(last?.nodeType===Node.TEXT_NODE && last.textContent.endsWith('-')){
     // Keep character offsets stable for saved annotations.
     const hyphen=document.createElement('span');
     hyphen.hidden=true;
     hyphen.append(last.splitText(last.length-1));
     span.append(hyphen);
     if(/(?:dog|real|self|well|half)-$/i.test(span.textContent))hyphen.hidden=false;
   }else span.className='reading-word-gap';
   paragraph.append(span);
   line.remove();
 }
}
function addFigureZoom(pane){
 for(const img of pane.querySelectorAll('figure img')){
   const button=document.createElement('button');
   button.type='button';button.className='figure-zoom';
   button.setAttribute('aria-label','Zoom '+img.alt);
   const width=parseFloat(img.style.width);
   if(Number.isFinite(width) && img.style.width.endsWith('px'))img.style.width=`calc(${Math.round(width*.72)}px * var(--zoom))`;
   const table=/^Table/i.test(img.alt);
   if(!table)button.dataset.label='⊕  Zoom';
   button.onclick=()=>dialog(esc(img.alt),`<img style="width:100%;height:auto" src="${esc(img.src)}" alt="${esc(img.alt)}">`);
   img.before(button);
   if(table){button.classList.add('table-zoom');button.append(img)}
 }
}
function renderItem(q,parts,scrolls){
 const answered=section().questions.filter(item=>state.answers[item.id]).length;
 app.innerHTML=`<div class="act-player" data-section="${section().id}" lang="en">
 <header class="player-bar"><strong>MG ACT</strong>${section().id==='math'?mathTools():tools()}<details class="contrast-menu"><summary>Contrast</summary><button onclick="document.getElementById('act-app').classList.toggle('high-contrast')">Toggle high contrast</button></details>
 <span class="answer-count">Answered &nbsp;${answered} of ${section().questions.length}</span>
 <button class="clock" aria-label="Show or hide timer" onclick="ACTLab.hideTimer()"><span class="item-clock-label">${state.mode==='timed'?'Total time left':'Elapsed time'}</span> <span id="timer" data-item-clock class="${hiddenTimer?'hidden':''}">${itemClock(state.mode==='timed'?(state.deadline-Date.now())/1000:state.elapsed)}</span> ◷</button>
 <button onclick="ACTLab.confirmEnd()">End Section</button></header>
 <section class="player-card"><div class="item-bar">Item ${q.number}<button aria-pressed="${!!state.flags[q.id]}" onclick="ACTLab.flag()">⚑ Flag</button></div>
 <div class="workspace ${q.passage?'':'single-pane'}">${q.passage?`<section class="pane passage-pane" aria-label="Passage">${passageContent(q,parts)}</section>`:''}
 <section class="pane question-pane" aria-label="Question and answers">${q.introduction?`<p>${esc(q.introduction)}</p>`:''}${questionContent(q)}</section></div>
 <nav class="player-nav"><button ${state.pos===0?'disabled':''} onclick="ACTLab.jump(${state.pos-1})">❮ &nbsp; Prev</button><button onclick="ACTLab.nextQuestion()">Next &nbsp; ❯</button></nav></section>
 <aside><button aria-expanded="false" onclick="ACTLab.toggleIndex()">☰<small>Index</small></button></aside></div>`;
 const pane=app.querySelector('.passage-pane');
 for(const label of section().id==='english'?pane.querySelectorAll('sup'):[]){
   const marker=label.textContent.trim();
   const target=/^\d+$/.test(marker)?label.previousElementSibling:/^\[\d+\]$/.test(marker)?label.nextElementSibling:null;
   if(!target?.matches('u'))continue;
   label.hidden=true;
   if(parseInt(marker.replace('[',''),10)===q.number)target.classList.add('active-target');
 }
 if(!scrolls && pane){
   const target=pane.querySelector('.active-target');
   if(target)pane.scrollTop+=target.getBoundingClientRect().top-pane.getBoundingClientRect().top;
 }
 if(section().id==='reading' && pane && !/\blines?\s+\d/i.test(q.stemHtml||''))flowReading(pane);
 if(section().id==='science' && pane)addFigureZoom(pane);
 hydrate(q,parts,++token,scrolls);
 if(lineReader)addReader();
}
function render(scrolls){if(!state)return home();screen='exam';document.body.classList.remove('review-mode');removeReader();if(state.phase==='ready')return ready();if(state.phase==='done')return results();if(state.phase==='break')return breakScreen();if(state.paused){dismissCalculator();app.innerHTML=`<section class="center"><h1>Practice Paused</h1><p>Your answers are saved. The practice timer is paused.</p><button class="primary" onclick="ACTLab.pause()">Resume Practice</button></section>`;return}if(state.showDirections){app.innerHTML=header()+`<section class="center" lang="en">${instructions()}<p class="muted">${state.mode==='timed'?'Your section timer is running.':'Practice time is running.'}</p><div class="actions"><button class="primary" onclick="ACTLab.showQuestions()">Next → Questions</button></div></section>`;return}const q=question(),parts=q.passage?exam.passages[q.passage].parts:[];renderItem(q,parts,scrolls)}
function showQuestions(){if(state?.phase!=='section')return;if(settle())return render();state.showDirections=false;save();render()}
function svgCrop(source,part,unique){const doc=new DOMParser().parseFromString(source,'image/svg+xml');const svg=doc.documentElement;if(svg.tagName==='parsererror')throw Error('Invalid question graphic.');svg.setAttribute('viewBox',part.box.join(' '));svg.removeAttribute('width');svg.removeAttribute('height');svg.setAttribute('role','group');svg.setAttribute('aria-label','Original question content');
 // Drop text outside the crop. Keep the original positioning, glyphs, underlines, and vector artwork.
 const [x,y,w,h]=part.box;for(const t of [...svg.querySelectorAll('text')]){if(Number(t.getAttribute('font-size'))>24){t.remove();continue}const matrix=(t.getAttribute('transform')||'').match(/matrix\(([^)]+)\)/);const m=matrix?matrix[1].trim().split(/[ ,]+/).map(Number):[1,0,0,1,0,0];let keep=false;for(const sp of t.querySelectorAll('tspan')){const xs=(sp.getAttribute('x')||'0').trim().split(/[ ,]+/).map(Number),ys=(sp.getAttribute('y')||'0').trim().split(/[ ,]+/).map(Number);for(const xx of xs){const yy=ys[0],px=m[0]*xx+m[2]*yy+m[4],py=m[1]*xx+m[3]*yy+m[5];if(px>=x-2&&px<=x+w+2&&py>=y&&py<=y+h+3&&!part.exclude?.some(([a,b,c,d])=>px>=a&&px<a+c&&py>=b&&py<b+d)){keep=true;break}}}if(!keep)t.remove()}
 svg.querySelectorAll('[id]').forEach(el=>el.id=unique+el.id);svg.querySelectorAll('*').forEach(el=>[...el.attributes].forEach(a=>{if(a.value.includes('url(#'))el.setAttribute(a.name,a.value.replace(/url\(#/g,'url(#'+unique));else if((a.name==='href'||a.name==='xlink:href')&&a.value.startsWith('#'))el.setAttribute(a.name,'#'+unique+a.value.slice(1))}));
 // Suppress neighbouring question artwork when a wide passage spans both paper columns.
 for(const box of part.exclude||[]){const r=document.createElementNS(NS,'rect');['x','y','width','height'].forEach((k,i)=>r.setAttribute(k,box[i]));r.setAttribute('fill','white');svg.append(r)}return svg}
async function hydrate(q,parts,id,scrolls){for(const host of document.querySelectorAll('.native-item,.native-passage'))nativeNotes(host,q);const hosts=[...document.querySelectorAll('.source-part')];await Promise.all(hosts.map(async host=>{try{const part=host.dataset.area==='passage'?parts[Number(host.dataset.part)]:q.visual;const src=await svgFile(part.file);if(id!==token||!host.isConnected)return;const boxes=host.dataset.area==='passage'&&part.bands?part.bands:[part.box];const svgs=boxes.map((box,j)=>svgCrop(src,{...part,box},`act-${id}-${host.dataset.area}-${host.dataset.part}-${j}-`));host.replaceChildren(...svgs);await document.fonts.ready;if(id!==token||!host.isConnected)return;drawNotes(host,q);if(host.dataset.area==='question'){drawChoices(svgs[0],q);if(screen==='exam')choiceRadios(host,q)}}catch(e){if(id===token)host.innerHTML=`<div class="figure-error">${esc(e.message)} <button onclick="ACTLab.render()">Retry</button></div>`}}));if(id===token){document.querySelectorAll('.pane').forEach((p,i)=>{if(scrolls?.[i]){p.scrollTop=scrolls[i].top;p.scrollLeft=scrolls[i].left}});scrollQuestionStrip();await document.fonts.ready;}}
function scrollQuestionStrip(){
 const strip=document.querySelector('.question-strip'),current=strip?.querySelector('.current');
 if(!current)return;
 const visible=strip.getBoundingClientRect(),item=current.getBoundingClientRect();
 if(item.left<visible.left)strip.scrollLeft+=item.left-visible.left;
 else if(item.right>visible.right)strip.scrollLeft+=item.right-visible.right;
}
// Align to the printed answer letter, not the height of its click region.
// Tall fractions, diagrams and wrapped answers keep the same first-line anchor.
function choiceLetterCenter(svg,o){
 if(Number.isFinite(o.anchorY))return o.anchorY;
 const inverse=svg.getScreenCTM().inverse();
 for(const span of svg.querySelectorAll('text tspan')){
  const text=span.textContent||'',index=text.search(/\S/);
  if(index<0||text.slice(index,index+2)!==o.letter+'.')continue;
  const rect=span.getExtentOfChar(index),point=new DOMPoint(rect.x+rect.width/2,rect.y+rect.height/2).matrixTransform(span.getScreenCTM()).matrixTransform(inverse);
  if(point.x>=o.box[0]&&point.x<=o.box[0]+18&&point.y>=o.box[1]&&point.y<=o.box[1]+40)return point.y;
 }
 return o.box[1]+Math.min(o.box[3]/2,6);
}
function choiceRadios(host,q){
 const [x,y,w,h]=q.visual.box;host.classList.add('has-choice-radios');
 const svg=host.querySelector('svg');
 const rows=q.options.map(option=>({option,center:choiceLetterCenter(svg,option)}));
 for(const {option:o,center} of rows){
  const [ox,oy,ow,oh]=o.box;
  const neighbors=rows.filter(({option:n})=>n!==o&&n.box[0]<ox+ow&&n.box[0]+n.box[2]>ox);
  const previous=neighbors.filter(row=>row.center<center).sort((a,b)=>b.center-a.center)[0];
  const next=neighbors.filter(row=>row.center>center).sort((a,b)=>a.center-b.center)[0];
  // Keep the original answer area for tall diagrams while giving both printed letters room.
  const boundary=(original,upper,lower)=>Math.max(upper+(lower-upper)/3,Math.min(original,lower-(lower-upper)/3));
  const top=previous?boundary(oy,previous.center,center):Math.min(oy,center-2);
  const bottom=next?boundary(next.option.box[1],center,next.center):Math.max(oy+oh,center+2);
  const button=document.createElement('button');button.type='button';button.dataset.letter=o.letter;
  button.className='choice-radio choice-area'+(state.answers[q.id]===o.letter?' selected':'')+((state.excluded[q.id]||[]).includes(o.letter)?' eliminated':'');
  button.setAttribute('aria-label','Select answer '+o.letter);button.setAttribute('aria-pressed',String(state.answers[q.id]===o.letter));
  Object.assign(button.style,{left:((ox-x)/w*100)+'%',top:((top-y)/h*100)+'%',width:(ow/w*100)+'%',height:((bottom-top)/h*100)+'%'});
  button.style.setProperty('--radio-top',((center-top)/(bottom-top)*100)+'%');
  button.onclick=()=>{if(screen==='exam'&&question().id===q.id){if(eliminator)exclude(o.letter);else answer(o.letter)}};
  host.append(button);
 }
}
function drawChoices(svg,q){svg.querySelectorAll('.answer-overlay').forEach(e=>e.remove());for(const o of q.options){const excluded=(state.excluded[q.id]||[]).includes(o.letter);if(!excluded&&!mask)continue;const rect=document.createElementNS(NS,'rect');rect.classList.add('answer-overlay');['x','y','width','height'].forEach((k,i)=>rect.setAttribute(k,o.box[i]));rect.setAttribute('fill',mask?'#dce4ed':'#555');rect.setAttribute('fill-opacity',mask?'1':'.22');rect.setAttribute('stroke','none');svg.append(rect);if(excluded){const line=document.createElementNS(NS,'line');line.classList.add('answer-overlay');line.setAttribute('x1',o.box[0]);line.setAttribute('x2',o.box[0]+o.box[2]);line.setAttribute('y1',o.box[1]+o.box[3]/2);line.setAttribute('y2',o.box[1]+o.box[3]/2);line.setAttribute('stroke','#555');line.setAttribute('stroke-width','1');svg.append(line)}}}
function scrollState(){return [...document.querySelectorAll('.pane')].map(p=>({top:p.scrollTop,left:p.scrollLeft}))}
function answer(letter){if(!guard()||!question().options.some(o=>o.letter===letter))return;tick();state.answers[question().id]=letter;state.excluded[question().id]=(state.excluded[question().id]||[]).filter(x=>x!==letter);save();render(scrollState())}
function exclude(letter){if(!guard())return;const q=question(),arr=state.excluded[q.id]||[];state.excluded[q.id]=arr.includes(letter)?arr.filter(x=>x!==letter):[...arr,letter];if(state.excluded[q.id].includes(letter)&&state.answers[q.id]===letter)delete state.answers[q.id];save();render(scrollState())}
function flag(){if(!guard())return;state.flags[question().id]=!state.flags[question().id];save();render(scrollState())}
function jump(i){if(!guard()||i<0||i>=section().questions.length)return;tick();const old=question().passage,scrolls=scrollState();state.pos=i;save();close();render(section().id!=='english'&&old&&old===question().passage?[scrolls[0],{top:0,left:0}]:null)}
function nextQuestion(){if(!guard())return;if(state.pos===section().questions.length-1)menu();else jump(state.pos+1)}
function menu(){if(!guard())return;dialog('Item Navigation',`<p>${section().title} · Select a question to review.<br><small>Blue: answered · ⚑: flagged · Red: current question</small></p><div class="nav-grid">${section().questions.map((q,i)=>`<button class="${state.answers[q.id]?'answered ':''}${state.flags[q.id]?'flagged ':''}${i===state.pos?'current':''}" onclick="ACTLab.jump(${i})">${i+1}</button>`).join('')}</div><p>${section().questions.filter(q=>!state.answers[q.id]).length} unanswered questions</p><div class="actions"><button onclick="ACTLab.close()">Close</button><button class="primary" onclick="ACTLab.confirmEnd()">End Section</button></div>`)}
function toggleIndex(){
 if(!guard())return;
 const player=app.querySelector('.act-player');
 const toggle=player.querySelector('aside button');
 const previous=player.querySelector('.item-index');
 if(previous){previous.remove();toggle.setAttribute('aria-expanded','false');return}
 const panel=document.createElement('section');
 panel.className='item-index';
 panel.setAttribute('aria-label','Question index');
 const cards=section().questions.map((item,i)=>{
   const template=document.createElement('template');template.innerHTML=item.stemHtml||'';
   const preview=template.content.textContent.trim()||section().title+' question '+item.number;
   return `<button class="index-item" data-answered="${!!state.answers[item.id]}" data-flagged="${!!state.flags[item.id]}" aria-current="${i===state.pos}" onclick="ACTLab.jump(${i})"><strong>Item ${item.number}${state.flags[item.id]?' ⚑':''}</strong><span>${esc(preview)}</span></button>`;
 }).join('');
 panel.innerHTML=`<label>Filter By <select><option value="">All Questions</option><option value="unanswered">Unanswered</option><option value="answered">Answered</option><option value="flagged">Flagged</option></select></label><button class="index-info" onclick="ACTLab.sectionInfo()"><strong>Information</strong><span>${esc(section().title)} Test Directions</span></button><button class="index-info" onclick="ACTLab.directions()"><strong>Instructions</strong><span>${section().questions.length} questions · ${duration(section().minutes,true)}</span></button>${cards}`;
 if(section().id==='math')panel.insertAdjacentHTML('beforeend',`<details class="practice-controls"><summary>Practice controls</summary>
 <button onclick="ACTLab.zoomBy(-.1)">Zoom out</button><button onclick="ACTLab.zoomBy(0)">Reset zoom</button>
 <button onclick="ACTLab.clearNotes()">Clear Highlight</button><button onmousedown="event.preventDefault()" onclick="ACTLab.annotate('underline')">Underline</button>
 ${state.mode==='practice'?'<button onclick="ACTLab.pause()">Pause Practice</button>':''}
 <button onclick="ACTLab.fullscreen()">Full Screen</button><button onclick="ACTLab.leave()">Save &amp; Exit</button></details>`);
 panel.querySelector('select').onchange=e=>{
   const value=e.target.value;
   for(const card of panel.querySelectorAll('.index-item'))card.hidden=value==='flagged'?card.dataset.flagged!=='true':value!=='' && (card.dataset.answered==='true')!==(value==='answered');
 };
 player.querySelector('aside').before(panel);toggle.setAttribute('aria-expanded','true');
}
function confirmEnd(){if(!guard())return;const n=section().questions.filter(q=>!state.answers[q.id]).length;dialog('End This Section?',`<p>${n?`You have ${n} unanswered questions. `:''}You cannot return to this section after submitting.</p><div class="actions"><button onclick="ACTLab.menu()">Review Answers</button><button class="primary" onclick="ACTLab.submitSection()">Submit Section</button></div>`)}
function submitSection(){if(!guard())return;tick();close();endSection();render()}
function breakScreen(){removeReader();app.innerHTML=`<section class="center" lang="en"><span class="eyebrow">${esc(state.title)}</span><h1>Scheduled Break</h1><p>You have completed Mathematics. Reading begins automatically after this 15-minute break.</p><p lang="zh-CN">数学已交卷。你可以现在开始阅读，也可以休息至倒计时结束。${state.order.includes(3)?'阅读之后还有科学。':''}</p><div class="break-clock" id="timer">${clock((state.breakDeadline-Date.now())/1000)}</div><p>The break timer continues if you leave this page.</p><div class="actions"><button onclick="ACTLab.leave()">Save & Exit</button><button class="primary" onclick="ACTLab.skipBreak()">跳过休息，开始阅读</button></div></section>`}
function skipBreak(){if(state?.phase!=='break')return;if(!settle())enter(state.orderPos+1);render()}
function pause(){if(state?.phase!=='section'||state.mode!=='practice')return;tick();state.paused=!state.paused;lastTick=Date.now();save();render()}
function leave(){save();dialog('Save & Exit',`<p>Your answers are saved in this browser. ${state.mode==='timed'?'The countdown keeps running while you are away.':'Practice time pauses when you leave this test.'} Any scheduled break continues.</p><div class="actions"><button onclick="ACTLab.close()">Continue</button><button class="primary" onclick="ACTLab.close();ACTLab.home()">Return to Tests</button></div>`)}
async function resume(){await MG.ready;document.body.classList.add('in-exam');const draft=read(KEY,null);if(!draft||draft.phase==='done')return home();app.innerHTML='<p class="loading">Restoring your test…</p>';try{exam=await load(draft.exam,draft);state=draft;screen='exam';lastTick=Date.now();settle();render()}catch(e){home();dialog('Unable to Resume',`<p>${esc(e.message)}</p>`)}}
function hideTimer(){hiddenTimer=!hiddenTimer;document.getElementById('timer')?.classList.toggle('hidden',hiddenTimer)}
function sectionInfo(){dialog('Information',`<h3>${esc(section().title)} Test Directions</h3><p>Use Next and Prev to move between questions. Select Index to return to the instructions or jump to a question.</p>`)}
function directions(){dialog('Directions',instructions())}
function zoomBy(delta){zoom=delta===0?1:Math.max(.8,Math.min(2,Math.round((zoom+delta)*10)/10));document.documentElement.style.setProperty('--zoom',zoom);render(scrollState())}
function toggleMask(){mask=!mask;render(scrollState())}
function dismissCalculator(){document.querySelector('.graph-window')?.remove()}
function calculator(){
 if(!guard() || section().id!=='math')return;
 let box=document.querySelector('.graph-window');
 if(box){box.querySelector('iframe').hidden=false;box.querySelector('.graph-min').setAttribute('aria-label','Minimize');return}
 box=document.createElement('section');
 box.className='graph-window';box.setAttribute('aria-label','Desmos Graphing Calculator');
 box.innerHTML=`<div class="graph-title"><span>Desmos Graphing Calculator</span>
 <button type="button" class="graph-min" aria-label="Minimize">―</button><button type="button" aria-label="Close calculator">×</button></div>
 <iframe title="Desmos Graphing Calculator" src="https://www.desmos.com/testing/digital-act/graphing?lang=en&amp;embed" allow="fullscreen"></iframe>`;
 document.body.append(box);
 const title=box.querySelector('.graph-title'),frame=box.querySelector('iframe'),min=box.querySelector('.graph-min');
 min.onclick=()=>{frame.hidden=!frame.hidden;min.setAttribute('aria-label',frame.hidden?'Restore':'Minimize')};
 box.querySelector('[aria-label="Close calculator"]').onclick=()=>{dismissCalculator();app.querySelector('.math-tools summary')?.focus()};
 title.onpointerdown=e=>{
   if(e.button!==0 || e.target.closest('button'))return;
   const rect=box.getBoundingClientRect(),dx=e.clientX-rect.left,dy=e.clientY-rect.top;
   title.setPointerCapture(e.pointerId);
   title.onpointermove=event=>{
     box.style.left=Math.max(0,Math.min(innerWidth-box.offsetWidth,event.clientX-dx))+'px';
     box.style.top=Math.max(0,Math.min(innerHeight-box.offsetHeight,event.clientY-dy))+'px';
     box.style.right='auto';
   };
   title.onlostpointercapture=()=>{title.onpointermove=null};
 };
}
function fullscreen(){if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>notify('Full screen is unavailable in this browser.'))}
function addReader(){const r=document.createElement('div');r.className='line-reader';r.style.top='260px';document.body.append(r)}function removeReader(){document.querySelector('.line-reader')?.remove()}
function toggleReader(){lineReader=!lineReader;render(scrollState())}
document.addEventListener('pointermove',e=>{const r=document.querySelector('.line-reader');if(r)r.style.top=(e.clientY-26)+'px'});
function annotate(type){
 if(!guard())return;const sel=window.getSelection();if(!sel?.rangeCount||sel.isCollapsed)return notify('Select text in the passage or question first.');
 const range=sel.getRangeAt(0),a=range.startContainer.parentElement?.closest('.source-part,.native-item,.native-passage'),b=range.endContainer.parentElement?.closest('.source-part,.native-item,.native-passage');
 if(!a||!b||a!==b)return notify('Select text within one passage panel at a time.');
 if(a.matches('.native-item,.native-passage')){
  if(!CSS.highlights)return notify('This browser does not support text highlighting.');
  const before=document.createRange();before.selectNodeContents(a);before.setEnd(range.startContainer,range.startOffset);
  const start=before.cloneContents().textContent.length;
  (state.notes[question().id]??=[]).push({area:a.dataset.area,part:0,type,start,end:start+range.cloneContents().textContent.length});
  save();sel.removeAllRanges();nativeNotes(a,question());return;
 }
 // Each compact display band retains the original PDF coordinates, including saved highlights.
 const rects=[];
 for(const svg of a.querySelectorAll(':scope > svg')){
  const bounds=svg.getBoundingClientRect(),matrix=svg.getScreenCTM().inverse();
  const selectionRects=[];
  for(const span of svg.querySelectorAll('tspan'))for(const node of span.childNodes){
   if(node.nodeType!==Node.TEXT_NODE||!range.intersectsNode(node))continue;
   const selected=document.createRange();selected.selectNodeContents(node);
   if(range.startContainer===node)selected.setStart(node,range.startOffset);
   if(range.endContainer===node)selected.setEnd(node,range.endOffset);
   if(!selected.collapsed)selectionRects.push(...selected.getClientRects());
  }
  for(const r of selectionRects){
   const left=Math.max(r.left,bounds.left),right=Math.min(r.right,bounds.right),top=Math.max(r.top,bounds.top),bottom=Math.min(r.bottom,bounds.bottom);
   if(right<=left||bottom<=top)continue;
   const pt=svg.createSVGPoint();pt.x=left;pt.y=top;const p=pt.matrixTransform(matrix);pt.x=right;pt.y=bottom;const end=pt.matrixTransform(matrix);
   rects.push([p.x,p.y,end.x-p.x,end.y-p.y]);
  }
 }
 const note={area:a.dataset.area,part:Number(a.dataset.part),type,rects};(state.notes[question().id]??=[]).push(note);save();sel.removeAllRanges();drawNotes(a,question());
}
function drawNotes(host,q){
 for(const svg of host.querySelectorAll(':scope > svg')){
  svg.querySelectorAll('.annotation-overlay').forEach(n=>n.remove());
  for(const note of state.notes[q.id]||[]){
   if(!Array.isArray(note.rects)||note.area!==host.dataset.area||note.part!==Number(host.dataset.part))continue;
   for(const [x,y,w,h] of note.rects){
    const box=svg.viewBox.baseVal;if(y+h<box.y||y>box.y+box.height)continue;
    const el=document.createElementNS(NS,'rect');el.classList.add('annotation-overlay');el.setAttribute('x',x);el.setAttribute('y',note.type==='underline'?y+h-1:y);el.setAttribute('width',w);el.setAttribute('height',note.type==='underline'?1:h);el.setAttribute('fill',note.type==='underline'?'#2266b0':'#f5d526');el.setAttribute('fill-opacity',note.type==='underline'?'1':'.35');svg.append(el);
   }
  }
 }
}
function clearNotes(){if(!guard())return;state.notes[question().id]=[];save();render(scrollState())}
function sectionMisses(id){const sec=exam.sections.find(s=>s.id===id);return sec?sec.questions.filter(q=>!String(state.answers[q.id]??'').trim()).length:0}
function results(){uploadResult();document.body.classList.remove('in-exam');screen='results';token++;mask=false;removeReader();document.body.classList.remove('review-mode');const summary=score(exam,state);app.innerHTML=`<div class="landing catalog-page act-catalog">${brand()}<div class="eyebrow">TEST RESULTS · ${esc(state.form)}</div><h1>${esc(state.title)} · 练习成绩</h1><p class="muted">${state.mode==='timed'?'倒计时模考':'正计时训练'} · ${new Date(state.finished).toLocaleString('zh-CN')}</p><div class="score-grid ordered-act-scores">${['reading','english','math'].map(id=>summary.sections.find(s=>s.id===id)).filter(Boolean).map(s=>`<div class="score-box">${s.id==='math'?'Math':s.title}<strong>${s.scale??'—'}</strong><small>/ 36 · 计分题 ${s.raw} / ${s.scored}</small><small>答对 ${s.correct}/${s.total} · 错 ${s.total-s.correct} 题（含未作答 ${sectionMisses(s.id)} 题）</small></div>`).join('')}${state.scope==='full'?`<div class="score-box total-score">总分 · Composite<strong>${summary.composite??'—'}</strong><small>/ 36 · Reading + English + Math${exam.format==='historical'?' + Science':''}</small></div>`:''}</div>${summary.sections.filter(s=>s.id==='science').map(s=>`<div class="score-box science-score">Science · ${exam.format==='historical'?'科推':'科推单独计分'}<strong>${s.scale??'—'}</strong><small>/ 36 · 计分题 ${s.raw} / ${s.scored}</small><small>答对 ${s.correct}/${s.total} · 错 ${s.total-s.correct} 题（含未作答 ${sectionMisses(s.id)} 题）</small></div>`).join('')}<div class="notice">练习分依据本套卷的答案与换分表计算，不是官方考试成绩。不计分题仍参与练习正确率统计，但不用于换分。整科未作答时不生成该科分数；${exam.format==='historical'?'四科':'核心三科'}未全部作答时不生成综合分。</div><div class="actions"><button onclick="ACTLab.exportResult()">导出逐题记录 CSV</button><button class="primary" onclick="ACTLab.home()">返回模考列表</button></div><h2>分科回顾</h2><div class="table-wrap"><table><thead><tr><th>科目</th><th>答对 / 总题数</th><th>错题（含未作答）</th><th>未作答</th><th>计分题正确数</th><th>用时</th><th>回顾</th></tr></thead><tbody>${summary.sections.map((s,j)=>`<tr><td>${s.title}</td><td>${s.correct} / ${s.total}</td><td>${s.total-s.correct}</td><td>${sectionMisses(s.id)}</td><td>${s.raw} / ${s.scored}</td><td>${clock(state.results.find(r=>r.section===state.order[j])?.seconds||0)}</td><td><button onclick="ACTLab.review(${state.order[j]},0)">查看题目</button></td></tr>`).join('')}</tbody></table></div><h2>逐题记录</h2><div class="table-wrap"><table><thead><tr><th>科目 / 题号</th><th>作答</th><th>正确答案</th><th>结果</th><th>有效用时</th><th>计分状态</th></tr></thead><tbody>${state.order.flatMap(i=>exam.sections[i].questions.map((q,j)=>`<tr><td><button onclick="ACTLab.review(${i},${j})">${exam.sections[i].title} ${q.number}</button></td><td>${esc(state.answers[q.id]||'未作答')}</td><td>${q.answer}</td><td class="${state.answers[q.id]===q.answer?'correct':'incorrect'}">${state.answers[q.id]===q.answer?'正确':'错误'}</td><td>${clock(state.times[q.id]||0)}</td><td>${q.scored?'计分':'不计分题'}</td></tr>`)).join('')}</tbody></table></div><p class="footer-note">逐题用时只统计题目在当前可见页面上的时间，不含休息和后台停留。${MG.user?'成绩已加入云端同步队列，具体同步状态见页面顶部。':'访客成绩保存在当前浏览器。'}</p></div>`}
async function history(i){const h=read(HISTORY,[])[i];if(!h)return;try{exam=await load(h.exam,h);state=h;results()}catch(e){dialog('Unable to Load',`<p>${esc(e.message)}</p>`)}}
function review(i,pos){if(!state.order.includes(i)||pos<0||pos>=exam.sections[i].questions.length)return;screen='review';reviewSection=i;reviewPos=pos;mask=false;document.body.classList.add('review-mode');const s=exam.sections[i],q=s.questions[pos],parts=q.passage?exam.passages[q.passage].parts:[];app.innerHTML=`<div class="review-banner">${esc(state.title)} · ${state.form} · ${s.title} · Question ${q.number} · PDF page ${q.bookPage??q.visual.page}<br><strong>Correct Answer: ${q.answer}</strong> · Your Answer: ${esc(state.answers[q.id]||'Unanswered')} · ${q.scored?'Scored question':'Field-test question · not scored'}</div><div class="workspace reflection-review"><section class="pane question-pane">${q.passage?passageContent(q,parts):''}${q.introduction?`<p class="question-introduction">${esc(q.introduction)}</p>`:''}${questionContent(q,true)}<p class="muted">Answer verified against the original scoring key.</p><div class="actions"><button ${pos===0?'disabled':''} onclick="ACTLab.review(${i},${pos-1})">Prev</button><button ${pos===s.questions.length-1?'disabled':''} onclick="ACTLab.review(${i},${pos+1})">Next</button></div></section><section class="pane reflection-pane"><div id="question-reflection"></div></section></div>`+footer(true);hydrate(q,parts,++token);MGReflection.mount(document.getElementById('question-reflection'),{student:state.accountId,attempt:state.id,item:{id:q.id}})}
function exportResult(){const rows=[['Test','Form','Section','Question','Answer','Correct answer','Correct','Scored','Active seconds'],...state.order.flatMap(i=>exam.sections[i].questions.map(q=>[exam.title,exam.form,exam.sections[i].title,q.number,state.answers[q.id]||'',q.answer,state.answers[q.id]===q.answer?1:0,q.scored?1:0,Math.round(state.times[q.id]||0)]))];const csv='\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v).replace(/^[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`${exam.form}-results.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
document.addEventListener('keydown',e=>{if(screen!=='exam'||modal.open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||window.getSelection()?.toString())return;if(!guard())return;if(e.key==='ArrowRight'){e.preventDefault();nextQuestion()}else if(e.key==='ArrowLeft'){e.preventDefault();jump(state.pos-1)}else if(question().options.some(o=>o.letter===e.key.toUpperCase())){e.preventDefault();answer(e.key.toUpperCase())}});
document.addEventListener('visibilitychange',()=>{lastTick=Date.now();if(screen==='exam'&&settle())render()});window.addEventListener('pagehide',()=>{if(screen==='exam')save()});setInterval(tick,1000);
fetch(`act-data/manifest.json?v=${VERSION}`).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{manifest=data;MG.ready.then(home)}).catch(()=>{app.innerHTML='<p class="loading error">无法加载模考列表，请刷新重试。<br><a href="index.html">返回总站</a></p>'});
return {sectionInfo,toggleIndex,pick,toggleEliminator,home,setup,start,close,begin,showQuestions,render,resume,answer,exclude,flag,jump,nextQuestion,menu,confirmEnd,submitSection,skipBreak,pause,leave,hideTimer,directions,zoomBy,toggleMask,toggleReader,calculator,fullscreen,annotate,clearNotes,results,history,review,exportResult,score,scoreSection};
})();
