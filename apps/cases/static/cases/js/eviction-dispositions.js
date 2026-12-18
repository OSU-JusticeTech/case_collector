(() => {
'use strict';
const root=document.getElementById('case-dispositions');if(!root)return;
const chart=root.querySelector('#disp-chart'),detail=root.querySelector('#disp-detail');
const fmt=n=>Number(n).toLocaleString('en-US');
const families=['Dismissals','Judgments and agreements','Court and administrative codes','Other terminations','Undisposed','Transfers, stays and bankruptcy'];
const colors=['#228a77','#bd6d29','#4779b9','#8867ad','#7a8795','#bc5273'];
const familyFor=g=>({'DISMISSED':'Dismissals','NOTICE OF DISMISSAL FILED':'Dismissals','OTHER DISMISSAL':'Dismissals','CASE DISMISSED':'Dismissals','VOLUNTARY DISMISSAL':'Dismissals','AGREED JUDGMENT':'Judgments and agreements','JUDGMENT BY AGREEMENT':'Judgments and agreements','JUDGMENT FOR DEFENDANT':'Judgments and agreements','JUDGMENT FOR PLAINTIFF':'Judgments and agreements','DEFAULT JUDGEMENTS':'Judgments and agreements','SETTLEMENT':'Judgments and agreements','COURT ACTION':'Court and administrative codes','COURT TRIAL':'Court and administrative codes','CASE HEARD':'Court and administrative codes','CLERICAL ACTION':'Court and administrative codes','OTHER TERMINATION':'Other terminations','TERMINATION':'Other terminations','UNDISPOSED':'Undisposed','TRANSFER':'Transfers, stays and bankruptcy','STAYED':'Transfers, stays and bankruptcy','CONTINUED':'Transfers, stays and bankruptcy','BANKRUPTCY':'Transfers, stays and bankruptcy'})[g];
const color=f=>colors[Math.max(0,families.indexOf(f))];
const descriptions={'Dismissals':'Dismissal-related codes do not establish whether the tenant remained housed.','Judgments and agreements':'Judgments and agreements do not necessarily establish a physical eviction.','Court and administrative codes':'Procedural and administrative labels may not identify which party prevailed.','Other terminations':'Administrative termination codes may not reveal the underlying substantive outcome.','Undisposed':'Recorded as undisposed at the time of the snapshot.','Transfers, stays and bankruptcy':'These codes indicate procedural status, not necessarily a final eviction outcome.'};
let rows=[],total=0;
function info(d){detail.replaceChildren();const h=document.createElement('h3');h.textContent=d.name;const p=document.createElement('p');p.textContent=`${fmt(d.value)} records (${(100*d.value/total).toFixed(2)}% of all records)`;const note=document.createElement('p');note.textContent=descriptions[d.family]||'Original clerk disposition terminology. Review the case record before drawing a legal conclusion.';detail.append(h,p,note)}
function draw(){if(!rows.length)return;const mode=root.querySelector('#disp-view').value,focus=root.querySelector('#disp-focus').value;const data=rows.filter(r=>focus==='all'||familyFor(r.group)===focus);const nodes=new Map(),edges=new Map();
function node(id,name,family){if(!nodes.has(id))nodes.set(id,{id,name,family});return id}
function edge(a,b,n){const key=JSON.stringify([a,b]);edges.set(key,(edges.get(key)||0)+n)}
node('root','All cases','Undisposed');
for(const r of data){const f=familyFor(r.group);const fid=node('f:'+f,f,f);edge('root',fid,r.count);if(mode==='families')continue;const gid=node('g:'+r.group,r.group,f);edge(fid,gid,r.count);if(mode==='groups')continue;const cid=node('c:'+r.group+':'+r.code,r.code,f);edge(gid,cid,r.count)}
const graph={nodes:[...nodes.values()].map(n=>({...n})),links:[...edges].map(([k,value])=>{const [source,target]=JSON.parse(k);return{source,target,value}})};
const availableWidth = chart.clientWidth;

const width = Math.max(
    availableWidth,
    mode === 'codes' ? 1400 : 900
),height=Math.max(550,Math.min(2400,graph.nodes.length*25));chart.replaceChildren();const sankey=d3.sankey().nodeId(d=>d.id).nodeWidth(15).nodePadding(12).nodeAlign(d3.sankeyLeft).extent([[12,12],[width-230,height-12]]).iterations(30);sankey(graph);
const svg=d3.select(chart).append('svg').attr('width',width).attr('height',height).attr('role','img').attr('aria-label','Sankey of current and final recorded case dispositions');
svg.append('g').selectAll('path').data(graph.links).join('path').attr('class','disp-link').attr('d',d3.sankeyLinkHorizontal()).attr('stroke',d=>color(d.target.family)).attr('stroke-width',d=>Math.max(1,d.width)).on('click',(_,d)=>info({...d.target,value:d.value})).append('title').text(d=>`${d.source.name} to ${d.target.name}: ${fmt(d.value)}`);
const n=svg.append('g').selectAll('g').data(graph.nodes).join('g').attr('class','disp-node').attr('tabindex',0).attr('role','button').attr('aria-label',d=>`${d.name}: ${fmt(d.value)} records`).on('click',(_,d)=>info(d)).on('keydown',(e,d)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();info(d)}});
n.append('rect').attr('x',d=>d.x0).attr('y',d=>d.y0).attr('width',d=>d.x1-d.x0).attr('height',d=>Math.max(1,d.y1-d.y0)).attr('fill',d=>d.id==='root'?'#777':color(d.family));
n.append('text').attr('x',d=>d.x1+5).attr('y',d=>(d.y0+d.y1)/2).attr('dy','.35em').text(d=>d.name.length>32?d.name.slice(0,29)+'...':d.name).append('title').text(d=>d.name);
}
function init(data){rows=data.filter(r=>r.code&&r.group&&Number.isSafeInteger(r.count)&&r.count>=0);total=rows.reduce((s,r)=>s+r.count,0);root.querySelector('#disp-total').textContent=fmt(total);const focus=root.querySelector('#disp-focus');for(const f of families){const o=document.createElement('option');o.value=f;o.textContent=f;focus.append(o)}const tbody=root.querySelector('#disp-table tbody');for(const r of [...rows].sort((a,b)=>b.count-a.count)){const tr=document.createElement('tr');for(const value of [r.group,r.code,fmt(r.count)]){const td=document.createElement('td');td.textContent=value;tr.append(td)}tbody.append(tr)}root.querySelector('#disp-view').addEventListener('change',draw);focus.addEventListener('change',draw);root.querySelector('#disp-reset').addEventListener('click',()=>{focus.value='all';root.querySelector('#disp-view').value='groups';draw()});let t;window.addEventListener('resize',()=>{clearTimeout(t);t=setTimeout(draw,200)});draw()}
if(!window.d3||!d3.sankey){chart.textContent='D3 libraries did not load. Check your network or host the libraries locally.';return}
fetch(root.dataset.source).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(init).catch(e=>{chart.textContent='Could not load disposition data: '+e.message+'. Serve the site through your local web server, not file://.';console.error(e)});
})();