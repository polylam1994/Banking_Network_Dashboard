// Pure, deterministic network analytics. L is debtor -> creditor.
export const scopes=["All Countries","Top N","G20","Europe","Oceania and Developed Economies","Africa","Middle East","Asia-Pacific","Eastern Europe and Central Asia","Latin America and Caribbean"];
export const sum=a=>a.reduce((s,v)=>s+v,0);
export const classify=x=>x>0.1?"Low-Key Leader":x< -0.4?"Highly-Exposed Leader":x>=-0.1?"Balanced":"Intermediate";
export function normalize(a){let lo=Math.min(...a),hi=Math.max(...a);return a.map(x=>hi===lo?0:(x-lo)/(hi-lo));}
export function graph(period,scope="Top 30"){
  if(!period?.available)throw Error("Quarter has no source observations");
  let n=period.nodes.length, strength=Array(n).fill(0);
  for(const [a,b,w] of period.edges){strength[a]+=w;strength[b]+=w}
  let selected=period.nodes.map((_,i)=>i);
  if(scope.startsWith("Top ")){const k=Number(scope.slice(4));if(!Number.isInteger(k)||k<1)throw Error("Top N must be a positive integer");selected.sort((a,b)=>strength[b]-strength[a]||period.nodes[a].name.localeCompare(period.nodes[b].name)).splice(k);}
  else if(scope==="G20")selected=selected.filter(i=>period.nodes[i].g20);
  else if(scope!=="All Countries")selected=selected.filter(i=>period.nodes[i].region===scope);
  const map=new Map(selected.map((x,i)=>[x,i]));
  return {nodes:selected.map(i=>period.nodes[i]),edges:period.edges.filter(([a,b])=>map.has(a)&&map.has(b)).map(([a,b,w])=>[map.get(a),map.get(b),w])};
}
export function adjacency(g){
 const n=g.nodes.length,out=Array.from({length:n},()=>[]),inc=Array.from({length:n},()=>[]);
 for(const [a,b,w] of g.edges){out[a].push([b,w]);inc[b].push([a,w]);}return {out,inc};
}
export function metrics(g){
 const n=g.nodes.length;if(!n)return [];
 const {out,inc}=adjacency(g),owed=out.map(a=>sum(a.map(e=>e[1]))),held=inc.map(a=>sum(a.map(e=>e[1])));
 // sum over common creditors w of (number of debtors of w minus self).
 const con=out.map(a=>sum(a.map(([w])=>inc[w].length-1)));
 // M = column-stochastic L^T, i.e. transition from borrower to creditor.
 let pr=Array(n).fill(1/n);
 for(let t=0;t<100;t++){
   const dangling=sum(pr.filter((_,i)=>owed[i]===0)),next=Array(n).fill((.15+.85*dangling)/n);
   for(const [a,b,w] of g.edges)next[b]+=.85*pr[a]*w/owed[a];
   const err=sum(next.map((v,i)=>Math.abs(v-pr[i])));pr=next;if(err<1e-6)break;
 }
 let cn=normalize(con),pn=normalize(pr);
 return g.nodes.map((node,i)=>({...node,con:cn[i],conRaw:con[i],pr:pn[i],prRaw:pr[i],lkl:cn[i]-pn[i],held:held[i],owed:owed[i],inDegree:inc[i].length,outDegree:out[i].length,classification:classify(cn[i]-pn[i])}));
}
function distances(out,s){let d=Array(out.length).fill(-1),q=[s];d[s]=0;for(let k=0;k<q.length;k++){let u=q[k];for(let [v] of out[u])if(d[v]<0){d[v]=d[u]+1;q.push(v)}}return d}
export function networkStats(g,m,concentrationN=5){
 if(!Number.isInteger(concentrationN)||concentrationN<1)throw Error("Concentration N must be a positive integer");
 const n=g.nodes.length,{out,inc}=adjacency(g),total=sum(m.map(x=>x.held));
 let remaining=new Set(g.nodes.map((_,i)=>i)),largest=[];
 while(remaining.size){let s=remaining.values().next().value,a=distances(out,s),b=distances(inc,s),group=[...remaining].filter(i=>a[i]>=0&&b[i]>=0);group.forEach(i=>remaining.delete(i));if(group.length>largest.length)largest=group}
 let paths=0,dist=0,diam=0;
 for(let s of largest){let d=distances(out,s);for(let v of largest)if(v!==s){dist+=d[v];paths++;diam=Math.max(diam,d[v])}}
 const neighbors=out.map((a,i)=>new Set([...a,...inc[i]].map(x=>x[0])));
 let cc=neighbors.map(a=>{let list=[...a],links=0;for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)if(neighbors[list[i]].has(list[j]))links++;return list.length>1?2*links/(list.length*(list.length-1)):0});
 return [total/1e6,n,n>1?g.edges.length/(n*(n-1)):null,paths?dist/paths:null,largest.length?diam:null,n?sum(cc)/n:null,total?1-sum(m.map(x=>(x.held/total)**2)):null,total?sum(m.map(x=>x.held).sort((a,b)=>b-a).slice(0,concentrationN))/total:null];
}
// Directed weighted Brandes, restricted to induced top-80 by total degree.
export function betweenness(g,m){
 let ids=m.map((_,i)=>i).sort((a,b)=>(m[b].inDegree+m[b].outDegree)-(m[a].inDegree+m[a].outDegree)||m[a].name.localeCompare(m[b].name)).slice(0,80);
 const map=new Map(ids.map((x,i)=>[x,i])),n=ids.length,out=Array.from({length:n},()=>[]),score=Array(n).fill(0);
 for(let [a,b,w] of g.edges)if(map.has(a)&&map.has(b))out[map.get(a)].push([map.get(b),1/(w+1e-12)]);
 for(let s=0;s<n;s++){
   let d=Array(n).fill(Infinity),sigma=Array(n).fill(0),done=Array(n).fill(false),pred=Array.from({length:n},()=>[]),stack=[];d[s]=0;sigma[s]=1;
   for(let k=0;k<n;k++){let u=-1;for(let i=0;i<n;i++)if(!done[i]&&(u<0||d[i]<d[u]))u=i;if(u<0||!Number.isFinite(d[u]))break;done[u]=true;stack.push(u);
     for(let [v,w] of out[u]){let nd=d[u]+w,tol=1e-12*Math.max(Math.abs(nd),Math.abs(d[v]===Infinity?0:d[v]),1e-12);if(nd<d[v]-tol){d[v]=nd;sigma[v]=sigma[u];pred[v]=[u]}else if(Math.abs(nd-d[v])<=tol){sigma[v]+=sigma[u];pred[v].push(u)}}}
   let delta=Array(n).fill(0);while(stack.length){let w=stack.pop();for(let v of pred[w])delta[v]+=sigma[v]/sigma[w]*(1+delta[w]);if(w!==s)score[w]+=delta[w]}
 }
 return m.map((_,i)=>map.has(i)?score[map.get(i)]:0);
}
export function debtRank(g,seed,severity,maxSteps){
 const n=g.nodes.length;if(seed<0||seed>=n||!(severity>=.1&&severity<=1)||!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>10)throw Error("Invalid scenario");
 const {inc,out}=adjacency(g),v=inc.map(a=>sum(a.map(e=>e[1]))),V=sum(v);if(!V)throw Error("No economic value in network");
 let h=Array(n).fill(0),state=Array(n).fill("U"),first=Array(n).fill(null),waves=[],links=[];h[seed]=severity;state[seed]="D";first[seed]=0;waves.push({step:0,count:1,mean:severity});let T=1;
 while(T<maxSteps&&state.includes("D")){
   let next=h.slice();for(let j=0;j<n;j++)if(state[j]==="D")for(let [i,w] of out[j]){let amount=w/(v[i]||1)*h[j];if(amount>0){next[i]=Math.min(1,next[i]+amount);links.push([j,i,w])}}
   let newly=[];for(let i=0;i<n;i++){if(state[i]==="D")state[i]="I";else if(state[i]==="U"&&next[i]>0){state[i]="D";first[i]=T;newly.push(next[i])}}
   waves.push({step:T,count:newly.length,mean:newly.length?sum(newly)/newly.length:0});h=next;T++;
 }
 const risk=sum(v.map((x,i)=>x*h[i]));
 return {score:(risk-v[seed]*severity)/V,risk,affected:h.filter(x=>x>0).length,T,waves,links,converged:!state.includes("D"),rows:g.nodes.map((x,i)=>({name:x.name,distress:h[i],risk:v[i]*h[i],impact:v[i]*h[i]/V,step:first[i]})).filter(x=>x.distress>0).sort((a,b)=>b.risk-a.risk||b.distress-a.distress)};
}
