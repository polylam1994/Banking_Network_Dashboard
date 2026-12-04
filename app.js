import {scopes,graph,metrics,networkStats,betweenness,debtRank,sum} from "./engine.js?v=portfolio-release-1";
import {mountForceNetwork} from "./force-network.js?v=portfolio-release-1";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d=3)=>v==null||!Number.isFinite(v)?"—":v.toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:0});
const colors=["#087d87","#cf7834","#6654ae","#2972b6","#bd4663","#5e7d38","#8c6531","#ac378e","#3d6384","#a84c23","#4d5962"];
const MAX_COMPARE=10;
const clsColor=c=>({"Low-Key Leader":"#16835b","Balanced":"#d3942e","Highly-Exposed Leader":"#c24343","Intermediate":"#8293a2"}[c]||"#8293a2");
const labels={lkl:"LKL Strength",con:"CON score (normalized)",pr:"PageRank (normalized)",gdp:"Quarterly GDP (USD bn)"};
let data,periods,tab="overview",cache=new Map(),loaded=null,scenario=null,sortKey="lkl",desc=true,activeRows=[],activeColumns=[],pendingNetwork=null,disposeNetwork=null,maxN=1;
const defaults=()=>({q:periods.filter(p=>p.available).at(-1).quarter,scope:"Top 30",topN:30,concentrationN:5,rankingN:30,metric:"lkl",view:"Network average",main:"Japan",compare:[],start:periods[0].quarter,end:periods.at(-1).quarter,slider:0,shock:"United Kingdom",severity:100,steps:5});
let state;
function selection(id,values,selected,multiple=false){return '<select id="'+id+'" '+(multiple?'multiple aria-label="Comparison countries"':'')+'>'+values.map(v=>{let [value,label,disabled]=Array.isArray(v)?v:[v,v,false];return '<option value="'+esc(value)+'" '+(multiple?selected.includes(value):selected===value?'selected':'')+(multiple&&selected.includes(value)?' selected':'')+(disabled?' disabled':'')+'>'+esc(label)+'</option>'}).join("")+'</select>'}
function comparisonControls(names){
 const selected=new Set(state.compare),full=selected.size>=MAX_COMPARE;
 return '<fieldset class="comparison-fieldset"><legend>Compare up to '+MAX_COMPARE+' countries</legend><p id="compare-count" class="comparison-count" aria-live="polite">'+selected.size+' / '+MAX_COMPARE+' selected</p><div id="compare" class="comparison-list">'+names.filter(name=>name!==state.main).map(name=>'<label class="comparison-option"><input type="checkbox" name="comparison-country" value="'+esc(name)+'" '+(selected.has(name)?'checked':full?'disabled':'')+'><span>'+esc(name)+'</span></label>').join("")+'</div><p>Tick or untick any country. No Ctrl or Shift key required.</p></fieldset>'
}
function bindComparisonControls(){
 const list=$("compare");if(!list)return;
 const inputs=[...list.querySelectorAll('input[type="checkbox"]')];
 list.onchange=()=>{
  state.compare=inputs.filter(x=>x.checked).slice(0,MAX_COMPARE).map(x=>x.value);
  const selected=new Set(state.compare);
  for(const input of inputs){input.checked=selected.has(input.value);input.disabled=selected.size>=MAX_COMPARE&&!input.checked}
  $("compare-count").textContent=selected.size+" / "+MAX_COMPARE+" selected";
  notice("Controls changed. Select Load time series to apply them.")
 };
}
function label(id,t,html){return '<label for="'+id+'">'+esc(t)+'</label>'+html}
function pFor(q){return periods.find(x=>x.quarter===q)}
function cached(q,scope){const key=q+"|"+scope;if(!cache.has(key)){let g=graph(pFor(q),scope);cache.set(key,{g,m:metrics(g)})}return cache.get(key)}
function availableNames(scope){let set=new Set();for(let p of periods)if(p.available)for(let n of cached(p.quarter,scope).m)set.add(n.name);return [...set].sort((a,b)=>a.localeCompare(b))}
function notice(s="",type="warning"){$("notice").innerHTML=s?'<div class="'+type+'">'+esc(s)+'</div>':""}
const metricHelp={
 "Total claims · USD tn":"Total observed cross-border banking claims between countries in the selected network, expressed in trillions of US dollars. Each directed exposure is counted once.",
 "Countries":"Number of countries or territories included in the selected quarter and network scope.",
 "Density":"Percentage of possible directed country-to-country links with positive observed claims. A higher value means the network is more interconnected.",
 "Mean path · SCC":"Average shortest directed path in number of links between distinct countries in the largest strongly connected component (SCC), where every country can reach every other. Lower values indicate shorter routes.",
 "Diameter · SCC":"Longest shortest directed path, measured in links, within the largest strongly connected component. It is not a measure of financial exposure.",
 "Clustering":"Average share of pairs of each country's neighbours that are connected to one another, ignoring link direction. Ranges from 0 to 1; higher values indicate more tightly connected groups.",
 "Diversification":"One minus the sum of squared lender shares of total claims (1 − HHI). Higher values indicate claims are more evenly spread across lenders; zero means all claims are held by one lender.",
 "Top 5 concentration":"Percentage of total scoped claims held by the five largest lenders, or all lenders if fewer than five exist. Higher values indicate greater concentration.",
 "CON score":"Normalized count of shared-creditor connections with other countries. Higher values indicate greater overlap in creditor relationships. Scaled from 0 to 1 within the quarter and scope.",
 "PageRank":"Normalized weighted PageRank following claims from borrowers to creditors. Higher values indicate greater centrality in the exposure network. Scaled from 0 to 1 within the quarter and scope.",
 "LKL strength":"Normalized CON minus normalized PageRank (ε). Values range from −1 to +1 and determine the four risk-profile classifications. This is a structural proxy, not a probability of default.",
 "GDP · USD bn":"Annual nominal GDP in US dollars divided by four, shown in billions. This is a quarterly proxy, not directly observed quarterly GDP.",
 "In-degree":"Number of countries that owe claims to the selected country (its borrowers) within the selected scope.",
 "Out-degree":"Number of countries to which the selected country owes claims (its lenders) within the selected scope.",
 "Weighted in-degree · held (USD tn)":"Total claims held by the selected country on other countries in the scope, in trillions of US dollars.",
 "Weighted out-degree · owed (USD tn)":"Total claims owed by the selected country to other countries in the scope, in trillions of US dollars.",
 "Betweenness":"How often the country lies on shortest directed paths between other countries, using inverse claim amounts as distances. Computed on up to 80 countries with highest total degree; excluded countries are assigned zero.",
 "DebtRank score":"Simulated system-wide distress weighted by creditor claims held, excluding the initial shock contribution, as a percentage of total network claims. Not an observed or forecast loss.",
 "Countries affected":"Number of countries with positive simulated distress, including the original shocked country.",
 "Claims at risk · USD tn":"Sum of each country's claims held multiplied by its simulated distress level, including the initial shock, in trillions of US dollars. Not realized losses.",
 "Propagation depth":"Number of simulation steps executed, including the initial shock as step 1. Converged means no active distressed countries remain; otherwise the chosen step limit was reached.",
 "Available quarters":"Number of quarters with validated source observations out of the requested historical quarters.",
 "Unique countries/territories":"Number of distinct countries or territories in the historical source dataset.",
 "Positive edge observations":"Number of positive directed exposure observations across all available quarters.",
 "Missing GDP country-quarters":"Number of country-quarter observations for which GDP is unavailable."
};
const chartHelp={lkl:metricHelp["LKL strength"],con:metricHelp["CON score"],pr:metricHelp["PageRank"],gdp:metricHelp["GDP · USD bn"]};
let helpId=0;
function helpButton(name,definition){if(!definition)return "";const id="metric-help-"+(++helpId);return '<button type="button" class="metric-help-button" aria-label="Explain '+esc(name)+'" aria-expanded="false" aria-controls="'+id+'">?</button><div class="metric-help-text" id="'+id+'" hidden>'+esc(definition)+'</div>'}
function bindMetricHelp(){document.querySelectorAll(".metric-help-button").forEach(button=>{const note=$(button.getAttribute("aria-controls"));button.onclick=()=>{const open=button.getAttribute("aria-expanded")==="true";button.setAttribute("aria-expanded",String(!open));note.hidden=open};button.onkeydown=ev=>{if(ev.key==="Escape"){button.setAttribute("aria-expanded","false");note.hidden=true;ev.stopPropagation()}}})}
function cards(items){return '<div class="cards">'+items.map(([k,v,n])=>'<div class="kpi"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong>'+(n?'<div class="muted">'+esc(n)+'</div>':'')+helpButton(k,metricHelp[k])+'</div>').join("")+'</div>'}
function panel(t,html,sub="",definition=""){return '<section class="panel'+(definition?' has-metric-help':'')+'"><h3>'+esc(t)+'</h3>'+helpButton(t,definition)+(sub?'<p class="muted">'+esc(sub)+'</p>':'')+html+'</section>'}
function svg(body,w=640,h=320,label="Chart"){return '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(label)+'" xmlns="http://www.w3.org/2000/svg">'+body+'</svg>'}
function text(x,y,t,extra=""){return '<text x="'+x+'" y="'+y+'" class="chart-label" '+extra+'>'+esc(t)+'</text>'}
function line(x1,y1,x2,y2,stroke="#c5d4df",extra=""){return '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+stroke+'" '+extra+'/>'}
function legend(items){return '<div class="legend">'+items.map(([name,c])=>'<span><i class="dot" style="background:'+c+'"></i>'+esc(name)+'</span>').join("")+'</div>'}
function nInput(id,value){return '<input id="'+id+'" type="number" min="1" max="'+maxN+'" step="1" value="'+value+'" inputmode="numeric">'}
function scopeControls(){let top=state.scope.startsWith("Top ");return label("scope","Network scope",selection("scope",scopes,top?"Top N":state.scope))+(top?label("topN","Top N countries",nInput("topN",state.topN))+'<p class="muted">Ranked by total claims held + owed; smaller quarters use all available countries.</p>':"")}
function rangeOptions(){return periods.map(p=>[p.quarter,p.quarter+(p.available?"":" · unavailable"),false])}
function quarterOptions(){return periods.map(p=>[p.quarter,p.quarter+(p.available?"":" · unavailable"),!p.available])}
function reset(){state=defaults();loaded=null;scenario=null;sortKey="lkl";desc=true;renderControls();render()}
function renderControls(){
 const guideOnly=tab==="guide"||tab==="stack",controls=$("controls");
 controls.hidden=guideOnly;
 controls.closest(".shell").classList.toggle("methodology-only",guideOnly);
 if(guideOnly){controls.replaceChildren();return}
 let h="<h2>Analysis controls</h2>";
 if(tab==="overview"){
  let {m}=cached(state.q,state.scope),names=m.map(x=>x.name).sort();
  if(!names.includes(state.view))state.view="Network average";
  h+=label("q","Quarter",selection("q",quarterOptions(),state.q))+scopeControls()+label("metric","Ranking metric",selection("metric",Object.entries(labels).filter(([k])=>k!=="gdp"),state.metric))+label("view","Historical view",selection("view",["Network average",...names],state.view));
 }else if(tab==="history"){
  let names=availableNames(state.scope);
  if(!names.includes(state.main))state.main=names[0]||"";
  state.compare=state.compare.filter(x=>x!==state.main&&names.includes(x)).slice(0,MAX_COMPARE);
  h+=scopeControls()+label("main","Main country",selection("main",names,state.main))+comparisonControls(names)+label("start","Start quarter",selection("start",rangeOptions(),state.start))+label("end","End quarter",selection("end",rangeOptions(),state.end))+'<button class="primary" id="load">Load time series</button><p>Changes take effect when you load the analysis.</p>';
 }else if(tab==="cascade"){
  let names=pFor(state.q).nodes.map(x=>x.name).sort();
  if(!names.includes(state.shock))state.shock=names[0];
  h+=label("q","Quarter",selection("q",quarterOptions(),state.q))+label("shock","Country to shock",selection("shock",names,state.shock))+label("severity","Default severity: "+state.severity+"%",'<input id="severity" type="range" min="10" max="100" step="10" value="'+state.severity+'">')+label("steps","Max propagation steps: "+state.steps,'<input id="steps" type="range" min="1" max="10" value="'+state.steps+'">')+'<button class="primary" id="run">Run simulation</button><p>Uses all countries and observed edges for the selected quarter.</p>';
 }
 h+='<button id="reset">Reset controls</button><p>Missing historical quarters are never replaced with simulated data.</p>';
 $("controls").innerHTML=h;
 $("reset").onclick=reset;
 for(const id of ["q","scope","metric","view","main","start","end","shock"]){if(!$(id))continue;$(id).onchange=()=>{state[id]=id==="scope"&&$(id).value==="Top N"?"Top "+state.topN:$(id).value;if(tab==="overview"){renderControls();render()}else if(tab==="history"){if(id==="scope"||id==="main")renderControls();notice("Controls changed. Select Load time series to apply them.")}else{if(id==="q")renderControls();notice("Scenario changed. Select Run simulation to apply it.")}}}
 for(const id of ["topN"])if($(id))$(id).onchange=()=>{const input=$(id),value=Number(input.value);if(!Number.isInteger(value)||value<1||value>maxN){input.value=state[id];notice("Enter a whole number from 1 to "+maxN+".");return}state[id]=value;if(id==="topN")state.scope="Top "+value;if(tab==="overview"){renderControls();render()}else{renderControls();notice("Controls changed. Select Load time series to apply them.")}};
 bindComparisonControls();
 for(const id of ["severity","steps"])if($(id))$(id).oninput=()=>{state[id]=+$(id).value;document.querySelector('label[for="'+id+'"]').textContent=id==="severity"?"Default severity: "+state[id]+"%":"Max propagation steps: "+state[id];notice("Scenario changed. Select Run simulation to apply it.")};
 if($("load"))$("load").onclick=()=>{try{loadHistory()}catch(e){notice(e.message,"error")}};
 if($("run"))$("run").onclick=()=>{try{let g=graph(pFor(state.q),"All Countries"),seed=g.nodes.findIndex(x=>x.name===state.shock);scenario={g,seed,q:state.q,shock:state.shock,severity:state.severity,steps:state.steps,result:debtRank(g,seed,state.severity/100,state.steps)};render()}catch(e){notice(e.message,"error")}};
}
function bars(rows,key,k){
 let ranked=[...rows].sort((a,b)=>b[key]-a[key]).slice(0,k),min=key==="lkl"?-1:0,max=1,w=640,h=Math.max(150,ranked.length*22+50),x=v=>195+(v-min)/(max-min)*410;
 let b=line(x(0),12,x(0),h-30,"#879caa");if(key==="lkl")for(let t of [-.4,.1])b+=line(x(t),12,x(t),h-30,"#9b5b61",'stroke-dasharray="4 4"')+text(x(t),h-9,t,'text-anchor="middle"');
 ranked.forEach((r,i)=>{let y=16+i*22,v=r[key];b+=text(185,y+11,r.name,'text-anchor="end"')+'<rect x="'+Math.min(x(0),x(v))+'" y="'+y+'" width="'+Math.max(1,Math.abs(x(v)-x(0)))+'" height="13" rx="2" fill="'+clsColor(r.classification)+'"><title>'+esc(r.name+": "+fmt(v,4))+'</title></rect>'});
 return svg(b,w,h,"Ranking by "+labels[key]);
}
function scatter(rows){
 let X=x=>64+500*x,Y=y=>275-230*y,b="";
 for(let i=0;i<=4;i++){let v=i/4;b+=line(X(v),Y(0),X(v),Y(1))+line(X(0),Y(v),X(1),Y(v))+text(X(v),292,v,'text-anchor="middle"')+text(55,Y(v)+4,v,'text-anchor="end"')}
 b+=line(X(0),Y(.1),X(.9),Y(1),"#16835b",'stroke-dasharray="6 4" stroke-width="2"')+line(X(.4),Y(0),X(1),Y(.6),"#c24343",'stroke-dasharray="6 4" stroke-width="2"')+text(314,317,"PageRank (normalized)",'text-anchor="middle"')+text(16,155,"CON (normalized)",'transform="rotate(-90 16 155)" text-anchor="middle"');
 for(let r of rows)b+='<circle cx="'+X(r.pr)+'" cy="'+Y(r.con)+'" r="5" fill="'+clsColor(r.classification)+'" stroke="white"><title>'+esc(r.name+" | CON "+fmt(r.con)+" | PR "+fmt(r.pr)+" | LKL "+fmt(r.lkl))+'</title></circle>';
 return svg(b,640,330,"Risk matrix with classification boundaries");
}
function network(g,rows,cascade=null){
 pendingNetwork={g,rows,cascade,fmt,clsColor};
 return '<div id="force-network" class="force-network"></div>';
}
function seriesChart(qs,series,{key="lkl",current=null,band=null}={}){
 let w=640,h=275,left=59,right=620,top=25,bottom=225,vals=series.flatMap(s=>s.values).filter(Number.isFinite);
 if(band)vals.push(...band.low.filter(Number.isFinite),...band.high.filter(Number.isFinite));
 if(!vals.length)return '<p class="muted">No observed values in this selection.</p>';
 let lo=key==="lkl"?Math.min(-1,...vals):0,hi=key==="gdp"?Math.max(1,...vals):1;
 const X=i=>left+(right-left)*i/Math.max(1,qs.length-1),Y=v=>bottom-(bottom-top)*(v-lo)/(hi-lo);
 let b="";for(let i=0;i<qs.length;i++)if(qs[i].startsWith("2008")||qs[i].startsWith("2009")){let half=(right-left)/Math.max(1,qs.length-1)/2;b+='<rect x="'+Math.max(left,X(i)-half)+'" y="'+top+'" width="'+(Math.min(right,X(i)+half)-Math.max(left,X(i)-half))+'" height="'+(bottom-top)+'" fill="#fbe8ed"/>'}
 for(let i=0;i<=4;i++){let v=lo+(hi-lo)*i/4;b+=line(left,Y(v),right,Y(v))+text(left-8,Y(v)+4,fmt(v,2),'text-anchor="end"')}
 if(band){for(let [a,c,fill] of [[band.low,band.high,"#dce9ed"],[band.sdLow,band.sdHigh,"#b9d9dc"]]){let run=[];function flush(){if(run.length>1){let pts=run.map(i=>X(i)+","+Y(c[i])).concat([...run].reverse().map(i=>X(i)+","+Y(a[i]))).join(" ");b+='<polygon points="'+pts+'" fill="'+fill+'" opacity=".75"/>'}run=[]}for(let i=0;i<qs.length;i++){if(Number.isFinite(a[i])&&Number.isFinite(c[i]))run.push(i);else flush()}flush()}}
 for(let i=0;i<qs.length;i++)if(i===0||i===qs.length-1||i%Math.max(1,Math.ceil(qs.length/7))===0)b+=text(X(i),247,qs[i], 'text-anchor="middle"');
 if(current!==null&&qs.includes(current))b+=line(X(qs.indexOf(current)),top,X(qs.indexOf(current)),bottom,"#53697c",'stroke-dasharray="5 4"');
 series.forEach((s,j)=>{let last=null,c=s.color||colors[j%colors.length];s.values.forEach((v,i)=>{if(!Number.isFinite(v)){last=null;return}if(last!==null)b+=line(X(last),Y(s.values[last]),X(i),Y(v),c,'stroke-width="2" '+(s.dash?'stroke-dasharray="5 4"':''));b+='<circle cx="'+X(i)+'" cy="'+Y(v)+'" r="2.8" fill="'+c+'"><title>'+esc(s.name+" | "+qs[i]+" | "+fmt(v,4))+'</title></circle>';last=i})});
 return svg(b,w,h,labels[key]||"Time series")+legend(series.map((s,i)=>[s.name,s.color||colors[i%colors.length]]).concat([["2008–09 crisis","#f1c7d4"]]));
}
const metricCols=[["name","Country"],["lkl","LKL"],["con","CON norm."],["pr","PageRank norm."],["conRaw","CON raw"],["prRaw","PageRank raw"],["held","Held USD m"],["owed","Owed USD m"],["inDegree","In-degree"],["outDegree","Out-degree"],["classification","Classification"]];
const impactCols=[["name","Country"],["distress","Distress %",100],["risk","Claims at risk USD m"],["impact","System impact %",100],["step","First affected wave"]];
function table(rows,cols,key){activeRows=rows;activeColumns=cols;if(!cols.some(x=>x[0]===sortKey)){sortKey=key;desc=true}return '<div class="toolbar"><span class="muted">'+rows.length+' country records · select a column to sort</span><button id="download">Download CSV</button></div><div class="scroll" id="table"></div>'}
function drawTable(){
 let col=activeColumns.find(x=>x[0]===sortKey),rows=[...activeRows].sort((a,b)=>{let x=a[sortKey],y=b[sortKey];return (typeof x==="number"&&typeof y==="number"?x-y:String(x??"").localeCompare(String(y??"")))*(desc?-1:1)});
 $("table").innerHTML='<table><thead><tr><th>Rank</th>'+activeColumns.map(([k,l])=>'<th><button data-sort="'+k+'" aria-label="Sort by '+esc(l)+'">'+esc(l)+(k===sortKey?(desc?" ↓":" ↑"):"")+'</button></th>').join("")+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+activeColumns.map(([k,l,m=1])=>'<td>'+(typeof r[k]==="number"?fmt(r[k]*m,k==="prRaw"?6:3):esc(r[k]??"—"))+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
 document.querySelectorAll("[data-sort]").forEach(b=>b.onclick=()=>{if(sortKey===b.dataset.sort)desc=!desc;else{sortKey=b.dataset.sort;desc=true}drawTable()});
 $("download").onclick=()=>{const quote=v=>'"'+String(v??"").replaceAll('"','""')+'"';let csv=activeColumns.map(c=>quote(c[1])).join(",")+"\n"+rows.map(r=>activeColumns.map(([k,l,m=1])=>quote(typeof r[k]==="number"?r[k]*m:r[k])).join(",")).join("\n");let u=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=u;a.download="banking-"+tab+"-"+state.q.replace(" ","-")+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
}
function overview(){
 let {g,m}=cached(state.q,state.scope);
 let titles=["Total claims · USD tn","Countries","Density","Mean path · SCC","Diameter · SCC","Clustering","Diversification","Top "+state.concentrationN+" concentration"];
 let stats=networkStats(g,m,state.concentrationN);
 let qs=periods.map(p=>p.quarter),samples=periods.map(p=>p.available?cached(p.quarter,state.scope).m.map(r=>r[state.metric]):[]);
 let mean=samples.map(v=>v.length?sum(v)/v.length:null),sd=samples.map((v,i)=>v.length?Math.sqrt(sum(v.map(x=>(x-mean[i])**2))/v.length):null);
 let band={low:samples.map(v=>v.length?Math.min(...v):null),high:samples.map(v=>v.length?Math.max(...v):null),sdLow:mean.map((v,i)=>v===null?null:v-sd[i]),sdHigh:mean.map((v,i)=>v===null?null:v+sd[i])};
 let series=[{name:"Network average",values:mean,dash:state.view!=="Network average"}];
 if(state.view!=="Network average")series.push({name:state.view,values:periods.map(p=>p.available?cached(p.quarter,state.scope).m.find(r=>r.name===state.view)?.[state.metric]??null:null)});
 return '<h2>Network overview</h2><p class="muted">'+esc(state.q)+" · "+esc(state.scope)+" · "+g.edges.length.toLocaleString()+' positive observed edges</p>'+cards(stats.map((v,i)=>[titles[i],i===2||i===7?(v===null?"—":fmt(v*100,2)+"%"):fmt(v)]))+ '<div class="grid">'+panel("Cross-border exposure network",network(g,m)+legend(["Low-Key Leader","Balanced","Intermediate","Highly-Exposed Leader"].map(c=>[c,clsColor(c)])),"Drag nodes to rearrange the loose network. Click a country to reveal all its incoming and outgoing scoped exposures; click empty space or press Escape to clear.")+panel("Risk matrix · CON vs PageRank",scatter(m),"Hover nodes for values.","Compares normalized CON (vertical axis) with normalized PageRank (horizontal axis). The difference determines the LKL classification.")+'</div>'+ '<div class="grid">'+panel("Metric rankings · "+labels[state.metric],'<div class="ranking-scroll">'+bars(m,state.metric,state.rankingN)+'</div>',"Top "+Math.min(state.rankingN,m.length)+" shown; full ranking in the sortable table.",chartHelp[state.metric])+panel("Historical trend · "+labels[state.metric],seriesChart(qs,series,{key:state.metric,current:state.q,band:state.view==="Network average"?band:null}),"Network mean, dispersion and range; unavailable quarters are gaps.",chartHelp[state.metric])+'</div>'+panel("Country metrics",table(m,metricCols,state.metric));
}
function loadHistory(){
 let start=periods.findIndex(p=>p.quarter===state.start),end=periods.findIndex(p=>p.quarter===state.end);
 if(start>end)throw Error("Start quarter must be before or equal to end quarter.");
 let qs=periods.slice(start,end+1).map(p=>p.quarter),names=[state.main,...state.compare],rows=qs.map(q=>pFor(q).available?cached(q,state.scope).m.filter(x=>names.includes(x.name)):[]);
 loaded={qs,names,rows,scope:state.scope,main:state.main,slider:Math.max(0,qs.findLastIndex((q,i)=>rows[i].some(r=>r.name===state.main)))};
 render();
}
function history(){
 if(!loaded)return '<h2>Country evolution</h2>'+panel("Historical country comparison","<p>Choose a main country, up to 10 comparison countries and a date range, then select Load time series.</p>");
 const {qs,rows,main,scope,slider}=loaded,q=qs[slider],available=rows[slider].some(x=>x.name===main);
 return '<h2>Country evolution</h2><p class="muted">'+esc(main)+" · "+esc(scope)+'</p><section class="panel"><h3 id="viewing-quarter">Viewing: '+esc(q)+'</h3><p id="quarter-availability" class="muted"'+(available?' hidden':'')+'>Main country is unavailable in this quarter/scope.</p><label for="quarter-slider">Quarter position</label><input id="quarter-slider" type="range" min="0" max="'+(qs.length-1)+'" step="1" value="'+slider+'" aria-valuetext="'+esc(q)+'"></section><div id="history-results">'+historyResults()+'</div>';
}
function historyResults(){
 let {qs,rows,names,main,scope,slider}=loaded,q=qs[slider],r=rows[slider].find(x=>x.name===main),b=null;
 if(r){let c=cached(q,scope);if(!c.b)c.b=betweenness(c.g,c.m);b=c.b[c.m.indexOf(r)]}
 let tiles=[["CON score",fmt(r?.con)],["PageRank",fmt(r?.pr)],["LKL strength",fmt(r?.lkl),r?.classification],["GDP · USD bn",fmt(r?.gdp,2)],["In-degree",fmt(r?.inDegree)],["Out-degree",fmt(r?.outDegree)],["Weighted in-degree · held (USD tn)",fmt(r?r.held/1e6:null)],["Weighted out-degree · owed (USD tn)",fmt(r?r.owed/1e6:null)],["Betweenness",fmt(b)]];
 let charts=["con","pr","lkl","gdp"].map(key=>panel(labels[key],seriesChart(qs,names.map(name=>({name,values:rows.map(rr=>rr.find(x=>x.name===name)?.[key]??null)})),{key,current:q}),"Historical comparison across selected countries.",chartHelp[key]));
 return cards(tiles)+'<div class="grid">'+charts.join("")+'</div>'+panel("Risk matrix position · CON vs PageRank",scatter(rows[slider]),"Selected quarter; hover countries for values.","Compares normalized CON and PageRank for the selected countries. The difference determines the LKL classification.")+panel("Selected quarter metrics",table(rows[slider],metricCols,"lkl"));
}
function waveChart(waves){let max=Math.max(1,...waves.map(w=>w.count)),w=640,step=545/Math.max(1,waves.length),b=line(50,245,600,245);waves.forEach((r,i)=>{let height=200*r.count/max,x=55+i*step;b+='<rect x="'+x+'" y="'+(245-height)+'" width="'+(step*.65)+'" height="'+height+'" rx="3" fill="rgb(190,'+Math.round(175-120*r.mean)+','+Math.round(175-120*r.mean)+')"><title>'+esc(r.count+" new countries; mean distress "+fmt(r.mean*100)+"%")+'</title></rect>'+text(x+step*.325,239-height,r.count,'text-anchor="middle"')+text(x+step*.325,263,r.step===0?"Source":"Wave "+r.step,'text-anchor="middle"')});return svg(b,w,285,"Newly affected countries by wave")}
function cascade(){
 if(!scenario)return '<h2>Contagion stress test</h2>'+panel("DebtRank scenario","<p>Choose a shock country, severity and maximum propagation steps, then select Run simulation.</p><p class='muted'>Scenarios are modelled on observed historical claims; outcomes are simulated, not observed defaults.</p>");
 let {result:r,g,q,shock,severity}=scenario;
 return '<h2>Contagion stress test</h2><p class="muted">'+esc(q)+" · "+esc(shock)+" · "+severity+'% initial distress · all countries</p>'+cards([["DebtRank score",fmt(r.score*100,3)+"%","Excludes initial shock"],["Countries affected",r.affected,"Includes source"],["Claims at risk · USD tn",fmt(r.risk/1e6)],["Propagation depth",r.T,r.converged?"Converged":"Step limit reached"]])+'<div class="grid">'+panel("Propagation waves · Newly distressed countries",waveChart(r.waves),"Bar height = newly distressed countries; darker colour = higher mean distress.","Counts countries first affected at each simulation wave. The colour represents average simulated distress among those newly affected.")+panel("Contagion network · Simulated distress",network(g,[],scenario),"Drag affected countries to rearrange the loose network. Click a country to reveal its propagation links; click empty space or press Escape to clear.","Nodes represent affected countries; node size and colour reflect simulated distress. Arrows show recorded propagation from a distressed borrower to its creditor, not realized losses.")+'</div>'+panel("Country impact details · Distress and claims at risk",table(r.rows,impactCols,"risk"),"First affected wave is the earliest wave in which a country experiences simulated distress. Wave 0 = initial shock; wave 1 = direct contagion; waves 2+ = subsequent transmission. Impact is a share of system value.","Distress is the simulated country-level severity (0–100%). Claims at risk are claims held multiplied by distress; system impact divides that amount by total network claims. First affected wave records the onset of distress, not the wave of maximum distress or the total number of waves affecting the country.");
}
function classificationGuide(){
 const profiles=[
 ["Low-Key Leader","LKL > +0.1","Potential risk transmitter","Influence exceeds exposure centrality. Other countries may be more susceptible to its distress than it is to theirs.","out"],
 ["Balanced","−0.1 ≤ LKL ≤ +0.1","Proportionate risk profile","Potential influence and exposure centrality are approximately equal.","both"],
 ["Intermediate","−0.4 ≤ LKL < −0.1","Relatively exposed","Exposure exceeds influence, but not sufficiently to meet the Highly-Exposed threshold.","in"],
 ["Highly-Exposed Leader","LKL < −0.4","Potential risk receiver","Exposure centrality substantially exceeds influence. The country may be particularly vulnerable to external financial distress.","in"]];
 function networkIcon(color,mode,i){
 const id="profile-arrow-"+i;let paths="";
 for(const [x,y] of [[60,12],[108,60],[60,108],[12,60]]){const dx=x-60,dy=y-60,ux=dx/48,uy=dy/48,inner=[60+ux*23,60+uy*23],outer=[x-ux*9,y-uy*9];const arrow=(a,b)=>'<path d="M'+a.join(" ")+' L'+b.join(" ")+'" stroke="'+color+'" stroke-width="2.5" marker-end="url(#'+id+')"/>';paths+=mode==="both"?arrow(inner,outer)+arrow(outer,inner):mode==="out"?arrow(inner,outer):arrow(outer,inner);paths+='<circle cx="'+x+'" cy="'+y+'" r="9" fill="'+color+'" fill-opacity=".23" stroke="'+color+'"/>'}
 return '<svg viewBox="0 0 120 120" aria-hidden="true"><defs><marker id="'+id+'" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0 L5 2.5 L0 5Z" fill="'+color+'"/></marker></defs>'+paths+'<circle cx="60" cy="60" r="22" fill="'+color+'"/><text x="60" y="65" fill="white" text-anchor="middle" font-weight="700">'+String.fromCharCode(65+i)+'</text></svg>'
 }
 return '<section class="classification-guide"><h3>Economic meaning of each classification</h3><div class="classification-profiles">'+profiles.map(([name,range,title,detail,mode],i)=>'<div class="classification-profile">'+networkIcon(clsColor(name),mode,i)+'<div><h4 style="color:'+clsColor(name)+'">'+esc(name+" ("+range+")")+'</h4><strong>'+esc(title)+'</strong><p>'+esc(detail)+'</p></div></div>').join("")+'</div><p class="muted">Illustrative risk profiles adapted from the supplied reference diagrams. The influence/exposure interpretation is a structural heuristic, not a measured contagion direction, causal claim or prediction of default.</p></section>'
}
function centralityGuide(){
 // Deliberately hypothetical five-node network; the production engine computes every example value.
 const nodes=["A","B","C","X","Y"].map(name=>({name}));
 const base={nodes,edges:[[0,3,80],[0,4,20],[1,3,20],[1,4,80],[2,3,100]]};
 const m=metrics(base);
 const val=x=>x.toFixed(3),raw=x=>x.toFixed(4);
 const diagram='<svg class="centrality-diagram" viewBox="0 0 640 340" role="img" aria-label="Illustrative borrower to creditor network. A owes X 80 and Y 20; B owes X 20 and Y 80; C owes X 100."><defs><marker id="centrality-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L8 4 L0 8Z" fill="#087f87"/></marker></defs><text x="105" y="28" text-anchor="middle" class="centrality-caption">Borrowers</text><text x="535" y="28" text-anchor="middle" class="centrality-caption">Creditors</text>'+[
 [105,76,535,115,80,284,80],[105,76,535,246,20,255,128],[105,176,535,115,20,365,145],[105,176,535,246,80,380,221],[105,276,535,115,100,250,220]
 ].map(([x,y,u,v,w,lx,ly])=>{const dx=u-x,dy=v-y,d=Math.hypot(dx,dy),x1=x+dx*28/d,y1=y+dy*28/d,x2=u-dx*35/d,y2=v-dy*35/d;return '<path d="M'+x1+' '+y1+' L'+x2+' '+y2+'" fill="none" stroke="#087f87" stroke-width="'+(1.5+w/35)+'" stroke-opacity=".82" marker-end="url(#centrality-arrow)"/><text x="'+lx+'" y="'+ly+'" class="centrality-weight">'+w+'</text>'}).join("")+[[105,76,"A"],[105,176,"B"],[105,276,"C"],[535,115,"X"],[535,246,"Y"]].map(([x,y,n],i)=>'<circle cx="'+x+'" cy="'+y+'" r="27" fill="'+(i<3?"#e0eff7":"#dcefe5")+'" stroke="'+(i<3?"#397ba2":"#29855d")+'" stroke-width="2"/><text x="'+x+'" y="'+(y+6)+'" class="centrality-node" text-anchor="middle">'+n+'</text>').join("")+'<text x="320" y="327" text-anchor="middle" class="centrality-caption">Arrows: borrower → creditor · amounts: illustrative USD millions</text></svg>';
 const conRows=[["A","X shared with B and C; Y shared with B","2 + 1 = 3"],["B","X shared with A and C; Y shared with A","2 + 1 = 3"],["C","X shared with A and B","2"],["X, Y","No outgoing creditor links","0"]];
 const conTable='<div class="scroll centrality-table"><table><thead><tr><th>Country</th><th>Shared-creditor relationships</th><th>Raw CON</th></tr></thead><tbody>'+conRows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 const results='<div class="scroll centrality-table"><table><thead><tr><th>Country</th><th>Raw CON</th><th>Normalized CON</th><th>Raw PageRank</th><th>Normalized PageRank</th><th>LKL</th><th>Classification</th></tr></thead><tbody>'+m.map(r=>'<tr data-example-country="'+r.name+'"><td>'+r.name+'</td><td>'+r.conRaw+'</td><td>'+val(r.con)+'</td><td>'+raw(r.prRaw)+'</td><td>'+val(r.pr)+'</td><td>'+val(r.lkl)+'</td><td style="color:'+clsColor(r.classification)+';font-weight:600">'+esc(r.classification)+'</td></tr>').join("")+'</tbody></table></div>';
 return '<section class="centrality-guide" id="centrality-examples"><h3>Worked example: CON and PageRank</h3><p>Both metrics describe a country’s position in the network, but they answer different questions. CON measures overlap in borrowing relationships; PageRank measures weighted creditor centrality. Use the same five-country example to see the difference.</p><figure class="classification-figure">'+diagram+'<figcaption>Hypothetical teaching example, not historical BIS observations. A, B and C each owe 100; X holds 200 and Y holds 100.</figcaption></figure><div class="centrality-example"><h4>CON — Common Out-Neighbor score</h4><p><strong>Question:</strong> How many shared-creditor relationships does a borrower have with other borrowers?</p><p>For every creditor a country owes money to, count the other countries that also owe that creditor. Add those counts across all its creditors. The same other borrower can contribute more than once if two creditors are shared.</p><div class="centrality-formula">CON(i) = Σ over creditors j of i [in-degree(j) − 1]</div>'+conTable+'<p><strong>Why A scores 3 rather than 2:</strong> B shares both X and Y with A, so B contributes twice; C shares X and contributes once. CON counts shared relationships, not distinct countries and not money amounts. The links must have positive exposure.</p><p><strong>Normalization:</strong> in this network, min CON = 0 and max CON = 3. C therefore has normalized CON = (2 − 0) / (3 − 0) = 0.667; A and B each score 1.000.</p><p><strong>Economic meaning:</strong> borrowers A and B overlap most in their funding relationships. They may be exposed to common-creditor shocks or funding constraints. This is a structural indicator, not a direct measure of default probability or of actual risk transmitted.</p></div><div class="centrality-example"><h4>PageRank — Weighted creditor centrality</h4><p><strong>Question:</strong> Which countries receive the most network importance from the countries that owe them money?</p><p>Each borrower passes its current PageRank along its outgoing edges in proportion to the amounts owed. A owes 80 to X and 20 to Y: 80% of its outgoing importance is directed to X and 20% to Y. B splits 20% / 80%; C sends 100% to X. Unlike CON, PageRank is sensitive to the weights of positive edges as well as network topology.</p><div class="centrality-formula">PR next(i) = (1 − 0.85) / N + 0.85 × dangling mass / N + 0.85 × Σ [PR(j) × L(j,i) / owed(j)]</div><p>Start with equal raw scores, 1/5 = 0.2. X and Y have no outgoing claims in this example, so their combined rank (0.4) is redistributed uniformly. The uniform contribution to every country is 0.15/5 + 0.85 × 0.4/5 = 0.098.</p><div class="centrality-steps"><div><strong>First update: X</strong><p>0.098 + 0.85 × (0.2 × 0.8 + 0.2 × 0.2 + 0.2 × 1.0) = <b>0.438</b></p></div><div><strong>First update: Y</strong><p>0.098 + 0.85 × (0.2 × 0.2 + 0.2 × 0.8) = <b>0.268</b></p></div></div><p>Repeat the update until the sum of absolute changes is below 0.000001 (or 100 iterations). X finishes at '+raw(m[3].prRaw)+' and Y at '+raw(m[4].prRaw)+'. Raw PageRank sums to 1; displayed PageRank is min–max normalized, so X scores 1.000 and Y scores 0.500.</p><p><strong>Economic meaning:</strong> X ranks higher because it receives a larger share of borrower importance. In a richer network, importance is recursive: being owed money by a highly central borrower can matter more than being owed by a peripheral one. PageRank is not simply total claims held, a measure of bank capital, or an estimated loss probability.</p></div><div class="centrality-example"><h4>Putting the metrics together — bridge to LKL</h4>'+results+'<p>LKL is normalized CON minus normalized PageRank. For C, 0.667 − 0.000 = +0.667; for Y, 0.000 − 0.500 = −0.500. The classification column applies the model’s thresholds to the unrounded LKL values. The profiles below explain their economic meaning. Zero on either normalized metric means the minimum within the selected network, not necessarily a raw score of zero. If all values are identical, the dashboard maps that metric to zero.</p></div></section>';
}

function guide(){
 let p=data.provenance,quality=p.matrix_sources.reduce((a,x)=>{for(let k of ["missing","negative_excluded","nonzero_diagonal_excluded","explicit_zero","aggregate_cells_removed"])a[k]=(a[k]||0)+x[k];return a},{});
 return '<article class="panel guide"><h2>Methodology & data</h2><p>Explore directed cross-border banking exposures and historical network structure. This research interface does not predict defaults.</p><h3>Source coverage</h3>'+cards([["Available quarters",p.quarters+" / "+p.requested_quarters],["Unique countries/territories",p.unique_countries],["Positive edge observations",fmt(p.positive_edge_observations,0)],["Missing GDP country-quarters",fmt(p.missing_gdp_country_quarters,0)]])+'<p>'+esc(p.coverage)+' · Missing quarters: '+esc(p.missing_quarters.join(", "))+'</p><p><a href="data/provenance.json" download>Download full provenance JSON</a> · <a href="https://github.com/AdamSzava/BISNetworkData">Research data</a> · <a href="https://data.bis.org/topics/CBS/data">BIS statistics</a> · <a href="https://data.worldbank.org/indicator/NY.GDP.MKTP.CD">World Bank GDP</a></p><h3>Data quality</h3><p>'+esc(p.policies)+'</p><p>'+esc(Object.entries(quality).map(([k,v])=>k.replaceAll("_"," ")+": "+fmt(v,0)).join(" · "))+'</p><p>'+esc(p.source_license)+'</p><h3>Network measures</h3><p>L[a,b] = claims owed by country a to b, USD millions. CON counts shared creditors; PageRank uses column-stochastic L transpose, damping .85, uniform restart and dangling redistribution. Both are min–max normalized; constant series map to zero.</p>'+centralityGuide()+classificationGuide()+'<p>Top N scopes use total held + owed claims, with N independently selectable. Concentration reports the share held by the five largest lenders; charts show up to 30 ranked countries. The contagion simulation always uses all countries. Graph movement is visual only; select a node to highlight incoming (blue) and outgoing (orange) arrows. Regional groupings are reconstructed from World Bank metadata; unmatched countries remain in All Countries. Betweenness uses directed inverse-exposure path lengths on up to 80 highest-degree nodes; other nodes store zero. GDP is annual nominal USD divided by four and converted to billions.</p><h3>DebtRank simulation</h3><p>Creditor value v is total claims held. Impact from debtor j to creditor i is L[j,i]/v[i]. The active set propagates distress once, synchronously, capped at 100%. Initial condition counts as step 1. DebtRank excludes initial shock; claims at risk include it. The equity-free model is a scenario proxy, not a guaranteed loss bound.</p><h3>Limitations</h3><p>Consolidated book-value observations do not identify individual bank positions, collateral, maturity or capital adequacy. Reporting changes and source zeros can obscure unobserved exposures. The original 195-name mapping is unavailable. 2015 Q3 and Q4 are absent from the research archive. Rankings depend on scope. No machine learning model is specified.</p><h3>Research citation</h3><p>Bonato, Palan &amp; Szava (2025), <a href="https://doi.org/10.1371/journal.pone.0335506">Leaders in the Global Banking Network</a>.</p></article>';
}
let historyFrame=0;
function cancelHistoryFrame(){if(historyFrame){cancelAnimationFrame(historyFrame);historyFrame=0}}
function refreshHistoryResults(){
 cancelHistoryFrame();
 if(tab!=="history"||!loaded||!$("history-results"))return;
 try{helpId=0;$("history-results").innerHTML=historyResults();bindMetricHelp();if($("table"))drawTable()}
 catch(e){notice(e.message,"error")}
}
function bindHistorySlider(){
 const slider=$("quarter-slider");if(!slider)return;
 const updateQuarter=()=>{
  loaded.slider=Number(slider.value);
  const q=loaded.qs[loaded.slider];
  $("viewing-quarter").textContent="Viewing: "+q;
  slider.setAttribute("aria-valuetext",q);
  $("quarter-availability").hidden=loaded.rows[loaded.slider].some(x=>x.name===loaded.main);
 };
 slider.oninput=()=>{updateQuarter();if(!historyFrame)historyFrame=requestAnimationFrame(()=>{historyFrame=0;refreshHistoryResults()})};
 slider.onchange=()=>{updateQuarter();refreshHistoryResults()};
}
function technologyStack(){
 const components=[["Data acquisition","Python 3.11+ (CI: 3.12), urllib.request, CSV, JSON","Downloads the pinned BIS research matrices and World Bank GDP/country metadata through HTTPS; handles retries and parses source files.","scripts/acquire.py"],["Data engineering & validation","Python standard library, hashlib (SHA-256)","Harmonizes country labels, removes aggregates, validates directed exposures, records missing values and hashes source files.","scripts/acquire.py"],["Data sources","BIS research archive; World Bank Indicators API","Historical bilateral foreign claims and nominal annual GDP, plus country metadata.","docs/provenance.md"],["Data storage","JSON, Git","Stores the validated quarterly network and acquisition provenance as versioned static files; no database server required.","data/network.json"],["Frontend structure","HTML5, CSS3","Responsive page layout, navigation, analysis controls, accessible tables and metric cards.","index.html"],["Frontend application","Vanilla JavaScript (ES modules), DOM API, Fetch API","Loads JSON, applies scope and quarter filters, handles interactions, caches per-quarter metrics and updates the dashboard.","app.js"],["Network overview & country evolution","JavaScript — custom graph algorithms","Computes CON, weighted PageRank, LKL, degree, weighted betweenness, SCC paths, clustering, HHI and concentration.","engine.js"],["Contagion stress testing","JavaScript — custom DebtRank algorithm","Simulates synchronous distress propagation with configurable shock severity and step limits.","engine.js"],["Interactive network visualization","SVG, JavaScript, Pointer Events, requestAnimationFrame","Custom force-directed graphs with draggable nodes, repulsion, spring forces and directional highlighting.","force-network.js"],["Charts & reporting","SVG, JavaScript, HTML tables","Renders rankings, risk matrices, historical trends, GDP comparisons and contagion waves.","app.js"],["CSV export","JavaScript Blob and object URLs","Generates downloadable country metrics and scenario output directly in the browser.","app.js"],["Methodology & technology documentation","HTML, CSS, SVG, JavaScript; Markdown in repository","Presents worked examples, classifications, technical explanations and implementation notes.","docs/methodology.md"],["Unit & integration testing","Python unittest; Node.js 22 in CI, node:test, assert","Tests data processing and mathematical behavior, including edge orientation, normalization and contagion.","tests/engine.test.js"],["End-to-end browser testing","Playwright 1.56.1, Chromium","Tests interactive controls, graph dragging, tab navigation, mobile layout and the public dashboard.","tests/browser.mjs"],["CI & release verification","GitHub Actions, Ubuntu 24.04, YAML, curl","Automates tests, validates data and compares public assets with the committed release.",".github/workflows/verify-public.yml"],["Version control & hosting","Git, GitHub, GitHub Pages (HTTPS)","Maintains source on main and serves its root directory as a public static web application.","README.md"]];
 const repo="https://github.com/polylam1994/Banking_Network_Dashboard/blob/main/";
 return '<article class="panel guide technology-guide"><h2>Technology Stack</h2><h3>Component-by-component technology stack</h3><div class="scroll stack-table"><table aria-label="Technology stack by dashboard component"><thead><tr><th scope="col">Component / layer</th><th scope="col">Technology stack</th><th scope="col">Role in this dashboard</th><th scope="col">Implementation</th></tr></thead><tbody>'+components.map(([part,stack,role,path])=>'<tr><th scope="row">'+esc(part)+'</th><td class="stack-tech">'+esc(stack)+'</td><td>'+esc(role)+'</td><td><a href="'+repo+path+'" target="_blank" rel="noopener noreferrer">'+esc(path)+'</a></td></tr>').join("")+'</tbody></table></div><p><a href="https://github.com/polylam1994/Banking_Network_Dashboard" target="_blank" rel="noopener noreferrer">View the GitHub repository</a></p></article>';
}

function render(){
 cancelHistoryFrame();
 if(disposeNetwork){disposeNetwork();disposeNetwork=null}pendingNetwork=null;helpId=0;
 notice();try{$("content").innerHTML=({overview,history,cascade,guide,stack:technologyStack}[tab])();if(pendingNetwork)disposeNetwork=mountForceNetwork($("force-network"),pendingNetwork);bindMetricHelp();if($("table"))drawTable();bindHistorySlider()}catch(e){notice(e.message,"error");$("content").innerHTML="<p>Analysis could not be computed.</p>"}
}
async function init(){
 try{
  let response=await fetch("data/network.json");if(!response.ok)throw Error("Validated historical dataset not found (HTTP "+response.status+").");
  data=await response.json();periods=data.periods;
  if(data.schema!==1||!Array.isArray(periods)||periods.length!==60||periods.filter(p=>p.available).length!==58||!data.provenance?.matrix_sources?.length)throw Error("Dataset schema or coverage validation failed.");
  for(let p of periods)if(p.available){if(!p.nodes?.length||!p.edges?.length||p.edges.some(e=>!Number.isInteger(e[0])||!Number.isInteger(e[1])||e[0]<0||e[1]<0||e[0]>=p.nodes.length||e[1]>=p.nodes.length||!(e[2]>0)||!Number.isFinite(e[2])))throw Error("Invalid observations: "+p.quarter)}
  maxN=Math.max(...periods.filter(p=>p.available).map(p=>p.nodes.length));state=defaults();
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll("[data-tab]").forEach(x=>x.setAttribute("aria-selected",String(x===b)));renderControls();render()});
  renderControls();render();
 }catch(e){notice(e.message+" Run the acquisition workflow; no synthetic fallback is used.","error");$("content").innerHTML='<p>Dashboard requires a validated real dataset. <a href="https://github.com/polylam1994/Banking_Network_Dashboard/actions">View build status</a>.</p>'}
}
init();