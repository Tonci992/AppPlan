// Claude u web verziji: proširuje window.claude.use samo za 'sample' (čitanje slika i poruka, traženje firme), ostalo ide starim putem.
// Učitava se nakon fb.bundle.js. Dok ai/postavi.sh ne upiše postavke/ai {regija, v, firma}, vraća null, pa aplikacija radi bez AI-ja. v 2 = čita i tekst bez slike, firma true = ima i nadjiFirmu.
(()=>{const C=window.claude;if(!C||!C.use)return;const stari=C.use.bind(C),ceka=ms=>new Promise(z=>setTimeout(z,ms));
const greska=code=>Object.assign(new Error(code),{code});
const b64=f=>new Promise((z,x)=>{const r=new FileReader();r.onload=()=>z({vrsta:f.type||'image/jpeg',b64:String(r.result).split(',')[1]||''});r.onerror=()=>x(greska('image_rejected'));r.readAsDataURL(f)});
// novi uređaj smije čitati postavke tek nakon PIN-a, zato se odbijeno čitanje ponavlja
async function regija(){const db=await stari('db');if(!db)return null;
  for(let i=0;i<20;i++){try{const s=await db.doc('postavke/ai').get(),d=s.exists&&s.data()||{};return /^[a-z]+-[a-z]+\d$/.test(d.regija||'')?{r:d.regija,v:+d.v||1,f:d.firma===true}:null}catch(e){await ceka(Math.min(60000,3000*(i+1)))}}return null}
let veza=null;
async function spoji(){const g=await regija();if(!g)return null;const P=window.FB_CONFIG.projectId,url=f=>window.FB_EMU?`http://127.0.0.1:5001/${P}/${g.r}/${f}`:`https://${g.r}-${P}.cloudfunctions.net/${f}`;
  const zovi=async(f,data,o={})=>{const u=window.fbAuth&&window.fbAuth.user();if(!u)throw greska('session_expired');let q,j;
    try{q=await fetch(url(f),{method:'POST',signal:o.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+await u.getIdToken()},body:JSON.stringify({data})});j=await q.json()}
    catch(e){throw e&&e.name==='AbortError'?e:greska('veza')}
    if(!q.ok||!j||j.error)throw greska(j&&j.error&&j.error.details&&j.error.details.razlog||'greska');return j.result};
  return{v:g.v,limits:async()=>({images:{maxCount:6}}),
    json:async(upit,o={})=>zovi('citajSliku',{upit,slike:await Promise.all([].concat(o.images||[]).map(b64)),...(g.v>1&&o.text?{tekst:o.text}:{})},o),
    ...(g.f?{firma:(naziv,mjesto,o)=>zovi('nadjiFirmu',{naziv,mjesto:mjesto||''},o)}:{})}}
C.use=r=>r==='sample'?(veza=veza||spoji().catch(()=>null)):stari(r)})();
