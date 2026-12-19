"use client";
import {useState} from "react";

export function Media({title,body,tags}:{title:string;body:string;tags:string[]}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [platform,setPlatform]=useState("REDDIT");
  const canvas=()=>Object.assign(document.createElement("canvas"),{width:1080,height:1350});
  const split=(text:string,width:number,font:string)=>{
    const ctx=canvas().getContext("2d")!;
    ctx.font=font;
    const lines:string[]=[];
    let line="";
    for(const c of text){
      if(c==="\n" || ctx.measureText(line+c).width>width){
        if(line.trim()) lines.push(line.trim());
        line="";
      }
      if(c!=="\n") line+=c;
    }
    if(line.trim()) lines.push(line.trim());
    return lines;
  };
  const save=(blob:Blob,name:string)=>{
    const link=document.createElement("a");
    link.href=URL.createObjectURL(blob); link.download=name; link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  async function render(format:string){
    setBusy(true);setError("");
    let stream:MediaStream|undefined;
    try {
      const c=canvas(),ctx=c.getContext("2d")!;
      const pages:string[][]=[];
      const lines=split(body,910,"48px sans-serif");
      for(let i=0;i<lines.length;i+=2) pages.push(lines.slice(i,i+2));
      if(!pages.length) throw Error("Empty draft");
      const stamp=(i:number)=>new Date(i*5000).toISOString().slice(11,23).replace(".",",");
      if(format==="srt") return save(new Blob([pages.map((p,i)=>[i+1,stamp(i)+" --> "+stamp(i+1),...p].join("\n")).join("\n\n")]),"captions.srt");
      function draw(i:number){
        ctx.fillStyle="#102a36";ctx.fillRect(0,0,1080,1350);
        ctx.fillStyle="#abf6cc";ctx.fillRect(80,100,100,10);
        ctx.font="bold 68px sans-serif";
        const heads=split(title,915,ctx.font);
        heads.slice(0,7).forEach((l,j)=>ctx.fillText(l+(j===6&&heads.length>7?"…":""),80,240+j*88,920));
        ctx.fillStyle="#fff";ctx.font="48px sans-serif";
        pages[i]?.forEach((l,j)=>ctx.fillText(l,80,980+j*70));
        ctx.fillStyle="#abf6cc";ctx.font="32px sans-serif";
        ctx.fillText((i+1)+" / "+pages.length,80,1240);
        ctx.fillRect(80,1280,920*(i+1)/pages.length,6);
      }
      draw(0);
      if(format==="png"){
        const blob=await new Promise<Blob|null>(resolve=>c.toBlob(resolve));
        if(!blob) throw Error();
        return save(blob,"cover.png");
      }
      stream=c.captureStream(12);
      const recorder=new MediaRecorder(stream,{mimeType:"video/webm"});
      const parts:Blob[]=[];
      recorder.ondataavailable=e=>parts.push(e.data);
      const done=new Promise<void>((resolve,reject)=>{recorder.onstop=()=>resolve();recorder.onerror=reject});
      recorder.start();
      for(let i=0;i<pages.length;i++){ draw(i); await new Promise(resolve=>setTimeout(resolve,5000)); }
      recorder.stop(); await done;
      save(new Blob(parts,{type:"video/webm"}),"captions.webm");
    }catch{setError("Export failed. Use a browser with WebM recording support.");}
    finally{ stream?.getTracks().forEach(t=>t.stop());setBusy(false); }
  }
  const copy=platform==="REDDIT"?title+"\n\n"+body:platform==="X"?body:
    [platform==="LINKEDIN"?title:"",body,tags.map(t=>"#"+t.replace(/^#+/,"")).join(" ")].filter(Boolean).join("\n\n");
  return <details><summary>Adapt copy and export media</summary>
    <select value={platform} onChange={e=>setPlatform(e.target.value)}>{["REDDIT","X","LINKEDIN","INSTAGRAM"].map(p=><option key={p}>{p}</option>)}</select>
    <textarea readOnly rows={6} value={copy} onFocus={e=>e.target.select()}/>
    <p>{Array.from(copy).length} characters {platform==="X"&&Array.from(copy).length>280?" · shorten before posting":""}</p>
    {["png","webm","srt"].map(f=><button type="button" className="table-action" key={f} disabled={busy} onClick={()=>void render(f)}>{f.toUpperCase()}</button>)}
    <p>{busy?"Rendering… keep this tab active.":"Cover and silent caption slides · 5 seconds per slide"}</p>{error}
  </details>
}
