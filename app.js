{
/* ================= utilities ================= */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(n,d=0)=>Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:d,minimumFractionDigits:0});
const inr=n=>'₹'+num(Math.round(n||0));
const inr2=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const kgf=n=>num(Math.abs(n)<0.05?0:n,1)+' kg';
const pct=n=>n==null||isNaN(n)?'—':num(n,1)+'%';
const clone=o=>JSON.parse(JSON.stringify(o));
const TODAY=dstr(new Date());const YM=TODAY.slice(2,4)+TODAY.slice(5,7);
const fmtT=ts=>ts?new Date(ts).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
const fmtD=s=>{if(!s)return '—';const a=String(s).split('-');return new Date(+a[0],+a[1]-1,+a[2]).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})};
const img=u=>typeof u==='string'&&u.startsWith('data:image/')?u:'';
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
function toast(t,err){const d=document.createElement('div');d.textContent=t;if(err)d.className='e';$('#toast').append(d);while($('#toast').children.length>2)$('#toast').firstChild.remove();setTimeout(()=>d.remove(),err?6000:3500)}

/* ================= state & store ================= */
const COLLS=['settings','materials','customers','rolls','quotes','jobs','notifs','audit'];
let S=ls.get('mp-demo-v1',null)||buildSeed(TODAY,Date.now());S.audit=S.audit||{};Object.keys(S.jobs).forEach(k=>{S.jobs[k]=normJob(S.jobs[k])});
let db=null,mode='local',loaded=true,dbEmpty=false;
let me=USERS.find(u=>u.id===ls.get('mp-user','o1'))||USERS[0];
let view=location.hash.slice(1)||'';
const ui={period:'month',qf:null,photos:{},boardQ:'',jobQ:'',jobStage:'',invMat:'',repTab:'waste',modal:null,guide:false,demoJob:ls.get('mp-demo-job',''),shop:{}};
const ST=()=>S.settings.main||defaultSettings();
const cust=id=>S.customers[id]||{name:'Unknown customer',phone:''};
const matOf=id=>S.materials[id]||{id,name:id,rate:0,density:.95,unit:'gauge',history:[]};
const jobs=()=>Object.values(S.jobs).sort((a,b)=>b.createdAt-a.createdAt);
const can=st=>me.role==='admin'||STAGES[st].r===me.role;
const availRolls=mid=>Object.values(S.rolls).filter(r=>r.materialId===mid&&r.status==='Available'&&r.bal>0).sort((a,b)=>a.date<b.date?-1:1);
const avail=mid=>availRolls(mid).reduce((s,r)=>s+r.bal,0);
const nextId=(coll,prefix)=>{let n=0;Object.keys(S[coll]).forEach(k=>{if(k.startsWith(prefix)){const x=parseInt(k.slice(prefix.length),10);if(x>n)n=x}});return prefix+String(n+1).padStart(3,'0')};
const queues={};
function persist(){if(!db)ls.set('mp-demo-v1',S)}
function put(c,o){o=clone(o);S[c]={...S[c],[o.id]:o};
 if(db){const p=c+'/'+o.id;queues[p]=(queues[p]||Promise.resolve()).then(()=>db.doc(p).set(o)).catch(e=>toast('Could not save '+o.id+' ('+(e&&e.code||'error')+')',1))}else persist();schedule()}
function remove(c,id){const m={...S[c]};delete m[id];S[c]=m;if(db)db.doc(c+'/'+id).delete().catch(()=>{});else persist();schedule()}
function notify(to,j,text,extra){const id='N-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);put('notifs',Object.assign({id,ts:Date.now(),to,jobId:j?j.id:'',text,by:me.name},extra||{}))}
function custMsg(j,text){notify('customer',j,text,{cust:j.customerId})}
function log(j,text){j.timeline=j.timeline||[];j.timeline.push({ts:Date.now(),by:me.name,text});audit(text,j.id)}
function waLink(c,text){const d=String(c.phone||'').replace(/\D/g,'');return d?'https://wa.me/'+d+'?text='+encodeURIComponent(text):''}

/* shared database (falls back to this browser) */
(async()=>{let d=null;try{if(window.claude&&claude.use)d=await claude.use('db')}catch(e){}
 if(!d)return;db=d;mode='shared';loaded=false;S={settings:{},materials:{},customers:{},rolls:{},quotes:{},jobs:{},notifs:{},audit:{}};schedule();
 const fresh={};const timer=setTimeout(()=>{if(!loaded)toast('Shared data is taking a while to load…')},10000);
 COLLS.forEach(c=>db.collection(c).onSnapshot(snap=>{const m={};snap.docs.forEach(x=>{m[x.id]=c==='jobs'?normJob(x.data()):x.data()});S[c]=m;
  if(!snap.metadata.fromCache)fresh[c]=1;
  if(!loaded&&COLLS.every(k=>fresh[k])){loaded=true;clearTimeout(timer);dbEmpty=!Object.keys(S.jobs).length&&!Object.keys(S.materials).length}
  if(loaded&&Object.keys(S.materials).length)dbEmpty=false;schedule()},
  e=>{clearTimeout(timer);loaded=true;toast('Shared data unavailable ('+(e&&e.code)+') — showing nothing new',1);schedule()}));
})();
async function seedShared(){const seed=buildSeed(TODAY,Date.now());toast('Loading demo data…');
 for(const c of COLLS){for(const o of Object.values(seed[c]||{})){try{await db.doc(c+'/'+o.id).set(o)}catch(e){toast('Could not write demo data ('+(e&&e.code)+')',1);return}}}
 toast('Demo data loaded');}
let downloads=null;(async()=>{try{if(window.claude&&claude.use)downloads=await claude.use('downloads')}catch(e){}})();
async function exportCSV(name,rows){const csv=rows.map(r=>r.map(v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\n');
 if(downloads){try{await downloads.save({filename:name,data:csv});return}catch(e){}}
 try{await navigator.clipboard.writeText(csv);toast('CSV copied to clipboard — paste into Excel')}catch(e){toast('Export is not available in this view',1)}}
function readImg(file,max=640){return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=rej;fr.onload=()=>{const im=new Image();im.onerror=rej;im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.62))};im.src=fr.result};fr.readAsDataURL(file)})}

/* ================= navigation ================= */
const NAV={admin:['dashboard','insights','work','board','newquote','quotes','jobs','inventory','prices','catalogue','customers','reports','audit','alerts'],
 sales:['work','newquote','quotes','jobs','catalogue','customers','alerts'],stores:['work','inventory','board','jobs','alerts'],print:['work','board','alerts'],conv:['work','board','alerts'],pack:['work','board','alerts'],dispatch:['work','board','jobs','alerts'],customer:['shop','myorders','alerts']};
const VN={wa:'WhatsApp',live:'Live demo',audit:'Audit log',dashboard:'Overview',insights:'Insights',work:'My tasks',board:'Production board',newquote:'New quotation',quotes:'Quotations',jobs:'Orders & job cards',inventory:'Raw material & rolls',prices:'Prices & formula',catalogue:'Standard products',customers:'Customers',reports:'Reports',alerts:'Notifications',shop:'Order products',myorders:'My orders'};
const isPhone=()=>view==='wa'||view==='live';
const chanOf=u=>ls.get('mp-ch-'+u.id,u.role==='admin'?'web':'wa');
function navFor(){return chanOf(me)==='wa'?['wa','live']:[...NAV[me.role],'live']}
function allowed(v){return navFor().includes(v)}
function go(v){if(!allowed(v))v=navFor()[0];view=v;try{history.replaceState(null,'','#'+v)}catch(e){location.hash=v}render();window.scrollTo(0,0)}
window.addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(v&&v!==view&&allowed(v)){view=v;render()}});
function myNotifs(){return Object.values(S.notifs).filter(n=>me.role==='customer'?(n.to==='customer'&&n.cust===me.cust):me.role==='admin'?n.to!=='customer':n.to===me.role).sort((a,b)=>b.ts-a.ts)}
function unread(){const seen=ls.get('mp-seen-'+me.id,0);return myNotifs().filter(n=>n.ts>seen).length}
function taskCount(){return myTasks().length}

let pend=false;function schedule(){if(pend)return;pend=true;requestAnimationFrame(()=>{pend=false;render()})}
function render(){
 if(!allowed(view))view=navFor()[0];
 if(ui.userBuilt!==me.id){ui.userBuilt=me.id;$('#user').innerHTML=Object.keys(ROLES).map(r=>`<optgroup label="${esc(ROLES[r])}">${USERS.filter(u=>u.role===r).map(u=>`<option value="${u.id}" ${u.id===me.id?'selected':''}>${esc(u.name)}${r==='customer'?'':' · '+esc(ROLES[r])}</option>`).join('')}</optgroup>`).join('')}
 const ch=chanOf(me);$('#chan').innerHTML=[['wa','WhatsApp'],['web','Web']].map(c=>`<button data-act="chan" data-v="${c[0]}" class="${ch===c[0]?'on':''}" aria-pressed="${ch===c[0]}">${c[1]}</button>`).join('');
 $('#mode').textContent=mode==='shared'?'Shared live · all devices':'Saved on this device';$('#mode').className='chip';
 const last=Math.max(0,...Object.values(S.notifs).map(n=>n.ts||0));
 $('#period').textContent='Reporting period: '+(ui.period==='all'?'all time':ui.period==='month'?new Date().toLocaleDateString('en-IN',{month:'long',year:'numeric'}):'last '+ui.period+' days')+' · Last updated '+(last?fmtT(last):'—');
 const u=unread();$('#bellN').hidden=!u;$('#bellN').textContent=u;
 const tc=taskCount();
 $('#nav').innerHTML=`<div class="who"><b>${esc(me.name)}</b>${esc(ROLES[me.role])}</div>`+navFor().map(v=>`<a href="#${v}" data-act="go" data-v="${v}" class="${v===view?'on':''}">${VN[v]}${v==='work'&&tc?`<span>${tc}</span>`:v==='alerts'&&u?`<span>${u}</span>`:''}</a>`).join('');
 if(loaded&&isPhone()&&$('#phone')&&$('#phone').dataset.k===view+me.id){renderPhoneParts();if(ui.guide)renderGuide();return}
 const a=document.activeElement;
 if(!(a&&$('#main').contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName))){
  if(!loaded)$('#main').innerHTML='<div class="empty">Loading shared data…</div>';
  else{$('#main').innerHTML=(dbEmpty?setupBanner():'')+(VIEWS[view]||VIEWS.work)();if(isPhone())renderPhoneParts()}
 }
 if(ui.guide)renderGuide();
}
function setupBanner(){return `<div class="banner"><div style="flex:1"><b>The shared database is empty.</b><div class="small">Load the illustrative demo data (customers, rates, rolls and sample orders) so every team sees the same records.</div></div>${me.role==='admin'?'<button class="btn pri" data-act="seed">Load demo data</button>':'<span class="small">Ask an owner to load it.</span>'}</div>`}

/* ================= shared bits ================= */
function stageChip(j){const a=actual(j,ST());let t=STAGES[j.stage].n,c='';
 if(j.stage==='disp'&&a.dispatched)t='Partially dispatched';if(j.stage==='closed')c='ok';
 if(j.started&&(j.stage==='print'||j.stage==='cut'))t+=' · in progress';if(j.stage==='done')t=(j.dispatches||[]).every(d=>d.delivered)?'Delivered · to invoice':'Dispatched';if(j.stage==='roll'&&j.purchase&&j.purchase.status!=='Received')t+=' · awaiting material';
 const od=isOverdue(j);return `<span class="chip ${c||(od?'bad':'acc')}">${esc(t)}</span>${od?' <span class="chip bad">Overdue</span>':''}`}
function isOverdue(j){if(['done','closed'].includes(j.stage))return false;return j.delivery<TODAY}
function custStatus(j){const a=actual(j,ST());return ({roll:'Roll preparation',print:'Printing',cut:'Cutting',pack:'Packaging',disp:a.dispatched?'Partially dispatched':'Ready for dispatch',done:(j.dispatches||[]).every(d=>d.delivered)?'Delivered':'Dispatched — in transit',closed:'Delivered'})[j.stage]}
function track(j){const st=stagesFor(j),i=stageIdx(j);return `<div class="track">${st.map((s,k)=>`<span class="${k<i?'d':k===i?'c':''}">${k+1}. ${esc(STAGES[s].n)}</span>`).join('')}${i>=st.length?`<span class="c" style="background:var(--ok)">${j.stage==='closed'?'Closed':'Dispatched'}</span>`:''}</div>`}
function spec(j){return `${j.w}${+j.g1?'+'+j.g1:''}${+j.g2?'+'+j.g2:''} × ${j.l} in · ${j.gauge} ${matOf(j.materialId).unit==='gsm'?'GSM':'gauge'} · ${esc(j.design)} · ${j.colours?`print ${j.pf}+${j.pb}${j.printColour?' ('+esc(j.printColour)+')':''}`:'plain'}`}
function bagSVG(design,printed){const h=design==='Loop handle'?'<path d="M40 22 q20 -26 40 0" fill="none" stroke="currentColor" stroke-width="3"/>':design==='D-cut'?'<rect x="50" y="20" width="20" height="8" rx="4" fill="var(--soft)" stroke="currentColor" stroke-width="1.5"/>':design==='U-cut'||design==='W-cut'?'<path d="M30 10 v18 h12 v-18 M78 10 v18 h12 v-18" fill="none" stroke="currentColor" stroke-width="1.5"/>':'';
 return `<svg viewBox="0 0 120 110" aria-hidden="true" style="color:var(--mute)"><rect x="28" y="10" width="64" height="92" rx="3" fill="var(--panel)" stroke="currentColor" stroke-width="1.5"/>${h}${printed?'<circle cx="60" cy="62" r="14" fill="var(--acc)" opacity=".8"/><rect x="44" y="82" width="32" height="5" rx="2" fill="var(--acc)" opacity=".6"/>':''}</svg>`}
function kpi(l,v,e){return `<div class="kpi"><small>${esc(l)}</small><b>${v}</b>${e?`<em>${e}</em>`:''}</div>`}
function bars(rows,fmt,cls){const mx=Math.max(1,...rows.map(r=>r[1]));return rows.length?`<div class="bars">${rows.map(r=>`<div class="bar"><span>${esc(r[0])}</span><div class="t"><i class="${cls||''}" style="width:${Math.max(1,r[1]/mx*100)}%"></i></div><b>${fmt(r[1])}</b></div>`).join('')}</div>`:'<p class="muted small">No data yet for this period.</p>'}
function inPeriod(ts){if(ui.period==='all')return true;const d=new Date();let s;if(ui.period==='month')s=new Date(d.getFullYear(),d.getMonth(),1).getTime();else s=Date.now()-(+ui.period)*864e5;return ts>=s}

/* ================= views ================= */
const VIEWS={};
VIEWS.dashboard=()=>{
 const st=ST(),J=jobs().filter(j=>inPeriod(j.createdAt)),all=jobs();const A=new Map(all.map(j=>[j.id,actual(j,st)]));
 const open=all.filter(j=>j.stage!=='closed'),prod=all.filter(j=>['print','cut','pack'].includes(j.stage));
 const ready=all.filter(j=>['disp'].includes(j.stage));
 const dispatchedJ=all.filter(j=>(j.dispatches||[]).some(d=>inPeriod(d.ts)));
 const stock=Object.values(S.rolls).filter(r=>r.status==='Available').reduce((s,r)=>s+r.bal,0),stockV=Object.values(S.rolls).filter(r=>r.status==='Available').reduce((s,r)=>s+r.bal*r.rate,0);
 let cons=0,waste=0,pcs=0;J.forEach(j=>{const a=A.get(j.id);if(a.costed){cons+=a.consumed;waste+=a.waste;pcs+=a.goodPcs}});
 const est=J.reduce((s,j)=>s+j.est.price,0);const costed=J.filter(j=>A.get(j.id).costed);
 const rev=costed.reduce((s,j)=>s+A.get(j.id).revenue,0),cost=costed.reduce((s,j)=>s+A.get(j.id).cost,0);
 const estM=costed.reduce((s,j)=>s+j.est.price*j.est.margin/100,0),estR=costed.reduce((s,j)=>s+j.est.price,0);
 const byStage=ORDER.filter(s=>s!=='closed').map(s=>[STAGES[s].n,all.filter(j=>j.stage===s).length]).filter(r=>r[1]);
 const days=[];for(let i=13;i>=0;i--){const d=addDays(TODAY,-i);days.push([d,all.reduce((s,j)=>s+(j.conv&&j.conv.done&&dstr(new Date(j.conv.end))===d?j.conv.pcs:0),0)])}
 const mx=Math.max(1,...days.map(d=>d[1]));
 const months={};all.forEach(j=>{if(j.conv&&j.conv.done){const m=dstr(new Date(j.conv.end)).slice(0,7);months[m]=(months[m]||0)+j.conv.pcs}});
 const mach={};all.forEach(j=>{const c=j.conv;if(c&&c.done){mach[c.machine]=(mach[c.machine]||0)+c.pcs}const p=j.printing;if(p&&p.done){mach[p.machine]=(mach[p.machine]||0)+p.acceptedKg*1000/j.bagG}});
 const custV={};J.forEach(j=>{const n=cust(j.customerId).name;custV[n]=(custV[n]||0)+j.est.price});
 const wJobs=all.filter(j=>A.get(j.id).wastePct!=null).sort((a,b)=>a.createdAt-b.createdAt).slice(-8);
 const late=open.filter(j=>isOverdue(j)||(['pack','disp'].includes(j.stage)));
 return `<div class="head"><div><h2>Overview</h2><p>Live position of every order, roll and rupee across the factory.</p></div><div class="sp"><select data-act="period" aria-label="Period">${[['month','This month'],['30','Last 30 days'],['90','Last 90 days'],['all','All time']].map(o=>`<option value="${o[0]}" ${ui.period===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div></div>
 <div class="kpis">${kpi('Customer orders',J.length,'in period')}${kpi('Orders pending',open.filter(j=>j.stage==='roll').length,'roll preparation')}${kpi('In production',prod.length,'printing, cutting, packaging')}${kpi('Ready for dispatch',ready.length,'at dispatch')}${kpi('Orders dispatched',dispatchedJ.length,'in period')}
 ${kpi('Raw material stock',kgf(stock),inr(stockV)+' value')}${kpi('Material consumed',kgf(cons),'completed jobs')}${kpi('Production wastage',kgf(waste),pct(cons?waste/cons*100:null)+' of consumed')}${kpi('Finished bags',num(pcs),'QC-approved pieces')}${kpi('Estimated revenue',inr(est),'ex GST, orders in period')}${kpi('Actual order value',inr(rev),'produced / billed')}${kpi('Gross margin',pct(rev?(rev-cost)/rev*100:null),'est '+pct(estR?estM/estR*100:null))}</div>
 <div class="grid g2">
 <div class="card"><h3>Orders by production stage</h3><p class="small muted">Open jobs, all dates</p>${bars(byStage,v=>v)}</div>
 <div class="card"><h3>Daily bag output, last 14 days</h3><div class="cols">${days.map(d=>`<div title="${d[0]}: ${d[1]} pcs"><span>${d[1]?num(d[1]/1000,1)+'k':''}</span><i style="height:${d[1]/mx*100}%"></i><span>${d[0].slice(8)}</span></div>`).join('')}</div><p class="small muted">Monthly: ${Object.keys(months).sort().map(m=>esc(m)+' · '+num(months[m])+' pcs').join(' &nbsp; ')||'—'}</p></div>
 <div class="card"><h3>Material consumed vs good output</h3>${bars(wJobs.map(j=>[j.id.slice(-3)+' '+cust(j.customerId).name.split(' ')[0],A.get(j.id).consumed]),kgf,'m')}<p class="small muted" style="margin:10px 0 4px">Good bags as kg</p>${bars(wJobs.map(j=>[j.id.slice(-3)+' '+cust(j.customerId).name.split(' ')[0],A.get(j.id).goodPcs*A.get(j.id).bagG/1000]),kgf,'g')}</div>
 <div class="card"><h3>Wastage trend by job</h3><p class="small muted">Target ${pct(st.wastage)} (formula setting)</p>${bars(wJobs.map(j=>[j.id.slice(-3)+' · '+fmtD(dstr(new Date(j.conv.end))).slice(0,6),A.get(j.id).wastePct]),pct)}</div>
 <div class="card"><h3>Output by machine</h3><p class="small muted">Bag machines in pieces; printing machines in bag-equivalent pieces</p>${bars(Object.entries(mach).sort((a,b)=>b[1]-a[1]),v=>num(v))}</div>
 <div class="card"><h3>Customer-wise order value</h3>${bars(Object.entries(custV).sort((a,b)=>b[1]-a[1]),inr)}</div>
 <div class="card"><h3>Pending dispatch and overdue</h3>${late.length?`<table class="stack"><thead><tr><th>Job</th><th>Customer</th><th>Due</th><th>Stage</th></tr></thead><tbody>${late.map(j=>`<tr class="click" data-act="job" data-id="${j.id}"><td>${j.id}</td><td>${esc(cust(j.customerId).name)}</td><td>${fmtD(j.delivery)}</td><td>${stageChip(j)}</td></tr>`).join('')}</tbody></table>`:'<p class="muted">Nothing pending.</p>'}</div>
 <div class="card"><h3>Estimated vs actual margin</h3><p class="small muted">Completed production only</p>${costed.length?`<table class="stack"><thead><tr><th>Job</th><th class="n">Est.</th><th class="n">Actual</th><th class="n">Gap</th></tr></thead><tbody>${costed.map(j=>{const a=A.get(j.id),g=a.margin-j.est.margin;return `<tr class="click" data-act="job" data-id="${j.id}"><td>${j.id} · ${esc(cust(j.customerId).name)}</td><td class="n">${pct(j.est.margin)}</td><td class="n">${pct(a.margin)}</td><td class="n ${g<-2?'bad':'ok'}">${g>0?'+':''}${num(g,1)} pts</td></tr>`}).join('')}</tbody></table>`:'<p class="muted">No completed jobs in this period.</p>'}</div>
 </div>`};

VIEWS.insights=()=>{const st=ST(),all=jobs(),A=new Map(all.map(j=>[j.id,actual(j,st)])),out=[];
 const risk=all.filter(j=>!['done','closed'].includes(j.stage)&&j.delivery<=addDays(TODAY,2)&&stageIdx(j)<stagesFor(j).indexOf('pack'));
 risk.forEach(j=>out.push(['bad','Delivery at risk',`${j.id} for ${cust(j.customerId).name} is due ${fmtD(j.delivery)} and is still at ${STAGES[j.stage].n}.`,j.id]));
 all.filter(j=>A.get(j.id).wastePct>st.wastage+2).forEach(j=>out.push(['warn','Wastage above target',`${j.id} wasted ${pct(A.get(j.id).wastePct)} against a ${pct(st.wastage)} allowance (${kgf(A.get(j.id).waste)}). Bag machine: ${j.conv.machine}.`,j.id]));
 const m={};all.forEach(j=>{const a=A.get(j.id);if(a.wastePct!=null){const k=j.conv.machine;m[k]=m[k]||{w:0,c:0,n:0};m[k].w+=a.convWaste;m[k].c+=j.conv.inputKg;m[k].n++}});
 const mr=Object.entries(m).map(([k,v])=>[k,v.w/v.c*100,v.n]);const avg=mr.reduce((s,r)=>s+r[1],0)/(mr.length||1);
 mr.filter(r=>r[1]>avg+1.5).forEach(r=>out.push(['warn','Machine with higher conversion waste',`${r[0]} averages ${pct(r[1])} conversion waste over ${r[2]} job(s), against ${pct(avg)} across machines. Check die/punch settings and trim width.`]));
 all.forEach(j=>{const q=[];if(j.pqc&&+j.pqc.rejKg)q.push(kgf(j.pqc.rejKg)+' printed film');if(j.fqc&&+j.fqc.rejPcs)q.push(num(j.fqc.rejPcs)+' bags');const rw=(j.timeline||[]).filter(t=>/rework/i.test(t.text)).length;if(rw)q.push(rw+' rework loop(s)');if(q.length)out.push(['warn','Quality rejections',`${j.id}: ${q.join(', ')} rejected.`,j.id])});
 const need={};all.filter(j=>j.stage==='roll').forEach(j=>{const iss=(j.issues||[]).reduce((s,i)=>s+i.kg,0);need[j.materialId]=(need[j.materialId]||0)+Math.max(0,j.est.issueKg-iss)});
 Object.entries(need).forEach(([mid,n])=>{const av=avail(mid);if(n>av+0.5)out.push(['bad','Material shortage on confirmed orders',`${matOf(mid).name}: ${kgf(n)} still needed for open job cards, ${kgf(av)} available.`])});
 Object.values(S.materials).forEach(mt=>{const av=avail(mt.id);if(av<mt.reorder)out.push(['warn','Below reorder level',`${mt.name}: ${kgf(av)} in stock, reorder level ${kgf(mt.reorder)}.`])});
 all.filter(j=>A.get(j.id).margin!=null&&A.get(j.id).margin<j.est.margin-2).forEach(j=>out.push(['warn','Lower actual margin',`${j.id} (${j.product}) earned ${pct(A.get(j.id).margin)} against an estimated ${pct(j.est.margin)}.`,j.id]));
 const urg={};all.filter(j=>j.priority==='Urgent').forEach(j=>{urg[j.customerId]=(urg[j.customerId]||0)+1});Object.entries(urg).filter(e=>e[1]>=2).forEach(e=>out.push(['','Frequent urgent orders',`${cust(e[0]).name} has ${e[1]} urgent orders.`]));
 const sup={};Object.values(S.rolls).forEach(r=>{sup[r.supplier]=(sup[r.supplier]||0)+1});
 out.push(['','Supplier performance',`Not enough data yet: ${Object.entries(sup).map(e=>e[0]+' '+e[1]+' roll(s)').join(', ')} received, with no failed incoming QC recorded. Delivery lead times start counting once purchase orders are dated.`]);
 return `<div class="head"><div><h2>Insights</h2><p>Rule-based checks on the data entered in this app. They flag what the records show; they do not predict.</p></div></div>
 <div class="grid">${out.map(o=>`<div class="card" style="border-inline-start:4px solid var(--${o[0]||'line'})"><b>${esc(o[1])}</b><div>${esc(o[2])}</div>${o[3]?`<button class="btn sm" style="margin-top:8px" data-act="job" data-id="${o[3]}">Open ${o[3]}</button>`:''}</div>`).join('')||'<div class="empty">No issues found.</div>'}</div>`};

/* ---------- my tasks ---------- */
function myTasks(){const r=me.role;if(r==='customer')return [];
 if(r==='sales')return Object.values(S.quotes).filter(q=>['Sent','Customer request','Approved'].includes(q.status));
 const J=jobs().filter(j=>j.stage!=='closed'&&(r==='admin'?j.stage==='done':STAGES[j.stage].r===r||(r==='dispatch'&&j.stage==='done'&&(j.dispatches||[]).some(d=>!d.delivered))));
 if(r==='admin')return [...Object.values(S.quotes).filter(q=>q.status==='Needs approval'),...J];return J}
VIEWS.work=()=>{const r=me.role,T=myTasks();
 const qcard=q=>`<div class="card task"><div class="top"><b>${q.id} · ${esc(cust(q.customerId).name)}</b><span class="chip ${q.status==='Needs approval'?'warn':'acc'}">${esc(q.status)}</span></div><div>${esc(q.product)} · ${num(q.qty)} pcs · ${inr(q.calc.price)} ex GST · margin ${pct(q.calc.margin)}</div><div class="small muted">By ${esc(q.salesBy)} on ${fmtD(q.date)} · ${esc(q.source)}</div><div class="acts"><button class="btn sm pri" data-act="quote" data-id="${q.id}">Open quotation</button></div></div>`;
 const jcard=j=>{const a=actual(j,ST());return `<div class="card task ${j.priority==='Urgent'?'urgent':''}"><div class="top"><b>${j.id} · ${esc(cust(j.customerId).name)}</b><span>${stageChip(j)}</span></div><div>${esc(j.product)} · ${num(j.qty)} pcs</div><div class="small muted">${spec(j)} · due ${fmtD(j.delivery)}${j.priority==='Urgent'?' · <b class="bad">Urgent</b>':''}${j.stage==='disp'&&a.dispatched?` · ${num(a.dispatched)} sent, ${num((j.pack?j.pack.packedPcs:0)-a.dispatched)} to go`:''}</div><div class="acts"><button class="btn sm pri" data-act="job" data-id="${j.id}">${j.started||['print','cut'].indexOf(j.stage)<0?'Open and update':'Open and start'}</button></div></div>`};
 return `<div class="head"><div><h2>My tasks</h2><p>${r==='admin'?'Quotations waiting for approval and dispatched orders waiting to be invoiced.':r==='sales'?'Quotations waiting for the customer to confirm, and orders from the customer portal.':'Job cards at your stage. Job cards move Roll preparation → Printing → Cutting → Packaging → Dispatch (plain bags skip Printing); hand over and the next team is notified.'}</p></div>${r==='sales'||r==='admin'?'<div class="sp"><button class="btn pri" data-act="go" data-v="newquote">New quotation</button></div>':''}</div>
 ${T.length?`<div class="grid g3">${T.map(t=>t.calc?qcard(t):jcard(t)).join('')}</div>`:'<div class="empty">Nothing waiting for you right now.</div>'}
 ${r==='sales'?`<h3 style="margin:26px 0 10px">Orders I'm tracking</h3>${jobTable(jobs().filter(j=>j.salesBy===me.name&&j.stage!=='closed'))}`:''}
 ${r==='admin'?`<h3 style="margin:26px 0 10px">All open job cards</h3>${jobTable(jobs().filter(j=>j.stage!=='closed'))}`:''}`};

VIEWS.board=()=>{const q=ui.boardQ.toLowerCase();const J=jobs().filter(j=>j.stage!=='closed'&&(!q||(j.id+j.orderId+cust(j.customerId).name+j.product).toLowerCase().includes(q)));
 return `<div class="head"><div><h2>Production board</h2><p>Every open job card by stage. Click a card for details.</p></div></div><div class="search"><input type="search" placeholder="Search job, order, customer or product" value="${esc(ui.boardQ)}" data-in="boardQ"></div>
 <div class="board">${ORDER.filter(s=>s!=='closed').map(s=>{const L=J.filter(j=>j.stage===s);return `<div class="lane"><h4>${STAGES[s].n}<span class="muted">${L.length}</span></h4>${L.map(j=>`<button class="jc" data-act="job" data-id="${j.id}"><b>${j.id}</b><span>${esc(cust(j.customerId).name)}</span><span class="muted">${esc(j.product)} · ${num(j.qty)} pcs</span><span>${isOverdue(j)?'<span class="chip bad">Overdue</span>':`<span class="muted">Due ${fmtD(j.delivery)}</span>`} ${j.started?'<span class="chip ok">In progress</span>':''}${j.priority==='Urgent'?' <span class="chip bad">Urgent</span>':''}</span></button>`).join('')}</div>`}).join('')}</div>`};

function jobTable(J){return J.length?`<div class="card scroll"><table class="stack"><thead><tr><th>Job card</th><th>Order</th><th>Customer</th><th>Product</th><th class="n">Qty</th><th>Due</th><th>Stage</th><th class="n">Value</th></tr></thead><tbody>${J.map(j=>`<tr class="click" data-act="job" data-id="${j.id}"><td><b>${j.id}</b></td><td>${j.orderId}</td><td>${esc(cust(j.customerId).name)}</td><td>${esc(j.product)}</td><td class="n">${num(j.qty)}</td><td>${fmtD(j.delivery)}</td><td>${stageChip(j)}</td><td class="n">${inr(j.est.price)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No job cards match.</div>'}
VIEWS.jobs=()=>{const q=ui.jobQ.toLowerCase();const J=jobs().filter(j=>(!ui.jobStage||j.stage===ui.jobStage)&&(!q||(j.id+' '+j.orderId+' '+cust(j.customerId).name+' '+j.product+' '+(j.printing?j.printing.machine:'')+' '+(j.conv?j.conv.machine:'')).toLowerCase().includes(q)));
 return `<div class="head"><div><h2>Orders & job cards</h2><p>Search by customer, order ID, job card ID, product or machine.</p></div><div class="sp"><button class="btn" data-act="csvJobs">Export CSV</button></div></div>
 <div class="search"><input type="search" placeholder="Search" value="${esc(ui.jobQ)}" data-in="jobQ"><select data-in="jobStage"><option value="">All stages</option>${ORDER.map(s=>`<option value="${s}" ${ui.jobStage===s?'selected':''}>${STAGES[s].n}</option>`).join('')}</select></div>${jobTable(J)}`};

/* ---------- quotations ---------- */
VIEWS.quotes=()=>{const Q=Object.values(S.quotes).sort((a,b)=>b.ts-a.ts);
 return `<div class="head"><div><h2>Quotations</h2><p>Generated from the costing formula and the day's raw material rate.</p></div><div class="sp"><button class="btn pri" data-act="go" data-v="newquote">New quotation</button></div></div>
 <div class="card scroll"><table class="stack"><thead><tr><th>Quotation</th><th>Date</th><th>Customer</th><th>Product</th><th class="n">Qty</th><th class="n">Rate / pc</th><th class="n">Value ex GST</th><th class="n">Margin</th><th>Status</th></tr></thead><tbody>${Q.map(q=>`<tr class="click" data-act="quote" data-id="${q.id}"><td><b>${q.id}</b><div class="small muted">${esc(q.salesBy)} · ${esc(q.source)}</div></td><td>${fmtD(q.date)}</td><td>${esc(cust(q.customerId).name)}</td><td>${esc(q.product)}</td><td class="n">${num(q.qty)}</td><td class="n">${inr2(q.calc.perPc)}</td><td class="n">${inr(q.calc.price)}</td><td class="n ${q.calc.low?'bad':''}">${pct(q.calc.margin)}</td><td><span class="chip ${q.status==='Converted'?'ok':q.status==='Needs approval'?'warn':q.status==='Lost'?'':'acc'}">${esc(q.status)}</span>${q.jobId?`<div class="small">${q.jobId}</div>`:''}</td></tr>`).join('')}</tbody></table></div>`};

function blankQF(){return {customerId:'',newCust:'',newPhone:'',cat:'',product:'',materialId:'hm-milky',design:'D-cut',w:'',g1:'',g2:'',l:'',gauge:'',sampleG:'',pf:0,pb:0,printColour:'',newCyl:true,qty:'',delivery:addDays(TODAY,7),priority:'Normal',packing:'',notes:'',rateKg:'',artwork:'',artName:''}}
VIEWS.newquote=()=>{if(!ui.qf)ui.qf=blankQF();const f=ui.qf,M=Object.values(S.materials);
 const fld=(n,l,t='number',x='')=>`<label>${l}<input name="${n}" type="${t}" value="${esc(f[n])}" ${t==='number'?'step="any" min="0" inputmode="decimal"':''} ${x}></label>`;
 return `<div class="head"><div><h2>New quotation</h2><p>Field entry: weigh the customer's sample, note sizes, upload the design, choose material. Price follows the formula and today's rate.</p></div><div class="sp"><button class="btn" data-act="demoFill">Fill demo order (5,000 HM D-cut)</button><button class="btn" data-act="qfReset">Clear</button></div></div>
 <div class="grid g2" style="align-items:start"><form id="qform" class="card" data-qf>
 <h3>Customer</h3><div class="form" style="margin:10px 0 18px"><label class="w2">Customer<select name="customerId"><option value="">— Select —</option>${Object.values(S.customers).map(c=>`<option value="${c.id}" ${f.customerId===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}<option value="new" ${f.customerId==='new'?'selected':''}>+ New customer</option></select></label>
 ${f.customerId==='new'?fld('newCust','Customer name','text')+fld('newPhone','Mobile (WhatsApp)','tel'):''}</div>
 <h3>Product</h3><div class="form" style="margin:10px 0 18px">
 <label class="w2">Start from a standard product (optional)<select name="cat"><option value="">Custom product</option>${CATALOGUE.map(p=>`<option value="${p.id}" ${f.cat===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
 <label class="full">Description<input name="product" value="${esc(f.product)}" placeholder="e.g. HM Milky White D-cut, 1+1 maroon"></label>
 <label class="w2">Raw material<select name="materialId">${M.map(m=>`<option value="${m.id}" ${f.materialId===m.id?'selected':''}>${esc(m.name)} · ${inr(m.rate)}/kg today</option>`).join('')}</select></label>
 <label>Bag design / handle<select name="design">${DESIGNS.map(d=>`<option ${f.design===d?'selected':''}>${d}</option>`).join('')}</select></label>
 ${fld('w','Width (in)')}${fld('g1','Gusset 1 (in)')}${fld('g2','Gusset 2 (in)')}${fld('l','Length (in)')}${fld('gauge',matOf(f.materialId).unit==='gsm'?'GSM':'Gauge')}
 ${fld('sampleG','Weighed sample (g / bag)','number','placeholder="optional"')}
 </div>
 <h3>Printing & artwork</h3><div class="form" style="margin:10px 0 18px">${fld('pf','Colours, front')}${fld('pb','Colours, back')}${fld('printColour','Colour / notes','text')}
 <label class="chk" style="align-self:end"><input type="checkbox" name="newCyl" ${f.newCyl?'checked':''}> New cylinders / plates</label>
 <label class="full">Design upload (photo or image)<input type="file" accept="image/*" data-photo="qf-art"></label>${img(f.artwork)?`<div class="photos full"><img src="${img(f.artwork)}" alt="Uploaded design"></div>`:''}</div>
 <h3>Order</h3><div class="form" style="margin:10px 0 18px">${fld('qty','Quantity (pcs)')}${fld('delivery','Delivery date','date')}
 <label>Priority<select name="priority">${['Normal','Urgent'].map(p=>`<option ${f.priority===p?'selected':''}>${p}</option>`).join('')}</select></label>
 ${fld('rateKg','Negotiated rate ₹/kg','number','placeholder="formula price"')}
 <label class="full">Packing instructions<input name="packing" value="${esc(f.packing)}"></label><label class="full">Special instructions<textarea name="notes" rows="2">${esc(f.notes)}</textarea></label></div>
 <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn pri" data-act="saveQuote" data-job="1">Generate quotation & job card</button><button type="button" class="btn" data-act="saveQuote">Save quotation only</button></div>
 <p class="small muted">"Generate quotation & job card" is for an order the customer has confirmed on the spot. Below the minimum margin, it goes to an owner for approval first.</p>
 </form><div class="calc" id="qcalc">${calcPanel()}</div></div>`};
function qfToSpec(f){return {...f,w:+f.w||0,g1:+f.g1||0,g2:+f.g2||0,l:+f.l||0,gauge:+f.gauge||0,sampleG:+f.sampleG||0,pf:+f.pf||0,pb:+f.pb||0,qty:+f.qty||0,rateKg:+f.rateKg||0}}
function calcPanel(){const f=ui.qf,st=ST(),m=matOf(f.materialId),c=calc(qfToSpec(f),st,m);
 const row=(l,v,s)=>`<tr><td>${l}${s?`<div class="small muted">${s}</div>`:''}</td><td class="n">${v}</td></tr>`;
 const wt=(+f.w||0)+(+f.g1||0)+(+f.g2||0);
 return `<h3>Live quotation</h3><p class="small muted">${esc(m.name)} at ${inr(m.rate)}/kg (updated ${fmtD(m.history&&m.history.length?m.history[m.history.length-1].d:TODAY)})</p>
 <table>${row('Bag weight',num(c.bagG,2)+' g',+f.sampleG?'weighed on field (formula gives '+num(c.theoG,2)+' g)':m.unit==='gsm'?`${wt}×${f.l||0} in × ${st.layers} layers × ${f.gauge||0} GSM`:`${wt}×${f.l||0} in × ${st.layers} layers × ${f.gauge||0} gauge × density ${m.density}${st.cut[f.design]?` − ${st.cut[f.design]}% cut-out`:''}`)}
 ${row('Net material',kgf(c.netKg),num(f.qty||0)+' pcs × bag weight')}${row('Material to issue',kgf(c.issueKg),'+'+st.wastage+'% process wastage')}
 ${row('Raw material',inr(c.mat))}${row('Printing',inr(c.print),c.colours+' colour(s) × ₹'+st.printKg+'/kg')}${row('Ink',inr(c.ink))}${row('Cylinders / plates',inr(c.cyl))}${row('Conversion',inr(c.conv),esc(f.design)+' ₹'+(st.conv[f.design]||0)+'/kg')}${c.handle?row('Loop handles',inr(c.handle)):''}${row('Packing + freight',inr(c.pack+c.freight))}
 ${row('<b>Total cost</b>','<b>'+inr(c.cost)+'</b>')}${row('Selling price ex GST',inr(c.price),+f.rateKg?'negotiated ₹'+f.rateKg+'/kg':'cost + '+st.margin+'% markup')}${row('GST '+st.gst+'%',inr(c.gst))}<tr class="tot"><td>Quotation total</td><td class="n">${inr(c.total)}</td></tr></table>
 <div class="kpis" style="margin:12px 0 0;grid-template-columns:repeat(3,1fr)">${kpi('Per piece',inr2(c.perPc))}${kpi('Per kg',inr(c.rateKg))}${kpi('Margin',`<span class="${c.low?'bad':'ok'}">${pct(c.margin)}</span>`)}</div>
 ${c.low&&c.netKg?`<p class="small bad">Below the ${st.minMargin}% minimum margin — an owner must approve.</p>`:''}
 <p class="small muted">Stock of ${esc(m.name)}: ${kgf(avail(m.id))} available${c.issueKg>avail(m.id)?' — <b class="bad">shortage, purchase will be needed</b>':''}.</p>`}

/* ---------- inventory ---------- */
VIEWS.inventory=()=>{const M=Object.values(S.materials),R=Object.values(S.rolls).filter(r=>!ui.invMat||r.materialId===ui.invMat).sort((a,b)=>a.status===b.status?(a.date<b.date?1:-1):a.status==='Available'?-1:1);
 const issued={},returned={};jobs().forEach(j=>{(j.issues||[]).forEach(i=>{const m=(S.rolls[i.rollId]||{}).materialId;issued[m]=(issued[m]||0)+i.kg});const a=actual(j,ST());if(a.returned&&j.issues&&j.issues[0]){const m=(S.rolls[j.issues[0].rollId]||{}).materialId;returned[m]=(returned[m]||0)+a.returned}});
 const reserved={};jobs().filter(j=>j.stage==='roll').forEach(j=>{const is=(j.issues||[]).reduce((s,i)=>s+i.kg,0);reserved[j.materialId]=(reserved[j.materialId]||0)+Math.max(0,j.est.issueKg-is)});
 return `<div class="head"><div><h2>Raw material & rolls</h2><p>Every purchased roll is tracked by ID, supplier, batch and balance weight.</p></div><div class="sp"><button class="btn" data-act="csvRolls">Export CSV</button>${['admin','stores'].includes(me.role)?'<button class="btn pri" data-act="grn">Receive roll (GRN)</button>':''}</div></div>
 <div class="card scroll" style="margin-bottom:14px"><table class="stack"><thead><tr><th>Material</th><th class="n">Available</th><th class="n">Needed by open jobs</th><th class="n">Issued</th><th class="n">Returned</th><th class="n">Value</th><th class="n">Reorder at</th><th>Status</th></tr></thead><tbody>${M.map(m=>{const av=avail(m.id),val=availRolls(m.id).reduce((s,r)=>s+r.bal*r.rate,0),low=av<m.reorder,sh=(reserved[m.id]||0)>av+.5;return `<tr class="click" data-act="invMat" data-id="${m.id}"><td><b>${esc(m.name)}</b></td><td class="n">${kgf(av)}</td><td class="n">${kgf(reserved[m.id]||0)}</td><td class="n">${kgf(issued[m.id]||0)}</td><td class="n">${kgf(returned[m.id]||0)}</td><td class="n">${inr(val)}</td><td class="n">${kgf(m.reorder)}</td><td>${sh?'<span class="chip bad">Short for orders</span>':low?'<span class="chip warn">Reorder</span>':'<span class="chip ok">OK</span>'}</td></tr>`}).join('')}</tbody></table></div>
 <div class="search"><select data-in="invMat"><option value="">All materials</option>${M.map(m=>`<option value="${m.id}" ${ui.invMat===m.id?'selected':''}>${esc(m.name)}</option>`).join('')}</select></div>
 <div class="card scroll"><table class="stack"><thead><tr><th>Roll ID</th><th>Material</th><th>Supplier</th><th>Batch</th><th>Received</th><th class="n">Weight</th><th class="n">Balance</th><th class="n">₹/kg</th><th>Location</th><th>Status</th></tr></thead><tbody>${R.map(r=>`<tr><td><b>${esc(r.id)}</b></td><td>${esc(matOf(r.materialId).name)}${r.gauge?` · ${esc(r.gauge)}`:''}${r.width?` · ${esc(r.width)}`:''}</td><td>${esc(r.supplier)}</td><td>${esc(r.batch)}</td><td>${fmtD(r.date)}</td><td class="n">${kgf(r.kg)}</td><td class="n">${kgf(r.bal)}</td><td class="n">${inr(r.rate)}</td><td>${esc(r.loc)}</td><td><span class="chip ${r.status==='Available'?'ok':''}">${esc(r.status)}</span></td></tr>`).join('')}</tbody></table></div>`};

/* ---------- prices & formula ---------- */
VIEWS.prices=()=>{const st=ST(),isA=me.role==='admin';const M=Object.values(S.materials);
 const sf=(k,l,u)=>`<label>${l}<input type="number" step="any" min="0" name="${k}" value="${esc(st[k])}" ${isA?'':'disabled'}>${u?`<span class="small muted">${u}</span>`:''}</label>`;
 return `<div class="head"><div><h2>Raw material prices & quotation formula</h2><p>Owners update the rate each morning. Every new quotation uses the latest rate; issued quotations keep the rate they were priced at.</p></div></div>
 <div class="card scroll" style="margin-bottom:16px"><table class="stack"><thead><tr><th>Material</th><th class="n">Today ₹/kg</th><th>Last 10 updates</th><th>Updated</th><th>${isA?'New rate':''}</th></tr></thead><tbody>${M.map(m=>{const h=(m.history||[]).slice(-10),mx=Math.max(...h.map(x=>x.rate),1),mn=Math.min(...h.map(x=>x.rate),mx);const last=h[h.length-1]||{},prev=h[h.length-2];const ch=prev?m.rate-prev.rate:0;
  return `<tr><td><b>${esc(m.name)}</b><div class="small muted">${m.unit==='gsm'?'GSM based':'density '+m.density}</div></td><td class="n"><b>${inr(m.rate)}</b> <span class="small ${ch>0?'bad':ch<0?'ok':'muted'}">${ch?(ch>0?'+':'')+ch:'±0'}</span></td><td><div style="display:flex;align-items:end;gap:2px;height:30px;width:120px">${h.map(x=>`<i title="${esc(x.d)}: ₹${x.rate}" style="flex:1;background:var(--acc);opacity:.75;height:${20+(x.rate-mn)/((mx-mn)||1)*80}%"></i>`).join('')}</div></td><td class="small">${fmtD(last.d)}<div class="muted">${esc(last.by||'')}</div></td><td>${isA?`<div style="display:flex;gap:6px"><input type="number" step="0.5" min="1" data-rate="${m.id}" value="${m.rate}" style="max-width:110px" aria-label="New rate for ${esc(m.name)}"></div>`:''}</td></tr>`}).join('')}</tbody></table>
 ${isA?'<div style="margin-top:12px"><button class="btn pri" data-act="saveRates">Save today\'s rates</button> <span class="small muted">Only changed rates are logged.</span></div>':'<p class="small muted">Only owners can change rates.</p>'}</div>
 <form class="card" id="setform"><h3>Quotation formula</h3><p class="small muted" style="margin-top:4px">Bag weight (g) = (width + gussets) × length (in) × 6.4516 × layers × gauge × 0.254 µm × density, less the cut-out %. GSM materials: area (m²) × layers × GSM. A weighed field sample overrides the formula weight. Price = (material to issue × today's rate + printing + ink + cylinders + conversion + handles + packing + freight) × (1 + markup). All values below are illustrative defaults — set your own.</p>
 <div class="form" style="margin-top:12px">${sf('layers','Film layers per bag')}${sf('wastage','Process wastage allowance','%')}${sf('printKg','Printing, per colour','₹/kg')}${sf('inkG','Ink use per colour','g per kg film')}${sf('inkRate','Ink rate','₹/kg')}${sf('cyl','Cylinder / plate per colour','₹')}${sf('loop','Loop handle','₹ per 1000 bags')}${sf('pack','Packing','₹/kg')}${sf('freight','Freight estimate','₹/kg')}${sf('margin','Markup on cost','%')}${sf('minMargin','Minimum margin before approval','%')}${sf('gst','GST','%')}</div>
 <div class="scroll" style="margin-top:14px"><table><thead><tr><th>Design</th><th>Conversion ₹/kg</th><th>Cut-out deduction %</th></tr></thead><tbody>${DESIGNS.map(d=>`<tr><td>${d}</td><td><input type="number" step="any" min="0" name="conv:${d}" value="${st.conv[d]||0}" ${isA?'':'disabled'} aria-label="Conversion rate ${d}"></td><td><input type="number" step="any" min="0" name="cut:${d}" value="${st.cut[d]||0}" ${isA?'':'disabled'} aria-label="Cut-out ${d}"></td></tr>`).join('')}</tbody></table></div>
 ${isA?'<button type="button" class="btn pri" style="margin-top:12px" data-act="saveSettings">Save formula</button>':''}<p class="small muted">Last changed by ${esc(st.updatedBy||'—')}${st.updatedAt?' on '+fmtT(st.updatedAt):''}.</p></form>`};

/* ---------- catalogue / shop ---------- */
function catPrice(p,size,qty,printed){const [w,l]=size.split('x').map(Number);const m=matOf(p.mat);const q={w,g1:0,g2:0,l,gauge:p.gauge,design:p.design,pf:printed?1:0,pb:printed?1:0,newCyl:!!printed&&!p.std,qty};return calc(q,ST(),m)}
VIEWS.catalogue=()=>catView(false);VIEWS.shop=()=>catView(true);
function catView(shop){return `<div class="head"><div><h2>${shop?'Order standard products':'Standard products'}</h2><p>${shop?'Choose a product, size and quantity. Prices follow today\'s material rate; the sales team confirms your order.':'Brochure range. Prices update with the daily material rate. Customers can order these from the portal.'}</p></div></div>
 <div class="grid g3">${CATALOGUE.map(p=>{const s=ui.shop[p.id]||{size:p.sizes[0],qty:p.design==='Flat / sheet'?2000:5000,print:p.std?1:0};const c=catPrice(p,s.size,s.qty,s.print);
 return `<div class="card prod">${bagSVG(p.design,s.print)}<div><b>${esc(p.name)}</b><div class="small muted">${esc(matOf(p.mat).name)} · ${p.gauge} ${matOf(p.mat).unit==='gsm'?'GSM':'gauge'} · ${esc(p.design)}</div></div>
 <div class="form" style="grid-template-columns:1fr 1fr"><label>Size (in)<select data-shop="${p.id}" data-k="size">${p.sizes.map(z=>`<option ${z===s.size?'selected':''}>${z}</option>`).join('')}</select></label><label>Quantity<select data-shop="${p.id}" data-k="qty">${[1000,2000,5000,10000,20000,50000].map(n=>`<option value="${n}" ${n==s.qty?'selected':''}>${num(n)} pcs</option>`).join('')}</select></label>
 <label class="chk full"><input type="checkbox" data-shop="${p.id}" data-k="print" ${s.print?'checked':''}> ${p.std?'Standard printed design':'Print my logo (1+1 colour)'}</label></div>
 <div style="display:flex;justify-content:space-between;align-items:end"><div><b style="font-size:20px">${inr2(c.perPc)}</b><span class="small muted"> / pc</span><div class="small muted">${inr(c.price)} + GST for ${num(s.qty)} pcs</div></div>${shop?`<button class="btn pri" data-act="shopOrder" data-id="${p.id}">Place order</button>`:''}</div></div>`}).join('')}</div>`}

VIEWS.myorders=()=>{const dj=demoJob();if(dj&&dj.customerId===me.cust&&(dj.dispatches||[]).length)ls.set('mp-saw-'+dj.id,1);const J=jobs().filter(j=>j.customerId===me.cust),Q=Object.values(S.quotes).filter(q=>q.customerId===me.cust&&!q.jobId);
 return `<div class="head"><div><h2>My orders</h2><p>${esc(cust(me.cust).name)} — live status of every order.</p></div><div class="sp"><button class="btn pri" data-act="go" data-v="shop">Order products</button></div></div>
 ${Q.length?`<h3 style="margin-bottom:8px">Requests & quotations</h3><div class="grid g3" style="margin-bottom:18px">${Q.map(q=>`<div class="card"><b>${q.id}</b> <span class="chip acc">${esc(q.status==='Customer request'?'Awaiting confirmation':q.status)}</span><div>${esc(q.product)} · ${num(q.qty)} pcs</div><div class="small muted">${inr(q.calc.total)} incl. GST · ${inr2(q.calc.perPc)}/pc</div></div>`).join('')}</div>`:''}
 <div class="grid">${J.map(j=>{const a=actual(j,ST());return `<div class="card"><div class="task top" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><b>Order ${j.orderId}</b><span class="chip ${j.stage==='closed'||j.stage==='done'?'ok':'acc'}">${custStatus(j)}</span></div><div>${esc(j.product)} · ${num(j.qty)} pcs · due ${fmtD(j.delivery)}</div>${track(j)}
 ${(j.dispatches||[]).map(d=>`<div class="msg" style="margin-top:8px"><b>${num(d.pcs)} pcs dispatched ${fmtD(d.date)}</b> via ${esc(d.courier)} · ${esc(d.awb)}${d.delivered?' · delivered':''}<div class="photos" style="margin-top:6px">${[d.photoPkg,d.photoAwb].filter(img).map(u=>`<img src="${img(u)}" alt="Dispatch photo">`).join('')}</div></div>`).join('')}
 ${j.stage==='disp'&&a.dispatched?`<p class="small muted">${num((j.pack?j.pack.packedPcs:0)-a.dispatched)} pcs still to be dispatched.</p>`:''}</div>`}).join('')||'<div class="empty">No orders yet.</div>'}</div>`};

/* ---------- customers ---------- */
VIEWS.customers=()=>`<div class="head"><div><h2>Customers</h2><p>Master records with order history.</p></div><div class="sp"><button class="btn pri" data-act="cust" data-id="">Add customer</button></div></div>
 <div class="card scroll"><table class="stack"><thead><tr><th>Customer</th><th>Contact</th><th>Mobile</th><th>Category</th><th>Delivery address</th><th>Terms</th><th class="n">Orders</th><th class="n">Order value</th></tr></thead><tbody>${Object.values(S.customers).map(c=>{const J=jobs().filter(j=>j.customerId===c.id);return `<tr class="click" data-act="cust" data-id="${c.id}"><td><b>${esc(c.name)}</b>${c.gst?`<div class="small muted">GST ${esc(c.gst)}</div>`:''}</td><td>${esc(c.contact)}</td><td>${esc(c.phone)}</td><td>${esc(c.category)}</td><td>${esc(c.delivery)}</td><td>${esc(c.terms)}</td><td class="n">${J.length}</td><td class="n">${inr(J.reduce((s,j)=>s+j.est.price,0))}</td></tr>`}).join('')}</tbody></table></div><p class="small muted">Contact names and numbers are placeholders.</p>`;

/* ---------- notifications ---------- */
VIEWS.alerts=()=>{const N=myNotifs();const seen=ls.get('mp-seen-'+me.id,0);setTimeout(()=>{ls.set('mp-seen-'+me.id,Date.now());const u=unread();$('#bellN').hidden=!u},1500);
 return `<div class="head"><div><h2>${me.role==='customer'?'Messages':'Notifications'}</h2><p>${me.role==='customer'?'Updates sent to you by WhatsApp/SMS.':me.role==='admin'?'Every team hand-over in the factory.':'Hand-overs addressed to '+esc(ROLES[me.role])+'.'}</p></div></div>
 <div class="grid">${N.map(n=>`<div class="card" style="${n.ts>seen?'border-color:var(--acc)':''}"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><span class="small muted">${fmtT(n.ts)} · from ${esc(n.by)}${me.role==='admin'?' → '+esc(n.to==='customer'?'customer':ROLES[n.to]):''}</span>${n.ts>seen?'<span class="chip acc">New</span>':''}</div><div>${esc(n.text)}</div>${n.jobId&&me.role!=='customer'&&S.jobs[n.jobId]?`<button class="btn sm" style="margin-top:6px" data-act="job" data-id="${esc(n.jobId)}">Open ${esc(n.jobId)}</button>`:''}</div>`).join('')||'<div class="empty">No notifications.</div>'}</div>
 ${me.role==='admin'?`<h3 style="margin:24px 0 10px">Customer messages sent</h3><div class="grid">${Object.values(S.notifs).filter(n=>n.to==='customer').sort((a,b)=>b.ts-a.ts).map(n=>{const c=cust(n.cust),w=waLink(c,n.text);return `<div class="card"><div class="small muted">${fmtT(n.ts)} · to ${esc(c.name)} (${esc(c.phone)})</div><div class="msg">${esc(n.text)}</div>${w?`<a href="${w}" target="_blank" rel="noopener" class="small">Open in WhatsApp</a>`:''}</div>`}).join('')}</div>`:''}`};

/* ---------- reports ---------- */
VIEWS.reports=()=>{const st=ST(),J=jobs().filter(j=>inPeriod(j.createdAt)),A=new Map(J.map(j=>[j.id,actual(j,st)]));const C=J.filter(j=>A.get(j.id).costed);
 const tab=ui.repTab;const agg=(key)=>{const g={};C.forEach(j=>{const a=A.get(j.id);const k=key(j);if(!k)return;g[k]=g[k]||{n:0,in:0,w:0,pcs:0,rev:0,cost:0};g[k].n++;g[k].in+=a.consumed;g[k].w+=a.waste;g[k].pcs+=a.goodPcs;g[k].rev+=a.revenue;g[k].cost+=a.cost});return g};
 let body='';
 if(tab==='waste')body=`<table class="stack"><thead><tr><th>Job</th><th class="n">Issued</th><th class="n">Returned</th><th class="n">Consumed</th><th class="n">Printing waste</th><th class="n">Conversion waste</th><th class="n">Leftover printed</th><th class="n">Wastage</th><th class="n">Unexplained variance</th></tr></thead><tbody>${C.map(j=>{const a=A.get(j.id);const v=a.printVar+a.convVar;return `<tr class="click" data-act="job" data-id="${j.id}"><td><b>${j.id}</b><div class="small muted">${esc(cust(j.customerId).name)}</div></td><td class="n">${kgf(a.issued)}</td><td class="n">${kgf(a.returned)}</td><td class="n">${kgf(a.consumed)}</td><td class="n">${kgf(a.printWaste)}</td><td class="n">${kgf(a.convWaste)}</td><td class="n">${kgf(a.leftover)}</td><td class="n ${a.wastePct>st.wastage?'bad':''}">${pct(a.wastePct)}</td><td class="n ${Math.abs(v)>0.5?'warn':''}">${kgf(v)}</td></tr>`}).join('')}</tbody></table>`;
 const grp=(title,g)=>`<table class="stack"><thead><tr><th>${title}</th><th class="n">Jobs</th><th class="n">Consumed</th><th class="n">Wastage</th><th class="n">Good bags</th><th class="n">Revenue</th><th class="n">Margin</th></tr></thead><tbody>${Object.entries(g).map(([k,v])=>`<tr><td><b>${esc(k)}</b></td><td class="n">${v.n}</td><td class="n">${kgf(v.in)}</td><td class="n">${kgf(v.w)} (${pct(v.in?v.w/v.in*100:null)})</td><td class="n">${num(v.pcs)}</td><td class="n">${inr(v.rev)}</td><td class="n">${pct(v.rev?(v.rev-v.cost)/v.rev*100:null)}</td></tr>`).join('')}</tbody></table>`;
 if(tab==='machine')body=grp('Bag machine',agg(j=>j.conv.machine))+'<div style="height:16px"></div>'+grp('Printing machine',agg(j=>j.printing&&j.printing.machine));
 if(tab==='operator')body=grp('Bag-making operator',agg(j=>j.conv.operator))+'<div style="height:16px"></div>'+grp('Printing operator',agg(j=>j.printing&&j.printing.operator));
 if(tab==='month')body=grp('Month',agg(j=>dstr(new Date(j.conv.end)).slice(0,7)));
 if(tab==='profit')body=`<table class="stack"><thead><tr><th>Job</th><th class="n">Est. cost</th><th class="n">Actual cost</th><th class="n">Est. value</th><th class="n">Actual value</th><th class="n">Est. margin</th><th class="n">Actual margin</th></tr></thead><tbody>${C.map(j=>{const a=A.get(j.id);return `<tr class="click" data-act="job" data-id="${j.id}"><td><b>${j.id}</b><div class="small muted">${esc(j.product)}</div></td><td class="n">${inr(j.est.cost)}</td><td class="n">${inr(a.cost)}</td><td class="n">${inr(j.est.price)}</td><td class="n">${inr(a.revenue)}</td><td class="n">${pct(j.est.margin)}</td><td class="n ${a.margin<j.est.margin-2?'bad':''}">${pct(a.margin)}</td></tr>`}).join('')}</tbody></table><div style="height:16px"></div>${grp('Customer',agg(j=>cust(j.customerId).name))}<div style="height:16px"></div>${grp('Product',agg(j=>matOf(j.materialId).name+' · '+j.design))}`;
 return `<div class="head"><div><h2>Reports</h2><p>Completed production in the reporting period. Stage A (printing) and stage B (conversion) are reconciled separately, so no kilo is counted twice.</p></div><div class="sp"><select data-act="period">${[['month','This month'],['30','Last 30 days'],['90','Last 90 days'],['all','All time']].map(o=>`<option value="${o[0]}" ${ui.period===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select><button class="btn" data-act="csvRep">Export CSV</button></div></div>
 <div class="tabs">${[['waste','Material reconciliation'],['machine','By machine'],['operator','By operator'],['month','Monthly'],['profit','Profitability']].map(t=>`<button data-act="repTab" data-v="${t[0]}" class="${tab===t[0]?'on':''}">${t[1]}</button>`).join('')}</div>
 <div class="card scroll">${C.length?body:'<p class="muted">No completed production in this period. Try "All time".</p>'}</div>`};

/* ---------- audit log (owners only) ---------- */
VIEWS.audit=()=>{if(me.role!=='admin')return '<div class="empty">The audit log is visible to owners only.</div>';
 const A=Object.values(S.audit||{}).map(a=>({ts:a.ts,by:a.by,role:a.role,ch:a.ch,act:a.act,ref:a.ref}));const first=A.length?Math.min(...A.map(a=>a.ts)):Infinity;
 const roleOf=n=>{const u=USERS.find(x=>x.name===n);return u?u.role:''};
 jobs().forEach(j=>(j.timeline||[]).forEach(t=>{if(t.ts<first)A.push({ts:t.ts,by:t.by,role:roleOf(t.by),ch:'—',act:t.text,ref:j.id})}));
 Object.values(S.quotes).forEach(q=>(q.history||[]).forEach(h=>{if(h.ts<first)A.push({ts:h.ts,by:h.by,role:roleOf(h.by)||(q.source==='Customer portal'?'customer':''),ch:'—',act:h.text,ref:q.id})}));
 A.sort((a,b)=>b.ts-a.ts);const q=(ui.audQ||'').toLowerCase(),F=A.filter(a=>(!ui.audU||a.by===ui.audU)&&(!ui.audC||a.ch===ui.audC)&&(!q||(a.act+' '+a.ref+' '+a.by).toLowerCase().includes(q)));ui.audRows=F;
 const users=[...new Set(A.map(a=>a.by))].sort();
 return `<div class="head"><div><h2>Audit log</h2><p>Every action: who did it, in which role, when, and from WhatsApp or the web. Visible to owners only; entries cannot be edited.</p></div><div class="sp"><button class="btn" data-act="csvAudit">Export CSV</button></div></div>
 <div class="kpis">${kpi('Entries',num(A.length))}${kpi('From WhatsApp',num(A.filter(a=>a.ch==='WhatsApp').length))}${kpi('From web',num(A.filter(a=>a.ch==='Web').length))}${kpi('People',users.length)}</div>
 <div class="search"><input type="search" placeholder="Search action, job, quotation or person" value="${esc(ui.audQ||'')}" data-in="audQ"><select data-in="audU"><option value="">Everyone</option>${users.map(u=>`<option ${ui.audU===u?'selected':''}>${esc(u)}</option>`).join('')}</select><select data-in="audC"><option value="">WhatsApp and web</option>${['WhatsApp','Web'].map(c=>`<option ${ui.audC===c?'selected':''}>${c}</option>`).join('')}</select></div>
 <div class="card scroll"><table class="stack"><thead><tr><th>When</th><th>Who</th><th>Role</th><th>Interface</th><th>Action</th><th>Reference</th></tr></thead><tbody>${F.slice(0,400).map(a=>`<tr><td class="small">${fmtT(a.ts)}</td><td><b>${esc(a.by)}</b></td><td class="small">${esc(ROLES[a.role]||a.role||'')}</td><td>${a.ch==='WhatsApp'?'<span class="chip ok">WhatsApp</span>':a.ch==='Web'?'<span class="chip acc">Web</span>':'<span class="chip">History</span>'}</td><td>${esc(a.act)}</td><td>${a.ref&&S.jobs[a.ref]?`<button class="btn sm" data-act="job" data-id="${esc(a.ref)}">${esc(a.ref)}</button>`:a.ref&&S.quotes[a.ref]?`<button class="btn sm" data-act="quote" data-id="${esc(a.ref)}">${esc(a.ref)}</button>`:esc(a.ref)}</td></tr>`).join('')}</tbody></table>${F.length>400?`<p class="small muted">Showing the latest 400 of ${num(F.length)}. Narrow the search or export.</p>`:''}</div>
 <p class="small muted">"History" rows come from job and quotation records made before the audit log was switched on. In a live system this log is written by the server and owner-only access is enforced there too.</p>`};
function audit(act,ref,ch){const id='A-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);put('audit',{id,ts:Date.now(),by:me.name,uid:me.id,role:me.role,ch:ch||(isPhone()?'WhatsApp':'Web'),act,ref:ref||''})}

/* ================= job modal ================= */
function openModal(html,kind){ui.photos={};const sh=$('#sheet');
 if(isPhone()&&sh){ui.sheetKind=kind||'';sh.innerHTML=`<div class="sh-head"><b>Mahavir Packaging</b><button class="btn sm" data-act="close">Close</button></div><div class="sh-body">${html}</div>`;sh.hidden=false;sh.scrollTop=0;return}
 $('#modal').innerHTML='<button class="btn sm x" data-act="close">Close</button>'+html;$('#ov').hidden=false}
function closeModal(){const sh=$('#sheet');if(sh&&!sh.hidden){sh.hidden=true;sh.innerHTML='';ui.sheetKind='';ui.modal=null;schedule();return}$('#ov').hidden=true;ui.modal=null;schedule()}
function modalBody(){const sh=$('#sheet');return sh&&!sh.hidden?sh.querySelector('.sh-body'):$('#modal')}
function openJob(id){const j=S.jobs[id];if(!j)return toast('Job not found',1);ui.modal={t:'job',id};const st=ST(),a=actual(j,st),c=cust(j.customerId),p=j.printing||{},cv=j.conv||{};
 const sec=(t,b)=>b?`<section class="card"><h3 style="margin-bottom:8px">${t}</h3>${b}</section>`:'';
 const kv=r=>`<div class="form" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr))">${r.filter(x=>x[1]!==undefined&&x[1]!==''&&x[1]!==null).map(x=>`<div><div class="small muted">${x[0]}</div><b>${x[1]}</b></div>`).join('')}</div>`;
 openModal(`<div style="padding-right:70px"><span class="small muted">Job card ${j.id} · Order ${j.orderId} · ${j.quoteId}</span><h2 style="margin:4px 0">${esc(c.name)}</h2><div>${esc(j.product)} — ${num(j.qty)} pcs · ${spec(j)}</div><div style="margin-top:6px">${stageChip(j)} <span class="chip">Due ${fmtD(j.delivery)}</span> <span class="chip ${j.priority==='Urgent'?'bad':''}">${esc(j.priority)}</span></div></div>${track(j)}
 ${stagePanel(j)}
 <section class="grid g2">${sec('Specification',kv([['Material',esc(matOf(j.materialId).name)],['Bag weight',num(j.bagG,2)+' g'],['Material planned',kgf(j.est.issueKg)],['Packing',esc(j.packing)],['Delivery to',esc(c.delivery)],['Sales',esc(j.salesBy)]])+(j.notes?`<p class="small">${esc(j.notes)}</p>`:'')+(img(S.quotes[j.quoteId]&&S.quotes[j.quoteId].artwork)?`<div class="photos"><img src="${img(S.quotes[j.quoteId].artwork)}" alt="Design"></div>`:''))}
 ${sec('Material reconciliation',kv([['Issued',kgf(a.issued)],['Returned to stock',kgf(a.returned)],['Consumed',kgf(a.consumed)],['Printing waste',j.colours?kgf(a.printWaste):'n/a'],['Conversion waste',kgf(a.convWaste)],['Leftover printed film',kgf(a.leftover)],['Wastage',pct(a.wastePct)],['Unexplained variance',kgf(a.printVar+a.convVar)]])+((j.issues||[]).length?`<p class="small muted">Rolls: ${j.issues.map(i=>esc(i.rollId)+' '+kgf(i.kg)).join(', ')}</p>`:''))}</section>
 <section class="grid g2">${p.inputKg!=null?sec('Stage A · Printing',kv([['Machine',esc(p.machine)],['Operator',esc(p.operator)],['Input',kgf(p.inputKg)],['Ink used',kgf(p.inkKg)],['Setup waste',kgf(p.setupW)],['Running waste',kgf(p.runW)],['Rejected',kgf(p.rejW)],['Accepted printed roll',kgf(p.acceptedKg)],['Returned',kgf(p.returnedKg)],['Time',fmtT(p.start)+' → '+fmtT(p.end)]])+(p.note?`<p class="small">Variance note: ${esc(p.note)}</p>`:'')):''}
 ${cv.inputKg!=null?sec('Stage B · Bag making',kv([['Machine',esc(cv.machine)],['Operator',esc(cv.operator)],['Input',kgf(cv.inputKg)],['Avg bag weight',num(cv.avgG,2)+' g'],['Finished bags',num(cv.pcs)],['Defective',num(cv.defPcs)],['Trim & punching',kgf(cv.trimKg)],['Other waste',kgf(cv.otherKg)],['Leftover',kgf(cv.leftoverKg)],['Time',fmtT(cv.start)+' → '+fmtT(cv.end)]])+(cv.note?`<p class="small">Variance note: ${esc(cv.note)}</p>`:'')):''}
 ${j.pqc?sec('Printing QC',kv([['Result',esc(j.pqc.result)],['Rejected',kgf(j.pqc.rejKg)],['Reason',esc(j.pqc.reason)],['Action',esc(j.pqc.action)],['By',esc(j.pqc.by)]])):''}
 ${j.fqc?sec('Final QC',kv([['Result',esc(j.fqc.result)],['Rejected bags',num(j.fqc.rejPcs)],['Reason',esc(j.fqc.reason)],['Stage responsible',esc(j.fqc.stage)],['Action',esc(j.fqc.action)],['By',esc(j.fqc.by)]])):''}
 ${j.pack?sec('Packing',kv([['Packed',num(j.pack.packedPcs)+' pcs'],['Bundles',j.pack.bundles],['Cartons',j.pack.cartons],['Date',fmtD(j.pack.date)]])):''}
 ${(j.dispatches||[]).length?sec('Dispatches',j.dispatches.map(d=>`<div style="margin-bottom:10px"><b>${num(d.pcs)} pcs · ${fmtD(d.date)}</b> · ${esc(d.courier)} · ${esc(d.awb)}${d.vehicle?' · '+esc(d.vehicle):''} · ${inr(d.charges)} ${d.delivered?'<span class="chip ok">Delivered</span>':'<span class="chip acc">In transit</span>'}<div class="photos" style="margin-top:6px">${[d.photoPkg,d.photoAwb,d.pod].filter(img).map(u=>`<img src="${img(u)}" alt="Dispatch photo">`).join('')}</div></div>`).join('')):''}</section>
 <section class="card"><h3>Estimated vs actual</h3><div class="scroll"><table><thead><tr><th></th><th class="n">Estimated</th><th class="n">Actual</th></tr></thead><tbody>${[['Raw material',j.est.mat,a.matCost],['Printing + cylinders',j.est.print+j.est.cyl,a.print],['Ink',j.est.ink,a.ink],['Conversion + handles',j.est.conv+j.est.handle,a.conv],['Packing',j.est.pack,a.pack],['Freight',j.est.freight,a.freight],['Total cost',j.est.cost,a.cost],['Order value ex GST',j.est.price,a.revenue]].map(r=>`<tr><td>${r[0]}</td><td class="n">${inr(r[1])}</td><td class="n">${a.costed||r[0]==='Raw material'?inr(r[2]):'—'}</td></tr>`).join('')}<tr><td><b>Gross margin</b></td><td class="n"><b>${pct(j.est.margin)}</b></td><td class="n"><b>${pct(a.margin)}</b></td></tr></tbody></table></div><p class="small muted">Actuals fill in as each stage is recorded. Labour is included in the conversion rate in this demo.</p></section>
 <section class="card"><h3 style="margin-bottom:8px">Timeline</h3><ul class="tl">${(j.timeline||[]).slice().reverse().map(t=>`<li><time>${fmtT(t.ts)}</time><span>${esc(t.text)} <span class="muted">— ${esc(t.by)}</span></span></li>`).join('')}</ul></section>
 ${me.role==='admin'&&j.stage!=='closed'?`<section style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="prio" data-id="${j.id}">Mark ${j.priority==='Urgent'?'normal':'urgent'}</button></section>`:''}`);recon()}

function stagePanel(j){const s=j.stage,st=ST(),a0=actual(j,st);
 if(s==='closed')return `<div class="banner"><b>Order closed.</b> Invoice ${esc(j.closed&&j.closed.invoice)} raised ${fmtT(j.closed&&j.closed.ts)}.</div>`;
 const box=(t,b,sub)=>`<section class="card" style="border:2px solid var(--acc)"><span class="small muted">Job card stage ${stageIdx(j)+1} of ${stagesFor(j).length}${sub?' · '+sub:''}</span><h3>${t}</h3><form id="sf" class="form" style="margin-top:12px" onsubmit="return false">${b}</form></section>`;
 const n=(name,l,v,x='')=>`<label>${l}<input type="number" step="any" min="0" inputmode="decimal" name="${name}" value="${v??''}" ${x}></label>`;
 const sel=(name,l,opts,v)=>`<label>${l}<select name="${name}">${opts.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
 const chk=list=>`<div class="full" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px">${list.map(c=>`<label class="chk"><input type="checkbox" name="c:${c}" checked> ${c}</label>`).join('')}</div>`;
 const undelivered=(j.dispatches||[]).some(d=>!d.delivered);
 if(s==='done'){let h='';
  if(undelivered&&(me.role==='dispatch'||me.role==='admin'))h+=box('Delivery confirmation',`<div class="full">${(j.dispatches||[]).map(d=>`<div>${num(d.pcs)} pcs via ${esc(d.courier)} · ${esc(d.awb)} — ${d.delivered?'<span class="chip ok">Delivered</span>':'<span class="chip acc">In transit</span>'}</div>`).join('')}</div><label>Received by<input name="recv" placeholder="Name at customer"></label><label class="w2">Proof of delivery photo (optional)<input type="file" accept="image/*" capture="environment" data-photo="pod"></label><div class="full"><button type="button" class="btn sm" data-act="samplePhotos" data-k="pod">Use sample photo (demo only)</button></div><div class="photos full" id="ph"></div><div class="full"><button class="btn pri" data-act="delivered" data-id="${j.id}">Mark delivered</button></div>`,'all stages complete');
  if(me.role==='admin')h+=`<section class="card" style="border:2px solid var(--acc)"><h3>Billing & closure</h3><form id="${undelivered?'bf':'sf'}" class="form" style="margin-top:12px" onsubmit="return false"><div class="full">Dispatched ${num(a0.dispatched)} of ${num(j.qty)} pcs${undelivered?' (delivery not yet confirmed)':' and delivered'}. Bill value ${inr(a0.revenue)} + GST ${inr(a0.revenue*st.gst/100)}. Actual margin ${pct(a0.margin)} vs estimated ${pct(j.est.margin)}.</div><label>Invoice number<input name="inv" value="INV-${YM}-${String(Object.values(S.jobs).filter(x=>x.closed).length+41).padStart(3,'0')}"></label><div class="full"><button class="btn pri" data-act="closeJob" data-id="${j.id}">Raise invoice & close order</button></div><p class="full small muted">Operational costing only; the GST invoice itself is raised in your accounting software.</p></form></section>`;
  return h||`<div class="banner">All job card stages are complete. ${undelivered?'Awaiting delivery confirmation.':'Waiting for an owner to invoice and close.'}</div>`}
 const who=STAGES[s].r;if(!can(s))return `<div class="banner"><div>Waiting at <b>${STAGES[s].n}</b> — ${esc(ROLES[who])} will update this. ${j.started?'Work has started.':''}</div><button class="btn sm" data-act="switchTo" data-role="${who}" data-id="${j.id}">Switch to ${esc(ROLES[who])}</button></div>`;
 const issued=(j.issues||[]).reduce((t,i)=>t+i.kg,0),next=j.colours?'Printing':'Cutting';
 if(s==='roll'){const pr=j.purchase;
  if(pr&&pr.status!=='Received')return box(`Roll preparation — receive ${kgf(pr.reqKg)} ${esc(matOf(j.materialId).name)}`,`<div class="full">Purchase requisition ${fmtT(pr.ts)} by ${esc(pr.by)} to <b>${esc(pr.supplier)}</b> · <span class="chip acc">${esc(pr.status)}</span></div>
   <p class="full small muted">Weigh in the incoming roll (goods receipt). Stock updates and you can then prepare and issue the roll.</p>
   ${sel('supplier','Supplier',SUPPLIERS,pr.supplier)}${n('kg','Roll weight (kg)',Math.ceil(pr.reqKg+10),'required')}${n('rate','Purchase rate ₹/kg',matOf(j.materialId).rate)}<label>Batch / lot<input name="batch" value="B${4500+Object.keys(S.rolls).length}"></label><label>Width<input name="width" placeholder="e.g. 24 in"></label><label>Gauge<input name="gauge" value="${esc(j.gauge)}"></label><label>Location<input name="loc" value="Rack A"></label>
   <label class="chk full"><input type="checkbox" name="qcok" checked> Incoming QC passed (gauge, width, colour, weight checked)</label>
   <div class="full" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-act="receive" data-id="${j.id}">Receive roll & update stock</button>${pr.status!=='PO sent'?`<button class="btn" data-act="poSent" data-id="${j.id}">Mark PO sent</button>`:''}</div>`,'waiting for material');
  const need=Math.max(0,j.est.issueKg-issued),R=availRolls(j.materialId),av=avail(j.materialId),short=need-av;
  let rem=need;const pick=R.map(r=>{const k=Math.min(r.bal,Math.max(0,rem));rem-=k;return [r,Math.round(k*10)/10]});
  return box(`Roll preparation — ${esc(matOf(j.materialId).name)}`,`<div class="full">Planned ${kgf(j.est.issueKg)} (net ${kgf(j.est.netKg)} + ${st.wastage}% wastage). Already issued ${kgf(issued)}. <b>Still needed ${kgf(need)}</b>; in stock ${kgf(av)}. ${short>0.5?`<span class="chip bad">Short by ${kgf(short)}</span>`:'<span class="chip ok">Enough stock</span>'}</div>
  ${R.length?`<div class="full scroll"><table><thead><tr><th>Roll</th><th>Supplier / batch</th><th class="n">Balance</th><th>Issue kg</th></tr></thead><tbody>${pick.map(([r,k])=>`<tr><td><b>${esc(r.id)}</b></td><td>${esc(r.supplier)} · ${esc(r.batch)}</td><td class="n">${kgf(r.bal)}</td><td><input type="number" step="0.1" min="0" max="${r.bal}" name="roll:${esc(r.id)}" value="${k||''}" style="max-width:110px" aria-label="Issue from ${esc(r.id)}"></td></tr>`).join('')}</tbody></table></div>`:'<p class="full muted">No rolls of this material in stock.</p>'}
  <label class="w2">Preparation notes<input name="prep" placeholder="Slitting to width, rewinding, core change"></label>
  <div class="full" style="display:flex;gap:8px;flex-wrap:wrap">${R.length?`<button class="btn pri" data-act="issue" data-id="${j.id}">Roll ready — send to ${next}</button>`:''}${short>0.5?`<button class="btn" data-act="raisePR" data-id="${j.id}">${R.length?'Issue what is in stock and raise':'Raise'} purchase for ${kgf(short)}</button>`:''}</div>
  ${short>0.5?`${sel('supplier','Supplier for purchase',SUPPLIERS,'Nylon Unicon')}`:''}`)}
 if(s==='print'){const p=j.printing||{};if(!j.started)return box('Printing — start',`${sel('machine','Printing machine',PRINT_M,PRINT_M[j.colours>2?1:0])}<label>Operator<input name="operator" value="${esc(me.role==='print'?me.name:'Dinesh')}"></label><div class="full small muted">Rolls: ${(j.issues||[]).map(i=>esc(i.rollId)+' '+kgf(i.kg)).join(', ')} · ${j.pf}+${j.pb} colour${j.printColour?' · '+esc(j.printColour):''} · artwork ${img(S.quotes[j.quoteId]&&S.quotes[j.quoteId].artwork)?'attached':'per sample'}</div><div class="full"><button class="btn pri" data-act="start" data-id="${j.id}">Start printing</button></div>`);
  return box(`Printing — record output on ${esc(p.machine)}`,`${n('inputKg','Roll issued (kg)',r2(issued),'required')}${n('inkKg','Ink used (kg)',r2(j.est.netKg*j.colours*st.inkG/1000))}${n('setupW','Setup waste (kg)','')}${n('runW','Running waste (kg)','')}${n('rejW','Rejected print (kg)','')}${n('acceptedKg','Accepted printed roll (kg)','','required')}${n('returnedKg','Unused roll returned (kg)','0')}
  <div class="full" id="recon"></div><label class="full">Variance explanation (needed if it doesn't balance)<input name="note"></label>
  <div class="full"><b class="small">Print quality check</b></div>${chk(['Colour accuracy','Artwork alignment','Print clarity','Registration'])}
  <div class="full"><button class="btn pri" data-act="donePrint" data-id="${j.id}">Printing complete — send to Cutting</button></div>`)}
 if(s==='cut'){const cv=j.conv||{};if(!j.started)return box('Cutting — start',`${sel('machine','Cutting / bag machine',BAG_M,j.design==='Loop handle'?BAG_M[2]:j.design==='Flat / sheet'?BAG_M[3]:BAG_M[0])}<label>Operator<input name="operator" value="${esc(me.role==='conv'?me.name:'Salim')}"></label><div class="full small muted">${j.colours?'Printed roll '+kgf(j.printing&&j.printing.acceptedKg):'Plain roll '+kgf(issued)} · ${esc(j.design)} · ${spec(j)}</div><div class="full"><button class="btn pri" data-act="start" data-id="${j.id}">Start cutting</button></div>`);
  const input=j.colours?r2((j.printing&&j.printing.acceptedKg||0)-(+(j.pqc&&j.pqc.rejKg)||0)):r2(issued);
  return box(`Cutting — record bags on ${esc(cv.machine)}`,`${n('inputKg',j.colours?'Printed roll in (kg)':'Roll in (kg)',input,'required')}${n('avgG','Average bag weight (g)',r2(j.bagG))}${n('pcs','Finished bags (pcs)','','required')}${n('defPcs','Defective bags (pcs)','0')}${n('trimKg','Trim & punching scrap (kg)','')}${n('otherKg','Other process waste (kg)','0')}${n('leftoverKg',j.colours?'Reusable printed leftover (kg)':'Unused roll returned (kg)','0')}
  <label class="w2">Cutting / sealing / handle notes<input name="ops" placeholder="${esc(j.design)}${j.design==='D-cut'?' punching':''}"></label>
  <div class="full" id="recon"></div><label class="full">Variance explanation (needed if it doesn't balance)<input name="note"></label><div class="full"><button class="btn pri" data-act="doneConv" data-id="${j.id}">Cutting complete — send to Packaging</button></div>`)}
 if(s==='pack'){const cv=j.conv||{};return box('Packaging — final check and pack',`<div class="full small muted">Bags from cutting: ${num(cv.pcs)} (ordered ${num(j.qty)}). Packing instructions: ${esc(j.packing||'standard')}.</div>
  <div class="full"><b class="small">Final quality check</b></div>${chk(['Dimensions','Thickness / gauge','Sealing strength','Handle quality','Printing quality','Count'])}
  ${n('rejPcs','Rejected bags (pcs)','0')}<label class="w2">Rejection reason<input name="reason"></label>
  ${n('packedPcs','Packed quantity (pcs)',cv.pcs||0,'required')}${n('bundles','Bundles',Math.ceil((cv.pcs||0)/500))}${n('cartons','Cartons / bags',Math.ceil((cv.pcs||0)/2000))}<label>Packing date<input type="date" name="date" value="${TODAY}"></label>
  <div class="full" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-act="donePackQC" data-id="${j.id}">Packed — send to Dispatch</button><button class="btn bad" data-act="reworkCut" data-id="${j.id}">Send back to Cutting</button></div>`)}
 if(s==='disp'){const bal=(j.pack.packedPcs||0)-a0.dispatched,c=cust(j.customerId);
  return box(`Dispatch — ${num(bal)} pcs to go${a0.dispatched?' (partial dispatch done)':''}`,`${sel('courier','Courier / transporter',COURIERS,'DTDC')}<label>Airway bill / LR no.<input name="awb" required></label><label>Vehicle no. (if any)<input name="vehicle"></label>${n('pcs','Dispatch quantity (pcs)',bal,'required')}${n('charges','Freight charges (₹)',Math.round(bal*j.bagG/1000*st.freight))}<label class="w2">Delivery address<input name="addr" value="${esc(c.delivery)}"></label>
  <label class="w2">Photo of packed goods<input type="file" accept="image/*" capture="environment" data-photo="pkg"></label><label class="w2">Photo of airway bill / LR copy<input type="file" accept="image/*" capture="environment" data-photo="awb"></label><div class="full"><button type="button" class="btn sm" data-act="samplePhotos" data-k="pkg,awb">Use sample photos (demo only)</button></div><div class="photos full" id="ph"></div>
  <div class="full small muted">On confirmation, ${esc(c.name)} gets a WhatsApp message with the courier and tracking number.</div>
  <div class="full"><button class="btn pri" data-act="dispatch" data-id="${j.id}">Confirm dispatch & notify customer</button></div>`)}
 return '';
}
function recon(){const f=$('#sf');if(!f||!$('#recon'))return;const v=k=>+(f.elements[k]&&f.elements[k].value)||0;const j=S.jobs[ui.modal.id];let bal,txt;
 if(j.stage==='print'){bal=v('inputKg')-(v('acceptedKg')+v('setupW')+v('runW')+v('rejW')+v('returnedKg'));txt=`Issued ${kgf(v('inputKg'))} = accepted ${kgf(v('acceptedKg'))} + waste ${kgf(v('setupW')+v('runW')+v('rejW'))} + returned ${kgf(v('returnedKg'))}`}
 else{const eq=v('pcs')*v('avgG')/1000,de=v('defPcs')*v('avgG')/1000;bal=v('inputKg')-(eq+de+v('trimKg')+v('otherKg')+v('leftoverKg'));txt=`Input ${kgf(v('inputKg'))} = bags ${kgf(eq)} + defective ${kgf(de)} + trim ${kgf(v('trimKg'))} + other ${kgf(v('otherKg'))} + leftover ${kgf(v('leftoverKg'))}`}
 $('#recon').innerHTML=`<div class="${Math.abs(bal)>0.5?'banner':'msg'}" style="margin:0">${esc(txt)} · <b>${Math.abs(bal)>0.5?'Unaccounted '+kgf(bal):'Balanced'}</b></div>`}

/* ---------- other modals ---------- */
function openQuote(id){const q=S.quotes[id];ui.modal={t:'quote',id};const c=cust(q.customerId),k=q.calc,st=ST();
 const text=`*Mahavir Packaging — Quotation ${q.id}*\nDate: ${fmtD(q.date)}\nTo: ${c.name}\nProduct: ${q.product}\nSize: ${q.w}${+q.g1?'+'+q.g1:''}${+q.g2?'+'+q.g2:''} x ${q.l} in, ${q.gauge} ${matOf(q.materialId).unit==='gsm'?'GSM':'gauge'}, ${q.design}\nPrinting: ${k.colours?q.pf+'+'+q.pb+' '+(q.printColour||''):'Plain'}\nQuantity: ${num(q.qty)} pcs\nRate: ${inr2(k.perPc)} per pc (${inr(k.rateKg)}/kg)\nAmount: ${inr(k.price)} + GST ${st.gst}% ${inr(k.gst)} = ${inr(k.total)}\nDelivery: ${fmtD(q.delivery)}\nValid 3 days (raw material prices change daily).`;
 const w=waLink(c,text);const acts=[];
 if(q.status==='Needs approval'&&me.role==='admin')acts.push(`<button class="btn ok" data-act="approveQ" data-id="${q.id}">Approve${q.createJob?' & create job card':''}</button><button class="btn bad" data-act="lostQ" data-id="${q.id}">Reject</button>`);
 if(['Sent','Customer request','Approved'].includes(q.status)&&['admin','sales'].includes(me.role))acts.push(`<button class="btn pri" data-act="convertQ" data-id="${q.id}">Customer confirmed — create job card</button><button class="btn" data-act="lostQ" data-id="${q.id}">Mark lost</button>`);
 openModal(`<span class="small muted">${q.id} · ${esc(q.source)} · ${esc(q.salesBy)}</span><h2 style="margin:4px 0 8px">${esc(c.name)}</h2><span class="chip acc">${esc(q.status)}</span>${q.jobId?` <button class="btn sm" data-act="job" data-id="${q.jobId}">Open ${q.jobId}</button>`:''}
 <section class="grid g2"><div class="card"><h3>Quotation text</h3><pre style="white-space:pre-wrap;font:inherit;font-size:14px">${esc(text)}</pre><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="copy" data-t="${esc(text)}">Copy</button>${w?`<a class="btn sm" style="text-decoration:none;display:inline-flex;align-items:center" href="${w}" target="_blank" rel="noopener">Send on WhatsApp</a>`:''}</div><p class="small muted">${esc(c.phone)}</p></div>
 <div class="card"><h3>Costing</h3><table>${[['Bag weight',num(k.bagG,2)+' g'+(q.sampleG?' (weighed)':'')],['Material to issue',kgf(k.issueKg)+' @ '+inr(k.rate)+'/kg'],['Raw material',inr(k.mat)],['Printing + ink + cylinders',inr(k.print+k.ink+k.cyl)],['Conversion + handles',inr(k.conv+k.handle)],['Packing + freight',inr(k.pack+k.freight)],['Total cost',inr(k.cost)],['Price ex GST',inr(k.price)],['Margin',pct(k.margin)]].map(r=>`<tr><td>${r[0]}</td><td class="n">${r[1]}</td></tr>`).join('')}</table>${img(q.artwork)?`<div class="photos" style="margin-top:8px"><img src="${img(q.artwork)}" alt="Design"></div>`:''}</div></section>
 ${acts.length?`<section style="display:flex;gap:8px;flex-wrap:wrap">${acts.join('')}</section>`:''}
 <section class="card"><h3 style="margin-bottom:8px">History</h3><ul class="tl">${(q.history||[]).slice().reverse().map(t=>`<li><time>${fmtT(t.ts)}</time><span>${esc(t.text)} <span class="muted">— ${esc(t.by)}</span></span></li>`).join('')}</ul></section>`)}
function openCust(id){const c=id?S.customers[id]:{id:'',name:'',contact:'',phone:'',email:'',gst:'',category:'Retail',billing:'',delivery:'',terms:'15 days'};ui.modal={t:'cust',id};
 const J=id?jobs().filter(j=>j.customerId===id):[];
 openModal(`<h2 style="margin-bottom:12px">${id?esc(c.name):'New customer'}</h2><form id="cf" class="form card" onsubmit="return false">${[['name','Customer name'],['contact','Contact person'],['phone','Mobile'],['email','Email'],['gst','GSTIN'],['category','Category'],['terms','Payment terms']].map(x=>`<label>${x[1]}<input name="${x[0]}" value="${esc(c[x[0]])}"></label>`).join('')}<label class="w2">Billing address<input name="billing" value="${esc(c.billing)}"></label><label class="w2">Delivery address<input name="delivery" value="${esc(c.delivery)}"></label><div class="full"><button class="btn pri" data-act="saveCust" data-id="${esc(id)}">Save customer</button></div></form>
 ${J.length?`<section><h3 style="margin-bottom:8px">Order history</h3>${jobTable(J)}</section>`:''}`)}
function openGRN(){ui.modal={t:'grn'};openModal(`<h2 style="margin-bottom:12px">Receive roll (goods receipt)</h2><form id="sf" class="form card" onsubmit="return false"><label class="w2">Material<select name="mat">${Object.values(S.materials).map(m=>`<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></label><label>Supplier<select name="supplier">${SUPPLIERS.map(s=>`<option>${esc(s)}</option>`).join('')}</select></label><label>Roll weight (kg)<input type="number" step="any" min="0" name="kg" required></label><label>Rate ₹/kg<input type="number" step="any" min="0" name="rate"></label><label>Batch / lot<input name="batch"></label><label>Grade<input name="grade" value="Virgin"></label><label>Width<input name="width"></label><label>Gauge / GSM<input name="gauge"></label><label>Colour<input name="colour"></label><label>Location<input name="loc" value="Rack A"></label><label class="chk full"><input type="checkbox" name="qcok" checked> Incoming QC passed</label><div class="full"><button class="btn pri" data-act="saveGRN">Add to stock</button></div></form>`)}

/* ================= guide ================= */
const GUIDE=[['sales','Sales books the order','The customer confirms the quotation: press "Fill demo order", attach a design photo, then "Generate quotation & job card". Roll preparation is notified.','job'],
 ['stores','1 · Roll preparation: check stock','Open the job card: HM Milky is short, so issue what is in stock and raise a purchase.','pr'],
 ['stores','1 · Roll preparation: receive roll','Weigh in the incoming roll with its rate. Stock updates.','recv'],
 ['stores','1 · Roll preparation: roll ready','Issue the balance, note slitting/rewinding, and send the roll to Printing.','print'],
 ['print','2 · Printing','Start on a machine, record ink, waste and accepted kilos, tick the print check. Cutting is notified.','cut'],
 ['conv','3 · Cutting','Start on a D-cut machine, record bags, defectives, trim scrap and leftover film. Packaging is notified.','pack'],
 ['pack','4 · Packaging','Do the final check, record any rejected bags and pack in bundles. Dispatch is notified.','disp'],
 ['dispatch','5 · Dispatch','Assign the courier, enter the airway bill number and attach photos. The customer gets a WhatsApp message.','done'],
 ['customer','Customer sees it','Switch to A Gohil Cotton Hub: the order, tracking number and photos are in the chat.','cust'],
 ['admin','Owners close & review','Raise the invoice and close. Overview, Reports and the Audit log show everything.','closed']];
function samplePhoto(k){const c=document.createElement('canvas');c.width=480;c.height=320;const g=c.getContext('2d');
 if(k==='art'){g.fillStyle='#f4f1ea';g.fillRect(0,0,480,320);g.strokeStyle='#888';g.lineWidth=3;g.strokeRect(150,30,180,260);g.fillStyle='#f4f1ea';g.fillRect(215,45,50,18);g.strokeRect(215,45,50,18);g.fillStyle='#7a1f2b';g.beginPath();g.arc(240,150,48,0,7);g.fill();g.fillStyle='#fff';g.font='bold 22px sans-serif';g.textAlign='center';g.fillText('LOGO',240,158);g.fillStyle='#7a1f2b';g.font='bold 15px sans-serif';g.fillText('Customer artwork',240,232);g.font='12px sans-serif';g.fillText('1+1 maroon, both sides',240,252);g.textAlign='start';g.fillStyle='#555';g.fillText('Sample design for demo',12,310)}
 else if(k==='awb'){g.fillStyle='#f4f1ea';g.fillRect(0,0,480,320);g.fillStyle='#1d2125';g.font='bold 20px sans-serif';g.fillText('AIRWAY BILL / LR COPY',24,40);g.font='14px sans-serif';['Consignor: Mahavir Packaging','Consignee: as per order','Pieces: bundles as packed','Sample image for demo'].forEach((t,i)=>g.fillText(t,24,80+i*26));for(let i=0;i<60;i++){g.fillRect(24+i*7,220,(i*7)%3+1,60)}}
 else{g.fillStyle='#e6dccb';g.fillRect(0,0,480,320);for(let i=0;i<3;i++)for(let r=0;r<2;r++){g.fillStyle=r?'#c9b48d':'#d4c19c';g.fillRect(36+i*142,70+r*112,124,100);g.fillStyle='#d9480f';g.fillRect(36+i*142,112+r*112,124,8)}g.fillStyle='#1d2125';g.font='bold 20px sans-serif';g.fillText(k==='pod'?'PROOF OF DELIVERY':'PACKED BUNDLES',24,40);g.font='13px sans-serif';g.fillText('Sample image for demo',24,306)}
 return c.toDataURL('image/jpeg',.6)}
function demoJob(){const j=S.jobs[ui.demoJob];return j||null}
function renderGuide(){const j=demoJob(),st=j?stagesFor(j):[];const idx=s=>st.indexOf(s);
 const ix=stageIdx(j||{stage:'roll',colours:1});const done=g=>{if(!j)return false;const k=g[3];if(k==='job')return true;if(k==='pr')return !!j.purchase||ix>0;if(k==='recv')return (j.purchase&&j.purchase.status==='Received')||ix>0;if(k==='closed')return j.stage==='closed';if(k==='cust')return ls.get('mp-saw-'+j.id,0)||j.stage==='closed';if(k==='done')return ix>=st.length;return ix>=idx(k)};
 let cur=GUIDE.findIndex(g=>!done(g));if(cur<0)cur=GUIDE.length;
 $('#guide').innerHTML=`<div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><div><h3>Demo: 5,000 HM D-cut bags</h3><p class="small" style="margin:4px 0 0">Job card: Roll preparation → Printing → Cutting → Packaging → Dispatch</p><p class="small muted" style="margin:4px 0 0">${j?`Tracking ${j.id} · ${esc(STAGES[j.stage].n)}`:'Follow the order from quotation to dispatch, switching users as you go.'}</p></div><button class="btn sm" data-act="guide">Hide</button></div>
 <ol>${GUIDE.map((g,i)=>`<li class="${i<cur?'d':i===cur?'c':''}"><span>${i+1}</span><div><b>${esc(g[1])}</b><div class="small muted">${esc(g[2])}</div>${i===cur?`<button class="btn sm pri" style="margin-top:6px" data-act="guideGo" data-i="${i}">${me.role===g[0]?'Go':'Switch to '+esc(ROLES[g[0]])}</button>`:''}</div></li>`).join('')}</ol>
 ${me.role==='admin'?`<p class="small muted" style="margin-top:12px">Start over: <button class="btn sm" data-act="reset">Reset demo data</button></p>`:''}`;$('#guide').hidden=false}

/* ================= WhatsApp channel & live demo ================= */
function welcome(){const n=me.name;return ({sales:`Hi ${n}. Welcome to the Mahavir Packaging ops line. Tap New quotation to price an order at the customer's shop from today's rates — confirmed orders become job cards for the factory automatically.`,
 stores:`Hi ${n}. Job cards for Roll preparation arrive here once the customer confirms. Check stock, weigh in new rolls, prepare the roll and send it on.`,
 print:`Hi ${n}. Rolls ready for Printing arrive here. Start the job, record ink, waste and accepted kilos, and tick the print check.`,
 conv:`Hi ${n}. Rolls ready for Cutting arrive here. Record bags, defectives, scrap and leftover film.`,
 pack:`Hi ${n}. Cut bags ready for Packaging arrive here. Do the final check, record rejects and pack in bundles.`,
dispatch:`Hi ${n}. Packed orders arrive here for Dispatch. Book the courier and attach the parcel and airway bill photos — the customer is told automatically.`,
 customer:`Welcome to Mahavir Packaging. Order standard bags, get your quotation and track dispatch right here.`,
 admin:`Owner alerts: approvals, purchase requisitions and orders ready for billing. Rates can be updated from here too.`})[me.role]}
const QR={sales:[['New quotation','waQuote'],['My quotations','waView','quotes'],['Track orders','waView','work'],["Today's rates",'waRates']],stores:[['My tasks','waView','work'],['Stock','waView','inventory'],['Receive roll','grn']],print:[['My tasks','waView','work']],conv:[['My tasks','waView','work']],pack:[['My tasks','waView','work']],dispatch:[['My tasks','waView','work']],customer:[['Order products','waView','shop'],['Track my order','waTrack']],admin:[['Approvals & billing','waView','work'],['Update rates','waView','prices'],['Summary','waSummary']]};
function chatNotifs(){return Object.values(S.notifs).filter(n=>me.role==='customer'?(n.to==='customer'&&n.cust===me.cust):n.to===me.role)}
const SESSION=24*3600e3;
const hiTs=u=>ls.get('mp-hi-'+u.id,0);
const inSession=u=>Date.now()-hiTs(u)<SESSION;
const chatLog=u=>ls.get('mp-chat-'+u.id,[]);
function logChat(o){const L=chatLog(me);L.push(o);ls.set('mp-chat-'+me.id,L.slice(-60))}
function clearSessions(ids){(ids||USERS.map(u=>u.id)).forEach(id=>{try{localStorage.removeItem('mp-hi-'+id);localStorage.removeItem('mp-chat-'+id)}catch(e){}})}
function waSend(text){text=String(text||'').trim();if(!text)return;const now=Date.now();logChat({ts:now,out:1,t:text});
 if(/^(hi+|hello|hey|hii|namaste|menu|start)\b/i.test(text)){if(!inSession(me))audit('Started WhatsApp session with "'+text+'"','');ls.set('mp-hi-'+me.id,now);logChat({ts:now+1,menu:1})}
 else if(!inSession(me))logChat({ts:now+1,t:'Please send "Hi" to start a conversation with Mahavir Packaging.'});
 else logChat({ts:now+1,t:"Sorry, I didn't catch that. Tap an option on the menu, or send Hi to see it again."});
 forceRender();const w=$('#watext');if(w&&!ui.auto)w.focus()}
function pendingLine(){if(me.role==='customer'){const n=jobs().filter(j=>j.customerId===me.cust&&!['done','closed'].includes(j.stage)).length;return n?`You have ${n} order${n>1?'s':''} in progress.`:''}
 const n=myTasks().length;return n?`${n} item${n>1?'s are':' is'} waiting for you.`:'Nothing is waiting for you right now.'}
function chatHTML(){const it=[],u=me;
 if(!inSession(u)){return `<div class="bub sys">Messages and calls are end-to-end encrypted. This is the Mahavir Packaging business account.</div><div class="bub sys">Send <b>Hi</b> to start.</div>`+chatLog(u).filter(x=>x.ts>hiTs(u)).map(x=>x.out?`<div class="bub out">${esc(x.t)}<time>${new Date(x.ts).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})} <b class="tick">✓✓</b></time></div>`:`<div class="bub in">${esc(x.t)}</div>`).join('')}
 chatLog(u).forEach(x=>it.push(x.out?{ts:x.ts,in:0,t:x.t}:x.menu?{ts:x.ts,in:1,menu:1}:{ts:x.ts,in:1,bot:x.t}));
 chatNotifs().forEach(n=>it.push({ts:n.ts,in:1,n}));
 if(u.role!=='customer')Object.values(S.jobs).forEach(j=>(j.timeline||[]).forEach(t=>{if(t.by===u.name)it.push({ts:t.ts,in:0,t:t.text})}));
 Object.values(S.quotes).forEach(q=>{const mine=u.role==='customer'?(q.customerId===u.cust&&q.source==='Customer portal'):q.salesBy===u.name;if(!mine)return;
  it.push({ts:q.ts,in:0,t:u.role==='customer'?`I'd like to order ${num(q.qty)} pcs ${q.product}`:`New quotation for ${cust(q.customerId).name}: ${q.product}, ${num(q.qty)} pcs`});it.push({ts:q.ts+1,in:1,q})});
 it.sort((a,b)=>a.ts-b.ts);const L=it.slice(-40),latest={};L.forEach(x=>{if(x.n&&x.n.jobId)latest[x.n.jobId]=x});
 let day='',out='';
 L.forEach(x=>{const d=dstr(new Date(x.ts));if(d!==day){day=d;out+=`<div class="day">${d===TODAY?'Today':d===addDays(TODAY,-1)?'Yesterday':fmtD(d)}</div>`}out+=bubble(x,latest)});return out}
function bubble(x,latest){const tm=new Date(x.ts).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
 if(x.menu)return `<div class="bub in"><b>Mahavir Packaging</b><br>${esc(welcome())}${pendingLine()?`<br><br><b>${esc(pendingLine())}</b>`:''}<time>${tm}</time><div class="qr">${(QR[me.role]||[]).map(q=>`<button data-act="${q[1]}" ${q[2]?`data-v="${q[2]}"`:''}>${esc(q[0])}</button>`).join('')}</div></div>`;
 if(x.bot)return `<div class="bub in">${esc(x.bot)}<time>${tm}</time></div>`;
 if(!x.in)return `<div class="bub out">${esc(x.t)}<time>${tm} <b class="tick">✓✓</b></time></div>`;
 let body='',btns='';
 if(x.n){const n=x.n,j=S.jobs[n.jobId];body=esc(n.text);
  if(me.role==='customer'){if(j&&/dispatched/i.test(n.text)){const d=(j.dispatches||[]).filter(d=>d.ts<=n.ts+60000).slice(-1)[0];if(d)body=[d.photoPkg,d.photoAwb].filter(img).map(u=>`<img src="${img(u)}" alt="Dispatch photo">`).join('')+body}if(j)btns=`<button data-act="waTrack">Track order</button>`}
  else if(j){const act=latest[j.id]===x&&j.stage!=='closed'&&can(j.stage);btns=`<button data-act="job" data-id="${j.id}">${act?'Update job card':'View job card'}</button>`}}
 if(x.q){const q=x.q,c=q.calc,stx=q.status==='Customer request'?'awaiting confirmation':q.status.toLowerCase();
  body=me.role==='customer'?`Thank you — order request <b>${q.id}</b> received.<br>${num(q.qty)} pcs · ${inr2(c.perPc)}/pc · ${inr(c.total)} incl. GST.<br>Status: ${esc(stx)}${q.jobId?' · confirmed':''}`
   :`<b>Quotation ${q.id}</b><br>${esc(cust(q.customerId).name)} · ${esc(q.product)}<br>${num(q.qty)} pcs · ${inr2(c.perPc)}/pc · ${inr(c.rateKg)}/kg<br>Total ${inr(c.total)} incl. GST · margin ${pct(c.margin)}<br><span class="small">Status: ${esc(stx)}${q.jobId?' · job card '+q.jobId:''}</span>`;
  if(me.role!=='customer')btns=`<button data-act="quote" data-id="${q.id}">View quotation</button>`}
 return `<div class="bub in">${body}<time>${tm}</time>${btns?`<div class="qr">${btns}</div>`:''}</div>`}
function phoneHTML(){return `<div class="phone" id="phone" data-k="${view+me.id}"><div class="ph-head"><div class="av">MP</div><div><b>Mahavir Packaging</b><small>${me.role==='customer'?'Business account · '+esc(me.name):esc(me.name)+' · '+esc(ROLES[me.role])}</small></div><span class="chip" style="margin-inline-start:auto;background:rgba(255,255,255,.18);color:#fff">WhatsApp</span></div><div class="ph-chat" id="chat"></div>${inSession(me)?`<div class="ph-bar">${(QR[me.role]||[]).map(q=>`<button data-act="${q[1]}" ${q[2]?`data-v="${q[2]}"`:''}>${esc(q[0])}</button>`).join('')}</div>`:''}<form class="ph-comp" id="wacomp"><input id="watext" placeholder="${inSession(me)?'Message':'Type Hi to start'}" autocomplete="off" aria-label="Message"><button class="send" data-act="waSend" aria-label="Send">Send</button></form><div class="ph-sheet" id="sheet" hidden></div></div>`}
const ago=ts=>{const s=(Date.now()-ts)/1000;return s<60?'just now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' h ago':fmtD(dstr(new Date(ts)))};
function feed(n){const ev=[];jobs().forEach(j=>(j.timeline||[]).forEach(t=>ev.push({ts:t.ts,by:t.by,text:t.text,id:j.id})));Object.values(S.notifs).filter(x=>x.to==='customer').forEach(x=>ev.push({ts:x.ts,by:'WhatsApp to '+cust(x.cust).name,text:x.text}));
 ev.sort((a,b)=>b.ts-a.ts);return `<ul class="feed">${ev.slice(0,n).map(e=>`<li class="${Date.now()-e.ts<30000?'fresh':''}"><time>${ago(e.ts)}</time><span><b>${esc(e.by)}</b> · ${esc(e.text)}${e.id?` <span class="muted">${e.id}</span>`:''}</span></li>`).join('')}</ul>`}
function liveDash(){const st=ST(),all=jobs(),open=all.filter(j=>j.stage!=='closed'),dj=demoJob();
 const stock=Object.values(S.rolls).filter(r=>r.status==='Available').reduce((s,r)=>s+r.bal,0);let cons=0,waste=0;all.forEach(j=>{const a=actual(j,st);if(a.costed){cons+=a.consumed;waste+=a.waste}});
 const lanes=ORDER.filter(s=>s!=='closed').map(s=>{const L=open.filter(j=>j.stage===s);return `<div class="ln"><span>${STAGES[s].n}</span><div>${L.map(j=>`<button class="jid ${dj&&j.id===dj.id?'hot':''}" data-act="job" data-id="${j.id}">${j.id.slice(-3)} ${esc(cust(j.customerId).name.split(' ')[0])}</button>`).join('')||'<span class="muted">—</span>'}</div></div>`}).join('');
 let dc='';if(dj){const a=actual(dj,st);dc=`<div class="card" style="border:2px solid var(--acc)"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${dj.id} · ${esc(cust(dj.customerId).name)} · ${num(dj.qty)} pcs</b>${stageChip(dj)}</div>${track(dj)}<div class="kpis" style="margin:0">${kpi('Material issued',kgf(a.issued))}${kpi('Wastage',a.wastePct==null?(a.printWaste?kgf(a.printWaste):'—'):pct(a.wastePct))}${kpi('Good bags',num(a.goodPcs))}${kpi('Dispatched',num(a.dispatched))}${kpi('Est. margin',pct(dj.est.margin))}${kpi('Actual margin',pct(a.margin))}</div></div>`}
 return `<div class="kpis">${kpi('Open orders',open.filter(j=>j.stage!=='done').length)}${kpi('Roll preparation',open.filter(j=>j.stage==='roll').length)}${kpi('Printing · Cutting · Packaging',open.filter(j=>['print','cut','pack'].includes(j.stage)).length)}${kpi('At dispatch',open.filter(j=>j.stage==='disp').length)}${kpi('Raw stock',kgf(stock))}${kpi('Wastage, completed jobs',pct(cons?waste/cons*100:null))}${kpi('Open order value',inr(open.reduce((s,j)=>s+j.est.price,0)))}</div>
 ${dc}<div class="grid g2" style="margin-top:14px"><div class="card"><h3 style="margin-bottom:6px">Shop floor right now</h3><div class="lanes">${lanes}</div></div><div class="card"><h3 style="margin-bottom:6px">Live activity</h3>${feed(12)}</div></div>`}
function sideInfo(){return `<div class="card"><h3>This user works on WhatsApp</h3><p>Field sales, the factory teams and customers use the WhatsApp line; owners usually use the web dashboard. Each person's interface is set with the WhatsApp / Web switch at the top. Both read and write the same live records, so a tap here shows up on the owners' dashboard immediately.</p><p class="small muted">Simulated WhatsApp screen. Going live needs a WhatsApp Business API number with message templates and Flows for the forms.</p></div><div class="card" style="margin-top:14px"><h3 style="margin-bottom:6px">Live activity across the factory</h3>${feed(10)}</div>`}
VIEWS.wa=()=>`<div class="head"><div><h2>WhatsApp</h2><p>${esc(me.name)} (${esc(ROLES[me.role])}) works from WhatsApp. Every conversation starts with the user sending Hi; the menu and their pending work follow.</p></div></div><div class="wa-grid">${phoneHTML()}<div id="dashWrap"></div></div>`;
VIEWS.live=()=>{const A=[['s3','Sales'],['st','Roll prep'],['pr','Printing'],['cv','Cutting'],['pk','Packaging'],['dp','Dispatch'],['c3','Customer'],['o1','Owner']];
 return `<div class="head"><div><h2>Live demo: WhatsApp and web together</h2><p>The phone is the person on the shop floor or at the customer's counter. The right side is the owners' web view. Both use the same live data, so open this link on a second device to watch updates arrive.</p></div><div class="sp"><button class="btn ${ui.auto?'bad':'pri'}" data-act="auto">${ui.auto?'Stop auto-play':'Auto-play the 5,000-bag order'}</button><select data-in="speed" aria-label="Auto-play speed"><option value="1" ${ui.speed!='2'?'selected':''}>Normal speed</option><option value="2" ${ui.speed=='2'?'selected':''}>2× speed</option></select></div></div>
 <div class="actors"><span class="small muted">Phone belongs to</span>${A.map(a=>{const u=USERS.find(x=>x.id===a[0]);return `<button data-act="actor" data-id="${a[0]}" class="${me.id===a[0]?'on':''}" ${ui.auto?'disabled':''}>${a[1]} · ${esc(u.name)}</button>`}).join('')}</div>
 <div id="cap" class="banner" style="margin-top:12px" ${ui.cap?'':'hidden'}>${esc(ui.cap||'')}</div>
 <div class="live-grid" style="margin-top:14px">${phoneHTML()}<div id="dashWrap"></div></div>`};
function renderPhoneParts(){const c=$('#chat');if(c){const h=chatHTML();if(h!==ui.lastChat||!c.dataset.init){const fresh=!c.dataset.init,atB=fresh||c.scrollHeight-c.scrollTop-c.clientHeight<120;ui.lastChat=h;c.innerHTML=h;c.dataset.init=1;if(atB)c.scrollTop=c.scrollHeight}}
 const d=$('#dashWrap');if(d)d.innerHTML=view==='live'?liveDash():sideInfo()}
function capRender(){const c=$('#cap');if(c){c.hidden=!ui.cap;c.textContent=ui.cap||''}}
function forceRender(){const p=$('#phone');if(p)p.dataset.k='';const ae=document.activeElement;if(ae&&ae.blur)ae.blur();render()}
function refreshSheet(kind,html){const sh=$('#sheet');if(isPhone()&&sh&&!sh.hidden&&ui.sheetKind===kind){const sc=sh.scrollTop;openModal(html,kind);sh.scrollTop=sc;return true}return false}
function refreshQF(){if(!refreshSheet('quote',VIEWS.newquote()))render()}
setInterval(()=>{if(isPhone()&&loaded)renderPhoneParts()},15000);

/* auto-play: drives the same buttons a person would tap */
const sleep=ms=>new Promise(r=>setTimeout(r,ms/(+ui.speed||1)));
function chk(){if(!ui.auto||ui.auto.stop)throw new Error('stop')}
async function waitFor(sel,t=9000){const end=Date.now()+t;for(;;){chk();const el=document.querySelector(sel);if(el)return el;if(Date.now()>end)throw new Error('could not find the next button');await new Promise(r=>setTimeout(r,150))}}
async function tap(sel){const el=await waitFor(sel);el.scrollIntoView({block:'nearest'});el.classList.add('tapping');await sleep(700);el.classList.remove('tapping');chk();el.click();await sleep(650)}
async function typeIn(name,v){const el=await waitFor('#sheet [name="'+name+'"]');el.scrollIntoView({block:'center'});el.classList.add('tapping');el.value='';let acc='';for(const ch of String(v)){chk();acc+=ch;if(!acc.endsWith('.')){el.value=acc;el.dispatchEvent(new Event('input',{bubbles:true}))}await sleep(55)}el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));el.classList.remove('tapping');await sleep(200)}
async function expect(jid,st){const end=Date.now()+4000;while(Date.now()<end){chk();const j=S.jobs[jid];if(j&&st.includes(j.stage))return;await new Promise(r=>setTimeout(r,150))}throw new Error('a step did not complete — see the message on screen')}
const sval=n=>+(($('#sheet [name="'+n+'"]')||{}).value)||0;
async function sayHi(){if(inSession(me))return;await sleep(500);const el=await waitFor('#watext');el.classList.add('tapping');let a='';for(const ch of 'Hi'){chk();a+=ch;el.value=a;await sleep(160)}el.classList.remove('tapping');await tap('#wacomp [data-act="waSend"]');await sleep(900)}
async function scene(i,uid,cap){chk();ui.cap=`Step ${i} of 10 · ${cap}`;if(me.id!==uid){closeIf();setUser(USERS.find(x=>x.id===uid),'live',true)}else capRender();await sleep(1100);await sayHi()}
async function runAuto(){if(ui.auto)return;ui.auto={stop:false};clearSessions(['s3','st','pr','cv','pk','dp','c3','o1']);ui.guide=false;$('#guide').hidden=true;
 try{closeIf();if(view!=='live'){view='live';try{history.replaceState(null,'','#live')}catch(e){}}forceRender();
  const openMine=async()=>{await tap(`#chat [data-act="job"][data-id="${jid}"]`)};let jid='';
  await scene(1,'s3',"Suresh (Sales) weighs the sample at the customer's shop; the customer confirms and a job card is created");
  await tap('#phone [data-act="waQuote"]');await tap('#sheet [data-act="demoFill"]');ui.qf.artwork=samplePhoto('art');refreshQF();await sleep(700);
  await typeIn('sampleG','13.1');await sleep(1200);await tap('#sheet [data-act="saveQuote"][data-job]');await sleep(1500);jid=ui.demoJob;closeModal();await sleep(900);
  await scene(2,'st','Job card stage 1 · Roll preparation: Kishore checks HM Milky stock');await openMine();
  if(document.querySelector('#sheet [data-act="raisePR"]')){await tap('#sheet [data-act="raisePR"]');await sleep(700);
   await scene(3,'st','Roll preparation: the new roll from Nylon Unicon is weighed in');await typeIn('kg','150');await tap('#sheet [data-act="receive"]');await sleep(700)}
  else await scene(3,'st','Roll preparation: enough HM Milky in stock, no purchase needed');
  await scene(4,'st','Roll preparation complete: roll issued and sent to Printing');await typeIn('prep','Slit to 24 in, rewound');await tap('#sheet [data-act="issue"]');await expect(jid,['print']);await sleep(900);closeModal();
  await scene(5,'pr','Job card stage 2 · Printing: Dinesh prints, records kilos and checks print quality');await openMine();await tap('#sheet [data-act="start"]');
  const pi=sval('inputKg'),rw=r2(pi*.025);await typeIn('setupW','2.4');await typeIn('runW',rw);await typeIn('rejW','0.5');await typeIn('acceptedKg',r2(pi-2.4-rw-0.5));await sleep(700);await tap('#sheet [data-act="donePrint"]');await expect(jid,['cut']);await sleep(800);closeModal();
  await scene(6,'cv','Job card stage 3 · Cutting: Salim cuts and seals the bags and records scrap');await openMine();await tap('#sheet [data-act="start"]');
  const ci=sval('inputKg'),g=sval('avgG'),trim=r2(ci*.04),left=0.8,def=25,pcs=Math.floor((ci-trim-left-0.3)*1000/g)-def;
  await typeIn('pcs',pcs);await typeIn('defPcs',def);await typeIn('trimKg',trim);await typeIn('leftoverKg',left);await typeIn('otherKg',r2(ci-(pcs*g/1000+def*g/1000+trim+left)));await sleep(700);await tap('#sheet [data-act="doneConv"]');await expect(jid,['pack']);await sleep(800);closeModal();
  await scene(7,'pk','Job card stage 4 · Packaging: Meena does the final check and packs');await openMine();await typeIn('bundles',10);await tap('#sheet [data-act="donePackQC"]');await expect(jid,['disp']);await sleep(800);closeModal();
  await scene(8,'dp','Job card stage 5 · Dispatch: Arjun books DTDC and photographs the parcel and airway bill');await openMine();
  await typeIn('awb','DT'+String(Date.now()).slice(-8));await tap('#sheet [data-act="samplePhotos"]');await tap('#sheet [data-act="dispatch"]');await expect(jid,['done']);await sleep(1600);closeModal();
  await scene(9,'c3','A Gohil Cotton Hub gets the dispatch message with photos on WhatsApp');await sleep(2200);await tap('#phone .ph-bar [data-act="waTrack"]');await sleep(2600);closeModal();
  await scene(10,'o1','An owner invoices and closes the order; every action is in the audit log');await openMine();await tap('#sheet [data-act="closeJob"]');await expect(jid,['closed']);await sleep(1800);closeModal();
  ui.cap=`Done. ${jid} went through all job card stages to invoice; every tap updated the dashboard and the audit log as it happened.`;
 }catch(e){ui.cap=e.message==='stop'?'Auto-play stopped. You can carry on by hand from the current step.':'';if(e.message!=='stop')toast('Auto-play paused: '+e.message,1)}
 finally{ui.auto=null;forceRender()}}

/* ================= actions ================= */
function fv(form,k){const e=form.elements[k];return e?e.value.trim():''}
function fn(form,k){return +(fv(form,k))||0}
function needJob(id){const j=S.jobs[id];return j?clone(j):null}
function setUser(u,v,quiet){me=u;ls.set('mp-user',u.id);if(!quiet)audit('Signed in','',chanOf(u)==='wa'&&v!=='live'&&view!=='live'?'WhatsApp':chanOf(u)==='wa'?'WhatsApp':'Web');view=v||(view==='live'?'live':navFor()[0]);if(!allowed(view))view=navFor()[0];try{history.replaceState(null,'','#'+view)}catch(e){}render();if(!quiet)toast((chanOf(u)==='wa'&&view!=='live'?'WhatsApp · ':'')+u.name+' ('+ROLES[u.role]+')')}
function createJobFromQuote(q){const id=nextId('jobs','JC-'+YM+'-');const t=Date.now();
 const j={id,orderId:'MP-'+id.slice(3),quoteId:q.id,customerId:q.customerId,product:q.product,materialId:q.materialId,design:q.design,w:q.w,g1:q.g1,g2:q.g2,l:q.l,gauge:q.gauge,pf:q.pf,pb:q.pb,printColour:q.printColour,colours:q.calc.colours,qty:q.qty,bagG:q.calc.bagG,delivery:q.delivery,packing:q.packing||'',notes:q.notes||'',salesBy:q.salesBy,est:q.calc,priority:q.priority||'Normal',createdAt:t,stage:'roll',started:false,issues:[],dispatches:[],timeline:[{ts:t,by:me.name,text:'Job card created from '+q.id}]};
 q.status='Converted';q.jobId=id;q.history.push({ts:t,by:me.name,text:'Customer confirmed · job card '+id});audit(`Customer confirmed ${q.id} · job card ${id} created (${num(q.qty)} pcs, ${cust(q.customerId).name})`,id);put('quotes',q);put('jobs',j);
 notify('stores',j,`New job card ${id} (${cust(j.customerId).name}) — roll preparation: ${matOf(j.materialId).name} for ${num(j.qty)} pcs`);
 custMsg(j,`Thank you! Your order ${j.orderId} for ${num(j.qty)} pcs ${j.product} is confirmed. Expected dispatch by ${fmtD(j.delivery)}.`);
 if(j.customerId==='C003'||!S.jobs[ui.demoJob]){ui.demoJob=id;ls.set('mp-demo-job',id)}
 return j}
const ACT={
 samplePhotos:el=>{el.dataset.k.split(',').forEach(k=>{ui.photos[k]=samplePhoto(k)});const ph=$('#ph');if(ph)ph.innerHTML=Object.values(ui.photos).map(x=>`<img src="${img(x)}" alt="Sample photo">`).join('');toast('Sample photos attached')},
 go:el=>{const v=el.dataset.v;if(el.closest('#phone')&&v!=='wa'&&v!=='live'){if(v==='newquote')return ACT.waQuote();if(VIEWS[v])return openModal(VIEWS[v](),v)}closeIf();go(v)},
 chan:el=>{ls.set('mp-ch-'+me.id,el.dataset.v);audit(`Interface for ${me.name} set to ${el.dataset.v==='wa'?'WhatsApp':'web dashboard'}`,'');closeIf();view=el.dataset.v==='wa'?'wa':NAV[me.role][0];try{history.replaceState(null,'','#'+view)}catch(e){}render();toast(el.dataset.v==='wa'?me.name+' now works on WhatsApp':me.name+' now uses the web dashboard')},
 waSend:(el,e)=>{e&&e.preventDefault();const i=$('#watext');if(i){const t=i.value;i.value='';waSend(t)}},
 waQuote:()=>{ui.qf=ui.qf||blankQF();openModal(VIEWS.newquote(),'quote')},
 waView:el=>openModal(VIEWS[el.dataset.v](),el.dataset.v),
 waTrack:()=>openModal(VIEWS.myorders(),'orders'),
 waRates:()=>openModal(`<h3>Today's raw material rates</h3><table style="margin-top:8px">${Object.values(S.materials).map(m=>`<tr><td>${esc(m.name)}</td><td class="n"><b>${inr(m.rate)}</b>/kg</td></tr>`).join('')}</table><p class="small muted">Set by the owners each morning. New quotations use these rates.</p>`,'rates'),
 waSummary:()=>openModal(liveDash(),'sum'),
 actor:el=>{closeIf();setUser(USERS.find(x=>x.id===el.dataset.id),'live')},
 auto:()=>{if(ui.auto){ui.auto.stop=true;toast('Stopping auto-play…')}else runAuto()},close:()=>closeModal(),job:el=>openJob(el.dataset.id),quote:el=>openQuote(el.dataset.id),cust:el=>openCust(el.dataset.id),
 guide:()=>{ui.guide=!ui.guide;if(ui.guide)renderGuide();else $('#guide').hidden=true},
 guideGo:el=>{const g=GUIDE[+el.dataset.i],j=demoJob();const u=g[0]==='customer'?USERS.find(x=>x.cust==='C003'):USERS.find(x=>x.role===g[0]&&(g[0]!=='sales'||x.name==='Suresh'));
  let v=g[0]==='sales'?'newquote':g[0]==='customer'?'myorders':'work';
  if(me.id!==u.id)setUser(u,v);else go(v);if(g[0]==='sales'&&isPhone())return ACT.waQuote();if(j&&!['sales','customer'].includes(g[0])&&S.jobs[j.id]&&can(j.stage))openJob(j.id)},
 switchTo:el=>{const u=USERS.find(x=>x.role===el.dataset.role);closeIf();setUser(u,view==='live'?'live':'work');openJob(el.dataset.id)},
 seed:()=>seedShared(),
 reset:async()=>{if(!ui.resetArm){ui.resetArm=1;toast('Press Reset again within 5 seconds to wipe all data and reload the demo set');setTimeout(()=>ui.resetArm=0,5000);return}ui.resetArm=0;
  if(db){toast('Resetting…');for(const c of COLLS)for(const id of Object.keys(S[c])){try{await db.doc(c+'/'+id).delete()}catch(e){}}await seedShared()}else{S=buildSeed(TODAY,Date.now());persist()}
  ui.demoJob='';ls.set('mp-demo-job','');clearSessions();ui.qf=null;audit('Demo data reset','');closeIf();render();toast('Demo data reset')},
 period:()=>{},repTab:el=>{ui.repTab=el.dataset.v;render()},
 invMat:el=>{ui.invMat=el.dataset.id;render()},
 copy:async el=>{try{await navigator.clipboard.writeText(el.dataset.t);toast('Copied')}catch(e){toast('Copy is blocked here — select the text instead',1)}},
 qfReset:()=>{ui.qf=blankQF();refreshQF()},
 demoFill:()=>{ui.qf=Object.assign(blankQF(),{customerId:'C003',product:'HM Milky White D-cut, 1+1 maroon both sides',materialId:'hm-milky',design:'D-cut',w:12,l:18,gauge:200,pf:1,pb:1,printColour:'Maroon, both sides',newCyl:true,qty:5000,delivery:addDays(TODAY,7),notes:'Material from Nylon Unicon. Dispatch: Masjid Office.',packing:'Bundles of 500'});refreshQF();toast('Demo order filled — add a design photo if you like')},
 saveQuote:el=>{const f=ui.qf,st=ST();let cid=f.customerId;
  if(!cid)return toast('Choose a customer',1);if(cid==='new'){if(!f.newCust.trim())return toast('Enter the new customer name',1);cid=nextId('customers','C');put('customers',{id:cid,name:f.newCust.trim(),contact:'',phone:f.newPhone,email:'',gst:'',category:'Retail',billing:'',delivery:'',terms:'Advance'})}
  const sp=qfToSpec(f);if(!sp.w||!sp.l||!sp.gauge)return toast('Enter width, length and gauge',1);if(!sp.qty)return toast('Enter quantity',1);if(!f.product.trim())sp.product=matOf(sp.materialId).name+' '+sp.design;
  const id=nextId('quotes','QT-'+YM+'-');const c=calc(sp,st,matOf(sp.materialId));const createJob=!!el.dataset.job;
  const q={id,date:TODAY,ts:Date.now(),salesBy:me.name,source:'Field visit',customerId:cid,product:sp.product||f.product,materialId:sp.materialId,design:sp.design,w:sp.w,g1:sp.g1,g2:sp.g2,l:sp.l,gauge:sp.gauge,sampleG:sp.sampleG,pf:sp.pf,pb:sp.pb,printColour:f.printColour,newCyl:!!f.newCyl,qty:sp.qty,delivery:f.delivery,priority:f.priority,packing:f.packing,notes:f.notes,rateKg:sp.rateKg,artwork:img(f.artwork),calc:c,colours:c.colours,createJob,status:c.low?'Needs approval':'Sent',history:[{ts:Date.now(),by:me.name,text:'Quotation generated at '+inr(c.rateKg)+'/kg ('+matOf(sp.materialId).name+' @ '+inr(c.rate)+'/kg)'}]};
  audit(`Quotation ${id} generated for ${cust(cid).name}: ${num(sp.qty)} pcs at ${inr2(c.perPc)}/pc, margin ${pct(c.margin)}`,id);
  if(c.low){put('quotes',q);notify('admin',null,`Quotation ${id} for ${cust(cid).name} is at ${pct(c.margin)} margin — needs owner approval`);ui.qf=null;openQuote(id);toast('Sent to owners for approval');return}
  put('quotes',q);ui.qf=null;
  if(createJob){const j=createJobFromQuote(clone(q));toast('Quotation '+id+' and job card '+j.id+' created · Stores notified');openJob(j.id)}else{toast('Quotation '+id+' saved');openQuote(id)}},
 approveQ:el=>{const q=clone(S.quotes[el.dataset.id]);q.status='Approved';q.history.push({ts:Date.now(),by:me.name,text:'Approved below minimum margin'});audit(`Approved ${q.id} below minimum margin`,q.id);put('quotes',q);
  if(q.createJob){const j=createJobFromQuote(q);openJob(j.id);toast('Approved · job card '+j.id+' created')}else{notify('sales',null,`Quotation ${q.id} approved by ${me.name}`);openQuote(q.id)}},
 lostQ:el=>{const q=clone(S.quotes[el.dataset.id]);q.status='Lost';q.history.push({ts:Date.now(),by:me.name,text:'Marked lost / rejected'});audit(`Marked ${q.id} lost / rejected`,q.id);put('quotes',q);openQuote(q.id)},
 convertQ:el=>{const q=clone(S.quotes[el.dataset.id]);if(q.calc.low&&q.status!=='Approved'&&me.role!=='admin')return toast('Needs owner approval first',1);
  const m=matOf(q.materialId);const c=calc(q,ST(),m);if(Math.abs(c.rate-q.calc.rate)>0.01&&q.date!==TODAY){q.history.push({ts:Date.now(),by:me.name,text:`Repriced at today's rate ${inr(c.rate)}/kg (was ${inr(q.calc.rate)})`});q.calc=c}
  const j=createJobFromQuote(q);toast('Job card '+j.id+' created · Stores notified');openJob(j.id)},
 shopOrder:el=>{const p=CATALOGUE.find(x=>x.id===el.dataset.id),s=ui.shop[p.id]||{size:p.sizes[0],qty:p.design==='Flat / sheet'?2000:5000,print:p.std?1:0};const [w,l]=s.size.split('x').map(Number);
  const sp={w,g1:0,g2:0,l,gauge:p.gauge,design:p.design,pf:s.print?1:0,pb:s.print?1:0,newCyl:!!s.print&&!p.std,qty:+s.qty,materialId:p.mat};const c=calc(sp,ST(),matOf(p.mat));const id=nextId('quotes','QT-'+YM+'-');
  put('quotes',Object.assign(sp,{id,date:TODAY,ts:Date.now(),salesBy:'Customer portal',source:'Customer portal',customerId:me.cust,product:p.name+' '+s.size+(s.print?' printed':''),printColour:s.print?(p.std?'Standard design':'Customer logo'):'',delivery:addDays(TODAY,7),priority:'Normal',calc:c,colours:c.colours,status:'Customer request',history:[{ts:Date.now(),by:me.name,text:'Order placed from customer portal'}]}));
  audit(`Customer placed order request ${id}: ${num(s.qty)} pcs ${p.name} ${s.size}`,id);notify('sales',null,`New portal order ${id} from ${cust(me.cust).name}: ${num(s.qty)} pcs ${p.name} ${s.size}`);toast('Order request '+id+' sent — sales will confirm');if(isPhone())openModal(VIEWS.myorders(),'orders');else go('myorders')},
 issue:el=>{const j=needJob(el.dataset.id),f=$('#sf');let tot=0;const takes=[];for(const e of f.elements){if(e.name&&e.name.startsWith('roll:')){const k=+e.value||0;if(k>0){const r=S.rolls[e.name.slice(5)];if(!r||k>r.bal+0.001)return toast('Roll '+e.name.slice(5)+' has only '+kgf(r?r.bal:0),1);takes.push([r,k]);tot+=k}}}
  const issued=(j.issues||[]).reduce((t,i)=>t+i.kg,0),need=j.est.issueKg-issued;if(!takes.length)return toast('Enter kg to issue from at least one roll',1);
  if(tot<need-0.5&&!el.dataset.force)return toast(`That covers ${kgf(tot)} of ${kgf(need)} needed — raise a purchase for the rest`,1);
  takes.forEach(([r0,k])=>{const r=clone(r0);r.bal=r2(r.bal-k);r.status=r.bal<0.5?'Consumed':'Available';put('rolls',r);j.issues.push({rollId:r.id,kg:r2(k),rate:r.rate,ts:Date.now(),by:me.name});log(j,`Issued ${kgf(k)} from ${r.id}`)});
  if(el.dataset.force)return j;
  const prep=fv(f,'prep');j.rollPrep={by:me.name,ts:Date.now(),notes:prep};const nx=j.colours?'print':'cut';j.stage=nx;j.started=false;log(j,`Roll preparation complete (${kgf(tot+issued)})${prep?' · '+prep:''} — sent to ${STAGES[nx].n}`);put('jobs',j);
  notify(STAGES[nx].r,j,`Roll ready for ${j.id} (${kgf(tot+issued)}) — start ${STAGES[nx].n.toLowerCase()}`);toast(STAGES[nx].n+' team notified');openJob(j.id)},
 raisePR:el=>{const f=$('#sf');let j=needJob(el.dataset.id);const has=[...f.elements].some(e=>e.name&&e.name.startsWith('roll:')&&+e.value>0);
  if(has){el.dataset.force=1;j=ACT.issue(el);if(!j)return}
  const issued=j.issues.reduce((t,i)=>t+i.kg,0),req=r2(j.est.issueKg-issued);const sup=fv(f,'supplier')||'Nylon Unicon';
  j.purchase={reqKg:req,supplier:sup,ts:Date.now(),by:me.name,status:'Requisition raised'};log(j,`Shortage ${kgf(req)} — purchase requisition to ${sup}`);put('jobs',j);
  notify('admin',j,`Purchase requisition: ${kgf(req)} ${matOf(j.materialId).name} from ${sup} for ${j.id}`);toast('Purchase raised · owners notified');openJob(j.id)},
 poSent:el=>{const j=needJob(el.dataset.id);j.purchase.status='PO sent';log(j,'Purchase order sent to '+j.purchase.supplier);put('jobs',j);openJob(j.id)},
 receive:el=>{const j=needJob(el.dataset.id),f=$('#sf');const k=fn(f,'kg');if(k<=0)return toast('Enter the roll weight',1);if(!f.elements.qcok.checked)return toast('Roll failed incoming QC — not added to stock. Contact supplier.',1);
  const n=Math.max(1000,...Object.keys(S.rolls).map(x=>parseInt(x.slice(2),10)||0))+1,rid='R-'+n;
  put('rolls',{id:rid,materialId:j.materialId,supplier:fv(f,'supplier'),grade:'Virgin',width:fv(f,'width'),gauge:fv(f,'gauge'),colour:'',kg:k,bal:k,batch:fv(f,'batch'),date:TODAY,rate:fn(f,'rate')||matOf(j.materialId).rate,loc:fv(f,'loc'),status:'Available',qc:'OK',jobId:j.id});
  j.purchase.status='Received';j.purchase.rollId=rid;j.purchase.recvTs=Date.now();log(j,`GRN: roll ${rid} ${kgf(k)} received from ${fv(f,'supplier')}, QC passed`);put('jobs',j);
  notify('admin',j,`Roll ${rid} (${kgf(k)}) received for ${j.id}`);toast('Roll '+rid+' added to stock');openJob(j.id)},
 start:el=>{const j=needJob(el.dataset.id),f=$('#sf');const rec={machine:fv(f,'machine'),operator:fv(f,'operator')||me.name,start:Date.now()};
  if(j.stage==='print')j.printing=Object.assign(j.printing||{},rec);else j.conv=Object.assign(j.conv||{},rec);j.started=true;log(j,`${STAGES[j.stage].n} started on ${rec.machine} by ${rec.operator}`);put('jobs',j);
  notify('admin',j,`${j.id}: ${STAGES[j.stage].n.toLowerCase()} started on ${rec.machine}`);toast(STAGES[j.stage].n+' started');openJob(j.id)},
 donePrint:el=>{const j=needJob(el.dataset.id),f=$('#sf');const g=k=>fn(f,k);if(!g('inputKg')||!g('acceptedKg'))return toast('Enter input and accepted kg',1);
  const bal=g('inputKg')-(g('acceptedKg')+g('setupW')+g('runW')+g('rejW')+g('returnedKg'));if(Math.abs(bal)>0.5&&!fv(f,'note'))return toast(`Unaccounted ${kgf(bal)} — explain the variance`,1);
  const checks={},fail=[];for(const e of f.elements)if(e.name&&e.name.startsWith('c:')){checks[e.name.slice(2)]=e.checked?1:0;if(!e.checked)fail.push(e.name.slice(2))}
  if(fail.length)return toast('Print check not passed: '+fail.join(', ')+'. Fix and reprint, or record the rejected kilos.',1);
  j.printing=Object.assign(j.printing||{},{inputKg:g('inputKg'),inkKg:g('inkKg'),setupW:g('setupW'),runW:g('runW'),rejW:g('rejW'),acceptedKg:g('acceptedKg'),returnedKg:g('returnedKg'),note:fv(f,'note'),end:Date.now(),done:true});
  j.pqc={result:'Approved',checks,rejKg:0,by:me.name,ts:Date.now()};
  if(g('returnedKg')>0){const r=clone(S.rolls[j.issues[j.issues.length-1].rollId]);r.bal=r2(r.bal+g('returnedKg'));r.status='Available';put('rolls',r);log(j,`Returned ${kgf(g('returnedKg'))} to ${r.id}`)}
  j.stage='cut';j.started=false;log(j,`Printing complete, print check passed · accepted ${kgf(g('acceptedKg'))}, waste ${kgf(g('setupW')+g('runW')+g('rejW'))}, ink ${kgf(g('inkKg'))} — sent to Cutting`);put('jobs',j);notify('conv',j,`Printed roll ready for ${j.id} — start cutting`);toast('Cutting team notified');openJob(j.id)},
 doneConv:el=>{const j=needJob(el.dataset.id),f=$('#sf');const g=k=>fn(f,k);if(!g('inputKg')||!g('pcs'))return toast('Enter input kg and finished bags',1);
  const ag=g('avgG')||j.bagG;const bal=g('inputKg')-(g('pcs')*ag/1000+g('defPcs')*ag/1000+g('trimKg')+g('otherKg')+g('leftoverKg'));if(Math.abs(bal)>0.5&&!fv(f,'note'))return toast(`Unaccounted ${kgf(bal)} — explain the variance`,1);
  j.conv=Object.assign(j.conv||{},{inputKg:g('inputKg'),avgG:ag,pcs:g('pcs'),defPcs:g('defPcs'),trimKg:g('trimKg'),otherKg:g('otherKg'),leftoverKg:g('leftoverKg'),ops:fv(f,'ops'),note:fv(f,'note'),end:Date.now(),done:true});
  if(!j.colours&&g('leftoverKg')>0){const r=clone(S.rolls[j.issues[j.issues.length-1].rollId]);r.bal=r2(r.bal+g('leftoverKg'));r.status='Available';put('rolls',r);log(j,`Returned ${kgf(g('leftoverKg'))} to ${r.id}`)}
  j.stage='pack';j.started=false;log(j,`Cutting complete · ${num(g('pcs'))} bags, ${num(g('defPcs'))} defective, trim ${kgf(g('trimKg'))} — sent to Packaging`);put('jobs',j);notify('pack',j,`${num(g('pcs'))} bags ready for packaging — ${j.id}`);toast('Packaging team notified');openJob(j.id)},
 donePackQC:el=>{const j=needJob(el.dataset.id),f=$('#sf');const checks={},fail=[];for(const e of f.elements)if(e.name&&e.name.startsWith('c:')){checks[e.name.slice(2)]=e.checked?1:0;if(!e.checked)fail.push(e.name.slice(2))}
  if(fail.length)return toast('Final check not passed: '+fail.join(', ')+' — send back to Cutting or fix first',1);const rp=fn(f,'rejPcs');if(rp&&!fv(f,'reason'))return toast('Enter the reason for rejected bags',1);
  const pk=fn(f,'packedPcs');if(!pk)return toast('Enter packed quantity',1);if(pk>(j.conv.pcs||0)-rp)return toast('Packed quantity is more than good bags ('+num((j.conv.pcs||0)-rp)+')',1);
  j.fqc={result:'Approved',checks,rejPcs:rp,reason:fv(f,'reason'),stage:rp?'Cutting':'',by:me.name,ts:Date.now()};
  j.pack={packedPcs:pk,bundles:fn(f,'bundles'),cartons:fn(f,'cartons'),date:fv(f,'date'),by:me.name,ts:Date.now()};j.stage='disp';
  log(j,`Final check passed${rp?' · '+num(rp)+' bags rejected':''} · packed ${num(pk)} pcs in ${j.pack.bundles} bundles — sent to Dispatch`);put('jobs',j);notify('dispatch',j,`${j.id}: ${num(pk)} pcs packed — book the courier`);toast('Dispatch team notified');openJob(j.id)},
 reworkCut:el=>{const j=needJob(el.dataset.id),f=$('#sf');if(!fv(f,'reason'))return toast('Enter the reason for sending back',1);j.fqc={result:'Rework',reason:fv(f,'reason'),by:me.name,ts:Date.now()};j.conv.done=false;j.stage='cut';j.started=false;log(j,'Packaging check: sent back to Cutting for rework — '+fv(f,'reason'));put('jobs',j);notify('conv',j,`${j.id} returned for rework: ${fv(f,'reason')}`);toast('Sent back to Cutting');openJob(j.id)},
 dispatch:el=>{const j=needJob(el.dataset.id),f=$('#sf'),a=actual(j,ST());const bal=j.pack.packedPcs-a.dispatched,pcs=fn(f,'pcs');
  if(!fv(f,'awb'))return toast('Enter the airway bill / LR number',1);if(!pcs||pcs>bal)return toast('Dispatch quantity must be 1 to '+num(bal),1);if(!ui.photos.pkg||!ui.photos.awb)return toast('Attach both photos: packed goods and airway bill',1);
  const d={id:'D'+(j.dispatches.length+1),date:TODAY,courier:fv(f,'courier'),awb:fv(f,'awb'),vehicle:fv(f,'vehicle'),pcs,charges:fn(f,'charges'),addr:fv(f,'addr'),photoPkg:ui.photos.pkg,photoAwb:ui.photos.awb,ts:Date.now(),by:me.name,delivered:false};
  j.dispatches.push(d);const left=bal-pcs;if(left<=0)j.stage='done';log(j,`Dispatched ${num(pcs)} pcs via ${d.courier} (${d.awb})${left>0?' · '+num(left)+' pcs pending':' · all job card stages complete'}`);put('jobs',j);
  const c=cust(j.customerId),msg=`Mahavir Packaging: your order ${j.orderId} — ${num(pcs)} pcs ${j.product} dispatched today via ${d.courier}, ${d.courier==='Transporter (LR)'||d.courier==='Own vehicle'?'ref':'AWB'} ${d.awb}.${left>0?' Balance '+num(left)+' pcs to follow.':''}`;
  custMsg(j,msg);notify('admin',j,`${j.id}: ${num(pcs)} pcs dispatched via ${d.courier}${left>0?' (partial)':' — ready to invoice'}`);
  const w=waLink(c,msg);openJob(j.id);modalBody().insertAdjacentHTML('afterbegin',`<div class="msg" style="margin-bottom:12px"><b>Customer notified</b> (${esc(c.phone)}): ${esc(msg)} ${w?`<a href="${w}" target="_blank" rel="noopener">Open in WhatsApp</a>`:''}</div>`)},
 delivered:el=>{const j=needJob(el.dataset.id),f=$('#sf');j.dispatches.forEach(d=>{if(!d.delivered){d.delivered=true;d.recv=fv(f,'recv');if(ui.photos.pod)d.pod=ui.photos.pod}});log(j,'Delivery confirmed'+(fv(f,'recv')?' · received by '+fv(f,'recv'):''));put('jobs',j);
  custMsg(j,`Mahavir Packaging: order ${j.orderId} delivered. Thank you for your business!`);notify('admin',j,`${j.id} delivered — ready for billing`);toast('Owners notified');openJob(j.id)},
 closeJob:el=>{const j=needJob(el.dataset.id),f=el.closest('form');j.closed={invoice:fv(f,'inv'),ts:Date.now(),by:me.name};j.stage='closed';log(j,`Invoice ${j.closed.invoice} raised · order closed`);put('jobs',j);toast('Order closed');openJob(j.id)},
 prio:el=>{const j=needJob(el.dataset.id);j.priority=j.priority==='Urgent'?'Normal':'Urgent';log(j,'Priority set to '+j.priority);put('jobs',j);if(j.priority==='Urgent')notify(STAGES[j.stage].r,j,`${j.id} marked URGENT`);openJob(j.id)},
 saveRates:()=>{let n=0;document.querySelectorAll('[data-rate]').forEach(i=>{const m=clone(S.materials[i.dataset.rate]),v=+i.value;if(v>0&&v!==m.rate){audit(`Rate for ${m.name} changed ${inr(m.rate)} → ${inr(v)}/kg`,m.id);m.rate=v;m.history=(m.history||[]).filter(h=>h.d!==TODAY).concat([{d:TODAY,rate:v,by:me.name}]).slice(-30);put('materials',m);n++}});
  if(n){notify('sales',null,`Raw material rates updated by ${me.name} for ${fmtD(TODAY)} (${n} change${n>1?'s':''})`);toast(n+' rate(s) updated · sales notified')}else toast('No rates changed')},
 saveSettings:()=>{const f=$('#setform'),st=clone(ST());['layers','wastage','printKg','inkG','inkRate','cyl','loop','pack','freight','margin','minMargin','gst'].forEach(k=>{st[k]=fn(f,k)});DESIGNS.forEach(d=>{st.conv[d]=fn(f,'conv:'+d);st.cut[d]=fn(f,'cut:'+d)});
  if(!st.layers)return toast('Layers must be at least 1',1);st.updatedBy=me.name;st.updatedAt=Date.now();put('settings',st);audit('Quotation formula settings changed','formula');toast('Formula saved — new quotations use it')},
 saveCust:el=>{const f=$('#cf');const id=el.dataset.id||nextId('customers','C');if(!fv(f,'name'))return toast('Enter the customer name',1);const c={id};['name','contact','phone','email','gst','category','terms','billing','delivery'].forEach(k=>c[k]=fv(f,k));put('customers',c);audit((el.dataset.id?'Customer updated: ':'Customer added: ')+c.name,c.id);toast('Customer saved');closeModal()},
 grn:()=>openGRN(),
 saveGRN:()=>{const f=$('#sf');const k=fn(f,'kg');if(k<=0)return toast('Enter roll weight',1);if(!f.elements.qcok.checked)return toast('Roll failed QC — not added to stock',1);const n=Math.max(1000,...Object.keys(S.rolls).map(x=>parseInt(x.slice(2),10)||0))+1;const mid=fv(f,'mat');
  put('rolls',{id:'R-'+n,materialId:mid,supplier:fv(f,'supplier'),grade:fv(f,'grade'),width:fv(f,'width'),gauge:fv(f,'gauge'),colour:fv(f,'colour'),kg:k,bal:k,batch:fv(f,'batch'),date:TODAY,rate:fn(f,'rate')||matOf(mid).rate,loc:fv(f,'loc'),status:'Available',qc:'OK'});audit(`GRN: roll R-${n} ${kgf(k)} ${matOf(mid).name} from ${fv(f,'supplier')}`,'R-'+n);toast('Roll R-'+n+' added');closeModal()},
 csvAudit:()=>{audit('Exported the audit log','');exportCSV('audit-log.csv',[['When','Who','Role','Interface','Action','Reference']].concat((ui.audRows||[]).map(a=>[new Date(a.ts).toLocaleString('en-IN'),a.by,ROLES[a.role]||a.role||'',a.ch,a.act,a.ref])))},
 csvJobs:()=>exportCSV('job-cards.csv',[['Job card','Order','Customer','Product','Qty','Due','Stage','Value ex GST','Est margin %']].concat(jobs().map(j=>[j.id,j.orderId,cust(j.customerId).name,j.product,j.qty,j.delivery,STAGES[j.stage].n,Math.round(j.est.price),num(j.est.margin,1)]))),
 csvRolls:()=>exportCSV('rolls.csv',[['Roll','Material','Supplier','Batch','Received','Kg','Balance','Rate','Location','Status']].concat(Object.values(S.rolls).map(r=>[r.id,matOf(r.materialId).name,r.supplier,r.batch,r.date,r.kg,r.bal,r.rate,r.loc,r.status]))),
 csvRep:()=>{const st=ST();exportCSV('wastage-profitability.csv',[['Job','Customer','Issued kg','Returned kg','Consumed kg','Printing waste kg','Conversion waste kg','Wastage %','Good bags','Est cost','Actual cost','Est margin %','Actual margin %','Print machine','Bag machine']].concat(jobs().filter(j=>inPeriod(j.createdAt)).map(j=>{const a=actual(j,st);return [j.id,cust(j.customerId).name,r2(a.issued),r2(a.returned),r2(a.consumed),r2(a.printWaste),r2(a.convWaste),a.wastePct==null?'':r2(a.wastePct),a.goodPcs,Math.round(j.est.cost),Math.round(a.cost),r2(j.est.margin),a.margin==null?'':r2(a.margin),j.printing?j.printing.machine:'',j.conv?j.conv.machine:'']})))}
};
function closeIf(){const sh=$('#sheet');if(sh){sh.hidden=true;sh.innerHTML='';ui.sheetKind=''}$('#ov').hidden=true;ui.modal=null}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;if(e.target===$('#ov'))return;const f=ACT[el.dataset.act];if(!f||el.tagName==='SELECT')return;if(el.tagName==='A')e.preventDefault();f(el,e)});
document.addEventListener('submit',e=>{if(e.target.id==='wacomp'){e.preventDefault();ACT.waSend(null,e)}});
$('#ov').addEventListener('click',e=>{if(e.target.id==='ov')closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#ov').hidden)closeModal()});
$('#user').addEventListener('change',e=>{const u=USERS.find(x=>x.id===e.target.value);closeIf();ui.qf=null;setUser(u)});
document.addEventListener('change',async e=>{const t=e.target;
 if(t.dataset.act==='period'){ui.period=t.value;render();return}
 if(t.dataset.in&&t.dataset.in!=='audQ'){ui[t.dataset.in]=t.value;if(t.dataset.in!=='speed')render();return}
 if(t.dataset.shop){const p=CATALOGUE.find(x=>x.id===t.dataset.shop);const s=ui.shop[p.id]=ui.shop[p.id]||{size:p.sizes[0],qty:p.design==='Flat / sheet'?2000:5000,print:p.std?1:0};s[t.dataset.k]=t.type==='checkbox'?(t.checked?1:0):t.value;t.blur();if(!refreshSheet('shop',catView(true)))render();return}
 if(t.dataset.photo){const file=t.files&&t.files[0];if(!file)return;try{const u=await readImg(file);if(t.dataset.photo==='qf-art'){ui.qf.artwork=u;t.blur();refreshQF();toast('Design attached')}else{ui.photos[t.dataset.photo]=u;const ph=$('#ph');if(ph)ph.innerHTML=Object.values(ui.photos).map(x=>`<img src="${img(x)}" alt="Attached photo">`).join('');toast('Photo attached')}}catch(err){toast('Could not read that image',1)}return}
 if(t.closest('[data-qf]'))qfInput(t,true)});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.in==='boardQ'||t.dataset.in==='jobQ'||t.dataset.in==='audQ'){ui[t.dataset.in]=t.value;clearTimeout(ui.st);ui.st=setTimeout(()=>{const pos=t.selectionStart;render();const n=document.querySelector(`[data-in="${t.dataset.in}"]`);if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(_){}}},50);return}
 if(t.closest('[data-qf]'))qfInput(t,false);if(t.closest('#sf')&&$('#recon'))recon()});
document.addEventListener('focusout',e=>{if(e.target.closest&&e.target.closest('#main'))setTimeout(()=>{const a=document.activeElement;if(!(a&&$('#main').contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName)))schedule()},0)});
function qfInput(t,changed){if(!t.name||t.type==='file')return;const f=ui.qf;f[t.name]=t.type==='checkbox'?t.checked:t.value;
 if(t.name==='cat'&&changed&&t.value){const p=CATALOGUE.find(x=>x.id===t.value);const [w,l]=p.sizes[0].split('x').map(Number);Object.assign(f,{product:p.name,materialId:p.mat,design:p.design,w,l,g1:'',g2:'',gauge:p.gauge,pf:p.pf||0,pb:p.pb||0});t.blur();refreshQF();return}
 if((t.name==='customerId'||t.name==='materialId')&&changed){t.blur();refreshQF();return}
 const qc=$('#qcalc');if(qc)qc.innerHTML=calcPanel()}
render();setTimeout(()=>{if(!view)go(navFor()[0])},0);
}
