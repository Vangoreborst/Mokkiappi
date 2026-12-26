/* Local backup reminder. No cloud API, login, or network calls. */
'use strict';
window.BackupReminder=(()=>{
 const intervals=[0,1,3,7,14,30],DAY=86400000;
 const get=key=>{try{return localStorage.getItem(key)}catch{return null}};
 const set=(key,value)=>localStorage.setItem(key,String(value));
 const remove=key=>{try{localStorage.removeItem(key)}catch{}};
 const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el};
 const button=(label,click,cls='',disabled=false)=>{const el=node('button',label,cls);el.type='button';el.disabled=disabled;el.addEventListener('click',click);return el};
 const validTimestamp=(v,now=Date.now())=>Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=now;
 function create({appId,openSettings,hasData=()=>true}){
  if(!/^[a-z0-9-]+$/.test(appId))throw Error('Virheellinen sovellustunnus.');
  const prefix='manual-backup-v1:'+appId+':',legacy='cloud-backup-v1:'+appId+':';
  const read=k=>get(prefix+k),write=(k,v)=>set(prefix+k,v);
  // A verified upload from the previous release was also an off-device copy.
  // Never treat a download or a restored ZIP as proof of such a copy.
  try{
   if(read('migrated')===null){
   if(read('days')===null){const value=get(legacy+'days');if(value!==null&&intervals.includes(Number(value)))write('days',Number(value))}
   if(read('last')===null){const value=get(legacy+'last');if(validTimestamp(value))write('last',Number(value))}
   if(read('snooze')===null){const value=Number(get(legacy+'snooze')),now=Date.now();if(value>now&&value<=now+DAY)write('snooze',value)}
   write('migrated','1');
   }
  }catch{}
  let message='',error=false;
  function last(){const v=read('last');return validTimestamp(v)?Number(v):0}
  function reminderDays(){const raw=read('days'),n=Number(raw);return raw!==null&&intervals.includes(n)?n:7}
  function isDue(){const days=reminderDays(),now=Date.now(),stamp=last(),snooze=Number(read('snooze'));return !!(days&&hasData()&&(!(snooze>now&&snooze<=now+DAY))&&(!stamp||now-stamp>=days*DAY))}
  function status(msg,err=false){message=msg;error=err;refresh()}
  function confirmCopy(){
   if(!hasData())return;
   if(!window.confirm('Oletko tarkistanut, että uusi ZIP-varmuuskopio on tallessa myös puhelimen ulkopuolella (esimerkiksi Google Drivessa, tietokoneella tai muistitikulla)?'))return;
   try{write('last',Date.now());remove(prefix+'snooze');status('Varmuuskopio merkitty vahvistetuksi. Muistutusväli alkaa alusta.')}
   catch{status('Vahvistusta ei voitu tallentaa. Kokeile uudelleen.',true)}
  }
  function showReminder(){
   const reminder=document.getElementById('backup-reminder');
   if(!reminder)return;
   reminder.replaceChildren();reminder.hidden=!isDue();if(reminder.hidden)return;
   reminder.className='cb-reminder';
   const info=node('div');
   info.append(node('strong','Varmuuskopio kannattaa tehdä'),node('p',last()?'Viimeksi vahvistetusta kopiosta on kulunut vähintään '+reminderDays()+' päivää.':'Puhelimen ulkopuolelle tallennettua kopiota ei ole vielä vahvistettu.'));
   const row=node('div',null,'cb-actions');
   row.append(button('Varmuuskopiointi',openSettings,'cb-primary'),button('Huomenna',()=>{try{write('snooze',Date.now()+DAY);showReminder()}catch{status('Muistutusta ei voitu siirtää.',true)}},'cb-secondary'));
   reminder.append(info,row);
  }
  function renderPanel(){
   const panel=document.getElementById('backup-reminder-panel');if(!panel)return;
   panel.replaceChildren();panel.className='cb-panel';
   const stamp=last(),info=node('div',null,'cb-info');
   info.append(node('small','Viimeisin vahvistettu varmuuskopio laitteen ulkopuolella'),node('strong',stamp?new Date(stamp).toLocaleString('fi-FI',{dateStyle:'short',timeStyle:'short'}):'Ei vahvistettu'));
   panel.append(info,node('p','Tallenna ladattu ZIP-tiedosto haluamaasi paikkaan, esimerkiksi Google Driven sovelluksella tai tietokoneelle. Tarkista, että tiedosto on siellä, ennen kuin vahvistat kopion.','cb-small'),
    button('✓ Varmuuskopio tallessa muualla',confirmCopy,'cb-secondary',!hasData()));
   const label=node('label','Muistutus sovellusta avattaessa'),interval=node('select');
   for(const n of intervals){const opt=node('option',n===0?'Pois käytöstä':n===1?'Päivittäin':n+' päivän välein');opt.value=String(n);interval.append(opt)}
   interval.value=String(reminderDays());interval.onchange=()=>{try{write('days',interval.value);remove(prefix+'snooze');status('Muistutusväli tallennettu.')}catch{status('Muistutusasetusta ei voitu tallentaa.',true)}};
   label.append(interval);panel.append(label,node('p','Pelkkä ZIP-tiedoston lataaminen puhelimeen ei nollaa muistutusta. Sovellus ei lataa varmuuskopioita verkkoon.','cb-small'));
   if(message){const m=node('p',message,'cb-status'+(error?' cb-error':''));m.setAttribute('role','status');panel.append(m)}
  }
  function refresh(){renderPanel();showReminder()}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)showReminder()});
  return {mount:refresh,isDue};
 }
 return {create};
})();
