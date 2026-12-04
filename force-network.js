// Dependency-free force simulation. Visual coordinates never enter financial analytics.
const NS="http://www.w3.org/2000/svg";
const W=640,H=440,BLUE="#1768b0",ORANGE="#c65b13",NEUTRAL="#8aa1b1";
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function element(tag,attrs={},parent){const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);if(parent)parent.append(el);return el}
function html(tag,attrs={},parent){let el=document.createElement(tag);for(let [k,v] of Object.entries(attrs))if(k==="text")el.textContent=v;else el.setAttribute(k,v);if(parent)parent.append(el);return el}
export function mountForceNetwork(host,{g,rows,cascade,fmt,clsColor}){
 const impact=new Map(cascade?.result.rows.map(r=>[r.name,r])||[]);
 let ids=g.nodes.map((_,i)=>i).filter(i=>!cascade||impact.has(g.nodes[i].name));
 ids.sort((a,b)=>{let x=cascade?impact.get(g.nodes[a].name).risk:rows[a].held+rows[a].owed,y=cascade?impact.get(g.nodes[b].name).risk:rows[b].held+rows[b].owed;return y-x||g.nodes[a].name.localeCompare(g.nodes[b].name)});
 const byId=new Map(),nodes=ids.map((id,i)=>{const n=g.nodes[id],r=cascade?impact.get(n.name):rows[id],size=cascade?8+9*r.distress:6+Math.min(12,Math.sqrt(n.gdp||0)/3);
  const color=cascade?'rgb('+Math.round(190+40*(1-r.distress))+','+Math.round(50+150*(1-r.distress))+','+Math.round(55+130*(1-r.distress))+')':clsColor(r.classification);
  const p={id,n,r,size,color,x:0,y:0,vx:0,vy:0,order:i};byId.set(id,p);return p});
 const all=(cascade?cascade.result.links:g.edges).filter(([a,b])=>byId.has(a)&&byId.has(b)).map(([a,b,w])=>({a:byId.get(a),b:byId.get(b),w})).sort((a,b)=>b.w-a.w);
 const max=Math.max(1,...all.map(e=>e.w)),base=all.slice(0,180),paired=new Set(all.map(e=>e.a.id+":"+e.b.id));
 const toolbar=html("div",{class:"force-toolbar"},host);
 const reset=html("button",{type:"button",text:"Reset layout",class:"force-reset"},toolbar);
 // Normalize attraction by degree and keep the physical links independent of selection.
 const degree=new Map(nodes.map(p=>[p,0]));
 for(const e of base){degree.set(e.a,degree.get(e.a)+1);degree.set(e.b,degree.get(e.b)+1)}
 const key=html("div",{class:"force-key"},host);for(const [color,label] of [[BLUE,cascade?"Risk received from other countries":"Money owed to this country (lender)"],[ORANGE,cascade?"Risk passed to other countries":"Money this country owes (borrower)"]]){const item=html("span",{},key);const sw=html("i",{},item);sw.style.background=color;item.append(document.createTextNode(label))}
 const svg=element("svg",{viewBox:"0 0 "+W+" "+H,role:"group","aria-label":cascade?"Interactive contagion network":"Interactive exposure network",class:"force-svg"},host);
 const defs=element("defs",{},svg);for(const [name,color] of [["neutral",NEUTRAL],["incoming",BLUE],["outgoing",ORANGE]]){const marker=element("marker",{id:"force-"+name,markerWidth:7,markerHeight:7,refX:6,refY:3.5,orient:"auto",markerUnits:"userSpaceOnUse"},defs);element("path",{d:"M0 0L7 3.5L0 7Z",fill:color},marker)}
 const edgeLayer=element("g",{"aria-hidden":"true"},svg),nodeLayer=element("g",{},svg);
 const info=html("div",{class:"force-info",role:"status"},host);
 let selected=null,drag=null,frame=0,heat=1,disposed=false,shown=[];
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 function initial(){nodes.forEach((p,i)=>{const angle=i*2.3999632297,rad=Math.sqrt((i+.7)/Math.max(1,nodes.length));p.x=W/2+260*Math.cos(angle)*rad;p.y=H/2+180*Math.sin(angle)*rad;p.vx=p.vy=0});if(cascade){let p=byId.get(cascade.seed);if(p){p.x=70;p.y=H/2}}}
 initial();
 for(const p of nodes){p.el=element("g",{class:"force-node",tabindex:0,role:"button","aria-label":"Select "+p.n.name,"aria-pressed":"false","data-node":p.n.name},nodeLayer);
  element("circle",{r:p.size,fill:p.color,stroke:"#fff","stroke-width":1.5},p.el);
  const title=element("title",{},p.el);title.textContent=p.n.name+(cascade?" | distress "+fmt(p.r.distress*100)+"%":" | LKL "+fmt(p.r.lkl)+" | held "+fmt(p.r.held)+" USD m | owed "+fmt(p.r.owed)+" USD m");
  p.label=element("text",{y:-p.size-4,"text-anchor":"middle",class:"force-label"},p.el);p.label.textContent=p.n.name;
  p.el.addEventListener("pointerdown",ev=>{if(ev.button!==0)return;ev.preventDefault();ev.stopPropagation();p.el.focus({preventScroll:true});choose(p);drag={p,pointer:ev.pointerId};svg.setPointerCapture(ev.pointerId);let pt=coords(ev);p.x=pt.x;p.y=pt.y;p.vx=p.vy=0;wake(.9);draw()});
  p.el.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();choose(p)}else if(ev.key==="Escape"){ev.preventDefault();choose(null)}});
 }
 function coords(ev){const pt=svg.createSVGPoint();pt.x=ev.clientX;pt.y=ev.clientY;let v=pt.matrixTransform(svg.getScreenCTM().inverse());return {x:clamp(v.x,22,W-22),y:clamp(v.y,28,H-22)}}
 function edgeKind(e){return selected===e.b?"incoming":selected===e.a?"outgoing":"neutral"}
 function rebuild(){const incident=selected?all.filter(e=>e.a===selected||e.b===selected):[];
  const set=new Set(incident);shown=base.filter(e=>!set.has(e)).concat(incident);
  edgeLayer.replaceChildren();for(const e of shown){const kind=edgeKind(e);e.el=element("path",{fill:"none",stroke:kind==="incoming"?BLUE:kind==="outgoing"?ORANGE:NEUTRAL,"stroke-opacity":kind==="neutral"?(selected?.09:.35):.93,"stroke-width":(kind==="neutral"?.6:1.7)+2.7*Math.sqrt(e.w/max),"marker-end":"url(#force-"+kind+")","data-direction":kind,"data-source":e.a.n.name,"data-target":e.b.n.name},edgeLayer);const t=element("title",{},e.el);t.textContent=e.a.n.name+" → "+e.b.n.name+": "+fmt(e.w,1)+" USD m";}
  const neighbors=new Set(incident.flatMap(e=>[e.a,e.b]));
  for(const p of nodes){p.el.setAttribute("aria-pressed",String(p===selected));p.el.classList.toggle("selected",p===selected);p.el.classList.toggle("dimmed",!!selected&&!neighbors.has(p)&&p!==selected);p.label.style.display=(!selected&&nodes.length<=45)||p===selected||(selected?neighbors.has(p):p.order<24)?"":"none"}
  if(selected){const inc=incident.filter(e=>e.b===selected),out=incident.filter(e=>e.a===selected);const total=es=>fmt(es.reduce((s,e)=>s+e.w,0),1);info.textContent=selected.n.name+" · "+(cascade?"Risk received from ":"Borrowers: ")+inc.length+" ("+total(inc)+" USD m) · "+(cascade?"Risk passed to ":"Lenders: ")+out.length+" ("+total(out)+" USD m). "+(cascade?"Amounts are propagated exposure weights, not realized losses.":"Arrows point from debtor to creditor.")}else info.textContent=nodes.length+" countries · "+base.length+" of "+all.length+" links shown initially. Select any country to reveal all its directional connections.";
  draw();
 }
 function choose(p){selected=p;rebuild()}
 function draw(){for(const e of shown){const {a,b}=e,dx=b.x-a.x,dy=b.y-a.y,d=Math.max(.01,Math.hypot(dx,dy)),ux=dx/d,uy=dy/d,shift=paired.has(b.id+":"+a.id)?Math.min(16,d*.17):0;
  const x1=a.x+ux*(a.size+1),y1=a.y+uy*(a.size+1),x2=b.x-ux*(b.size+6),y2=b.y-uy*(b.size+6);
  e.el.setAttribute("d","M"+x1+","+y1+" Q"+((x1+x2)/2-uy*shift)+","+((y1+y2)/2+ux*shift)+" "+x2+","+y2)}
  for(const p of nodes)p.el.setAttribute("transform","translate("+p.x+" "+p.y+")");
 }
 function tick(){const dragged=drag?.p,cool=Math.max(dragged ? .12 : 0,heat);
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){const a=nodes[i],b=nodes[j],dx=a.x-b.x||.01,dy=a.y-b.y||.01,d=Math.max(3,Math.hypot(dx,dy)),desired=a.size+b.size+16,force=(2200/(d*d)+Math.max(0,desired-d)*.18)*cool,fx=force*dx/d,fy=force*dy/d;a.vx+=fx;a.vy+=fy;b.vx-=fx;b.vy-=fy}
  for(const e of base){const a=e.a,b=e.b,dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),weight=Math.sqrt(e.w/max),target=145+65*(1-weight),normalizer=Math.sqrt(Math.max(1,degree.get(a),degree.get(b))),coupling=(a===dragged||b===dragged) ? .12 : 1,f=(d-target)*(.003+.004*weight)*cool*coupling/normalizer,fx=f*dx/d,fy=f*dy/d;a.vx+=fx;a.vy+=fy;b.vx-=fx;b.vy-=fy}
  const speed=dragged?1.5:8;
  for(const p of nodes){if(p===dragged){p.vx=p.vy=0;continue}p.vx=(p.vx+(W/2-p.x)*.00045*cool)*.75;p.vy=(p.vy+(H/2-p.y)*.00045*cool)*.75;p.x=clamp(p.x+clamp(p.vx,-speed,speed),p.size+6,W-p.size-6);p.y=clamp(p.y+clamp(p.vy,-speed,speed),p.size+20,H-p.size-6)}
  heat*=.965;
 }
 function animate(){frame=0;if(disposed||!host.isConnected)return;tick();draw();if(drag||heat>.025)frame=requestAnimationFrame(animate)}
 function wake(v){heat=Math.max(heat,v);if(!frame&&!disposed)frame=requestAnimationFrame(animate)}
 svg.addEventListener("pointermove",ev=>{if(!drag||drag.pointer!==ev.pointerId)return;let pt=coords(ev);drag.p.x=pt.x;drag.p.y=pt.y;drag.p.vx=drag.p.vy=0;wake(.85);draw()});
 function release(ev){if(!drag||drag.pointer!==ev.pointerId)return;drag=null;for(const p of nodes)p.vx=p.vy=0;heat=.20;wake(.20)}
 svg.addEventListener("pointerup",release);svg.addEventListener("pointercancel",release);svg.addEventListener("lostpointercapture",release);
 // A pointer-captured drag can dispatch its synthesized click on the SVG itself.
 // Only a new pointer-down on empty canvas clears the selection.
 svg.addEventListener("pointerdown",ev=>{if(ev.target===svg&&ev.button===0&&!drag)choose(null)});
 reset.onclick=()=>{drag=null;choose(null);initial();draw();wake(1)};
 rebuild();if(reduced){for(let i=0;i<45;i++)tick();draw()}else wake(1);
 return ()=>{disposed=true;if(frame)cancelAnimationFrame(frame)};
}
