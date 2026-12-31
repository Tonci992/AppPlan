// Slanje ponude e-mailom: aplikacija pošalje što piše na stranicama ponude (točno kao ispis), funkcija složi PDF i pošalje ga kroz Tončijev Gmail.
// Prijava za Gmail je samo u Secret Manageru (HRAST_GMAIL). Pristup: isti kao admin2() u pravilima baze.
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const PDF=require('pdfkit'),mailer=require('nodemailer'),path=require('path');
initializeApp();
const TAJNA=defineSecret('HRAST_GMAIL'),db=getFirestore();
const DAN_SVI=100,MAX_STR=20,MAX_CRTEZ=20000,MAX_SLIKA=3e6,W=595.28,H=841.89;
const gr=(kod,razlog)=>new HttpsError(kod,razlog,{razlog});
const danas=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zagreb'}).format(new Date());
const F=require.resolve('@expo-google-fonts/carlito/package.json'),FONT=n=>path.join(path.dirname(F),n);
const MAIL=/^[^\s@<>,;:"()\[\]\\]+@[^\s@<>,;:"()\[\]\\]+\.[a-z]{2,}$/i;
const red1=(s,n)=>String(s||'').replace(/[\x00-\x1f\x7f]+/g,' ').trim().slice(0,n);
const boja=c=>/^#[0-9a-f]{6}$/.test(c||'')?c:'#000000';
// L = stranice {t:[[x,osnovica,širina,veličina,podebljano,boja,tekst]],p:[[x,y,š,v,boja]],s:[[x,y,š,v,broj slike]]}, sve u točkama (A4 = 595×842)
function pdf(L,slike,naslov){return new Promise((ok,ne)=>{const d=new PDF({size:'A4',margin:0,autoFirstPage:false,info:{Title:naslov,Author:'Klesarija Hrast'}}),b=[];d.on('data',x=>b.push(x));d.on('end',()=>ok(Buffer.concat(b)));d.on('error',ne);
  try{d.registerFont('n',FONT('400Regular/Carlito_400Regular.ttf'));d.registerFont('b',FONT('700Bold/Carlito_700Bold.ttf'));const S=slike.map(s=>Buffer.from(s,'base64'));
    for(const g of L){d.addPage();for(const [x,y,w,h,c] of g.p||[])d.rect(x,y,w,h).fill(boja(c));
      for(const [x,y,w,h,i] of g.s||[])if(S[i])d.image(S[i],x,y,{width:w,height:h});
      for(const [x,y,w,v,m,c,t] of g.t||[]){const s=String(t).slice(0,500);d.font(m?'b':'n').fontSize(v).fillColor(boja(c));const q=d.widthOfString(s),z=q>0&&w>0?Math.max(60,Math.min(140,w/q*100)):100;d.text(s,x,y,{lineBreak:false,baseline:'alphabetic',horizontalScaling:z})}}
    d.end()}catch(e){ne(e)}})}
const brojevi=(a,n)=>a.length>=n&&a.slice(0,n).every(z=>Number.isFinite(z)&&Math.abs(z)<3000);
function provjeri(q){const s=q.slike||[],L=q.listovi;
  if(!Array.isArray(L)||!L.length||L.length>MAX_STR||!Array.isArray(s)||s.length>3||s.some(x=>typeof x!=='string'||x.length>MAX_SLIKA||!/^[A-Za-z0-9+/=]+$/.test(x)))throw gr('invalid-argument','los_pdf');
  for(const g of L){const T=g&&g.t||[],P=g&&g.p||[],S=g&&g.s||[];if(![T,P,S].every(Array.isArray)||T.length+P.length+S.length>MAX_CRTEZ||!T.length||!T.every(x=>Array.isArray(x)&&brojevi(x,4)&&x[3]>1&&x[3]<100)||![...P,...S].every(x=>Array.isArray(x)&&brojevi(x,4)))throw gr('invalid-argument','los_pdf')}}
async function posalji(uid,q){
  if(!uid)throw gr('unauthenticated','prijava');const k=(await db.doc('korisnici/'+uid).get()).data();if(!k||!k.osoba)throw gr('permission-denied','pristup');
  if(k.osoba!=='tonci'&&(((await db.doc('postavke/glavno').get()).data()||{}).prava||{})[k.osoba]!=='admin')throw gr('permission-denied','pristup');
  q=q||{};const na=String(q.na||'').split(/[,;\s]+/).filter(Boolean);if(!na.length||na.length>5||!na.every(m=>m.length<200&&MAIL.test(m)))throw gr('invalid-argument','adresa');
  const pr=red1(q.predmet,200),tx=String(q.tekst||'').slice(0,10000);if(!pr||!tx.trim())throw gr('invalid-argument','tekst');
  if(!/^[\w-]{2,60}$/.test(q.id||'')||!/^[\w-]{8,60}$/.test(q.sid||''))throw gr('invalid-argument','ponuda');provjeri(q);
  const pon=db.doc('ponude/'+q.id),o=(await pon.get()).data();if(!o||o.vd)throw gr('not-found','ponuda');
  const ime=(red1(q.ime,120).replace(/[\\/:*?"<>|]+/g,' ').trim()||'Ponuda')+'.pdf',P=await pdf(q.listovi,q.slike||[],red1(q.ime,120)||'Ponuda');
  // isti pokušaj nikad ne ide dvaput: zapis nastaje prije slanja, a briše se samo ako je Gmail poruku sigurno odbio
  const st=db.doc('postastanje/'+q.sid),dan=db.doc('postastanje/dan-'+danas());
  const vec=await db.runTransaction(async t=>{const a=await t.get(st),b=await t.get(dan),n=(b.data()||{}).n||0;if(a.exists)return a.data();if(n>=DAN_SVI)throw gr('resource-exhausted','limit');t.set(st,{t:Date.now(),id:q.id});t.set(dan,{n:n+1});return null});
  if(vec&&!vec.ok)throw gr('already-exists','nesigurno');
  if(!vec){let g;try{g=JSON.parse(TAJNA.value())}catch(e){g={}}if(!g.u||!g.p)throw gr('failed-precondition','lozinka');
    try{const r=await mailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:g.u,pass:g.p},connectionTimeout:20000,greetingTimeout:20000,socketTimeout:60000}).sendMail({from:{name:red1(q.od,80)||'Klesarija Hrast',address:g.u},to:na,subject:pr,text:tx,attachments:[{filename:ime,content:P,contentType:'application/pdf'}],disableFileAccess:true,disableUrlAccess:true});
      await st.set({ok:1,odb:(r.rejected||[]).length},{merge:true})}
    catch(e){console.error('gmail',e.code||'',e.responseCode||'');const sig=['EAUTH','EENVELOPE','ECONNECTION','EDNS'].includes(e.code)||e.responseCode>=400;if(sig)await st.delete().catch(()=>{});throw gr(sig?'unavailable':'aborted',e.code==='EAUTH'?'lozinka':e.code==='EENVELOPE'?'adresa':sig?'gmail':'nesigurno')}}
  const t=Date.now(),z={t,u:uid,a:'poslao ponudu na '+na.join(', ')},pov=[...(Array.isArray(o.povijest)?o.povijest:[]),z].slice(-40);
  await pon.update({...(o.stanje==='Potvrđeno'?{}:{stanje:'Poslano',posl:t}),mail:{na:na.join(', '),t},t,zadnji:z,povijest:pov}).catch(e=>console.error('zapis ponude',e.code||''));
  return {ok:true,t,kb:Math.round(P.length/1024)}}
exports.saljiPonudu=onCall({region:require('./regija'),secrets:[TAJNA],memory:'512MiB',timeoutSeconds:120,maxInstances:2,cors:true},q=>posalji(q.auth&&q.auth.uid,q.data));
if(process.env.HRAST_PROBA)module.exports._proba={posalji,pdf};
