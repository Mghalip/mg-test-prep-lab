/* Student reflection and teacher-reviewed feedback. No automatic AI requests. */
window.MGReflection=(()=>{
 'use strict';
 const esc=MG.escape;
 const date=s=>new Date(s).toLocaleString('zh-CN');
 const cache=new Map();
 async function json(path){if(!cache.has(path))cache.set(path,fetch(path).then(r=>{if(!r.ok)throw Error('题目加载失败');return r.json()}).catch(e=>{cache.delete(path);throw e}));return cache.get(path)}
 async function source(row,item){
  if(row.kind==='sat-mock'){
   const d=await json(`mock-data/${encodeURIComponent(row.exam)}.json?v=20261124-all-papers`),q=d.modules.flatMap(m=>m.questions).find(q=>q.id===item.id);
   if(!q)throw Error('未找到原题');
   const choices=(q.options||[]).map(o=>`<div class="reflection-option"><span>${esc(o.letter)}.</span><div>${o.html}</div></div>`).join('');
   const prompt=q.mathHtml||(!q.visual&&!q.passageVisual?q.passage||'':'');
   const vectors=q.mathHtml?[]:(q.visual||q.passageVisual||[]);
   return {html:prompt+(q.stem||'')+choices,vectors:vectors.map(v=>({...v,file:'mock-data/'+v.file})),text:q.text||[q.passage,q.stem,...(q.options||[]).map(o=>o.letter+'. '+o.html)].join('\n')};
  }
  if(row.kind==='act-mock'){
   const manifest=await json('act-data/manifest.json'),test=manifest.find(t=>t.form===row.exam||t.id===row.exam);if(!test)throw Error('未找到套卷');
   const d=await json(`act-data/${test.id}.json`),q=d.sections.flatMap(s=>s.questions).find(q=>q.id===item.id);if(!q)throw Error('未找到原题');
   if(d.format==='historical'){
    const sec=d.sections.find(s=>s.id===q.passage);
    const pageUrl=page=>`act-data/${d.id}/page-${String(page).padStart(2,'0')}.jpg`;
    const pages=Array.from({length:sec.lastPage-sec.firstPage+1},(_,i)=>sec.firstPage+i);
    return {html:`<label>原题页 <select onchange="this.parentElement.nextElementSibling.src=this.value">${pages.map(n=>`<option value="${pageUrl(n)}" ${n===q.bookPage?'selected':''}>${n-sec.firstPage+1}</option>`).join('')}</select></label><img style="width:100%" src="${pageUrl(q.bookPage)}" alt="原卷题面">`,vectors:[],text:q.stemHtml};
   }
   return {html:q.introduction?`<p>${esc(q.introduction)}</p>`:'',vectors:[...(q.passage?d.passages[q.passage].parts:[]),q.visual],text:''};
  }
  if(row.kind==='sat-topic'){
   if(!cache.has('topic-script'))cache.set('topic-script',new Promise((resolve,reject)=>{if(typeof QUESTIONS!=='undefined')return resolve();const s=document.createElement('script');s.src='questions.js';s.onload=resolve;s.onerror=()=>{cache.delete('topic-script');reject(Error('题目加载失败'))};document.head.append(s)}));
   await cache.get('topic-script');const q=QUESTIONS.find(q=>q.id===item.id);if(!q)throw Error('未找到原题');
   const html=(q.passage||'')+'<p>'+q.stem+'</p>'+Object.entries(q.options).map(([k,v])=>`<p>${esc(k)}. ${v}</p>`).join('');return {html,vectors:[],text:html};
  }
  throw Error('暂不支持此练习类型');
 }
 async function question(host,row,item){
  host.textContent='正在加载原题…';const s=await source(row,item);if(!host.isConnected)return s;
  host.innerHTML=s.html;let n=0;
  for(const v of s.vectors){const r=await fetch(v.file+'?v=20261123-rw-proof');if(!r.ok)throw Error('原题图形加载失败');const doc=new DOMParser().parseFromString(await r.text(),'image/svg+xml'),svg=doc.documentElement;if(doc.querySelector('parsererror'))throw Error('原题图形格式错误');const prefix='reflection-'+crypto.randomUUID()+'-';svg.querySelectorAll('[id]').forEach(e=>e.id=prefix+e.id);svg.querySelectorAll('*').forEach(e=>[...e.attributes].forEach(a=>{if(a.value.includes('url(#'))e.setAttribute(a.name,a.value.replace(/url\(#/g,'url(#'+prefix));else if(['href','xlink:href'].includes(a.name)&&a.value.startsWith('#'))e.setAttribute(a.name,'#'+prefix+a.value.slice(1))}));for(const box of v.exclude||[]){const rect=doc.createElementNS('http://www.w3.org/2000/svg','rect');['x','y','width','height'].forEach((k,i)=>rect.setAttribute(k,box[i]));rect.setAttribute('fill','white');svg.append(rect)}svg.setAttribute('viewBox',v.box.join(' '));svg.setAttribute('width',v.box[2]);svg.setAttribute('height',v.box[3]);svg.setAttribute('role','img');svg.setAttribute('aria-label','原题文字、公式与图形');const wrap=document.createElement('div');wrap.className='reflection-source';wrap.append(document.importNode(svg,true));host.insertBefore(wrap,host.children[n++]||null);if(!host.isConnected)return s;}
  return s;
 }
 function draftKey(ctx,teacher){return `reflection-${teacher?'feedback':'draft'}:${ctx.student}:${ctx.attempt}:${ctx.item.id}`}
 async function mount(host,ctx){
  host.classList.add('reflection-panel');host.innerHTML='<p>正在读取思路分析…</p>';await MG.ready;
  if(!MG.user){host.innerHTML='<p>登录后完成的练习可提交思路分析。<a href="account.html">登录 / 注册</a></p>';return}
  const teacher=!!ctx.teacher&&MG.teacher,own=ctx.student===MG.user.id;
  if(!teacher&&!own){host.textContent='这条记录不属于当前账号。';return}
  if(!ctx.attempt){host.textContent='这条旧记录缺少云端编号，暂不能提交思路分析。';return}
  const key=draftKey(ctx,teacher);let reflection=null,feedback=[],loaded=false;
  host.innerHTML=`<h3>${teacher?'学生思路与教师反馈':'错题分析 · My reasoning'}</h3><p class="reflection-status" role="status"></p><div class="reflection-content"></div>`;
  const status=host.querySelector('.reflection-status'),body=host.querySelector('.reflection-content');
  function note(t){status.textContent=t}
  function feedbackHtml(){return feedback.map(f=>`<article class="reflection-feedback"><strong>教师反馈 · 分析第 ${f.revision} 版${reflection&&f.revision!==reflection.revision?'（旧版）':''}</strong><small>${esc(date(f.created_at))}</small><p>${esc(f.feedback)}</p><details><summary>查看本次反馈对应的学生原文</summary><p>${esc(f.mistake)}</p><p>${esc(f.reasoning)}</p></details></article>`).join('')||'<p class="muted">暂无教师反馈。</p>'}
  function render(){
   const saved=MG.read(key,null),revision=reflection?.revision||0;
   if(teacher){body.innerHTML=`${reflection?`<p>分析第 ${revision} 版 · ${esc(date(reflection.updated_at))}</p><h4>错因分析</h4><p class="reflection-text">${esc(reflection.mistake||'未填写')}</p><h4>解题思路</h4><p class="reflection-text">${esc(reflection.reasoning)}</p><form><label>教师反馈<textarea name="feedback" maxlength="8000" required rows="6" placeholder="指出思路中的问题，给出修改建议。">${esc(saved?.feedback||'')}</textarea></label><button class="primary" type="submit">发布反馈给学生</button></form>`:'<p>学生尚未提交这道题的思路分析。</p>'}<div>${feedbackHtml()}</div>`;
   }else{body.innerHTML=`<p>写下错因与重新解题的步骤，提交后教师可以查看。</p><form><label>错因分析<textarea name="mistake" maxlength="4000" rows="3" placeholder="我原来怎么想？错在哪里？">${esc(saved?.mistake??reflection?.mistake??'')}</textarea></label><label>我的解题思路<textarea name="reasoning" maxlength="8000" required rows="6" placeholder="逐步写出依据、推理或计算过程。">${esc(saved?.reasoning??reflection?.reasoning??'')}</textarea></label><button class="primary" type="submit" ${loaded?'':'disabled'}>提交思路给教师</button></form><p>已提交版本：${revision||'尚未提交'}</p>${feedbackHtml()}`;}
   const form=body.querySelector('form');if(!form)return;
   form.addEventListener('input',()=>{const value=Object.fromEntries(new FormData(form));const ok=MG.write(key,{...value,baseRevision:saved?.baseRevision??revision});note(ok?'草稿已保存在本机，尚未提交。':'本机草稿保存失败，请复制文字备份，保持页面打开。')});
   if(saved&&saved.baseRevision!==revision)note('发现本机草稿与已提交内容不同。请先复制草稿备份，再点“刷新分析与反馈”核对。');
   const reload=document.createElement('button');reload.type='button';reload.textContent='刷新分析与反馈';reload.onclick=()=>{if(confirm('将用已提交内容替换当前文字，未提交的本机草稿会清除。继续吗？')){MG.write(key,null);load()}};form.append(reload);
   form.onsubmit=async e=>{e.preventDefault();if(!loaded)return;const draft=MG.read(key,null);if(draft&&draft.baseRevision!==revision){note('版本冲突：请复制草稿备份，然后刷新分析与反馈再修改。');return}const buttons=[...form.querySelectorAll('button')],inputs=[...form.querySelectorAll('textarea')],draftAtSubmit=JSON.stringify(MG.read(key,null));buttons.forEach(b=>b.disabled=true);try{
    const values=Object.fromEntries(new FormData(form));inputs.forEach(e=>e.disabled=true);let result;
    if(teacher){if(!values.feedback.trim())throw Error('请填写反馈。');result=await MG.client.rpc('mg_publish_feedback',{p_student:ctx.student,p_attempt:ctx.attempt,p_question:ctx.item.id,p_revision:revision,p_feedback:values.feedback});}
    else {if(!values.reasoning.trim())throw Error('请填写解题思路。');await MG.sync();result=await MG.client.rpc('mg_save_reflection',{p_attempt:ctx.attempt,p_question:ctx.item.id,p_mistake:values.mistake,p_reasoning:values.reasoning,p_revision:revision});}
    if(result.error)throw result.error;const unchanged=JSON.stringify(MG.read(key,null))===draftAtSubmit;if(unchanged)MG.write(key,null);await load();note(unchanged?(teacher?'反馈已发布，学生可查看。':'思路已提交，教师可查看。'):'此前提交已保存；另有更新的本机草稿，请核对已提交内容后再提交。');
   }catch(error){note('提交失败，文字仍保留：'+(error.message||'请检查网络后重试。'))}finally{buttons.forEach(b=>b.disabled=false);inputs.forEach(e=>e.disabled=false)}};
  }
  async function load(){try{
   const filter=q=>q.eq('student_id',ctx.student).eq('attempt_id',ctx.attempt).eq('question_id',ctx.item.id);
   const [r,f]=await Promise.all([filter(MG.client.from('mg_reflections').select('*')).maybeSingle(),filter(MG.client.from('mg_feedback').select('*')).order('created_at',{ascending:false}).limit(20)]);
   if(r.error||f.error)throw r.error||f.error;reflection=r.data;feedback=f.data||[];loaded=true;if(!host.isConnected)return;note('');render();
  }catch{loaded=false;if(!host.isConnected)return;note('暂时无法读取分析。可能尚未安装思路分析数据库，或网络不可用。草稿可保存在本机，请稍后重试。');render();const retry=document.createElement('button');retry.textContent='重新连接';retry.onclick=load;body.append(retry)}}
  await load();
 }
 return {mount,question};
})();
