(function(){
const CFG='hamrah-sync',BASE='hamrah-sync-base';
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let busy=false,applying=false,timer,status='هنوز همگام نشده',again=false,cache={},checked='';
const pick=()=>JSON.parse(JSON.stringify({tasks:Object.fromEntries(S.tasks.map(t=>[t.id,t])),done:S.done,reminders:S.reminders||{}}));
function merge(local,remote,base){const out={};['tasks','done','reminders'].forEach(p=>{const l=local[p]||{},r=remote[p]||{},b=(base&&base[p])||{};out[p]={};
  new Set([...Object.keys(r),...Object.keys(l)]).forEach(k=>{const v=same(l[k],b[k])?r[k]:l[k];if(v!==undefined)out[p][k]=v})});return out}
const canon=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(x=>[x,v[x]])):v);
const enc=s=>{let b='';new TextEncoder().encode(s).forEach(c=>b+=String.fromCharCode(c));return btoa(b)};
const dec=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
function api(c,path,opt){const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),15000);return fetch('https://api.github.com/repos/'+c.repo+path,Object.assign({cache:'no-store',signal:ctl.signal},opt,{headers:Object.assign({Authorization:'Bearer '+c.token,Accept:'application/vnd.github+json'},opt&&opt.headers)})).then(async r=>{const body=r.status===304?'':await r.text();return {status:r.status,ok:r.ok,etag:r.headers.get('etag'),json:()=>JSON.parse(body)}}).finally(()=>clearTimeout(t))}
function show(t){status=t;const el=$('sync-status');if(el)el.textContent=t}
async function sync(){
  const c=read(CFG);if(!c)return;if(busy){again=true;return}busy=true;
  try{
    if(checked!==c.repo+c.token){
      const info=await api(c,'');if(!info.ok)throw Error(info.status===401?'توکن نامعتبر یا منقضی است.':'مخزن پیدا نشد یا دسترسی ندارید.');
      if(!(await info.json()).private)throw Error('مخزن باید خصوصی (Private) باشد.');
      checked=c.repo+c.token;cache={};
    }
    for(let n=0;n<3;n++){
      const got=await api(c,'/contents/data.json',cache.etag?{headers:{'If-None-Match':cache.etag}}:undefined);let remote={},sha;
      if(got.status===304){remote=cache.remote;sha=cache.sha}
      else if(got.ok){const j=await got.json();sha=j.sha;remote=JSON.parse(dec(j.content));cache={etag:got.etag,remote,sha}}
      else if(got.status!==404)throw Error('خطای GitHub: '+got.status);
      const snap=pick(),merged=merge(snap,remote,read(BASE));
      if(!sha||canon(merged)!==canon(remote)){
        const put=await api(c,'/contents/data.json',{method:'PUT',body:JSON.stringify({message:'sync',content:enc(JSON.stringify(merged)),sha})});
        cache={};if(put.status===409||put.status===422)continue;
        if(!put.ok)throw Error('نوشتن ممکن نشد؛ دسترسی Contents را Read and write کنید.');
      }
      const now=pick(),next=merge(now,merged,snap);
      localStorage.setItem(BASE,JSON.stringify(merged));
      if(canon(next)!==canon(now)){
        S.tasks=Object.values(next.tasks);S.done=next.done;S.reminders=next.reminders;
        applying=true;save();applying=false;
        if(view!=='assistant'&&view!=='settings')render();
      }
      show('همگام شد · '+new Date().toLocaleTimeString('fa-IR'));return;
    }
    throw Error('دوباره تلاش می‌شود.');
  }catch(e){show(e instanceof TypeError||e.name==='AbortError'?'اتصال برقرار نیست؛ بعداً خودکار تلاش می‌شود.':e.message)}
  finally{busy=false;if(again){again=false;setTimeout(sync,300)}}
}
const oldSave=save;
save=function(){oldSave();if(!applying){clearTimeout(timer);timer=setTimeout(sync,300)}};
const box='style="width:100%;box-sizing:border-box;font:inherit;direction:ltr;padding:10px;margin:4px 0;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink)"';
const oldSettings=views.settings;
views.settings=()=>{const c=read(CFG)||{};return `<div class="card"><h3>همگام‌سازی بین دستگاه‌ها</h3><p class="mut">نام کاربری/نام مخزن خصوصی و توکن GitHub را وارد کن. برنامه، تیک‌ها و یادآورها بین دستگاه‌هایی که همین اطلاعات را دارند مشترک می‌شوند.</p><input id="sync-repo" ${box} placeholder="username/hamrah-sync" value="${esc(c.repo||'')}" autocapitalize="off" autocorrect="off"><input id="sync-token" type="password" ${box} placeholder="github_pat_..." value="${esc(c.token||'')}"><p><button class="pri" data-sync="on">ذخیره و همگام‌سازی</button> <button data-sync="off">قطع همگام‌سازی</button></p><p id="sync-status" class="mut">${esc(c.repo?status:'خاموش')}</p></div>`+oldSettings()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-sync]');if(!b)return;
  if(b.dataset.sync==='off'){localStorage.removeItem(CFG);localStorage.removeItem(BASE);render();return}
  const repo=$('sync-repo').value.trim().replace(/^https:\/\/github\.com\//,'').replace(/\/$/,''),token=$('sync-token').value.trim();
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!token){show('نام مخزن و توکن را درست وارد کن.');return}
  if((read(CFG)||{}).repo!==repo)localStorage.removeItem(BASE);
  localStorage.setItem(CFG,JSON.stringify({repo,token}));show('در حال همگام‌سازی…');sync();});
setInterval(sync,5000);
addEventListener('online',sync);
document.addEventListener('visibilitychange',()=>sync());
addEventListener('load',sync);
render();
})();
