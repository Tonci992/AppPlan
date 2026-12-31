// Obavijesti na mobitel: posao stigao na stroj, poruka u chatu, rok sljedećeg radnog dana, podsjetnik iz Kalendara.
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
// podsjetnici iz Kalendara (postavke/podsjetnici): na dan i toliko dana prije koliko je traženo, u upisani sat, bez sata u 8:00
// vide ih samo osobe s pravom admin, pa samo njima i zvone; poslano se pamti u obavijestistanje/podsjetnici (pravila ga ne daju aplikaciji)
const zgMin=t=>Date.parse(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zagreb',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(t).replace(' ','T')+'Z')/6e4;
const podZvoni=(M,sad)=>{const n=zgMin(sad),L=[];for(const [id,x] of Object.entries(M||{})){if(!x||x.x||!x.n||!/^\d{4}-\d\d-\d\d$/.test(x.d||''))continue;const s=/^\d\d:\d\d$/.test(x.s||'')?x.s:'08:00',t=Date.parse(x.d+'T'+s+'Z')/6e4;
  for(const pr of new Set([0,+x.pr||0])){const k=n-(t-pr*1440);if(k>=0&&k<60)L.push({id,x,pr,kljuc:x.d+' '+s+' '+pr})}}return L};
async function podsjetnici(sad){const L=podZvoni((await db.doc('postavke/podsjetnici').get()).data(),sad);if(!L.length)return 0;
  const st=db.doc('obavijestistanje/podsjetnici'),bio=(await st.get()).data()||{},N=L.filter(q=>bio[q.id]!==q.kljuc);if(!N.length)return 0;
  const pr=((await db.doc('postavke/glavno').get()).data()||{}).prava||{},kome=OSOBE.filter(o=>o==='tonci'||pr[o]==='admin');let n=0;
  for(const q of N){const [g,m,d]=q.x.d.split('-').map(Number),k=await posalji(kome,{title:'🔔 '+kratko(q.x.n,80),body:(q.pr?'Za '+q.pr+' dana, ':'Danas, ')+d+'.'+m+'.'+g+'.'+(q.x.s?' u '+q.x.s.replace(/^0/,''):''),tag:'pod-'+q.id,url:'./#kalendar'});
    if(k){await st.set({[q.id]:q.kljuc},{merge:true});n+=k}}return n}
// zakazane obavijesti (cjenik/obavijestired {l:[{k:'2027-01-04T07:00',o:['tonci'],n:naslov,b:tekst,u:poveznica,g:oznaka}]}): upisuje ih aplikacija, samo administrator (pravila za cjenik).
// Šalju se u upisani sat po Zagrebu, najviše sat kasnije. Nova vrsta zakazane obavijesti ne traži novo postavljanje na Firebase.
async function zakazano(sad){const n=zgMin(sad),L=((await db.doc('cjenik/obavijestired').get()).data()||{}).l,N=(Array.isArray(L)?L:[]).filter(q=>q&&q.n&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(q.k||'')&&(d=>d>=0&&d<60)(n-Date.parse(q.k+'Z')/6e4)).slice(0,20);if(!N.length)return 0;
  const st=db.doc('obavijestistanje/zakazano'),bio=(await st.get()).data()||{};let m=0;
  for(const q of N){const g=String(q.g||'zak').replace(/[^a-z0-9-]/gi,'').slice(0,40)||'zak',o=(Array.isArray(q.o)?q.o:[]).filter(x=>OSOBE.includes(x));if(!o.length||bio[g]===q.k)continue;
    const k=await posalji(o,{title:kratko(q.n,80),body:String(q.b||'').slice(0,600),tag:g,url:/^\.\/#[\w=-]*$/.test(q.u||'')?q.u:'./'});if(k){await st.set({[g]:q.k},{merge:true});m+=k}}return m}
exports.podsjetnik=onSchedule({schedule:'* * * * *',timeZone:'Europe/Zagreb'},async()=>{const d=new Date(),r=await Promise.allSettled([podsjetnici(d),zakazano(d)]);for(const x of r)if(x.status==='rejected')console.error('zakazano slanje',x.reason)});
if(process.env.FUNCTIONS_EMULATOR)exports.probaRok=require('firebase-functions/v2/https').onRequest(async(q,r)=>{await rokovi(new Date(q.query.d));r.send('ok')});
if(process.env.FUNCTIONS_EMULATOR||process.env.HRAST_PROBA)module.exports._proba={dani,tkoRadi,rokovi,podsjetnici,zakazano};
