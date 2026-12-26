// Obavijesti na mobitel: posao stigao na stroj, poruka u chatu, rok sljedećeg radnog dana.
const {onDocumentCreated,onDocumentWritten}=require('firebase-functions/v2/firestore');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {setGlobalOptions}=require('firebase-functions/v2');
const {defineSecret}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const webpush=require('web-push');
initializeApp();
const KLJUC=defineSecret('HRAST_VAPID');
setGlobalOptions({region:require('./regija'),maxInstances:3,memory:'256MiB',timeoutSeconds:60,secrets:[KLJUC]});
const db=getFirestore();
const norm=s=>String(s||'').toLowerCase().replace(/đ/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const OSOBE=['tonci','maja','jura','adam','leo','zvonko','mladen'];
const STROJ={gater:'Gater',lama:'Lama',miranda:'Miranda',minali:'Minali',plava:'Plava freza',crvena:'Crvena freza',zuta:'Žuta freza',zelena:'Zelena freza',poprecna:'Poprečna',provjera:'Provjera',reflerica:'Reflerica',linija:'Linija',klesarija:'Klesarija',pjeskarenje:'Pjeskarenje',mitsubishi:'Mitsubishi',man:'MAN'};
// tko radi na stroju: imena iz postavki (npr. "Adam, Jura"); osobna lista ide toj osobi
const tkoRadi=(lista,radnici)=>{if(OSOBE.includes(lista))return [lista];if(!STROJ[lista])return [];const r=norm((radnici||{})[lista]).split(/[^a-z0-9]+/);return OSOBE.filter(o=>r.includes(o))};
const radnici=async()=>((await db.doc('postavke/glavno').get()).data()||{}).radnici||{};
// osoba se uzima iz potvrđene prijave (korisnici), ne iz pretplate, da nitko ne može primati tuđe poruke
async function posalji(kome,poruka,osim){
  const [k,p]=await Promise.all([db.collection('korisnici').get(),db.collection('pretplate').get()]),tko={};k.forEach(d=>{tko[d.id]=d.data().osoba});
  const meta=p.docs.filter(d=>{const o=tko[d.id];return o&&o!==osim&&(kome==='svi'||kome.includes(o))&&d.data().ep&&d.data().k});if(!meta.length)return 0;
  const v=JSON.parse(KLJUC.value());webpush.setVapidDetails('https://tonci992.github.io/AppPlan/',v.publicKey,v.privateKey);
  const t=JSON.stringify(poruka);let n=0;
  await Promise.all(meta.map(async d=>{const s=d.data();try{await webpush.sendNotification({endpoint:s.ep,keys:s.k},t,{TTL:43200,urgency:'high',timeout:15000});n++}catch(e){if(e.statusCode===404||e.statusCode===410)await d.ref.delete();else console.warn('slanje nije uspjelo',e.statusCode||e.code||'greška')}}));
  return n}
const osobaOd=async u=>{if(!u)return '';const d=await db.doc('korisnici/'+u).get();return (d.data()||{}).osoba||''};
const kratko=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1)+'…':s};
// poruka u zajedničkom chatu ide svima, privatna (dm_osoba_osoba) samo drugoj osobi
exports.chat=onDocumentCreated('{kol}/{id}',async e=>{
  const k=e.params.kol,dm=/^dm_([a-z0-9-]+)_([a-z0-9-]+)$/.exec(k);if(k!=='poruke'&&!dm)return;
  const p=e.data&&e.data.data();if(!p||!p.u)return;const od=await osobaOd(p.u);if(!od)return;
  await posalji(dm?[dm[1],dm[2]]:'svi',{title:(p.ime||'Chat').split(' ')[0]+(dm?'':' · svi'),body:p.tx?kratko(p.tx,160):'📷 Slika',tag:'chat-'+(dm?od:'svi'),url:'./#chat'},od)});
// narudžba stigla na stroj ili na nečiju listu
exports.stroj=onDocumentWritten('stavke/{id}',async e=>{
  const a=e.data.before.exists?e.data.before.data():null,b=e.data.after.exists?e.data.after.data():null;
  if(!b||b.status||!b.lista||a&&a.lista===b.lista&&!a.status)return;if(!STROJ[b.lista]&&!OSOBE.includes(b.lista))return;
  if(/^(uvezao|prenio)/.test((b.zadnji||{}).a||''))return;
  const kome=tkoRadi(b.lista,OSOBE.includes(b.lista)?{}:await radnici());if(!kome.length)return;
  await posalji(kome,{title:STROJ[b.lista]?'Novo na: '+STROJ[b.lista]:'Novi zadatak',body:(b.oznake&&b.oznake.hitno?'🔥 ':'')+kratko(b.tekst,140)+(b.rokTxt?' · rok '+b.rokTxt:''),tag:'stroj-'+e.params.id,url:'./#moje'},await osobaOd((b.zadnji||{}).u))});
// rokovi za sljedeći radni dan, radnim danom u 16 h; petkom i za vikend i ponedjeljak
const dani=(sad)=>{const f=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zagreb'}),d=new Date(f.format(sad)+'T12:00:00Z'),n=d.getUTCDay()===5?3:1;return Array.from({length:n},(_,k)=>new Date(d.getTime()+(k+1)*864e5).toISOString().slice(0,10))};
async function rokovi(sad){const D=dani(sad),s=await db.collection('stavke').where('rokDat','in',D).get(),R=await radnici(),po={};
  s.forEach(d=>{const x=d.data();if(x.status)return;for(const o of new Set(['tonci',...tkoRadi(x.lista,R)]))(po[o]=po[o]||[]).push(x)});
  for(const [o,L] of Object.entries(po))await posalji([o],{title:(D.length>1?'Rok do ponedjeljka: ':'Rok sutra: ')+L.length,body:L.slice(0,4).map(x=>kratko(x.tekst,60)).join('\n')+(L.length>4?'\n+ još '+(L.length-4):''),tag:'rok',url:'./#moje'});return po}
exports.rok=onSchedule({schedule:'0 16 * * 1-5',timeZone:'Europe/Zagreb'},()=>rokovi(new Date()));
if(process.env.FUNCTIONS_EMULATOR)exports.probaRok=require('firebase-functions/v2/https').onRequest(async(q,r)=>{await rokovi(new Date(q.query.d));r.send('ok')});
if(process.env.FUNCTIONS_EMULATOR||process.env.HRAST_PROBA)module.exports._proba={dani,tkoRadi,rokovi};
