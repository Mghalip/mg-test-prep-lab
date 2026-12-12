const $=id=>document.getElementById(id);
const subjects=['AP 统计','AP 预微积分','AP 微积分 BC','SAT','ACT','普通统计','剑桥数学','几何'];
let buffer, catalog, start;
const storage=new Promise((resolve,reject)=>{
  const r=indexedDB.open('mg-local-library',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('packs');
  r.onsuccess=()=>resolve(r.result);
  r.onerror=()=>reject(r.error);
});
async function library(data){
  const db=await storage;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('packs',data?'readwrite':'readonly');
    const store=tx.objectStore('packs');
    const r=data?store.put(data,'current'):store.get('current');
    tx.oncomplete=()=>resolve(r.result);
    tx.onabort=()=>reject(tx.error);
  });
}
async function unzip([pos,size],buf=buffer,base=start){
  const stream=new Blob([new Uint8Array(buf,base+pos,size)]).stream();
  return new Response(stream.pipeThrough(new DecompressionStream('gzip'))).text();
}
async function loadPack(data,save){
  const offset=4+new DataView(data).getUint32(0,true);
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,offset-4)));
  if(info.version!==1||!info.items.length) throw Error();
  for(const [pos,size] of [...info.items.map(i=>i.data),...Object.values(info.assets)]){
    if(pos<0||size<1||offset+pos+size>data.byteLength)throw Error();
  }
  await unzip(info.items[0].data,data,offset);
  if(save)await library(data);
  buffer=data;catalog=info;start=offset;
  $('heading').textContent='我的课件库 · '+info.items.length;
  $('shelf').hidden=false;
  $('import').firstChild.nodeValue='更新课件包';
  $('msg').textContent='本机课件包 · '+info.date+' · 仅在这台设备保存';
  $('query').value='';
  render();
}
async function readItem(item,button){
  button.disabled=true;
  try {
    let html=await unzip(item.data);
    for(const [key,range] of Object.entries(catalog.assets)){
      if(!html.includes('mgasset:'+key))continue;
      const raw=await unzip(range);
      const tag=key.endsWith('.js')?'script':'style';
      const pattern=tag==='script'?'<script[^>]*src="mgasset:'+key+'".*?></script>':'<link[^>]*href="mgasset:'+key+'"[^>]*>';
      html=html.replace(new RegExp(pattern,'gi'),()=>'<'+tag+'>'+raw+'</'+tag+'>');
    }
    openDeck(html,item.name);
  }catch{button.textContent='无法读取，请重新导入 · '+item.name}
  finally{button.disabled=false}
}
function render(){
  const q=$('query').value.trim().toLowerCase().split(/\s+/);
  const list=$('list');list.replaceChildren();
  const items=catalog.items.filter(i=>q.every(t=>(i.subject+' '+i.group+' '+i.name).toLowerCase().includes(t)));
  const names=[...new Set([...subjects,...items.map(i=>i.subject)])];
  for(const name of names){
    const rows=items.filter(i=>i.subject===name);
    if(!rows.length)continue;
    const section=document.createElement('details');
    const title=document.createElement('summary');
    title.textContent=name+'　'+rows.length;
    section.append(title);section.open=!!q[0];
    let previous='';
    for(const row of rows){
      if(row.group&&row.group!==previous){
        const group=document.createElement('h3');group.textContent=row.group;
        section.append(group);
      }
      previous=row.group;
      const b=document.createElement('button');b.textContent=row.name;
      b.onclick=()=>readItem(row,b);section.append(b);
    }
    list.append(section);
  }
  if(!items.length)list.textContent='没有找到匹配的课件';
}
$('query').oninput=render;
$('pack').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 e.target.value='';
 if(!/\.mgpack$/i.test(f.name)){$('msg').textContent='请选择 .mgpack 文件';return}
 $('msg').textContent='正在导入，请稍候…';
 try{await loadPack(await f.arrayBuffer(),true);scrollTo(0,0)}
 catch{$('msg').textContent='导入失败，请确认课件包已下载，手机空间足够。'}
};
library().then(data=>data&&loadPack(data,false)).catch(()=>{$('msg').textContent='无法读取本机课件库，请重新导入。'});
