/* Offline Caruna monthly report reader (XLSX or CSV). */
'use strict';
(() => {
 const fail=s=>{throw Error(s)};
 const norm=s=>String(s??'').trim().normalize('NFC').replace(/\s+/g,' ').toLowerCase();
 const same=(a,b)=>Math.abs(a.amount-b.amount)<0.00005&&((a.cost==null&&b.cost==null)||(a.cost!=null&&b.cost!=null&&Math.abs(a.cost-b.cost)<0.00005));
 const eSame=(a,b)=>same({amount:a.amount,cost:a.cost},b);
 function num(v,label,required=true){
  if(v==null||String(v).trim()===''){if(!required)return null;fail(label+' puuttuu.')}
  const s=String(v).trim().replace(/[\s\u00a0]/g,'').replace(',','.');
  if(!/^-?\d+(?:\.\d+)?$/.test(s)||!Number.isFinite(Number(s)))fail('Virheellinen '+label);
  return Number(s)
 }
 function csv(txt){
  txt=String(txt).replace(/^\uFEFF/,'');const sep=txt.split(/\r?\n/)[0].includes(';')?';':',',out=[];let row=[],cell='',quote=false,closed=false;
  for(let i=0;i<txt.length;i++){const c=txt[i];if(quote){if(c==='"'){if(txt[i+1]==='"'){cell+='"';i++}else{quote=false;closed=true}}else cell+=c;continue}
   if(c==='"'&&!cell&&!closed){quote=true;continue}
   if(c===sep){row.push(cell);cell='';closed=false;continue}
   if(c==='\r'||c==='\n'){if(c==='\r'&&txt[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))out.push(row);row=[];cell='';closed=false;continue}
   if(closed&&c.trim())fail('Virheellinen CSV-rakenne.');if(!closed)cell+=c
  }
  if(quote)fail('CSV-tiedostossa on sulkematon lainausmerkki.');row.push(cell);if(row.some(v=>v.trim()))out.push(row);return out
 }
 function fromRows(rows){
  const at=rows.findIndex(r=>r.map(norm).includes('ajankohta')&&r.map(norm).includes('kokonaissiirto (kwh)'));
  if(at<0)fail('Carunan otsikoita Ajankohta ja Kokonaissiirto (kWh) ei löydy.');
  const hdr=rows[at].map(norm),get=(r,key)=>r[hdr.indexOf(key)],out=[];
  for(const row of rows.slice(at+1)){if(!row.some(x=>String(x??'').trim()))continue;
   const val=String(get(row,'ajankohta')??'').trim(),m=/^(0?[1-9]|1[0-2])\.(\d{4})$/.exec(val);
   if(!m)fail('Raportti ei ole kuukausitasoinen tai ajankohta on virheellinen. Valitse Carunasta kuukausiraportti.');
   const month=Number(m[1]),year=Number(m[2]);if(year<1900||year>2200)fail('Virheellinen vuosi.');
   const key=m[2]+'-'+String(month).padStart(2,'0'),amount=num(get(row,'kokonaissiirto (kwh)'),'kulutus'),cost=num(get(row,'kokonaismaksu (€)'),'kokonaismaksu',false);
   if(amount<0||amount>10000000)fail('Virheellinen kulutus.');
   out.push({key,year:m[2],month,date:key+'-'+String(new Date(Date.UTC(year,month,0)).getUTCDate()).padStart(2,'0'),amount,cost,status:String(get(row,'tila')??'').trim(),address:String(get(row,'osoite')??'').trim()})
  }
  if(!out.length)fail('Raportista ei löytynyt kuukausia.');return out
 }
 const elems=(n,local)=>Array.from(n.getElementsByTagNameNS('*',local));
 function xml(bytes){
  if(!bytes)fail('Excel-tiedoston osa puuttuu.');
  const value=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(/<!DOCTYPE|<!ENTITY/i.test(value))fail('Excel-tiedosto sisältää kiellettyjä XML-määrityksiä.');
  const doc=new DOMParser().parseFromString(value,'application/xml');if(elems(doc,'parsererror').length)fail('Excelin XML on virheellinen.');return doc
 }
 function textOf(n,tag){return elems(n,tag).map(x=>x.textContent).join('')}
 function col(s){let n=0;for(const c of s)n=n*26+c.charCodeAt(0)-64;return n-1}
 async function xlsx(file){
  const zip=await MokkiBackup.readZip(file,20*1024*1024);
  const book=xml(zip.get('xl/workbook.xml')),rels=xml(zip.get('xl/_rels/workbook.xml.rels'));
  const shared=zip.has('xl/sharedStrings.xml')?elems(xml(zip.get('xl/sharedStrings.xml')),'si').map(el=>textOf(el,'t')):[];
  let out=[],matched=0;
  for(const sh of elems(book,'sheet')){
   const id=sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sh.getAttribute('r:id');
   const rel=elems(rels,'Relationship').find(r=>r.getAttribute('Id')===id);
   if(!rel||rel.getAttribute('TargetMode')==='External')continue;
   let target=rel.getAttribute('Target')||'';target=target.startsWith('/')?target.slice(1):'xl/'+target;
   if(!/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(target))continue;
   const rows=elems(xml(zip.get(target)),'row').map(row=>{
    const a=[];for(const c of elems(row,'c')){const ref=/^([A-Z]+)\d+$/.exec(c.getAttribute('r')||'');if(!ref)continue;const i=col(ref[1]);if(i>300)continue;const type=c.getAttribute('t'),v=textOf(c,'v');
     a[i]=type==='s'?shared[Number(v)]??'':type==='inlineStr'?textOf(c,'t'):v}
    return a
   });
   if(rows.some(r=>r.map(norm).includes('ajankohta')&&r.map(norm).includes('kokonaissiirto (kwh)'))){out.push(...fromRows(rows));matched++}
  }
  if(!matched)fail('Excel-tiedostosta ei löytynyt Carunan kuukausiraporttia.');return out
 }
 async function fileRows(file){
  if(!file?.size||file.size>2*1024*1024)fail('Valitse enintään 2 Mt:n XLSX- tai CSV-tiedosto.');
  const prefix=new Uint8Array(await file.slice(0,4).arrayBuffer());return prefix[0]===80&&prefix[1]===75?xlsx(file):fromRows(csv(await file.text()))
 }
 function combine(rows){
  const addresses=new Set(rows.map(r=>norm(r.address)).filter(Boolean));if(addresses.size>1)fail('Raportit sisältävät useita eri käyttöpaikkoja. Tuo vain mökin yksi käyttöpaikka.');
  const by=new Map();for(const r of rows){const old=by.get(r.key);if(old&&!same(old,r))fail('Tiedostot sisältävät ristiriitaiset tiedot samalta kuukaudelta '+r.key+'. Valitse tuoreempi raportti.');if(!old)by.set(r.key,r)}
  return [...by.values()].sort((a,b)=>a.key.localeCompare(b.key))
 }
 function plan(rows,events){return rows.map(r=>{
  const prior=events.find(e=>e.category==='sahko'&&e.carunaMonth===r.key);
  if(prior)return {...r,mode:eSame(prior,r)?'duplicate':'update',prior};
  const manual=events.filter(e=>e.category==='sahko'&&!e.carunaMonth&&!e.carunaArchive&&e.event_date.startsWith(r.key)&&e.amount!=null);
  const hasAnnual=manual.some(e=>e.event_date.endsWith('-12-31')&&e.event_date.slice(5,7)==='12');
  const comparable=manual.filter(e=>!hasAnnual||!e.event_date.endsWith('-12-31'));
  if(comparable.length)return {...r,mode:'review',manual:comparable};
  return {...r,mode:'new'}
 })}
 function matchingAnnual(events,rows){
  const by=new Map(events.filter(e=>e.category==='sahko'&&e.carunaMonth).map(e=>[e.carunaMonth,e]));
  for(const r of rows)by.set(r.key,r);
  const yearRows=new Map();for(const [key,r] of by){let a=yearRows.get(key.slice(0,4))||[];a.push(r);yearRows.set(key.slice(0,4),a)}
  const out=[];
  for(const [year,months] of yearRows){
   const annual=events.filter(e=>e.category==='sahko'&&!e.carunaMonth&&!e.carunaArchive&&e.event_date===year+'-12-31'&&e.amount!=null&&String(e.unit).toLowerCase()==='kwh');
   const amount=months.reduce((s,r)=>s+r.amount,0),allCosts=months.every(r=>r.cost!=null),cost=allCosts?months.reduce((s,r)=>s+r.cost,0):null;
   if(annual.length===1){const e=annual[0];
    const other=events.some(x=>x.category==='sahko'&&!x.carunaMonth&&!x.carunaArchive&&x.id!==e.id&&x.event_date.startsWith(year)&&x.amount!=null);
    if(!other&&Math.abs(e.amount-amount)<0.015&&((e.cost==null&&cost==null)||(e.cost!=null&&cost!=null&&Math.abs(e.cost-cost)<0.015)))out.push({event:e,year,months:months.length,amount,cost})
   }
  }
  return out
 }
 globalThis.CarunaImport={fileRows,fromRows,csv,combine,plan,matchingAnnual};
})();