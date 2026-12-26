'use strict';
(() => {
 const fail=m=>{throw new Error(m)};
 const dateValid=s=>{const d=new Date(s+'T12:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(+d)&&d.toISOString().slice(0,10)===s&&+s.slice(0,4)>=1900&&+s.slice(0,4)<=2200};
 const timeValid=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
 function csv(text,sep){
  const rows=[];let row=[],cell='',quoted=false,closed=false;
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
   if(c==='"'&&!cell&&!closed){quoted=true;continue}
   if(c===sep){row.push(cell);cell='';closed=false;continue}
   if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';closed=false;continue}
   if(closed&&c.trim())fail('Virheellinen CSV-rakenne.');if(!closed)cell+=c;
  }
  if(quoted)fail('CSV-tiedostossa on sulkematon lainausmerkki.');row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows;
 }
 function parse(text){
  text=String(text).replace(/^\uFEFF/,'');if(text.length>2000000)fail('CSV on liian suuri (enintään 2 Mt).');
  const first=text.split(/\r?\n/).find(x=>x.trim())||'',sep=first.includes(';')?';':',',records=csv(text,sep);
  if(!records.length)fail('Tiedosto on tyhjä.');
  const headers=records.shift().map(x=>x.trim().toLowerCase().replace(/\s+/g,''));
  const keys=['date','start','end','duration','energy(kwh)'];
  if(keys.some(k=>!headers.includes(k)))fail('Tiedosto ei ole Tuyan lataushistorian CSV. Odotetaan sarakkeita Date, Start, End, Duration ja Energy(kWh).');
  if(records.length>10000)fail('CSV sisältää yli 10 000 latausta.');
  const out=[],seen=new Set();
  for(let i=0;i<records.length;i++){
   const row=records[i],v=k=>(row[headers.indexOf(k)]||'').trim();
   const ts=v('date').replace('T',' '),m=/^(\d{4}-\d{2}-\d{2}) ([0-2]\d:[0-5]\d)(?::([0-5]\d))?$/.exec(ts);
   const start=v('start'),end=v('end'),duration=v('duration'),amountText=v('energy(kwh)').replace(',','.'),amount=Number(amountText);
   if(!m||!dateValid(m[1])||!timeValid(m[2])||!timeValid(start)||!timeValid(end)||!duration||duration.length>80||!amountText||!Number.isFinite(amount)||amount<0||amount>10000)fail('Virheellinen latausrivi '+(i+2)+'. Mitään ei tallennettu.');
   const date=m[1],key=date+'T'+m[2]+':'+(m[3]||'00');
   if(seen.has(key))continue;seen.add(key);
   const durationMatch=/^(?:(\d+)\s*h\s*)?(\d+)\s*m$/i.exec(duration),mins=durationMatch?Number(durationMatch[1]||0)*60+Number(durationMatch[2]):null;
   const shift=mins!=null?Math.floor((Number(start.slice(0,2))*60+Number(start.slice(3))+mins)/1440):Number(end<start);
   const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+shift);const endDate=d.toISOString().slice(0,10);
   out.push({key,date,endDate,start,end,duration,amount});
  }
  return out;
 }
 const eq=(a,b)=>Math.abs(a-b)<0.051;
 function plan(rows,events){
  const imported=new Set(events.filter(e=>e.category==='auto'&&e.tuyaKey).map(e=>e.tuyaKey));
  const manual=events.filter(e=>e.category==='auto'&&!e.tuyaKey&&e.amount!=null&&String(e.unit).toLowerCase()==='kwh');
  const fresh=rows.filter(r=>!imported.has(r.key)),used=new Set();
  // One manual daily aggregate may represent several sessions, e.g. two charges.
  const aggregate=new Set();
  for(const date of new Set(fresh.map(r=>r.date))){
   const group=fresh.filter(r=>r.date===date);
   if(group.length>1){
    const sum=group.reduce((n,r)=>n+r.amount,0),e=manual.find(e=>e.event_date===date&&!used.has(e.id)&&eq(e.amount,sum));
    if(e){used.add(e.id);for(const r of group)aggregate.add(r.key)}
   }
  }
  return rows.map(r=>{
   if(imported.has(r.key))return {...r,status:'duplicate',reason:'Tuotu jo aiemmin'};
   if(aggregate.has(r.key))return {...r,status:'duplicate',reason:'Sisältyy käsin kirjattuun päivän yhteissummaan'};
   const exact=manual.find(e=>!used.has(e.id)&&e.event_date===r.date&&eq(e.amount,r.amount));
   if(exact){used.add(exact.id);return {...r,status:'duplicate',reason:'Sama päivä ja kWh on jo kirjattu'};}
   const possible=manual.filter(e=>e.event_date===r.date||e.event_date===r.endDate);
   if(possible.length)return {...r,status:'review',reason:'Samalle latauspäivälle on käsin kirjattu '+possible.map(e=>e.amount.toLocaleString('fi-FI')+' kWh').join(' + ')+'; tarkista'};
   return {...r,status:'new',reason:'Uusi lataus'};
  });
 }
 globalThis.TuyaImport={parse,plan};
})();
