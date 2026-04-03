import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "./supabase.js";

// ── Canvas ─────────────────────────────────────────────────────────────────
const W = 520, H = 470;
const Vs  = { x: 65,  y: 395 };
const Vsi = { x: 455, y: 395 };
const Vc  = { x: 260, y: 52  };

function toPx(clay, silt, sand) {
  const c=clay/100, s=silt/100, a=sand/100;
  return { x: a*Vs.x+s*Vsi.x+c*Vc.x, y: a*Vs.y+s*Vsi.y+c*Vc.y };
}
function fromPx(px, py) {
  const c=(py-Vs.y)/(Vc.y-Vs.y);
  const s=(px-Vs.x-c*(Vc.x-Vs.x))/(Vsi.x-Vs.x);
  return { clay:c*100, silt:s*100, sand:(1-c-s)*100 };
}

// ── Classification ────────────────────────────────────────────────────────
function classify(clay, silt, sand) {
  if (sand>=85 && silt+1.5*clay<15)                                   return "Areia";
  if (sand>=70 && silt+2*clay<30)                                    return "Areia Franca";
  if (clay>=35 && sand>=45)                                          return "Argilo-Arenosa";
  if (clay>=40 && silt>=40)                                          return "Argilo-Siltosa";
  if (clay>=40)                                                      return "Argila";
  if (clay>=27 && silt>=40)                                          return "Franco-Argilo-Siltosa";
  if (clay>=20 && sand>=45 && silt<28)                               return "Franco-Argilo-Arenosa";
  if (clay>=27)                                                      return "Franco-Argilosa";
  if (silt>=80)                                                      return "Silte";
  if (silt>=50)                                                      return "Franco-Siltosa";
  if ((clay<7&&silt<50&&silt+2*clay>=30)||(clay>=7&&clay<20&&sand>52&&silt+2*clay>=30)) return "Franco-Arenosa";
  if (clay>=7&&silt>=28&&sand<=52)                                   return "Franca";
  return "Franco-Arenosa";
}

const COLORS = {
  "Areia":                 [196,175,104],
  "Areia Franca":          [213,170, 65],
  "Franco-Arenosa":        [185,132, 45],
  "Franca":                [144,108, 35],
  "Franco-Siltosa":        [ 96,148, 68],
  "Silte":                 [120,175, 88],
  "Franco-Argilo-Arenosa": [190, 88, 38],
  "Franco-Argilosa":       [155, 58, 22],
  "Franco-Argilo-Siltosa": [102, 78,155],
  "Argilo-Arenosa":        [182, 40, 18],
  "Argilo-Siltosa":        [ 85, 48,130],
  "Argila":                [135, 15,  8],
};
const CENTROIDS = {
  "Areia":                 [  3, 4,93],
  "Areia Franca":          [  7,12,81],
  "Franco-Arenosa":        [ 12,22,66],
  "Franca":                [ 16,37,47],
  "Franco-Siltosa":        [ 19,63,18],
  "Silte":                 [  5,88, 7],
  "Franco-Argilo-Arenosa": [ 25,11,64],
  "Franco-Argilosa":       [ 33,32,35],
  "Franco-Argilo-Siltosa": [ 34,52,14],
  "Argilo-Arenosa":        [ 44, 7,49],
  "Argilo-Siltosa":        [ 49,43, 8],
  "Argila":                [ 62,19,19],
};
const ZONE_LABELS = {
  "Areia":                 ["Areia"],
  "Areia Franca":          ["Areia","Franca"],
  "Franco-Arenosa":        ["Franco-","Arenosa"],
  "Franca":                ["Franca"],
  "Franco-Siltosa":        ["Franco-","Siltosa"],
  "Silte":                 ["Silte"],
  "Franco-Argilo-Arenosa": ["Fr.Argilo-","Arenosa"],
  "Franco-Argilosa":       ["Franco-","Argilosa"],
  "Franco-Argilo-Siltosa": ["Fr.Argilo-","Siltosa"],
  "Argilo-Arenosa":        ["Argilo-","Arenosa"],
  "Argilo-Siltosa":        ["Argilo-","Siltosa"],
  "Argila":                ["Argila"],
};

function rgbToHex([r,g,b]){ return `#${[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('')}`; }
function luminance([r,g,b]){ return (0.299*r+0.587*g+0.114*b)/255; }
function dimRgb([r,g,b],f=0.7){ return [Math.round(r*f),Math.round(g*f),Math.round(b*f)]; }

function buildBackground(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle="#0e0c09"; ctx.fillRect(0,0,W,H);

  const img=ctx.createImageData(W,H), d=img.data;
  for(let py=0;py<H;py++) for(let px=0;px<W;px++){
    const {clay,silt,sand}=fromPx(px,py);
    if(clay<-2||silt<-2||sand<-2) continue;
    const c=Math.max(0,Math.min(100,clay)),s=Math.max(0,Math.min(100,silt)),a=Math.max(0,Math.min(100,sand));
    const col=dimRgb(COLORS[classify(c,s,a)]||[80,60,40],0.68);
    const i=(py*W+px)*4; d[i]=col[0];d[i+1]=col[1];d[i+2]=col[2];d[i+3]=255;
  }
  ctx.putImageData(img,0,0);

  const grain=ctx.createImageData(W,H);
  for(let i=0;i<grain.data.length;i+=4){const n=(Math.random()-.5)*18;grain.data[i]=grain.data[i+1]=grain.data[i+2]=128+n;grain.data[i+3]=22;}
  ctx.putImageData(grain,0,0);

  ctx.save();ctx.strokeStyle="rgba(255,230,150,0.12)";ctx.lineWidth=0.8;
  for(let p=10;p<100;p+=10){
    const ln=(a,b)=>{ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();};
    ln(toPx(p,0,100-p),toPx(p,100-p,0));
    ln(toPx(0,p,100-p),toPx(100-p,p,0));
    ln(toPx(0,100-p,p),toPx(100-p,0,p));
  }
  ctx.restore();

  ctx.save();ctx.shadowColor="rgba(210,160,60,0.5)";ctx.shadowBlur=10;
  ctx.strokeStyle="#c8902a";ctx.lineWidth=1.8;
  ctx.beginPath();ctx.moveTo(Vs.x,Vs.y);ctx.lineTo(Vsi.x,Vsi.y);ctx.lineTo(Vc.x,Vc.y);ctx.closePath();ctx.stroke();
  ctx.restore();

  ctx.save();ctx.font="10px 'IBM Plex Mono',monospace";
  for(let p=0;p<=100;p+=20){
    ctx.strokeStyle="rgba(210,160,60,0.5)";ctx.lineWidth=1;
    const lp=toPx(p,0,100-p);ctx.fillStyle="#c8902a";ctx.textAlign="right";ctx.fillText(p,lp.x-9,lp.y+3.5);ctx.beginPath();ctx.moveTo(lp.x,lp.y);ctx.lineTo(lp.x-5,lp.y);ctx.stroke();
    const sp=toPx(0,p,100-p);ctx.textAlign="center";ctx.fillText(p,sp.x,sp.y+14);ctx.beginPath();ctx.moveTo(sp.x,sp.y);ctx.lineTo(sp.x,sp.y+5);ctx.stroke();
    const ap=toPx(0,100-p,p);ctx.textAlign="left";ctx.fillText(p,ap.x+9,ap.y+3.5);ctx.beginPath();ctx.moveTo(ap.x,ap.y);ctx.lineTo(ap.x+5,ap.y);ctx.stroke();
  }
  ctx.restore();

  ctx.save();ctx.font="bold 11px Georgia,serif";ctx.fillStyle="#d4a83a";
  const clayMid=toPx(50,0,50);
  ctx.save();ctx.translate(clayMid.x-42,clayMid.y);ctx.rotate(-Math.PI/3);ctx.textAlign="center";ctx.fillText("Argila (%)",0,0);ctx.restore();
  ctx.textAlign="center";ctx.fillText("Silte (%)",(Vs.x+Vsi.x)/2,Vs.y+42);
  const sandMid=toPx(0,50,50);
  ctx.save();ctx.translate(sandMid.x+42,sandMid.y);ctx.rotate(Math.PI/3);ctx.textAlign="center";ctx.fillText("Areia (%)",0,0);ctx.restore();
  ctx.restore();

  ctx.save();ctx.font="9px 'IBM Plex Mono',monospace";ctx.fillStyle="rgba(210,168,58,0.75)";
  ctx.textAlign="center";ctx.fillText("100% Argila",Vc.x,Vc.y-13);
  ctx.textAlign="right";ctx.fillText("100% Areia",Vs.x-4,Vs.y+18);
  ctx.textAlign="left";ctx.fillText("100% Silte",Vsi.x+4,Vsi.y+18);
  ctx.restore();

  ctx.save();ctx.font="bold 8px Georgia,serif";ctx.textAlign="center";
  Object.entries(CENTROIDS).forEach(([cls,[c,s,a]])=>{
    const pt=toPx(c,s,a),lns=ZONE_LABELS[cls],lh=10;
    lns.forEach((line,i)=>{
      const y=pt.y+(i-(lns.length-1)/2)*lh;
      ctx.fillStyle="rgba(0,0,0,0.55)";ctx.fillText(line,pt.x+.5,y+.8);
      ctx.fillStyle="rgba(255,240,195,0.88)";ctx.fillText(line,pt.x,y);
    });
  });
  ctx.restore();
}

// ── Decimal input hook ────────────────────────────────────────────────────
function useDecimalInput(numericValue, onChange, max) {
  const [raw, setRaw] = useState(String(numericValue).replace(".",","));
  const committed = useRef(numericValue);
  useEffect(()=>{
    if(numericValue!==committed.current){committed.current=numericValue;setRaw(String(numericValue).replace(".",","));}
  },[numericValue]);
  const handleChange = e=>{
    const v=e.target.value; setRaw(v);
    const p=parseFloat(v.replace(",","."));
    if(!isNaN(p)){const cl=Math.max(0,Math.min(max,p));committed.current=cl;onChange(cl);}
  };
  const handleBlur = ()=>{
    const p=parseFloat(raw.replace(",","."));
    const f=isNaN(p)?0:Math.max(0,Math.min(max,p));
    committed.current=f;setRaw(String(f).replace(".",","));onChange(f);
  };
  return {raw,handleChange,handleBlur};
}

// ── Formatting helpers ────────────────────────────────────────────────────
const fmt = v => (typeof v==='number'?v:parseFloat(v)).toFixed(1).replace(".",",");
const fmtDate = iso => {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
};

// ── Main App ──────────────────────────────────────────────────────────────
export default function App() {
  const [clay,   setClay]    = useState(30.0);
  const [silt,   setSilt]    = useState(30.0);
  const [saving, setSaving]  = useState(false);
  const [toast,  setToast]   = useState(null);   // {msg, type: 'ok'|'err'}
  const [history,setHistory] = useState([]);
  const [loadingH,setLoadingH] = useState(true);
  const [tab,    setTab]     = useState('calc'); // 'calc' | 'history'
  const [deletingId, setDeletingId] = useState(null);

  const bgRef  = useRef(null);
  const mainRef= useRef(null);
  const bgReady= useRef(false);
  const animRef= useRef(null);
  const pulseR = useRef(0);

  const sand    = Math.max(0, parseFloat((100-clay-silt).toFixed(1)));
  const valid   = clay>=0&&silt>=0&&sand>=0&&clay+silt<=100;
  const texture = valid ? classify(clay,silt,sand) : "—";
  const rgb     = COLORS[texture]||[100,80,50];
  const hex     = rgbToHex(rgb);
  const glow    = rgbToHex(dimRgb(rgb,1.2));

  const clayInput = useDecimalInput(clay,v=>{setClay(v);if(silt>100-v)setSilt(Math.max(0,parseFloat((100-v).toFixed(1))));},100);
  const siltInput = useDecimalInput(silt,v=>setSilt(v),100-clay);

  const drawPoint = useCallback((c,s,a,pulse)=>{
    const main=mainRef.current,bg=bgRef.current;
    if(!main||!bg||!bgReady.current) return;
    const ctx=main.getContext("2d");
    ctx.clearRect(0,0,W,H);ctx.drawImage(bg,0,0);
    if(c<0||s<0||a<0||c+s>101) return;
    const pt=toPx(c,s,a);
    [[toPx(c,0,100-c),toPx(c,100-c,0)],[toPx(0,s,100-s),toPx(100-s,s,0)],[toPx(0,100-a,a),toPx(100-a,0,a)]].forEach(([p1,p2])=>{
      ctx.save();ctx.setLineDash([3,5]);ctx.strokeStyle="rgba(210,168,58,0.35)";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();ctx.restore();
    });
    const gr=ctx.createRadialGradient(pt.x,pt.y,0,pt.x,pt.y,(14+Math.sin(pulse)*5)*2);
    gr.addColorStop(0,"rgba(210,168,58,0.45)");gr.addColorStop(1,"rgba(210,168,58,0)");
    ctx.beginPath();ctx.arc(pt.x,pt.y,(14+Math.sin(pulse)*5)*2,0,Math.PI*2);ctx.fillStyle=gr;ctx.fill();
    ctx.beginPath();ctx.arc(pt.x,pt.y,9,0,Math.PI*2);ctx.strokeStyle="#d4a83a";ctx.lineWidth=2;ctx.stroke();ctx.fillStyle="rgba(255,255,255,0.92)";ctx.fill();
    ctx.beginPath();ctx.arc(pt.x,pt.y,3.5,0,Math.PI*2);ctx.fillStyle="#d4a83a";ctx.fill();
  },[]);

  useEffect(()=>{
    if(!bgReady.current) return;
    const tick=()=>{pulseR.current+=0.04;drawPoint(clay,silt,sand,pulseR.current);animRef.current=requestAnimationFrame(tick);};
    animRef.current=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(animRef.current);
  },[clay,silt,sand,drawPoint]);

  useEffect(()=>{buildBackground(bgRef.current);bgReady.current=true;},[]);

  // Load history
  const loadHistory = useCallback(async()=>{
    setLoadingH(true);
    const {data,error}=await supabase.from('analises').select('*').order('criado_em',{ascending:false}).limit(50);
    if(!error&&data) setHistory(data);
    setLoadingH(false);
  },[]);

  useEffect(()=>{loadHistory();},[loadHistory]);

  // Show toast helper
  const showToast = (msg,type='ok')=>{
    setToast({msg,type});
    setTimeout(()=>setToast(null),3000);
  };

  // Save to Supabase
  const handleSave = async()=>{
    if(!valid) return;
    setSaving(true);
    const {error}=await supabase.from('analises').insert({
      argila: clay,
      silte:  silt,
      areia:  sand,
      classe: texture,
    });
    setSaving(false);
    if(error){ showToast('Erro ao salvar: '+error.message,'err'); return; }
    showToast('Resultado salvo com sucesso!','ok');
    loadHistory();
  };

  // Delete row
  const handleDelete = async(id)=>{
    setDeletingId(id);
    const {error}=await supabase.from('analises').delete().eq('id',id);
    setDeletingId(null);
    if(error){showToast('Erro ao excluir','err');return;}
    setHistory(h=>h.filter(r=>r.id!==id));
  };

  const handleClick = e=>{
    const rect=mainRef.current.getBoundingClientRect();
    const sx=W/rect.width,sy=H/rect.height;
    const px=(e.clientX-rect.left)*sx,py=(e.clientY-rect.top)*sy;
    const {clay:c,silt:s,sand:a}=fromPx(px,py);
    if(c>=0&&s>=0&&a>=0&&c<=100&&s<=100&&a<=100){
      const nc=parseFloat(Math.min(100,c).toFixed(1));
      const ns=parseFloat(Math.min(100-nc,s).toFixed(1));
      setClay(nc);setSilt(ns);
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div style={{minHeight:"100vh",background:"#0b0906",fontFamily:"Georgia,serif",color:"#e8d9b0",padding:"28px 20px",position:"relative",overflow:"hidden"}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=IBM+Plex+Mono:wght@300;400;600&display=swap');
        *{box-sizing:border-box}
        ::selection{background:rgba(210,168,58,0.3)}
        .cv{cursor:crosshair;display:block;border-radius:4px;max-width:100%}
        .inp-field{background:rgba(255,230,120,0.06);border:1px solid rgba(210,168,58,0.3);border-radius:6px;color:#f0dfa0;font-family:'IBM Plex Mono',monospace;font-size:22px;font-weight:600;padding:10px 14px;width:100%;outline:none;transition:border-color .2s,box-shadow .2s,background .2s;text-align:right;letter-spacing:.02em;}
        .inp-field:focus{border-color:rgba(210,168,58,0.75);box-shadow:0 0 0 3px rgba(210,168,58,0.1),inset 0 1px 3px rgba(0,0,0,0.3);background:rgba(255,230,120,0.1);}
        .inp-field::placeholder{color:rgba(210,168,58,0.3)}
        .inp-wrap{position:relative}
        .inp-label{position:absolute;left:14px;top:50%;transform:translateY(-50%);font-family:'Cormorant Garamond',Georgia,serif;font-size:17px;font-weight:600;color:rgba(210,168,58,0.65);pointer-events:none;letter-spacing:.03em;}
        .zone-pill{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:3px 10px 3px 6px;font-family:'IBM Plex Mono',monospace;font-size:10px;color:rgba(200,180,110,0.7);cursor:pointer;transition:background .15s;}
        .zone-pill:hover{background:rgba(255,255,255,0.1)}
        .zone-pip{width:8px;height:8px;border-radius:50%;flex-shrink:0}
        .sep{width:100%;height:1px;background:linear-gradient(90deg,transparent,rgba(210,168,58,0.25),transparent);}
        .btn-save{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px;border-radius:8px;border:1px solid rgba(210,168,58,0.5);background:rgba(210,168,58,0.1);color:#f0dfa0;font-family:'IBM Plex Mono',monospace;font-size:12px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;transition:all .2s;}
        .btn-save:hover:not(:disabled){background:rgba(210,168,58,0.2);border-color:rgba(210,168,58,0.8);}
        .btn-save:disabled{opacity:.45;cursor:not-allowed;}
        .tab-btn{background:none;border:none;padding:8px 18px;font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;border-bottom:2px solid transparent;color:rgba(210,168,58,0.4);transition:all .2s;}
        .tab-btn.active{color:#f0dfa0;border-bottom-color:#d4a83a;}
        .tab-btn:hover:not(.active){color:rgba(210,168,58,0.7);}
        .hist-row{display:grid;grid-template-columns:1fr 1fr 1fr 1.6fr auto auto;gap:4px;align-items:center;padding:8px 12px;border-radius:6px;font-family:'IBM Plex Mono',monospace;font-size:11px;transition:background .15s;}
        .hist-row:hover{background:rgba(255,255,255,0.04);}
        .hist-head{color:rgba(210,168,58,0.4);font-size:9px;letter-spacing:.12em;text-transform:uppercase;padding:4px 12px 8px;display:grid;grid-template-columns:1fr 1fr 1fr 1.6fr auto auto;gap:4px;}
        .del-btn{background:none;border:none;cursor:pointer;color:rgba(255,80,80,0.35);font-size:14px;padding:2px 4px;border-radius:4px;transition:color .15s;}
        .del-btn:hover{color:rgba(255,80,80,0.75);}
        .toast{position:fixed;bottom:28px;left:50%;transform:translateX(-50%);padding:10px 22px;border-radius:8px;font-family:'IBM Plex Mono',monospace;font-size:12px;font-weight:600;letter-spacing:.08em;z-index:999;animation:slideup .25s ease;white-space:nowrap;}
        @keyframes slideup{from{opacity:0;transform:translateX(-50%) translateY(12px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}
        @keyframes fadein{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .fadein{animation:fadein .5s ease both}
        .fadein-d1{animation-delay:.1s}
        .fadein-d2{animation-delay:.2s}
      `}</style>

      {/* Watermark */}
      <div style={{position:"absolute",top:20,right:24,fontFamily:"'IBM Plex Mono',monospace",fontSize:9,color:"rgba(210,168,58,0.22)",letterSpacing:"0.15em",lineHeight:1.8,textAlign:"right",userSelect:"none"}}>
        SOIL TEXTURE<br/>CLASSIFIER<br/>USDA/EMBRAPA
      </div>

      {/* Toast */}
      {toast && (
        <div className="toast" style={{
          background: toast.type==='ok' ? "rgba(40,90,40,0.95)" : "rgba(120,30,30,0.95)",
          border: `1px solid ${toast.type==='ok'?'rgba(80,180,80,0.5)':'rgba(200,60,60,0.5)'}`,
          color: toast.type==='ok' ? "#90e090" : "#f08080",
        }}>{toast.type==='ok'?'✓':'✗'} {toast.msg}</div>
      )}

      <div style={{maxWidth:1020,margin:"0 auto"}}>

        {/* Header */}
        <div className="fadein" style={{marginBottom:24}}>
          <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:10,color:"rgba(210,168,58,0.5)",letterSpacing:".2em",textTransform:"uppercase",marginBottom:8}}>
            Laboratório de Solos · Análise Granulométrica
          </div>
          <h1 style={{fontFamily:"'Cormorant Garamond',Georgia,serif",fontSize:"clamp(28px,5vw,48px)",fontWeight:700,color:"#f0dfa0",lineHeight:1,letterSpacing:"-.01em"}}>
            Triângulo Textural
          </h1>
          <div style={{fontFamily:"'Cormorant Garamond',Georgia,serif",fontSize:15,color:"rgba(200,170,80,0.5)",marginTop:6,fontStyle:"italic"}}>
            Insira os valores · clique no triângulo · salve os resultados
          </div>
        </div>

        {/* Tabs */}
        <div style={{borderBottom:"1px solid rgba(210,168,58,0.15)",marginBottom:24,display:"flex",gap:4}}>
          <button className={`tab-btn ${tab==='calc'?'active':''}`} onClick={()=>setTab('calc')}>Classificador</button>
          <button className={`tab-btn ${tab==='history'?'active':''}`} onClick={()=>{setTab('history');loadHistory();}}>
            Histórico {history.length>0&&<span style={{marginLeft:4,background:"rgba(210,168,58,0.2)",padding:"1px 6px",borderRadius:10,fontSize:9}}>{history.length}</span>}
          </button>
        </div>

        {/* ── TAB: Classificador ── */}
        {tab==='calc' && (
          <div style={{display:"flex",gap:32,flexWrap:"wrap",alignItems:"flex-start"}}>

            {/* Canvas */}
            <div className="fadein fadein-d1" style={{position:"relative",flexShrink:0,borderRadius:8,boxShadow:"0 0 60px rgba(0,0,0,0.7),0 0 0 1px rgba(210,168,58,0.2)",background:"#0e0c09"}}>
              <canvas ref={bgRef} width={W} height={H} style={{display:"none"}}/>
              <canvas ref={mainRef} width={W} height={H} className="cv" onClick={handleClick} style={{borderRadius:8}}/>
              <div style={{position:"absolute",bottom:8,left:12,fontFamily:"'IBM Plex Mono',monospace",fontSize:8,color:"rgba(210,168,58,0.28)",letterSpacing:".12em"}}>
                CLIQUE PARA POSICIONAR
              </div>
            </div>

            {/* Right panel */}
            <div className="fadein fadein-d2" style={{flex:1,minWidth:240,display:"flex",flexDirection:"column",gap:18}}>

              {/* Inputs */}
              {[
                {label:"Argila (%)", inp:clayInput},
                {label:"Silte (%)",  inp:siltInput},
              ].map(({label,inp})=>(
                <div key={label}>
                  <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:9,color:"rgba(210,168,58,0.45)",letterSpacing:".15em",textTransform:"uppercase",marginBottom:6}}>{label}</div>
                  <div className="inp-wrap">
                    <span className="inp-label">◆</span>
                    <input className="inp-field" type="text" inputMode="decimal" placeholder="0,0"
                      value={inp.raw} onChange={inp.handleChange} onBlur={inp.handleBlur} style={{paddingLeft:32}}/>
                  </div>
                </div>
              ))}

              {/* Areia derived */}
              <div>
                <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:9,color:"rgba(210,168,58,0.28)",letterSpacing:".15em",textTransform:"uppercase",marginBottom:6}}>Areia (%) — calculado</div>
                <div style={{background:"rgba(255,230,120,0.03)",border:"1px dashed rgba(210,168,58,0.18)",borderRadius:6,padding:"10px 14px",display:"flex",alignItems:"center",justifyContent:"flex-end",gap:8}}>
                  {sand<0 && <span style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:9,color:"#c84040"}}>soma &gt; 100</span>}
                  <span style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:22,fontWeight:600,color:sand<0?"#c84040":"rgba(200,170,80,0.6)",letterSpacing:"0.02em"}}>
                    {sand<0?"!":fmt(sand)}
                  </span>
                </div>
              </div>

              <div className="sep"/>

              {/* Result */}
              {valid ? (
                <div style={{background:`linear-gradient(135deg,${hex}22,${hex}0a)`,border:`1px solid ${hex}55`,borderRadius:10,padding:"18px 18px",boxShadow:`0 0 40px ${hex}18,inset 0 1px 0 rgba(255,255,255,0.05)`,transition:"all .6s ease",position:"relative",overflow:"hidden"}}>
                  <div style={{position:"absolute",top:-40,right:-40,width:120,height:120,background:`radial-gradient(circle,${glow}35,transparent 70%)`,pointerEvents:"none"}}/>
                  <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:9,letterSpacing:".2em",textTransform:"uppercase",color:"rgba(210,168,58,0.5)",marginBottom:8}}>Classe Textural</div>
                  <div style={{fontFamily:"'Cormorant Garamond',Georgia,serif",fontSize:28,fontWeight:700,lineHeight:1.1,color:"#f5e8c0",marginBottom:16,letterSpacing:"-.01em"}}>{texture}</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:16}}>
                    {[["Argila",clay,"#c84040"],["Silte",silt,"#4a8840"],["Areia",sand,"#a07030"]].map(([n,v,c])=>(
                      <div key={n} style={{background:"rgba(0,0,0,0.3)",borderRadius:6,padding:"8px 6px",textAlign:"center",border:`1px solid ${c}30`}}>
                        <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:18,fontWeight:600,color:c,lineHeight:1}}>{fmt(v)}</div>
                        <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:8,color:"rgba(200,170,100,0.45)",marginTop:3,letterSpacing:".1em",textTransform:"uppercase"}}>{n}</div>
                      </div>
                    ))}
                  </div>
                  {/* Save button */}
                  <button className="btn-save" onClick={handleSave} disabled={saving||!valid}>
                    {saving ? (
                      <span style={{display:"inline-block",width:12,height:12,border:"2px solid rgba(210,168,58,0.3)",borderTopColor:"#d4a83a",borderRadius:"50%",animation:"spin .7s linear infinite"}}/>
                    ) : "↑"}
                    {saving ? "Salvando..." : "Salvar no histórico"}
                  </button>
                  <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
                </div>
              ) : (
                <div style={{background:"rgba(200,50,50,0.08)",border:"1px solid rgba(200,50,50,0.25)",borderRadius:10,padding:"14px 16px"}}>
                  <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:10,color:"rgba(200,80,80,0.7)",letterSpacing:".1em"}}>⚠ Soma de argila + silte não pode ultrapassar 100%</div>
                </div>
              )}

              <div className="sep"/>

              {/* Legend */}
              <div>
                <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:9,color:"rgba(210,168,58,0.35)",letterSpacing:".15em",textTransform:"uppercase",marginBottom:10}}>Classes · USDA</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:"6px"}}>
                  {Object.entries(COLORS).map(([cls,col])=>(
                    <div key={cls} className="zone-pill"
                      style={cls===texture?{background:rgbToHex(dimRgb(col,0.4))+"44",border:`1px solid ${rgbToHex(col)}66`,color:"#f0dfa0"}:{}}
                      onClick={()=>{const[c,s]=CENTROIDS[cls];setClay(c);setSilt(s);}}>
                      <span className="zone-pip" style={{background:rgbToHex(dimRgb(col,0.9))}}/>
                      {cls}
                    </div>
                  ))}
                </div>
                <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:8,color:"rgba(210,168,58,0.2)",marginTop:8,letterSpacing:".08em"}}>Clique para ir ao centróide</div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB: Histórico ── */}
        {tab==='history' && (
          <div className="fadein">
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
              <div style={{fontFamily:"'Cormorant Garamond',Georgia,serif",fontSize:22,fontWeight:700,color:"#f0dfa0"}}>
                Resultados salvos
              </div>
              <button onClick={loadHistory} style={{background:"none",border:"1px solid rgba(210,168,58,0.25)",borderRadius:6,color:"rgba(210,168,58,0.55)",fontFamily:"'IBM Plex Mono',monospace",fontSize:10,padding:"6px 14px",cursor:"pointer",letterSpacing:".1em"}}
                onMouseEnter={e=>e.target.style.borderColor="rgba(210,168,58,0.6)"}
                onMouseLeave={e=>e.target.style.borderColor="rgba(210,168,58,0.25)"}>
                ↻ Atualizar
              </button>
            </div>

            {loadingH ? (
              <div style={{textAlign:"center",padding:"60px 0",fontFamily:"'IBM Plex Mono',monospace",fontSize:11,color:"rgba(210,168,58,0.3)",letterSpacing:".15em"}}>Carregando...</div>
            ) : history.length===0 ? (
              <div style={{textAlign:"center",padding:"60px 0"}}>
                <div style={{fontSize:32,marginBottom:12,opacity:.3}}>◇</div>
                <div style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:11,color:"rgba(210,168,58,0.3)",letterSpacing:".12em"}}>Nenhum resultado salvo ainda</div>
              </div>
            ) : (
              <div style={{background:"rgba(255,255,255,0.02)",border:"1px solid rgba(210,168,58,0.12)",borderRadius:10,overflow:"hidden"}}>
                <div className="hist-head">
                  <span>Argila</span><span>Silte</span><span>Areia</span><span>Classe</span><span>Data</span><span/>
                </div>
                <div style={{height:1,background:"rgba(210,168,58,0.1)"}}/>
                {history.map((row,i)=>{
                  const col=COLORS[row.classe]||[120,100,60];
                  return (
                    <div key={row.id} className="hist-row" style={{borderTop:i>0?"1px solid rgba(255,255,255,0.04)":"none"}}>
                      <span style={{color:"#c87060",fontWeight:600}}>{fmt(row.argila)}%</span>
                      <span style={{color:"#60a060",fontWeight:600}}>{fmt(row.silte)}%</span>
                      <span style={{color:"#a08040",fontWeight:600}}>{fmt(row.areia)}%</span>
                      <span style={{display:"flex",alignItems:"center",gap:6}}>
                        <span style={{width:8,height:8,borderRadius:2,background:rgbToHex(dimRgb(col,0.9)),flexShrink:0,display:"inline-block"}}/>
                        <span style={{color:"#e8d9b0"}}>{row.classe}</span>
                      </span>
                      <span style={{color:"rgba(210,168,58,0.4)",fontSize:10}}>{fmtDate(row.criado_em)}</span>
                      <button className="del-btn" onClick={()=>handleDelete(row.id)} disabled={deletingId===row.id} title="Excluir">
                        {deletingId===row.id?"…":"×"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {history.length>0 && (
              <div style={{marginTop:10,fontFamily:"'IBM Plex Mono',monospace",fontSize:9,color:"rgba(210,168,58,0.25)",letterSpacing:".1em",textAlign:"right"}}>
                {history.length} registro{history.length!==1?'s':''} · últimos 50 exibidos
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div style={{marginTop:36,borderTop:"1px solid rgba(210,168,58,0.1)",paddingTop:14,display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:8}}>
          <span style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:8,color:"rgba(210,168,58,0.2)",letterSpacing:".12em"}}>USDA Soil Survey Manual · Canvas matemático · Supabase</span>
          <span style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:8,color:"rgba(210,168,58,0.2)",letterSpacing:".12em"}}>Aceita vírgula ou ponto decimal</span>
        </div>
      </div>
    </div>
  );
}
