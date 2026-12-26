'use strict';
(() => {
 const $=s=>document.querySelector(s),app=$('#app');
 const BASE={
  elainhavainnot:['Kuvat ja havainnot','📷',''],nuohous:['Nuohous','🧹',''],puut:['Puut','🪵','m³'],ruohonleikkuu:['Ruoho','🌱',''],kuusiaita:['Kuusiaita','🌲',''],rannit:['Rännit','🍂',''],ilmalampopumppu:['Pumppu','💨',''],kaivo:['Juomakaivo','💧',''],lokakaivo:['Lokakaivo','🕳️',''],hiilet:['Hiilet','🔥','kg'],sauna:['Sauna','🧖',''],sahko:['Sähkö','⚡','kWh'],auto:['Sähköauto','🚗','kWh'],ruoat:['Ruoat','🍔',''],ostokset:['Ostokset','🛒',''],huollot:['Huollot','🔧',''],pullonpalautus:['Pullot','♻️','€'],kiinteistovero:['Kiinteistövero','🏛️','€']
 };
 const MONTHS=['Tammikuu','Helmikuu','Maaliskuu','Huhtikuu','Toukokuu','Kesäkuu','Heinäkuu','Elokuu','Syyskuu','Lokakuu','Marraskuu','Joulukuu'];
 const SYMS=['🏠','🔧','🧰','🪓','🚜','🐕','🎣','🚤','🛶','🌿','🍄','🫐','🔑','📦','🔥','💡','🚿','🪟','🧯','🐝','💧','🔬','📝','🦌','📷','🗑️','⚡'];
 const UNITS=['m³','kg','kWh','kerta','€','l','kpl','h','m','pkt','tlk','mm','cm','°C','mg/l','µg/l'];
 const empty=()=>({events:[],categories:[],settings:[],mute:[],photos:[],tasks:[],theme:'light',lastBackup:null,revision:0});
 const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const uid=()=>globalThis.crypto?.randomUUID?.()??('id-'+Date.now()+'-'+Math.random().toString(36).slice(2));
 const iso=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const today=()=>iso(); const dateObj=s=>new Date(Number(s.slice(0,4)),Number(s.slice(5,7))-1,Number(s.slice(8,10)),12);
 const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number(s.slice(0,4))>=1900&&Number(s.slice(0,4))<=2200&&iso(dateObj(s))===s;
 const fi=s=>validDate(s)?dateObj(s).toLocaleDateString('fi-FI'):'';
 const dateIndex=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))/86400000;
 const daysBetween=(a,b)=>dateIndex(b)-dateIndex(a);
 function plus(s,m=0,d=0){const t=dateObj(s),day=t.getDate();t.setDate(1);t.setMonth(t.getMonth()+m);let last=new Date(t.getFullYear(),t.getMonth()+1,0).getDate();t.setDate(Math.min(day,last));t.setDate(t.getDate()+d);return iso(t)}
 const money=n=>new Intl.NumberFormat('fi-FI',{style:'currency',currency:'EUR'}).format(n||0);
 const shortMoney=n=>new Intl.NumberFormat('fi-FI',{maximumFractionDigits:0}).format(n||0)+' €';
 const number=n=>new Intl.NumberFormat('fi-FI',{maximumFractionDigits:4}).format(n);
 const cost=evs=>evs.reduce((sum,e)=>sum+(e.cost??0),0);
 const totalsByUnit=evs=>{let m=new Map();for(let e of evs)if(e.amount!=null)m.set(e.unit||'',(m.get(e.unit||'')||0)+e.amount);return [...m].map(([u,n])=>number(n)+(u?' '+u:'')).join(' · ')};
 const num=v=>v===''||v==null?null:Number.isFinite(Number(String(v).replace(',','.')))?Number(String(v).replace(',','.')):null;
 const sortEvents=es=>[...es].sort((a,b)=>b.event_date.localeCompare(a.event_date)||String(b.created_at??'').localeCompare(String(a.created_at??''))||(Number(b.id)-Number(a.id)||0));
 let db,state=empty(),view={name:'home'},busy=false,toastTimer,photoURLs=[],draft=null,formDirty=false,historyLimit=40,historyFilter={q:'',cat:'',year:'',photos:false},year=Number(today().slice(0,4));
 const backupReminder=window.BackupReminder?.create({appId:'mokkiappi',openSettings:()=>go('settings'),hasData:()=>state.events.length>0||state.tasks.length>0||state.categories.length>0});

 function assert(p,msg){if(!p)throw Error(msg)}
 function unique(arr,label){assert(new Set(arr).size===arr.length,'Varmuuskopiossa on päällekkäisiä '+label+'.')}
 function validate(source){
  assert(source&&typeof source==='object','Virheellinen tietosisältö.');
  for(let key of ['events','categories','settings','mute','photos'])assert(Array.isArray(source[key]),'Varmuuskopiosta puuttuu '+key+'.');
  let s={...empty(),...source};
  s.categories=s.categories.map(c=>{assert(c&&typeof c.id==='string'&&typeof c.name==='string'&&c.name.trim()&&typeof c.symbol==='string','Virheellinen kategoria.');assert(!Object.hasOwn(BASE,c.id),'Oma kategoria käyttää varattua tunnistetta.');return {...c,unit:String(c.unit??'')}});
  unique(s.categories.map(c=>c.id),'kategorioita');
  s.events=s.events.map(e=>{assert(e&&e.id!=null&&typeof e.category==='string'&&typeof e.title==='string'&&validDate(e.event_date),'Varmuuskopiossa on virheellinen merkintä.');assert(e.amount==null||Number.isFinite(Number(e.amount)),'Virheellinen määrä.');assert(e.cost==null||Number.isFinite(Number(e.cost)),'Virheellinen hinta.');if(!Object.hasOwn(BASE,e.category)&&!s.categories.some(c=>c.id===e.category))s.categories.push({id:e.category,name:e.category,symbol:'📁',unit:''});return {...e,id:String(e.id),amount:e.amount==null?null:Number(e.amount),cost:e.cost==null?null:Number(e.cost),unit:String(e.unit??''),notes:String(e.notes??''),created_at:String(e.created_at??e.event_date),next_date:validDate(e.next_date)?e.next_date:null}});
  unique(s.events.map(e=>e.id),'merkintöjä');
  s.settings=s.settings.map(x=>{assert(x&&typeof x.category==='string','Virheellinen toistoasetus.');let m=Number(x.months??0),d=Number(x.days??0);assert(Number.isInteger(m)&&m>=-1&&m<=1200&&Number.isInteger(d)&&d>=0&&d<=36500,'Virheellinen huoltoväli.');return {category:x.category,months:m,days:d}});
  unique(s.settings.map(x=>x.category),'toistoasetuksia');s.mute=[...new Set(s.mute.map(String))];
  s.photos=s.photos.map(p=>{assert(p&&p.id!=null&&p.eventId!=null&&p.blob instanceof Blob&&p.blob.size>0,'Virheellinen kuvatiedosto.');assert(s.events.some(e=>e.id===String(p.eventId)),'Kuvan merkintä puuttuu.');let id=String(p.id);assert(/^[a-zA-Z0-9_-]{1,200}$/.test(id),'Kuvan tunnus ei kelpaa.');return {...p,id,eventId:String(p.eventId),name:String(p.name??'kuva')}});
  unique(s.photos.map(p=>p.id),'kuvia');
  assert(Array.isArray(s.tasks),'Virheellinen tehtävälista.');
  s.tasks=s.tasks.map(t=>{assert(t&&t.id!=null&&typeof t.title==='string'&&(!t.due||validDate(t.due)),'Virheellinen tehtävä.');return {...t,id:String(t.id),due:t.due||null,done:!!t.done}});unique(s.tasks.map(t=>t.id),'tehtäviä');
  if(!['light','dark','ocean','ruska'].includes(s.theme))s.theme='light';s.revision=Number.isSafeInteger(s.revision)&&s.revision>=0?s.revision:0;return s;
 }
 function initDB(){return new Promise((resolve,reject)=>{let r=indexedDB.open('Mokkiappi-PWA-v2',1);r.onupgradeneeded=()=>r.result.createObjectStore('app');r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();resolve(db)};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Sulje Mökkiapin muut ikkunat ja yritä uudestaan.'))})}
 function readState(){return new Promise((res,rej)=>{const r=db.transaction('app','readonly').objectStore('app').get('data');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
 async function save(next){
  const valid=validate(next),expected=state.revision||0;
  valid.revision=expected+1;
  await new Promise((resolve,reject)=>{let tx=db.transaction('app','readwrite'),os=tx.objectStore('app'),r=os.get('data'),conflict=false;r.onsuccess=()=>{if((r.result?.revision||0)!==expected){conflict=true;tx.abort();return}os.put(valid,'data')};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(conflict?Error('Tietoja on muutettu toisessa ikkunassa. Päivitä sovellus ennen uutta tallennusta.'):tx.error??Error('Tallennus keskeytyi.'))});
  state=valid;document.documentElement.dataset.theme=state.theme;
 }
 const copy=()=>structuredClone(state);
 function toast(msg,error=false){clearTimeout(toastTimer);let el=$('#toast');el.hidden=false;el.textContent=msg;el.classList.toggle('error',error);toastTimer=setTimeout(()=>el.hidden=true,error?7000:3300)}
 async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){console.error(e);toast(e?.message||'Toiminto epäonnistui.',true)}finally{busy=false}}
 const cats=()=>[...Object.entries(BASE).map(([id,[name,symbol,unit]])=>({id,name,symbol,unit})),...state.categories];
 const cat=id=>cats().find(c=>c.id===id)??{id,name:'Tuntematon',symbol:'📁',unit:''};
 function sym(s){let m=/^@(#[\da-f]{6})\|(.+)$/i.exec(s??'');return m?'<span class="letter" style="background:'+m[1]+'">'+esc(m[2])+'</span>':esc(s||'📁')}
 const catIcon=c=>'<span class="cat-icon" aria-hidden="true">'+sym(c.symbol)+'</span>';
 const catOpts=(sel,all=false)=> (all?'<option value="">Kaikki kategoriat</option>':'')+cats().map(c=>'<option value="'+esc(c.id)+'" '+(c.id===sel?'selected':'')+'>'+esc(c.name)+'</option>').join('');
 const getRep=c=>state.settings.find(s=>s.category===c)||{category:c,months:0,days:0};
 function repText(r){if(r.months===-1)return 'Automaattinen arvio historiasta';let a=[];if(Math.floor(r.months/12))a.push(Math.floor(r.months/12)+' v');if(r.months%12)a.push(r.months%12+' kk');if(Math.floor(r.days/7))a.push(Math.floor(r.days/7)+' vk');if(r.days%7)a.push(r.days%7+' pv');return a.length?a.join(' '):'Ei toistoa'}
 function schedule(c){
  let r=getRep(c.id),evs=sortEvents(state.events.filter(e=>e.category===c.id)),last=evs[0];if(!last)return null;
  let step=null,info='',auto=false;
  if(r.months===-1){let ds=evs.map(e=>e.event_date).sort(),gaps=ds.slice(1).map((d,i)=>daysBetween(ds[i],d)).filter(n=>n>0).slice(-4);if(gaps.length){let d=Math.max(1,Math.floor(gaps.reduce((a,b)=>a+b,0)/gaps.length));step=s=>plus(s,0,d);info='Arvio historiasta · '+d+' pv';auto=true}}
  else if(r.months>0||r.days>0){step=s=>plus(s,r.months,r.days);info='Toistoväli · '+repText(r)}
  let due=last.next_date??(step?step(last.event_date):null);if(!due||!validDate(due))return null;
  if(last.next_date)info='Merkitty eräpäivä'+(info?' · '+info:'');
  return {c,day:due,last:last.event_date,info,auto,step};
 }
 const dueList=()=>cats().map(schedule).filter(Boolean).sort((a,b)=>a.day.localeCompare(b.day));
 function dueText(d){const n=daysBetween(today(),d);return n<0?'Myöhässä '+(-n)+' pv':n===0?'Tänään':n===1?'Huomenna':n<60?n+' pv päästä':'n. '+Math.round(n/30.4)+' kk päästä'}
 const dueClass=d=>d<today()?'late':daysBetween(today(),d)<=30?'soon':'';
 function projections(y){let out=[];for(const d of dueList()){let date=d.day;for(let i=0;i<5000&&+date.slice(0,4)<=y;i++){if(+date.slice(0,4)===y&&(i===0||date>=today()))out.push({...d,day:date});if(!d.step)break;let next=d.step(date);if(!validDate(next)||next<=date)break;date=next}}return out.sort((a,b)=>a.day.localeCompare(b.day))}
 function photoURL(p){let u=URL.createObjectURL(p.blob);photoURLs.push(u);return u}
 function photoThumb(p){return '<button class="thumb-btn" data-action="photo" data-id="'+esc(p.id)+'" aria-label="Avaa kuva"><img loading="lazy" alt="Merkinnän kuva" src="'+photoURL(p)+'"></button>'}
 const btn=(action,label,cls='primary',id='')=>'<button type="button" class="'+cls+'" data-action="'+action+'"'+(id?' data-id="'+esc(id)+'"':'')+'>'+label+'</button>';
 const back=(action='home',id='')=>btn(action,'← Takaisin','back',id);
 function head(title,subtitle=''){return '<div class="page-head"><div><h1>'+esc(title)+'</h1>'+(subtitle?'<p>'+esc(subtitle)+'</p>':'')+'</div></div>'}
 function section(title,html,link=''){return '<section class="section"><div class="section-title"><h2>'+esc(title)+'</h2>'+link+'</div>'+html+'</section>'}
 function emptyHTML(title,sub){return '<div class="empty"><strong>'+esc(title)+'</strong>'+esc(sub)+'</div>'}
 const stat=(icon,n,label,act,cl='')=>{let tag=act==='noop'?'div':'button';return '<'+tag+' class="stat"'+(act==='noop'?'':' data-action="'+act+'"')+'><span class="icon">'+icon+'</span><strong class="'+cl+'">'+esc(n)+'</strong><span class="muted">'+esc(label)+'</span></'+tag+'>'};
 function entry(e,showCat=true){let c=cat(e.category),p=state.photos.filter(p=>p.eventId===e.id);return '<article class="entry">'+catIcon(c)+'<div class="entry-main"><strong>'+esc(e.title)+'</strong><div class="meta">'+fi(e.event_date)+(showCat?' · '+esc(c.name):'')+(e.amount!=null?' · '+number(e.amount)+' '+esc(e.unit):'')+(e.cost!=null?' · '+money(e.cost):'')+'</div>'+(e.next_date?'<div class="meta">Seuraava: '+fi(e.next_date)+'</div>':'')+(e.notes?'<div class="notes">'+esc(e.notes)+'</div>':'')+(p.length?'<div class="photos">'+p.map(photoThumb).join('')+'</div>':'')+'</div>'+btn('edit','Muokkaa','entry-action',e.id)+'</article>'}
 const entries=(es,show=true)=>'<div class="card list-card">'+(es.length?es.map(e=>entry(e,show)).join(''):emptyHTML('Ei merkintöjä','Lisää ensimmäinen tapahtuma.'))+'</div>';
 function dueRow(d){return '<div class="due-row">'+catIcon(d.c)+'<div class="due-main"><strong>'+esc(d.c.name)+'</strong><div class="meta">'+fi(d.day)+' · '+esc(d.info)+'</div><span class="pill '+dueClass(d.day)+'">'+dueText(d.day)+'</span></div>'+btn('add','Kirjaa','secondary',d.c.id)+'</div>'}
 function dues(es){return '<div class="card list-card">'+(es.length?es.map(dueRow).join(''):emptyHTML('Ei tulevia huoltoja','Aseta kategorialle toistoväli tai seuraava eräpäivä.'))+'</div>'}
 function taskRow(t){return '<article class="entry"><button data-action="toggle-task" data-id="'+esc(t.id)+'" class="entry-action" aria-label="'+(t.done?'Merkitse avoimeksi':'Merkitse tehdyksi')+'">'+(t.done?'✓':'○')+'</button><div class="entry-main"><strong style="'+(t.done?'text-decoration:line-through;opacity:.65':'')+'">'+esc(t.title)+'</strong>'+(t.due?'<div class="meta '+(!t.done?dueClass(t.due):'')+'">'+fi(t.due)+(t.done?'':' · '+dueText(t.due))+'</div>':'')+'</div>'+btn('edit-task','Muokkaa','entry-action',t.id)+'</article>'}
 function renderHome(){
  const evs=sortEvents(state.events),thisYear=evs.filter(e=>e.event_date.startsWith(today().slice(0,4))),dl=dueList(),late=dl.filter(d=>d.day<=today()).length,openTasks=state.tasks.filter(t=>!t.done);
  let result='<section class="hero"><div class="eyebrow">'+esc(new Date().toLocaleDateString('fi-FI',{weekday:'long',day:'numeric',month:'long'}))+'</div><h1>Oma mökki</h1><p>Huollot, kulut ja mökkielämän muistot.</p>'+btn('add','＋ Uusi merkintä')+'</section>';
  result+='<div class="stat-grid">'+stat('📖',thisYear.length,'merkintää tänä vuonna','history-year')+stat('€',shortMoney(cost(thisYear)),'kulut tänä vuonna','year-current')+stat('◷',late,'erääntynyttä huoltoa','soon',late?'late':'')+'</div>';
  if(!evs.length)result+='<div class="notice"><div>📦</div><p><strong>Onko sinulla vanha Mökkiappi?</strong><br>Palauta vanha ZIP kaikkine kuvineen.</p>'+btn('settings','Palauta','link')+'</div>';
  result+=section('Seuraavaksi',dues(dl.slice(0,3)),btn('soon','Kaikki huollot →','link'));
  result+=section('Tehtävälista',openTasks.length?'<div class="card list-card">'+openTasks.slice(0,4).map(taskRow).join('')+'</div>':'<div class="card"><p class="muted">Ei avoimia tehtäviä.</p></div>',btn('soon','Avaa lista →','link')+' '+btn('new-task','＋ Tehtävä','link'));
  result+=section('Kategoriat','<input type="search" id="category-search" placeholder="Etsi kategoriaa" aria-label="Etsi kategoriaa" style="margin-bottom:10px"><div class="category-grid">'+cats().map(c=>{let all=evs.filter(e=>e.category===c.id),n=all.filter(e=>e.event_date.startsWith(today().slice(0,4))).length;return '<button class="cat-tile" data-action="category" data-id="'+esc(c.id)+'">'+catIcon(c)+'<strong>'+esc(c.name)+'</strong><small>'+n+' tänä vuonna<br>'+all.length+' yhteensä</small></button>'}).join('')+'<button class="cat-tile new" data-action="new-category"><span class="cat-icon">＋</span><strong>Uusi kategoria</strong></button></div>');
  result+=section('Viimeisimmät merkinnät',entries(evs.slice(0,5)),btn('history','Koko historia →','link'));
  return result;
 }
 function renderCategory(id){let c=cat(id),evs=sortEvents(state.events.filter(e=>e.category===id)),d=dueList().find(d=>d.c.id===id),years=[...new Set(evs.map(e=>e.event_date.slice(0,4)))],amounts=Object.create(null);for(const e of evs)if(e.amount!=null)amounts[e.unit||'(ei yksikköä)']=(amounts[e.unit||'(ei yksikköä)']||0)+e.amount;
  return back()+'<section class="card"><div class="category-head">'+catIcon(c)+'<div><h1>'+esc(c.name)+'</h1><p class="muted">'+esc(repText(getRep(id)))+'</p></div></div><div class="actions">'+btn('add','＋ Merkintä','primary',id)+btn('repeat','◷ Huoltoväli','secondary',id)+'</div>'+(id==='auto'?'<div style="margin-top:8px">'+btn('tuya','⬆ Tuo Tuya-lataukset (CSV)','ghost block')+'</div>':id==='sahko'?'<div style="margin-top:8px">'+btn('caruna','⬆ Tuo Carunan kuukausiraportti','ghost block')+'</div>':'')+(state.categories.some(x=>x.id===id)?'<div style="margin-top:8px">'+btn('edit-category','Muokkaa kategoriaa','ghost block',id)+'</div>':'')+'</section><div class="stat-grid">'+stat('📖',evs.length,'merkintää','noop')+stat('€',shortMoney(cost(evs)),'kulut yhteensä','noop')+stat('◷',d?fi(d.day):'–','seuraava huolto','noop',d?dueClass(d.day):'')+'</div>'+
  (Object.keys(amounts).length?section('Määrät yhteensä','<div class="card line-list">'+Object.entries(amounts).map(([u,n])=>'<div><span>'+esc(u)+'</span><strong>'+number(n)+'</strong></div>').join('')+'</div>'):'')+
  (years.length?section('Vuosittain','<div class="card line-list">'+years.map(y=>{let e=evs.filter(x=>x.event_date.startsWith(y));return '<div><strong>'+y+'</strong><span>'+e.length+' merkintää · '+money(cost(e))+(totalsByUnit(e)?' · '+esc(totalsByUnit(e)):'')+'</span></div>'}).join('')+'</div>'):'')+
  (d?section('Seuraava huolto',dues([d])):'')+section('Tapahtumahistoria',entries(evs,false));
 }

 let tuyaRows=[],tuyaFileName='';
 function renderTuya(){
  const rows=TuyaImport.plan(tuyaRows,state.events),ready=rows.filter(r=>r.status==='new'),review=rows.filter(r=>r.status==='review'),duplicates=rows.filter(r=>r.status==='duplicate');
  return back('category','auto')+head('Tuo Tuya-lataukset','CSV-tiedostosta sähköauto-kategoriaan')+
   '<section class="card settings-card"><p>Vie Tuyassa lataushistoria Export-toiminnolla ja valitse CSV-tiedosto tästä tai jaa se Androidin jakovalikosta Mökkiappiin.</p><input type="file" id="tuya-file" accept=".csv,text/csv,text/plain,application/vnd.ms-excel,application/octet-stream" aria-label="Valitse Tuya CSV"><p class="muted tiny">Tiedot käsitellään vain tässä laitteessa. Aiemmat merkinnät ja kuvat säilyvät.</p></section>'+
   (!tuyaRows.length?'':'<section class="card settings-card"><h2>Esikatselu</h2><p>'+esc(tuyaFileName)+' · '+rows.length+' latausta</p><p>'+ready.length+' uutta, '+duplicates.length+' valmiiksi kirjattua, '+review.length+' tarkistettavaa</p><p class="muted tiny">Saman päivämäärän ja energiamäärän täsmäys ohitetaan. Epäselvät merkinnät voit valita itse.</p><div>'+rows.map(r=>'<label class="tuya-row"><input type="checkbox" class="tuya-check" value="'+esc(r.key)+'" '+(r.status==='new'?'checked':r.status==='duplicate'?'disabled':'')+'><span><strong>'+fi(r.date)+' · '+number(r.amount)+' kWh</strong><small>'+esc(r.start+'–'+r.end+' · '+r.duration)+'</small><small>'+esc(r.reason)+'</small></span></label>').join('')+'</div><p id="tuya-total" aria-live="polite"></p>'+btn('tuya-save','Tuo valitut lataukset','primary block')+'</section>');
 }
 function updateTuyaTotal(){const el=$('#tuya-total');if(!el)return;const selected=new Set([...document.querySelectorAll('.tuya-check:checked:not(:disabled)')].map(x=>x.value)),rows=tuyaRows.filter(x=>selected.has(x.key));el.textContent=rows.length+' valittu · '+number(rows.reduce((n,r)=>n+r.amount,0))+' kWh';const b=app.querySelector('[data-action=tuya-save]');if(b)b.disabled=!rows.length}
 async function loadTuyaFile(file){
  assert(file&&file.size>0,'Valitse CSV-tiedosto.');assert(file.size<=2*1024*1024,'Tiedosto saa olla enintään 2 Mt.');
  let rows;try{rows=TuyaImport.parse(await file.text());assert(rows.length,'Tiedostossa ei ole latauksia.')}catch(e){tuyaRows=[];tuyaFileName='';go('tuya','',true);throw e}
  tuyaRows=rows;tuyaFileName=file.name||'Jaettu CSV';go('tuya','',true);
 }
 async function receiveTuyaShare(){
  const url=new URL(location.href),key=url.searchParams.get('tuya-share');if(!key)return;
  url.searchParams.delete('tuya-share');history.replaceState(null,'',url.href);
  if(!/^[A-Za-z0-9-]{1,100}$/.test(key)||key==='error'){go('tuya','',true);toast('Jaetun tiedoston vastaanotto epäonnistui. Valitse CSV tästä.',true);return}
  const cache=await caches.open('mokkiappi-tuya-inbox-v1'),request=new URL('./tuya-inbox/'+key,location.href),response=await cache.match(request.href);
  if(!response){go('tuya','',true);toast('Jaettu tiedosto ei löytynyt. Valitse CSV tästä.',true);return}
  try{const blob=await response.blob();await loadTuyaFile(new File([blob],'Jaettu Tuya CSV',{type:'text/csv'}));}
  catch(e){go('tuya','',true);toast(e.message,true)}
  finally{await cache.delete(request.href)}
 }
 async function importTuya(){
  const selected=new Set([...document.querySelectorAll('.tuya-check:checked:not(:disabled)')].map(el=>el.value)),rows=TuyaImport.plan(tuyaRows,state.events).filter(r=>r.status!=='duplicate'&&selected.has(r.key));assert(rows.length,'Valitse vähintään yksi uusi lataus.');
  if(rows.some(r=>r.status==='review')&&!confirm('Olet valinnut mahdollisesti jo käsin kirjattuja latauksia. Tuodaanko valitut silti?'))return;
  const n=copy();for(const r of rows)n.events.push({id:uid(),category:'auto',event_date:r.date,title:'Sähköauto',amount:r.amount,unit:'kWh',cost:null,next_date:null,notes:'Tuya · '+r.start+'–'+r.end+' · '+r.duration+(r.endDate!==r.date?' (päättyi '+fi(r.endDate)+')':''),created_at:r.key,tuyaKey:r.key});
  await save(n);tuyaRows=[];tuyaFileName='';go('category','auto',true);toast(rows.length+' latausta tuotu · '+number(rows.reduce((n,r)=>n+r.amount,0))+' kWh.');
 }


 let carunaRows=[],carunaNames=[];
 function renderCaruna(){
  const rows=CarunaImport.plan(carunaRows,state.events),ready=rows.filter(r=>r.mode==='new'),review=rows.filter(r=>r.mode==='review'||r.mode==='update'),dupes=rows.filter(r=>r.mode==='duplicate');
  return back('category','sahko')+head('Tuo Caruna-raportti','Kuukausittainen sähkönkulutus ja siirtomaksut')+
   '<section class="card settings-card"><p>Valitse Carunan kuukausitason XLSX- tai CSV-raportit. Voit valita useita tiedostoja kerralla.</p><input type="file" id="caruna-file" multiple accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/octet-stream" aria-label="Valitse Carunan raportit"><p class="muted tiny">Tuonti tallentaa Kokonaissiirto (kWh) ja Kokonaismaksu (€). Kokonaismaksu on Carunan raportin verkkopalvelumaksu, ei erillisen sähkönmyyjän lasku. Tietoja ei lähetetä verkkoon.</p></section>'+
   (!rows.length?'':'<section class="card settings-card"><h2>Esikatselu</h2><p>'+esc(carunaNames.join(', '))+'</p><p>'+rows.length+' kuukautta · '+ready.length+' uutta, '+dupes.length+' samaa, '+review.length+' tarkistettavaa</p><p class="muted tiny">Aiemmin tuotu muuttunut kuukausi voidaan päivittää valitsemalla se. Vuosimerkintöjen korvaus tarkistaa sekä kWh- että euromäärän.</p><div id="caruna-year-preview"></div><label class="check"><input type="checkbox" id="caruna-archive" checked> Siirrä täsmäävät käsin kirjatut vuosimerkinnät arkistoon (ei summiin; kuvat ja muistiinpanot säilyvät)</label><div class="actions">'+btn('caruna-toggle','Valitse kaikki tarkistettavat','ghost')+'</div><details><summary>Kuukausikohtaiset tiedot</summary><div>'+rows.map(r=>'<label class="tuya-row"><input type="checkbox" class="caruna-check" value="'+esc(r.key)+'" '+(r.mode==='new'?'checked':r.mode==='duplicate'?'disabled':'')+'><span><strong>'+esc(MONTHS[r.month-1]+' '+r.year)+' · '+number(r.amount)+' kWh</strong><small>'+(r.cost==null?'Ei hintaa':money(r.cost))+(r.status?' · '+esc(r.status):'')+'</small><small>'+esc(r.mode==='duplicate'?'Tuotu jo aiemmin':r.mode==='update'?'Arvo muuttunut: aiemmin '+number(r.prior.amount)+' kWh / '+money(r.prior.cost):r.mode==='review'?'Käsin kirjattu kulutus samassa kuussa; tarkista':'Uusi kuukausi')+'</small></span></label>').join('')+'</div></details><p id="caruna-total" aria-live="polite"></p>'+btn('caruna-save','Tuo valitut kuukaudet','primary block')+'</section>');
 }
 function selectedCaruna(){const selected=new Set([...document.querySelectorAll('.caruna-check:checked:not(:disabled)')].map(x=>x.value));return CarunaImport.plan(carunaRows,state.events).filter(r=>r.mode!=='duplicate'&&selected.has(r.key))}
 function updateCarunaPreview(){
  const el=$('#caruna-total');if(!el)return;const rows=selectedCaruna(),matches=CarunaImport.matchingAnnual(state.events,rows),archiving=!!$('#caruna-archive')?.checked,matchYears=new Set(matches.map(x=>x.year)),years=[...new Set(carunaRows.map(r=>r.year))].sort();
  const totals=years.map(y=>{const group=rows.filter(r=>r.year===y),all=carunaRows.filter(r=>r.year===y),sum=all.reduce((a,r)=>a+r.amount,0),costs=all.every(r=>r.cost!=null)?money(all.reduce((a,r)=>a+r.cost,0)):'ei kaikkia hintoja',old=state.events.filter(e=>e.category==='sahko'&&!e.carunaMonth&&!e.carunaArchive&&e.amount!=null&&e.event_date.startsWith(y));return '<div class="caruna-year"><strong>'+y+' · '+all.length+' kk</strong><small>'+number(sum)+' kWh · '+costs+' · '+group.length+' valittu</small>'+(old.length?'<small>'+esc(matchYears.has(y)?(archiving?'Täsmäävä vuosimerkintä arkistoidaan.':'Täsmäävä vuosimerkintä jää summiin.'): 'Käsin kirjattua kulutusta jää vuodelle. Tarkista kaksoislaskenta.')+'</small>':'')+'</div>'}).join('');
  $('#caruna-year-preview').innerHTML=totals;el.textContent=rows.length+' valittu · '+number(rows.reduce((n,r)=>n+r.amount,0))+' kWh';const b=app.querySelector('[data-action=caruna-save]');if(b)b.disabled=!rows.length&&!(archiving&&matches.length)
 }
 async function loadCarunaFiles(files){
  assert(files.length&&files.length<=10,'Valitse 1–10 raporttia.');
  try{const rows=[];for(const f of files){const date=/(\d{2})-(\d{2})-(\d{4})/.exec(f.name||'');const reportDate=date?date[3]+'-'+date[2]+'-'+date[1]:'';
   for(const r of await CarunaImport.fileRows(f))rows.push({...r,reportDate:validDate(reportDate)?reportDate:''})}
   carunaRows=CarunaImport.combine(rows);carunaNames=files.map(f=>f.name||'Raportti');go('caruna','',true);
  }catch(e){carunaRows=[];carunaNames=[];go('caruna','',true);throw e}
 }
 async function importCaruna(){
  const rows=selectedCaruna(),archive=!!$('#caruna-archive')?.checked,possible=CarunaImport.matchingAnnual(state.events,rows),matches=archive?possible:[],ids=new Set(matches.map(a=>a.event.id));
  assert(rows.length||matches.length,'Valitse tuotavat kuukaudet.');
  const years=new Set(rows.map(r=>r.year)),unresolved=state.events.filter(e=>e.category==='sahko'&&!e.carunaMonth&&!e.carunaArchive&&e.amount!=null&&years.has(e.event_date.slice(0,4))&&!ids.has(e.id));
  let msg='Tallennetaanko '+rows.length+' Caruna-kuukautta?'+(matches.length?'\n'+matches.length+' täsmäävää vanhaa vuosimerkintää arkistoidaan (alkuperäiset tiedot ja kuvat säilyvät).':'');
  if(unresolved.length)msg+='\nHuomaa: '+unresolved.length+' käsin kirjattua kulutusmerkintää jää summiin. Tarkista mahdollinen kaksoislaskenta.';
  if(!confirm(msg))return;
  const n=copy();
  for(const a of matches){const e=n.events.find(x=>x.id===a.event.id);e.carunaArchive={amount:e.amount,unit:e.unit,cost:e.cost,title:e.title};e.notes=(e.notes?e.notes+'\n':'')+'Alkuperäinen vuosisumma: '+number(e.amount)+' '+e.unit+(e.cost!=null?' · '+money(e.cost):'')+'. Korvattu Carunan kuukausitiedoilla. Alkuperäinen merkintä säilytetty.';e.title='Sähkö – vanha vuosiyhteenveto '+a.year;e.amount=null;e.cost=null;e.unit=''}
  for(const r of rows){
   const existing=n.events.find(e=>e.category==='sahko'&&e.carunaMonth===r.key),note='Caruna · '+MONTHS[r.month-1]+' '+r.year+(r.status?' · '+r.status:'')+(r.reportDate?' · raportti '+fi(r.reportDate):'')+(r.reportDate&&r.reportDate.slice(0,7)===r.key&&r.reportDate<r.date?' (vajaa kuukausi)':'');
   if(existing){existing.amount=r.amount;existing.cost=r.cost;existing.unit='kWh';existing.carunaReportDate=r.reportDate||'';existing.carunaStatus=r.status;const old=String(existing.carunaNote||'');existing.notes=old&&existing.notes.includes(old)?existing.notes.replace(old,note):existing.notes?existing.notes+'\n'+note:note;existing.carunaNote=note}
   else n.events.push({id:uid(),category:'sahko',event_date:r.date,title:'Sähkö – '+MONTHS[r.month-1]+' '+r.year,amount:r.amount,unit:'kWh',cost:r.cost,next_date:null,notes:note,created_at:new Date().toISOString(),carunaMonth:r.key,carunaReportDate:r.reportDate||'',carunaStatus:r.status,carunaNote:note})
  }
  await save(n);carunaRows=[];carunaNames=[];go('category','sahko',true);toast(rows.length+' kuukautta tallennettu'+(matches.length?', '+matches.length+' vuosimerkintää arkistoitu':'')+'.')
 }

 function renderSoon(){let dl=dueList(),ts=[...state.tasks].sort((a,b)=>Number(a.done)-Number(b.done)||(a.due||'9999').localeCompare(b.due||'9999'));return head('Huollot ja tehtävät','Toistuvat huollot, arviot ja omat tehtävät.')+btn('ics','📅 Vie huollot kalenteriin','ghost block')+ '<p class="muted tiny" style="margin-top:8px">ICS-tiedosto sisältää seuraavat huoltopäivät. Tuo kalenteriin uudelleen tietojen muuttuessa; muistutukset toimivat kalenterisovelluksen asetusten mukaan.</p>'+section('Tulevat huollot',dues(dl))+section('Tehtävälista','<div class="card list-card">'+(ts.length?ts.map(taskRow).join(''):emptyHTML('Ei tehtäviä','Lisää yksittäinen tehtävä.'))+'</div>',btn('new-task','＋ Tehtävä','link'))}
 function historyRows(){let q=historyFilter.q.trim().toLocaleLowerCase('fi'),arr=sortEvents(state.events).filter(e=>(!historyFilter.cat||e.category===historyFilter.cat)&&(!historyFilter.year||e.event_date.startsWith(historyFilter.year))&&(!historyFilter.photos||state.photos.some(p=>p.eventId===e.id))&&(!q||[e.title,e.notes,cat(e.category).name,e.unit,e.event_date,fi(e.event_date)].join(' ').toLocaleLowerCase('fi').includes(q)));
  return '<p class="muted tiny" style="margin:5px 0 10px">'+arr.length+' merkintää · '+money(cost(arr))+'</p>'+entries(arr.slice(0,historyLimit))+(arr.length>historyLimit?'<div style="margin-top:12px">'+btn('more-history','Näytä lisää ('+Math.min(arr.length-historyLimit,40)+')','ghost block')+'</div>':'')}
 function renderHistory(){let years=[...new Set(state.events.map(e=>e.event_date.slice(0,4)))].sort().reverse();return head('Historia','Etsi merkintöjä ja kuvia.')+'<div class="history-tools"><input id="history-search" type="search" placeholder="Hae nimestä tai muistiinpanoista" aria-label="Hae historiasta" value="'+esc(historyFilter.q)+'"><div class="filter-row"><select id="history-cat" aria-label="Kategoria">'+catOpts(historyFilter.cat,true)+'</select><select id="history-year" aria-label="Vuosi"><option value="">Kaikki vuodet</option>'+years.map(y=>'<option '+(y===historyFilter.year?'selected':'')+'>'+y+'</option>').join('')+'</select></div><label class="check"><input type="checkbox" id="history-photos" '+(historyFilter.photos?'checked':'')+'> Vain kuvalliset</label></div><div id="history-results">'+historyRows()+'</div>'}
 function renderYear(){let es=state.events.filter(e=>e.event_date.startsWith(String(year))),pr=projections(year),prev=state.events.filter(e=>e.event_date.startsWith(String(year-1))),byMonth=MONTHS.map((n,i)=>es.filter(e=>+e.event_date.slice(5,7)===i+1)),mx=Math.max(1,...byMonth.map(x=>Math.abs(cost(x)))),rank=cats().map(c=>({c,v:cost(es.filter(e=>e.category===c.id))})).filter(x=>x.v!==0).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v)),rm=Math.max(1,...rank.map(x=>Math.abs(x.v)));
  let chart='<div class="card"><h3>Kuukausittaiset kulut</h3><div class="bar-chart">'+byMonth.map((e,i)=>{let v=cost(e);return '<div class="bar-row"><span>'+MONTHS[i].slice(0,3)+'</span><div class="bar-track"><div class="bar-fill" style="width:'+Math.abs(v)/mx*100+'%;'+(v<0?'background:var(--warm)':'')+'"></div></div><strong>'+shortMoney(v)+'</strong></div>'}).join('')+'</div></div>';
  let ranks='<div class="card"><h3>Kulut kategorioittain</h3>'+(rank.length?rank.map(({c,v})=>'<div class="rank-row"><span>'+sym(c.symbol)+' '+esc(c.name)+'</span><strong>'+money(v)+'</strong><div class="bar-track"><div class="bar-fill" style="width:'+Math.abs(v)/rm*100+'%;'+(v<0?'background:var(--warm)':'')+'"></div></div></div>').join(''):emptyHTML('Ei kirjattuja kuluja','Kulut näkyvät täällä.'))+'</div>';
  return '<div class="page-head"><div><h2>Vuosikatsaus</h2><p>Merkinnät, kulut ja huoltosuunnitelma</p></div><div class="year-nav">'+btn('prev-year','‹','',year)+'<h1>'+year+'</h1>'+btn('next-year','›','',year)+'</div></div><div class="stat-grid">'+stat('📖',es.length,'merkintää','year-history')+stat('€',shortMoney(cost(es)),'kulut yhteensä','noop')+stat('↔',shortMoney(cost(prev)),(year-1)+' kulut','noop')+'</div><div class="split">'+chart+ranks+'</div><p class="muted tiny" style="margin-top:8px">Summat laskettu merkintöjen Hinta € -kentästä. Hyvitykset voi kirjata negatiivisina.</p>'+section('Vuosikalenteri','<div class="month-grid">'+byMonth.map((entries,i)=>{let mp=pr.filter(d=>+d.day.slice(5,7)===i+1),done=cats().map(c=>({c,e:entries.filter(e=>e.category===c.id)})).filter(x=>x.e.length);return '<article class="month-card '+(today().startsWith(year+'-'+String(i+1).padStart(2,'0'))?'current':'')+'"><div class="month-heading"><h3>'+MONTHS[i]+'</h3><small>'+ (cost(entries)!==0?money(cost(entries)):'')+'</small></div>'+done.map(({c,e})=>'<div class="month-item"><button data-action="category" data-id="'+esc(c.id)+'">'+sym(c.symbol)+' '+esc(c.name)+' ×'+e.length+'</button><small>'+e.map(x=>+x.event_date.slice(-2)).sort((a,b)=>a-b).slice(0,8).map(d=>d+'.').join(' ')+(e.length>8?'…':'')+'</small></div>').join('')+mp.map(d=>'<div class="month-item '+dueClass(d.day)+'"><button data-action="category" data-id="'+esc(d.c.id)+'">'+sym(d.c.symbol)+' '+esc(d.c.name)+'</button><small>'+fi(d.day)+' · '+(d.day<today()?'myöhässä':d.auto?'arvio':'tulossa')+'</small></div>').join('')+(!done.length&&!mp.length?'<p class="muted tiny">Ei merkintöjä</p>':'')+'</article>'}).join('')+'</div>');
 }
 function field(label,name,type,value='',extra=''){return '<div class="field"><label for="'+name+'">'+esc(label)+'</label><input id="'+name+'" name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></div>'}
 function renderEventForm(){
  let e=draft.event,c=cat(e.category);
  return back(draft.return.name,draft.return.id)+head(draft.edit?'Muokkaa merkintää':'Uusi merkintä')+'<form id="event-form" class="card form-card"><div class="field"><label for="category">Kategoria</label><select name="category" id="category">'+catOpts(e.category)+'</select></div><div class="field"><label for="event_date">Päivämäärä</label><div class="quick"><button type="button" data-action="date" data-id="0">Tänään</button><button type="button" data-action="date" data-id="-1">Eilen</button><button type="button" data-action="date" data-id="-7">−1 vk</button></div><input id="event_date" name="event_date" type="date" required value="'+esc(e.event_date)+'"></div>'+field('Nimi / kuvaus','title','text',e.title,'required maxlength="250"')+'<div class="fields">'+field('Määrä','amount','text',e.amount??'','inputmode="decimal" placeholder="Valinnainen"')+field('Yksikkö','unit','text',e.unit??c.unit,'list="units" placeholder="Esim. kWh"')+'</div><datalist id="units">'+UNITS.map(u=>'<option value="'+esc(u)+'">').join('')+'</datalist>'+field('Hinta €','cost','text',e.cost??'','inputmode="decimal" placeholder="Valinnainen"')+field('Seuraava eräpäivä (valinnainen)','next_date','date',e.next_date??'')+'<div class="field"><label for="notes">Lisätiedot</label><textarea id="notes" name="notes" placeholder="Muistiinpanot, mittaustulokset…">'+esc(e.notes||'')+'</textarea></div><div class="field"><label>Kuvat</label><div class="actions"><button type="button" class="secondary" data-action="camera">📷 Ota kuva</button><button type="button" class="ghost" data-action="gallery">🖼 Valitse kuvat</button></div><input hidden type="file" id="camera" accept="image/*" capture="environment"><input hidden type="file" id="gallery" accept="image/*" multiple><div class="photos" id="draft-photos">'+draftPhotos()+'</div></div><button class="primary block" type="submit">Tallenna merkintä</button>'+ (draft.edit?'<button type="button" class="danger block" data-action="delete-event" data-id="'+esc(e.id)+'">Poista merkintä</button>':'')+'</form>'}
 function draftPhotos(){return draft.photos.map(p=>'<div class="photo-item"><img alt="Valittu kuva" src="'+photoURL(p)+'"><button type="button" data-action="remove-draft-photo" data-id="'+esc(p.id)+'" aria-label="Poista kuva">×</button></div>').join('')}
 function renderRepeat(id){let c=cat(id),r=getRep(id),auto=r.months===-1;return back('category',id)+head('Huoltoväli',c.name)+'<form id="repeat-form" class="card form-card"><div class="field"><label for="repeat-mode">Toiston tyyppi</label><select id="repeat-mode" name="mode"><option value="none" '+(!auto&&!r.months&&!r.days?'selected':'')+'>Ei toistoa</option><option value="auto" '+(auto?'selected':'')+'>Automaattinen arvio</option><option value="custom" '+(!auto&&(r.months||r.days)?'selected':'')+'>Oma huoltoväli</option></select></div><p class="muted tiny">Automaattinen arvio käyttää viimeisimpiä enintään neljää erillisten tapahtumapäivien väliä. Kategoria tarvitsee vähintään kaksi eri päivälle tehtyä merkintää.</p><div id="repeat-custom" class="fields" '+(auto||(!r.months&&!r.days)?'hidden':'')+'>'+field('Vuodet','years','number',Math.floor(Math.max(r.months,0)/12),'min="0" max="100" step="1"')+field('Kuukaudet','months','number',Math.max(r.months,0)%12,'min="0" max="1200" step="1"')+field('Viikot','weeks','number',Math.floor(r.days/7),'min="0" max="5200" step="1"')+field('Päivät','days','number',r.days%7,'min="0" max="36500" step="1"')+'</div><label class="check"><input type="checkbox" name="notify" '+(!state.mute.includes(id)?'checked':'')+'> Mukaan kalenterivientiin</label><button class="primary block" type="submit">Tallenna</button></form>'}
 function renderCatForm(id){let c=id?cat(id):{id:'',name:'',symbol:'🏠',unit:''},letter=/^@(#[\da-f]{6})\|(.+)$/i.exec(c.symbol);return back(id?'category':'home',id)+head(id?'Muokkaa kategoriaa':'Uusi kategoria')+'<form id="cat-form" class="card form-card">'+field('Nimi','cat-name','text',c.name,'required maxlength="45"')+field('Oletusyksikkö','cat-unit','text',c.unit,'maxlength="24"')+'<div class="field"><label for="symbol-mode">Symboli</label><select id="symbol-mode" name="mode"><option value="emoji">Emoji</option><option value="letter" '+(letter?'selected':'')+'>Värillinen alkukirjain</option></select></div><div id="emoji-box" class="field" '+(letter?'hidden':'')+'><label for="cat-symbol">Emoji</label><input id="cat-symbol" name="emoji" value="'+esc(letter?'🏠':c.symbol)+'" maxlength="12"><div class="quick">'+SYMS.map(s=>'<button type="button" data-action="symbol" data-id="'+esc(s)+'">'+esc(s)+'</button>').join('')+'</div></div><div id="letter-box" '+(!letter?'hidden':'')+'>'+field('Väri','cat-color','color',letter?.[1]||'#2f855a')+'</div><button type="submit" class="primary block">Tallenna kategoria</button>'+(id?btn('delete-category','Poista kategoria','danger block',id):'')+'</form>'}
 function renderTaskForm(id){let t=state.tasks.find(t=>t.id===id)||{title:'',due:''};return back('soon')+head(id?'Muokkaa tehtävää':'Uusi tehtävä')+'<form id="task-form" class="card form-card">'+field('Tehtävä','task-title','text',t.title,'required maxlength="200"')+field('Eräpäivä (valinnainen)','task-due','date',t.due??'')+'<button class="primary block" type="submit">Tallenna tehtävä</button>'+(id?btn('delete-task','Poista tehtävä','danger block',id):'')+'</form>'}
 function renderSettings(){return head('Asetukset','Paikalliset tiedot · Mökkiappi 2.4')+
 '<section class="card settings-card"><h2>Ulkoasu</h2><div class="theme-grid">'+[['light','Metsä'],['dark','Yö'],['ocean','Järvi'],['ruska','Ruska']].map(([key,label])=>'<button class="theme-choice '+(state.theme===key?'selected':'')+'" data-action="theme" data-id="'+key+'" data-theme="'+key+'" aria-pressed="'+(state.theme===key)+'">'+label+'</button>').join('')+'</div></section>'+

 '<section class="card settings-card"><h2>Varmuuskopiointi</h2><p>'+state.events.length+' merkintää · '+state.photos.length+' kuvaa · '+state.categories.length+' omaa kategoriaa</p><p>Vie kaikki tiedot, kuvat, tehtävät ja asetukset yhteen ZIP-tiedostoon. Varmuuskopio on hyvä säilyttää muualla kuin selaimen tallennustilassa.</p>'+btn('backup','⬇ Lataa varmuuskopio','primary block')+(state.lastBackup?'<p>Viimeisin varmuuskopion vienti: '+esc(fi(state.lastBackup))+'</p>':'')+'<div id="backup-reminder-panel"></div><hr style="border:0;border-top:1px solid var(--line);width:100%"><h3>Palauta tiedot</h3><p>Myös vanha Python/Termux-Mökkiapin ZIP käy. Tiedot tarkistetaan ennen korvaamista.</p><input type="file" id="restore-file" accept=".zip,application/zip"><button data-action="restore" class="ghost block">Palauta varmuuskopiosta</button></section>'+
 '<section class="card settings-card"><h2>Vienti ja tallennustila</h2>'+btn('csv','Vie merkinnät CSV-tiedostoon','ghost block')+btn('persist','Pyydä pysyvä tallennustila','ghost block')+'<p id="storage-status">Tallennus vain tällä laitteella.</p><p>Selaimen tietojen tyhjentäminen voi poistaa merkinnät. Siksi ZIP-varmuuskopio on tärkeä.</p></section>'+
 '<section class="card settings-card"><h2>Asenna aloitusnäytölle</h2><p>Android/Chrome: avaa selaimen ⋮-valikko ja valitse Asenna sovellus tai Lisää aloitusnäytölle. Avaa sovellus internetissä kerran; jatkossa se toimii myös offline-tilassa.</p>'+btn('install','Asenna sovellus','ghost block')+'</section>';
 }
 function render(scroll=true){
  for(const u of photoURLs)URL.revokeObjectURL(u);photoURLs=[];
  let html='';
  switch(view.name){case 'home':html=renderHome();break;case 'category':html=renderCategory(view.id);break;case 'tuya':html=renderTuya();break;case 'caruna':html=renderCaruna();break;case 'soon':html=renderSoon();break;case 'year':html=renderYear();break;case 'history':html=renderHistory();break;case 'add':html=renderEventForm();break;case 'repeat':html=renderRepeat(view.id);break;case 'new-category':case 'edit-category':html=renderCatForm(view.id);break;case 'new-task':case 'edit-task':html=renderTaskForm(view.id);break;case 'settings':html=renderSettings();break;default:html=renderHome()}
  app.innerHTML=(view.name==='home'?'<div id="backup-reminder" hidden></div>':'')+html;backupReminder?.mount();let active=['category','repeat','new-category','edit-category','tuya','caruna'].includes(view.name)?'home':['new-task','edit-task'].includes(view.name)?'soon':view.name;
  document.querySelectorAll('.bottom-nav button').forEach(b=>{b.classList.toggle('active',b.dataset.action===active);if(b.dataset.action===active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  if(scroll)window.scrollTo(0,0);
  if(view.name==='settings')storageInfo();if(view.name==='tuya')updateTuyaTotal();if(view.name==='caruna')updateCarunaPreview();
 }
 function go(name,id='',force=false){
  if(view.name==='add'&&formDirty&&!force&&!confirm('Hylätäänkö tallentamattomat muutokset?'))return;
  if(name!=='add'){draft=null;formDirty=false}
  view={name,id};render();
 }
 function openEvent(id,edit=false){
  if(view.name==='add'&&formDirty&&!confirm('Hylätäänkö tallentamattomat muutokset?'))return;
  let e=edit?state.events.find(e=>e.id===id):null;if(edit&&!e)return;
  let c=cat(id||'elainhavainnot'),ret=['home','category','soon','history','year'].includes(view.name)?{...view}:{name:'home'};
  draft={edit,return:ret,event:e?{...e}:{id:uid(),category:c.id,event_date:today(),title:c.name,amount:null,unit:c.unit,cost:null,next_date:null,notes:'',created_at:new Date().toISOString()},photos:e?state.photos.filter(p=>p.eventId===e.id).map(p=>({...p})):[]};
  formDirty=false;view={name:'add'};render();
 }
 function download(blob,name){let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)}
 async function storageInfo(){let el=$('#storage-status');if(!el)return;try{const p=await navigator.storage?.persisted?.(),s=await navigator.storage?.estimate?.();el.textContent=(p?'Pysyvä tallennustila käytössä.':'Tallennus on selaimen paikallisessa tilassa.')+(s?.usage!=null?' Käytössä noin '+number(s.usage/1048576)+' Mt.':'')}catch{}}
 async function restoreFromFile(f){
  toast('Tarkistetaan varmuuskopiota…');let n=validate(await MokkiBackup.restore(f));
  if(!confirm('Varmuuskopio sisältää '+n.events.length+' merkintää, '+n.photos.length+' kuvaa ja '+n.categories.length+' omaa kategoriaa.\n\nKorvataanko tämän laitteen nykyiset tiedot?'))return false;
  await save(n);historyFilter={q:'',cat:'',year:'',photos:false};go('home','',true);toast('Palautettu: '+n.events.length+' merkintää ja '+n.photos.length+' kuvaa.');return true;
 }
 function icsEscape(s){return String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,')}
 function ics(){let list=dueList().filter(d=>!state.mute.includes(d.c.id));if(!list.length){toast('Ei vietäviä huoltoja.');return}let now=new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mokkiappi//FI','CALSCALE:GREGORIAN'];for(let d of list){let title=icsEscape('Mökki: '+d.c.name);lines.push('BEGIN:VEVENT','UID:mokki-'+encodeURIComponent(d.c.id)+'@mokkiappi','DTSTAMP:'+now,'DTSTART;VALUE=DATE:'+d.day.replaceAll('-',''),'DTEND;VALUE=DATE:'+plus(d.day,0,1).replaceAll('-',''),'SUMMARY:'+title,'DESCRIPTION:'+icsEscape(d.info),'TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+title,'TRIGGER;RELATED=START:PT9H','END:VALARM','END:VEVENT')}lines.push('END:VCALENDAR');download(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}),'mokkiappi-huollot.ics');toast('Kalenteritiedosto ladattu.')}
 function csv(){let cell=s=>{let v=String(s??'');if(/^[=+@-]/.test(v)&&typeof s==='string'&&!/^[-+]?\d+(?:[.,]\d+)?$/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'},rows=[['Päivämäärä','Kategoria','Nimi','Määrä','Yksikkö','Hinta EUR','Seuraava eräpäivä','Muistiinpanot'],...sortEvents(state.events).map(e=>[e.event_date,cat(e.category).name,e.title,e.amount==null?'':String(e.amount).replace('.',','),e.unit,e.cost==null?'':String(e.cost).replace('.',','),e.next_date,e.notes])];download(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'mokkiappi-merkinnat-'+today()+'.csv');toast('CSV ladattu.')}
 async function addPhotos(files){
  if(!draft)return;let cur=draft;
  for(let f of files){if(!/^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp)$/i.test(f.type)&&!(/\.(jpe?g|png|webp|gif|avif|heic|heif|bmp)$/i.test(f.name)))throw Error('Valitse kuvatiedosto.');if(f.size>30*1024*1024)throw Error('Yksittäinen kuva saa olla enintään 30 Mt.');if(!f.size)throw Error('Kuva on tyhjä.');let blob=f;
   if(['image/jpeg','image/png','image/webp'].includes(f.type)&&f.size>900000){try{let bitmap=await createImageBitmap(f),ratio=Math.min(1,1800/Math.max(bitmap.width,bitmap.height)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(bitmap.width*ratio));cv.height=Math.max(1,Math.round(bitmap.height*ratio));let ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(bitmap,0,0,cv.width,cv.height);bitmap.close();const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',.86));if(b&&b.size<f.size)blob=b}catch{}}
   if(draft!==cur)return;cur.photos.push({id:uid(),eventId:cur.event.id,name:f.name,blob});
  }
  if(draft===cur){formDirty=true;$('#draft-photos').innerHTML=draftPhotos()}
 }
 function refreshHistory(){historyLimit=40;for(const u of photoURLs)URL.revokeObjectURL(u);photoURLs=[];$('#history-results').innerHTML=historyRows()}
 let deferredInstall=null;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e});
 window.addEventListener('appinstalled',()=>{deferredInstall=null;toast('Sovellus asennettu.')});
 document.addEventListener('click',e=>{
  let b=e.target.closest('[data-action]');if(!b)return;e.preventDefault();let a=b.dataset.action,id=b.dataset.id||'';if(busy)return;
  if(['home','soon','year','history','settings','category','repeat','new-category','edit-category','new-task','edit-task','tuya','caruna'].includes(a)){go(a,id);return}
  switch(a){
   case 'noop':break;
   case 'tuya-save':run(importTuya);break;
   case 'caruna-save':run(importCaruna);break;
   case 'caruna-toggle':document.querySelectorAll('.caruna-check:not(:disabled)').forEach(x=>x.checked=true);updateCarunaPreview();break;
   case 'add':openEvent(id);break;
   case 'edit':openEvent(id,true);break;
   case 'history-year':historyFilter={q:'',cat:'',year:today().slice(0,4),photos:false};go('history');break;
   case 'year-history':historyFilter={q:'',cat:'',year:String(year),photos:false};go('history');break;
   case 'year-current':year=+today().slice(0,4);go('year');break;
   case 'prev-year':case 'next-year':year=Math.max(1900,Math.min(2200,year+(a==='prev-year'?-1:1)));render(false);break;
   case 'more-history':historyLimit+=40;for(const url of photoURLs)URL.revokeObjectURL(url);photoURLs=[];$('#history-results').innerHTML=historyRows();break;
   case 'date':$('#event_date').value=plus(today(),0,+id);formDirty=true;break;
   case 'camera':case 'gallery':$('#'+a).click();break;
   case 'remove-draft-photo':draft.photos=draft.photos.filter(p=>p.id!==id);$('#draft-photos').innerHTML=draftPhotos();formDirty=true;break;
   case 'photo':{let p=state.photos.find(p=>p.id===id);if(!p)break;let dialog=$('#photo-dialog'),im=dialog.querySelector('img');im.src=URL.createObjectURL(p.blob);dialog.showModal();break}
   case 'symbol':$('#cat-symbol').value=id;break;
   case 'delete-event':run(async()=>{if(!confirm('Poistetaanko merkintä ja kaikki sen kuvat?'))return;let n=copy(),old=n.events.find(e=>e.id===id);n.events=n.events.filter(e=>e.id!==id);n.photos=n.photos.filter(p=>p.eventId!==id);await save(n);go('category',old.category,true);toast('Merkintä poistettu.')});break;
   case 'delete-category':run(async()=>{assert(!state.events.some(e=>e.category===id),'Kategoriassa on vielä merkintöjä.');if(!confirm('Poistetaanko kategoria?'))return;let n=copy();n.categories=n.categories.filter(c=>c.id!==id);n.settings=n.settings.filter(s=>s.category!==id);n.mute=n.mute.filter(c=>c!==id);await save(n);go('home','',true);toast('Kategoria poistettu.')});break;
   case 'toggle-task':run(async()=>{let n=copy(),t=n.tasks.find(t=>t.id===id);if(!t)return;t.done=!t.done;t.completed_at=t.done?today():null;await save(n);render(false);toast(t.done?'Tehtävä tehty!':'Tehtävä avattu uudelleen.')});break;
   case 'delete-task':run(async()=>{if(!confirm('Poistetaanko tehtävä?'))return;let n=copy();n.tasks=n.tasks.filter(t=>t.id!==id);await save(n);go('soon','',true);toast('Tehtävä poistettu.')});break;
   case 'theme':run(async()=>{let n=copy();n.theme=id;await save(n);render(false)});break;
   case 'backup':run(async()=>{toast('Muodostetaan ZIP-varmuuskopiota…');let n=copy();n.lastBackup=today();const blob=await MokkiBackup.exportZip(n);download(blob,'mokkiappi-varmuuskopio-'+today()+'.zip');await save(n);render(false);toast('Varmuuskopio ladattu.')});break;
   case 'restore':run(async()=>{let f=$('#restore-file').files[0];assert(f,'Valitse ensin ZIP-varmuuskopio.');b.disabled=true;try{await restoreFromFile(f)}finally{b.disabled=false}});break;
   case 'persist':run(async()=>{if(!navigator.storage?.persist){toast('Selaimesi ei tue pysyvän tallennustilan pyyntöä.',true);return}let ok=await navigator.storage.persist();await storageInfo();toast(ok?'Pysyvä tallennustila myönnetty.':'Selain ei myöntänyt pysyvää tallennustilaa. Säilytä varmuuskopiot.',!ok)});break;
   case 'ics':ics();break;
   case 'csv':csv();break;
   case 'install':run(async()=>{if(!deferredInstall){toast('Avaa Chromen ⋮-valikko ja valitse Asenna sovellus.');return}await deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null});break;
  }
 });
 const dlg=$('#photo-dialog');dlg.querySelector('button').onclick=()=>dlg.close();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});dlg.addEventListener('close',()=>{let im=dlg.querySelector('img');URL.revokeObjectURL(im.src);im.removeAttribute('src')});
 app.addEventListener('input',e=>{let el=e.target;if(view.name==='add')formDirty=true;if(el.id==='history-search'){historyFilter.q=el.value;refreshHistory()}else if(el.id==='category-search'){let q=el.value.trim().toLocaleLowerCase('fi');document.querySelectorAll('.cat-tile[data-action=category]').forEach(t=>t.hidden=!cat(t.dataset.id).name.toLocaleLowerCase('fi').includes(q))}});
 app.addEventListener('change',e=>{let el=e.target;if(el.id==='caruna-file'){let files=[...el.files];if(files.length)run(()=>loadCarunaFiles(files));}else if(el.id==='caruna-archive'||el.classList.contains('caruna-check'))updateCarunaPreview();else if(el.id==='tuya-file'){let f=el.files[0];if(f)run(()=>loadTuyaFile(f));}else if(el.classList.contains('tuya-check'))updateTuyaTotal();else if(el.id==='history-cat'){historyFilter.cat=el.value;refreshHistory()}else if(el.id==='history-year'){historyFilter.year=el.value;refreshHistory()}else if(el.id==='history-photos'){historyFilter.photos=el.checked;refreshHistory()}else if(el.id==='category'&&draft){let prev=cat(draft.event.category),next=cat(el.value);if(!$('#title').value||$('#title').value===prev.name)$('#title').value=next.name;if(!$('#unit').value||$('#unit').value===prev.unit)$('#unit').value=next.unit;draft.event.category=next.id}else if(el.id==='camera'||el.id==='gallery'){let files=[...el.files];el.value='';run(()=>addPhotos(files))}else if(el.id==='repeat-mode')$('#repeat-custom').hidden=el.value!=='custom';else if(el.id==='symbol-mode'){$('#emoji-box').hidden=el.value==='letter';$('#letter-box').hidden=el.value!=='letter'}});
 app.addEventListener('submit',e=>{e.preventDefault();let form=e.target;if(busy)return;run(async()=>{const f=new FormData(form),get=k=>String(f.get(k)??'').trim();let n=copy();
  if(form.id==='event-form'){let d=draft;assert(d,'Merkinnän tiedot puuttuvat.');assert(get('title'),'Anna merkinnälle nimi.');assert(validDate(get('event_date')),'Tarkista päivämäärä.');assert(!get('next_date')||validDate(get('next_date')),'Tarkista seuraava eräpäivä.');assert(!get('amount')||num(get('amount'))!==null,'Määrä ei ole kelvollinen numero.');assert(!get('cost')||num(get('cost'))!==null,'Hinta ei ole kelvollinen numero.');let event={...d.event,category:get('category'),event_date:get('event_date'),title:get('title'),amount:num(get('amount')),unit:get('unit'),cost:num(get('cost')),next_date:get('next_date')||null,notes:get('notes')};assert(cats().some(c=>c.id===event.category),'Valitse kategoria.');n.events=n.events.filter(e=>e.id!==event.id).concat(event);n.photos=n.photos.filter(p=>p.eventId!==event.id).concat(d.photos);await save(n);go('category',event.category,true);toast('Merkintä tallennettu.')}
  else if(form.id==='repeat-form'){let id=view.id,m=0,d=0;if(get('mode')==='auto')m=-1;else if(get('mode')==='custom'){m=Number(get('years'))*12+Number(get('months'));d=Number(get('weeks'))*7+Number(get('days'));assert(m+d>0,'Anna positiivinen huoltoväli.')}n.settings=n.settings.filter(s=>s.category!==id).concat({category:id,months:m,days:d});n.mute=n.mute.filter(c=>c!==id);if(!f.has('notify'))n.mute.push(id);await save(n);go('category',id,true);toast('Huoltoväli tallennettu.')}
  else if(form.id==='cat-form'){let id=view.id||'c_'+uid(),name=get('cat-name');assert(name,'Anna kategorialle nimi.');let symbol=get('mode')==='letter'?'@'+get('cat-color')+'|'+(Array.from(name)[0]||'?').toUpperCase():get('emoji')||'📁';let c={id,name,symbol,unit:get('cat-unit')};n.categories=n.categories.filter(c=>c.id!==id).concat(c);await save(n);go('category',id,true);toast('Kategoria tallennettu.')}
  else if(form.id==='task-form'){let id=view.id||uid(),old=n.tasks.find(t=>t.id===id);assert(get('task-title'),'Anna tehtävälle nimi.');assert(!get('task-due')||validDate(get('task-due')),'Tarkista eräpäivä.');let t={...old,id,title:get('task-title'),due:get('task-due')||null,done:old?.done||false};n.tasks=n.tasks.filter(t=>t.id!==id).concat(t);await save(n);go('soon','',true);toast('Tehtävä tallennettu.')}
 })});
 window.addEventListener('beforeunload',e=>{if(formDirty){e.preventDefault();e.returnValue=''}});
 (async()=>{try{await initDB();let data=await readState();if(data)state=validate(data);document.documentElement.dataset.theme=state.theme;render();if(new URL(location.href).searchParams.has('tuya-share'))await run(receiveTuyaShare);if('serviceWorker' in navigator&&['https:','http:'].includes(location.protocol))navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>reg.update().catch(()=>{})).catch(e=>console.warn('Offline-rekisteröinti epäonnistui',e))}catch(e){console.error(e);app.innerHTML='<div class="card"><h2>Tallennustilan avaaminen epäonnistui</h2><p>'+esc(e.message)+'</p><p>Avaa sovellus Chromessa tavallisessa ikkunassa. Tietoja ei ole muutettu.</p></div>'}})();
})();
