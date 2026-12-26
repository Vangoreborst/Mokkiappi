/* Offline ZIP and legacy SQLite reader. No network calls.
   Supports standard single-disk ZIP (stored/deflated) and ordinary SQLite rowid tables. */
'use strict';
window.MokkiBackup = (() => {
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
 const td=x=>new DataView(x.buffer,x.byteOffset,x.byteLength);
 const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
 function crc(b){let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0}
 function assert(ok,msg){if(!ok)throw Error(msg)}
 const max=512*1024*1024;
 async function readZip(file,limit=max){
  assert(file.size<=limit,'ZIP on liian suuri (enintään 512 Mt).');
  const b=new Uint8Array(await file.arrayBuffer()),v=td(b),u16=o=>v.getUint16(o,true),u32=o=>v.getUint32(o,true);
  let e=b.length-22;while(e>=Math.max(0,b.length-65557)){if(u32(e)===0x06054b50&&e+22+u16(e+20)===b.length)break;e--}
  assert(e>=0&&e>=b.length-65557,'ZIP-tiedoston loppua ei löydy.');
  assert(u16(e+4)===0&&u16(e+6)===0&&u16(e+8)===u16(e+10),'Moniosainen ZIP ei ole tuettu.');
  let count=u16(e+10),p=u32(e+16),total=0;assert(count<20000&&p+u32(e+12)<=e,'ZIP-hakemisto on virheellinen.');
  const result=new Map();
  for(let i=0;i<count;i++){
   assert(p+46<=e&&u32(p)===0x02014b50,'Virheellinen ZIP-hakemisto.');
   const flags=u16(p+8),method=u16(p+10),cs=u32(p+20),size=u32(p+24),checksum=u32(p+16),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),off=u32(p+42);
   assert(p+46+nl+xl+cl<=e,'ZIP-hakemisto on katkennut.');
   const name=dec.decode(b.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
   if(name.endsWith('/'))continue;
   assert(!result.has(name)&&!(flags&1)&&[0,8].includes(method),'ZIP sisältää salausta, duplikaatteja tai tuntemattoman pakkaustavan.');
   total+=size;assert(total<=limit,'Purettu varmuuskopio on liian suuri.');
   assert(off+30<=b.length&&u32(off)===0x04034b50,'ZIP-jäsenen otsake puuttuu.');
   const start=off+30+u16(off+26)+u16(off+28);assert(start+cs<=b.length,'ZIP-jäsen on katkennut.');
   let raw=b.subarray(start,start+cs);
   if(method===8){assert(typeof DecompressionStream!=='undefined','Päivitä Chrome uusimpaan versioon, jotta vanha ZIP voidaan purkaa.');const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let parts=[],n=0;try{for(;;){let {done,value}=await reader.read();if(done)break;n+=value.length;assert(n<=size,'ZIP-jäsenen koko ei täsmää.');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}raw=new Uint8Array(n);let cursor=0;for(let part of parts){raw.set(part,cursor);cursor+=part.length}}
   assert(raw.length===size&&crc(raw)===checksum,'ZIP-tiedoston tarkistussumma ei täsmää: '+name);
   result.set(name,raw);
  }
  return result;
 }
 function makeZip(entries){
  let parts=[],central=[],offset=0,cs=0;assert(entries.length<65535,'Liian monta tiedostoa.');
  for(let [name,b] of entries){
   if(typeof b==='string')b=enc.encode(b);
   const n=enc.encode(name),c=crc(b),l=new Uint8Array(30+n.length),lv=td(l),h=new Uint8Array(46+n.length),hv=td(h);
   lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x800,true);lv.setUint32(14,c,true);lv.setUint32(18,b.length,true);lv.setUint32(22,b.length,true);lv.setUint16(26,n.length,true);l.set(n,30);
   hv.setUint32(0,0x02014b50,true);hv.setUint16(4,20,true);hv.setUint16(6,20,true);hv.setUint16(8,0x800,true);hv.setUint32(16,c,true);hv.setUint32(20,b.length,true);hv.setUint32(24,b.length,true);hv.setUint16(28,n.length,true);hv.setUint32(42,offset,true);h.set(n,46);
   parts.push(l,b);central.push(h);offset+=l.length+b.length;cs+=h.length;
  }
  assert(offset+cs<=max,'Varmuuskopio on liian suuri.');
  const e=new Uint8Array(22),ev=td(e);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);ev.setUint32(12,cs,true);ev.setUint32(16,offset,true);
  return new Blob([...parts,...central,e],{type:'application/zip'});
 }
 function sqlite(b){
  const v=td(b),magic=String.fromCharCode(...b.subarray(0,16));
  assert(magic==='SQLite format 3\0','Varmuuskopiossa ei ole kelvollista SQLite-tietokantaa.');
  const ps=v.getUint16(16)||0;const page=ps===1?65536:ps,usable=page-b[20],encoding=v.getUint32(56);
  assert(page>=512&&page<=65536&&(page&(page-1))===0&&b.length%page===0&&usable>=480,'Virheellinen SQLite-sivukoko.');
  const textdec=new TextDecoder(encoding===2?'utf-16le':encoding===3?'utf-16be':'utf-8',{fatal:true});
  function vi(a,o){let x=0n;for(let i=0;i<9;i++){assert(o<a.length,'SQLite: katkennut varint');const z=a[o++];x=(x<<BigInt(i===8?8:7))|BigInt(i===8?z:z&127);if(i===8||z<128)return [x,o]}throw Error('SQLite: varint')}
  function num(x){let n=Number(x);assert(Number.isSafeInteger(n)&&n>=0,'SQLite: virheellinen koko');return n}
  function pageAt(n){assert(n>=1&&n<=b.length/page&&Number.isInteger(n),'SQLite: virheellinen sivunumero');return (n-1)*page}
  function payload(off,len){
   assert(len<=max,'SQLite: liian suuri tietue');let maxLocal=usable-35,minLocal=Math.floor((usable-12)*32/255)-23,local=len;
   if(len>maxLocal){local=minLocal+(len-minLocal)%(usable-4);if(local>maxLocal)local=minLocal}
   assert(off+local<=b.length,'SQLite: katkennut tietue');const out=new Uint8Array(len);out.set(b.subarray(off,off+local));let pos=local;
   if(pos<len){let n=v.getUint32(off+local),seen=new Set();while(pos<len){assert(!seen.has(n),'SQLite: kiertävä ylivuotosivu');seen.add(n);let base=pageAt(n),chunk=Math.min(usable-4,len-pos);out.set(b.subarray(base+4,base+4+chunk),pos);pos+=chunk;n=v.getUint32(base)}}
   return out;
  }
  function record(a){
   let [h,p]=vi(a,0),end=num(h),types=[];assert(end<=a.length,'SQLite: virheellinen tietueotsake');
   while(p<end){let [t,next]=vi(a,p);types.push(num(t));p=next}assert(p===end,'SQLite: virheellinen otsake');
   const av=td(a);p=end;return types.map(t=>{if(t===0)return null;if(t===8)return 0;if(t===9)return 1;
    let n=t<=7?[0,1,2,3,4,6,8,8][t]:Math.floor((t-12)/2);
    assert(t!==10&&t!==11&&p+n<=a.length,'SQLite: virheellinen kenttä');
    let r;if(t===7)r=av.getFloat64(p);else if(t<=6){let z=0n;for(let j=0;j<n;j++)z=(z<<8n)|BigInt(a[p+j]);if(a[p]&128)z-=1n<<BigInt(8*n);r=Number(z);assert(Number.isSafeInteger(r),'SQLite: liian suuri kokonaisluku')}else r=t%2?textdec.decode(a.subarray(p,p+n)):a.slice(p,p+n);
    p+=n;return r;
   });
  }
  function rows(root){let out=[],seen=new Set();function walk(n,depth){assert(depth<60&&!seen.has(n),'SQLite: virheellinen taulupuu');seen.add(n);let base=pageAt(n),h=base+(n===1?100:0),type=b[h],cnt=v.getUint16(h+3);assert([5,13].includes(type),'SQLite: taulutyyppi ei ole tuettu');let head=type===5?12:8;assert(h+head+cnt*2<=base+usable,'SQLite: virheellinen sivu');
    for(let i=0;i<cnt;i++){let off=base+v.getUint16(h+head+2*i);assert(off>=base&&off<base+usable,'SQLite: virheellinen solun osoite');if(type===5){walk(v.getUint32(off),depth+1)}else{let [len,o]=vi(b,off),[id,data]=vi(b,o);out.push({id:Number(BigInt.asIntN(64,id)),values:record(payload(data,num(len)))})}}
    if(type===5)walk(v.getUint32(h+8),depth+1);
   }walk(root,0);return out;}
  const schema=rows(1).map(r=>r.values);
  const known={events:['id','category','title','event_date','amount','unit','cost','next_date','notes','photo','created_at'],settings:['category','months','days'],photos:['id','event_id','file'],categories:['id','name','symbol','unit'],mute:['category']};
  let data={};
  for(let [table,cols] of Object.entries(known)){
   const s=schema.find(r=>r[0]==='table'&&r[1]===table);if(!s){assert(table!=='events','Vanhan Mökkiapin tapahtumataulua ei löydy.');data[table]=[];continue}
   assert(typeof s[4]==='string'&&cols.slice(0,table==='settings'?2:cols.length).every(col=>new RegExp('\\b'+col+'\\b','i').test(s[4])),'SQLite-taulun rakenne ei vastaa Mökkiappia: '+table);
   data[table]=rows(s[3]).map(({id,values})=>Object.fromEntries(cols.map((c,i)=>[c,c==='id'&&['events','photos'].includes(table)?id:(values[i]??(table==='settings'&&c==='days'?0:null))])));
  }
  return data;
 }
 const safeName=n=>String(n??'').replace(/\\/g,'/').split('/').pop();
 function mime(name){return /\.png$/i.test(name)?'image/png':/\.webp$/i.test(name)?'image/webp':/\.gif$/i.test(name)?'image/gif':'image/jpeg'}
 async function restore(file){
  const zip=await readZip(file);
  if(zip.has('mokkiappi.json')){
   const o=JSON.parse(dec.decode(zip.get('mokkiappi.json')));assert(o.format==='MokkiappiPWA'&&o.version===1&&o.data&&Array.isArray(o.photos),'Tuntematon Mökkiappi-varmuuskopio.');
   const photos=o.photos.map(p=>{const b=zip.get('photos/'+p.id);assert(b,'Kuva puuttuu varmuuskopiosta: '+p.id);return {...p,blob:new Blob([b],{type: /^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp)$/i.test(p.type)?p.type:mime(p.name)})}});
   return {...o.data,photos};
  }
  assert(zip.has('mokkiappi.db'),'Varmuuskopio ei sisällä Mökkiapin tietoja.');
  const raw=sqlite(zip.get('mokkiappi.db')),photos=[],used=new Set();
  function add(eventId,name,id){name=safeName(name);if(!name||used.has(eventId+'|'+name))return;let b=zip.get('photos/'+name);assert(b,'Kuva puuttuu ZIP-tiedostosta: '+name);used.add(eventId+'|'+name);photos.push({id:String(id),eventId:String(eventId),name,blob:new Blob([b],{type:mime(name)})})}
  raw.photos.forEach(p=>add(p.event_id,p.file,'old-'+p.id));
  raw.events.forEach(e=>{if(e.photo)add(e.id,e.photo,'legacy-'+e.id)});
  return {events:raw.events.map(e=>({...e,id:String(e.id)})),categories:raw.categories,settings:raw.settings,mute:raw.mute.map(r=>r.category),photos,tasks:[],theme:'light'};
 }
 async function exportZip(data){const {photos,...rest}=data,entries=[],metadata=[];for(const p of photos){let {blob,...info}=p;metadata.push({...info,type:blob.type});entries.push(['photos/'+p.id,new Uint8Array(await blob.arrayBuffer())])}entries.unshift(['mokkiappi.json',JSON.stringify({format:'MokkiappiPWA',version:1,data:rest,photos:metadata},null,2)]);return makeZip(entries)}
 return {restore,exportZip,readZip,sqlite,makeZip};
})();
