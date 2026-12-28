const $=s=>document.getElementById(s),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),date=n=>new Date(n).toLocaleString(),hour=3600000
const teams=['Network','Access','Hardware','Applications'],owners=['Nisha','Arjun','Maya','Dev'],assets=['VPN-01','SSO-02','LAP-17','ERP-04','WIFI-03'],roles=['Employee','Engineer','Admin']
const articles=['Check connectivity on another device. Compare WiFi and wired access, record packet loss and confirm gateway status before escalating.','Check the account status and SSO service health. Use the approved reset workflow. Never request passwords.','Check power and cables, record the asset tag and reproduce the fault with a spare device.','Capture the error, timestamp and steps to reproduce. Check service health and validate the fix on a test record.']
let sim=!['localhost','127.0.0.1'].includes(location.hostname),key='',role='Admin',board,page='Queue',filter='All',term='',severity='Any priority',sort='SLA deadline',editing,version
const box=$('box'),opts=(a,v)=>a.map(x=>'<option '+(x===v?'selected':'')+'>'+x+'</option>').join(''),late=t=>t.status!=='Resolved'&&t.due<=Date.now()
function classify(s){return /vpn|wi-?fi|gateway|network|packet|router/i.test(s)?0:/password|sso|login|permission|access/i.test(s)?1:/laptop|monitor|printer|battery|keyboard/i.test(s)?2:3}
function ticket(title,detail,asset,priority,created=Date.now()){
 let i=classify(title+' '+detail)
 return {id:1001+board.tickets.length,title,detail,asset,priority,created,due:created+[0,1,4,12,24][priority]*hour,status:'Open',owner:owners[i],team:teams[i],closed:0,log:[{actor:'Employee',action:'Created',time:created,note:teams[i]+' • '+owners[i]}]}
}
function seed(){
 board={tickets:[],version:0}
 ;['VPN gateway unavailable','SSO login loop','Laptop battery drains quickly','ERP export returns blank file','WiFi packet loss','Password reset email missing','Monitor flickers on wake'].forEach((title,i)=>{
 let t=ticket(title,'Sample incident for investigation',assets[i%5],1+i%4,Date.now()-(i?i*13:75)*60000)
 if([1,3,4].includes(i)){
 t.status=i===3?'Resolved':'Working';t.closed=i===3?Date.now():0;t.log.push({time:Date.now(),actor:'Engineer',action:t.status,note:i===3?'Reset invalid export filter and verified output.':'Investigating reported issue'})}
 board.tickets.push(t)})
}
function escalate(){for(let t of board.tickets)if(late(t)&&!t.escalated){t.escalated=true;t.log.push({time:Date.now(),actor:'System',action:'Escalated',note:'SLA breached • admin review'})}}
function toast(msg){$('toast')?.remove();let n=document.createElement('div');n.id='toast';n.textContent=msg;document.body.append(n);setTimeout(()=>n.remove(),3500)}
function signIn(){
 key='';board=null;$('identity').innerHTML='';$('note').innerHTML='';$('content').innerHTML='<form class="card pad" id=auth><h1>Local service desk</h1><p>Enter a role key from the ResolveIT terminal. Keep these keys private.</p><label>Role key<input type=password id=secret required></label><button class=primary>Sign in</button></form>'
 $('auth').onsubmit=e=>{e.preventDefault();key=$('secret').value.trim();refresh()}
}
async function api(data){
 let r=await fetch('/api/desk',{method:data?'POST':'GET',headers:{'X-Desk':key,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined})
 if(r.status===401){box.close();signIn();throw Error('Check your role key.')}
 if(r.status===409)throw Error('Desk changed. Close and reopen this form before retrying.')
 if(!r.ok)throw Error('Check permissions and required fields.')
 return r.json()
}
async function refresh(){
 try{
 if(sim){board=JSON.parse(localStorage.resolveV2||'null');if(!board)seed();escalate();localStorage.resolveV2=JSON.stringify(board)}
 else{let res=await api();if(board&&res.board.version<board.version)return;board=res.board;role=res.role}
 view(page)
 }catch(e){toast(e.message)}
}
async function submit(action,data={}){
 try{
 if(sim){
 if(action==='Create')board.tickets.push(ticket(data.title,data.detail,data.asset,data.priority))
 else{
 let t=board.tickets.find(t=>t.id===editing)
 if(action==='Assign'){t.team=data.value;t.owner=owners[teams.indexOf(t.team)]}
 else if(action!=='Comment'){t.status=action==='Reopen'?'Open':action;t.closed=action==='Resolved'?Date.now():0}
 t.log.push({time:Date.now(),actor:role,action,note:data.value||''})
 }
 board.version++;escalate();localStorage.resolveV2=JSON.stringify(board)
 }else board=(await api({action,id:editing||0,version,...data})).board
 box.close();toast(action==='Create'?'Incident created and routed':'Incident updated')
 if(action==='Create'){term='';filter='All';severity='Any priority';view('Queue')}else{view(page);openTicket(editing)}
 }catch(e){$('error').textContent=e.message;if(!sim)refresh()}
}
function view(p){
 if(!board)return
 page=p
 document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('on',['Queue','Assets','Knowledge','Reports'][i]===p))
 $('identity').innerHTML=sim?'<select aria-label="Demo role" onchange="role=this.value;view(page)">'+opts(roles,role)+'</select>':role+' <button onclick="signIn()">Sign out</button>'
 $('note').textContent=sim?'Demo workspace · Switch roles to explore · Saved in this browser':'Local workspace · '+role+' · Refreshes every 15 seconds'
 let ts=board.tickets
 let html='<div class=row><h1>'+({Queue:'Incident queue',Knowledge:'Knowledge base',Assets:'Asset register',Reports:'Service reports'})[p]+'</h1><div>'+ (p==='Reports'?'<button onclick="print()">Print / PDF</button> <button onclick="csv()">↓ CSV</button>':'<button class=primary onclick="create()">＋ New incident</button>')+'</div></div>'
 if(p==='Queue'){
 let counts=['All','Open','Working','Overdue','Resolved']
 html+='<div class=stat>'+counts.slice(1).map(f=>`<button onclick="filter='${f}';term='';severity='Any priority';view(page)">${f==='Working'?'In progress':f}<b>${ts.filter(t=>match(t,f)).length}</b></button>`).join('')+'</div><div class=card><div class=tools><input placeholder="Search ID, asset, owner or incident" value="'+esc(term)+'" oninput="term=this.value;rows()"><select aria-label=Status onchange="filter=this.value;rows()">'+opts(counts,filter)+'</select><select aria-label=Priority onchange="severity=this.value;rows()">'+opts(['Any priority','P1','P2','P3','P4'],severity)+'</select><select aria-label=Sort onchange="sort=this.value;rows()">'+opts(['SLA deadline','Newest','Priority'],sort)+'</select></div><div id=rows></div></div>'
 }
 if(p==='Assets')html+='<div class=card>'+assets.map((x,i)=>`<div class=item><b>${x}</b> ${['VPN gateway','Identity service','Office laptop','Business software','Wireless access point'][i]} · ${ts.filter(t=>t.asset===x&&t.status!=='Resolved').length} active <button onclick="term='${x}';severity='Any priority';filter='All';view('Queue')">Incident history →</button></div>`).join('')+'</div>'
 if(p==='Knowledge')html+='<input placeholder="Search guides" oninput="guides(this.value)"><div id=guides></div>'
 if(p==='Reports'){
 let done=ts.filter(t=>t.closed),missed=ts.filter(t=>(t.closed||Date.now())>t.due)
 html+='<div class="card pad"><h2>Resolution performance</h2><p>'+done.length+' resolved · '+missed.length+' past SLA · Mean resolution time '+(done.length?Math.round(done.reduce((v,t)=>v+t.closed-t.created,0)/60000/done.length)+' min':'—')+'</p>'+teams.map(x=>{let a=ts.filter(t=>t.team===x);return x+' · '+a.length+' incidents, '+a.filter(t=>t.closed).length+' resolved<progress max='+ts.length+' value='+a.length+'></progress>'}).join('<br>')+'</div><div class="card pad"><h2>Recent audit events</h2>'+ts.flatMap(t=>t.log.map(l=>({...l,id:t.id}))).sort((a,b)=>b.time-a.time).slice(0,30).map(l=>'<p>#'+l.id+' · '+date(l.time)+' · '+esc(l.actor)+' · '+esc(l.action)+'</p>').join('')+'</div>'
 }
 $('content').innerHTML=html
 if(p==='Queue')rows()
 if(p==='Knowledge')guides('')
}
function guides(v){$('guides').innerHTML=teams.map((t,i)=>(t+articles[i]).toLowerCase().includes(v.toLowerCase())?'<div class="card pad"><h2>'+t+'</h2>'+articles[i]+'</div>':'').join('')||'<p>No guides found.</p>'}
function match(t,f){return f==='All'||(f==='Overdue'?late(t):t.status===f)}
function deadline(t){let m=Math.ceil((t.due-Date.now())/60000);return t.closed?(t.closed>t.due?'Resolved late':'Met SLA'):m<=0?'Escalated':Math.floor(m/60)+'h '+m%60+'m'}
function rows(){
 let list=board.tickets.filter(t=>match(t,filter)&&(severity==='Any priority'||severity==='P'+t.priority)&&('#'+t.id+' '+t.title+' '+t.asset+' '+t.team+' '+t.owner).toLowerCase().includes(term.trim().toLowerCase())).sort((a,b)=>sort==='Newest'?b.created-a.created:sort==='Priority'?a.priority-b.priority:Number(!!a.closed)-Number(!!b.closed)||a.due-b.due)
 $('rows').innerHTML=list.length?'<table><thead><tr><th>Incident</th><th>Priority</th><th>Status</th><th>Owner</th><th>SLA</th></tr></thead><tbody>'+list.map(t=>`<tr data-id="${t.id}" onclick="openTicket(${t.id})"><td><button style="padding:0;border:0;text-align:left;background:none"><b>${esc(t.title)}</b></button><small>#${t.id} · ${t.asset}</small></td><td><em class=p${t.priority}>P${t.priority}</em></td><td><em class=${t.status}>${t.status}</em></td><td>${t.owner}<br><small>${t.team}</small></td><td><em class="${late(t)?'red':''}">${deadline(t)}</em></td></tr>`).join('')+'</tbody></table>':'<p class=pad>No matching incidents.</p>'
}
function dialog(title,html){
 version=board.version
 box.innerHTML='<div class=row><b>'+title+'</b><button onclick="document.querySelector(\'dialog\').close()">Close</button></div><div id=error class=red></div>'+html
 box.showModal()
}
function create(){
 editing=0
 dialog('New incident','<form id=form><label>Title<input id=title required maxlength=110 placeholder="VPN disconnected"></label><label>Description<textarea id=detail required maxlength=1200></textarea></label><label>Asset<select id=asset>'+opts(assets)+'</select></label><label>Impact and SLA<select id=priority>'+opts(['P1 · Critical · 1 hour','P2 · High · 4 hours','P3 · Normal · 12 hours','P4 · Low · 24 hours'],'P3 · Normal · 12 hours')+'</select></label><p id=routing></p><button class=primary>Create and assign</button></form>')
 $('form').oninput=()=>{let n=classify($('title').value+' '+$('detail').value);$('routing').textContent='Suggested assignment · '+teams[n]+' / '+owners[n]}
 $('form').onsubmit=e=>{e.preventDefault();let title=$('title').value.trim(),detail=$('detail').value.trim();if(!title||!detail)return $('error').textContent='Enter a title and description.';submit('Create',{title,detail,asset:$('asset').value,priority:$('priority').selectedIndex+1})}
}
function openTicket(id){
 editing=id;let t=board.tickets.find(t=>t.id===id),manage=role!=='Employee',closed=t.status==='Resolved'
 dialog('Incident #'+id,`<h2>${esc(t.title)}</h2><p>${esc(t.detail)}</p><b>P${t.priority} · ${t.status} · ${t.asset} · ${t.owner}</b><p>Due ${date(t.due)} · ${deadline(t)}</p><div class=advice><b>${t.team} guide</b><br>${articles[teams.indexOf(t.team)]}</div>
 ${role==='Admin'&&!closed?'<p><select id=team>'+opts(teams,t.team)+'</select> <button onclick="submit(\'Assign\',{value:document.getElementById(\'team\').value})">Reassign</button></p>':''}
 <label>Comment or root cause and fix<textarea id=noteText maxlength=1200></textarea></label>
 <button onclick="withNote('Comment')">Comment</button>
 ${manage?(closed?'<button onclick="submit(\'Reopen\')">Reopen</button>':(t.status==='Open'?'<button onclick="submit(\'Working\')">Start work</button>':'')+' <button class=primary onclick="withNote(\'Resolved\')">Resolve</button>'):''}
 <h2>Activity</h2>${t.log.slice().reverse().map(l=>'<div class=entry><small>'+date(l.time)+' · '+esc(l.actor)+'</small><b>'+esc(l.action)+'</b> '+esc(l.note)+'</div>').join('')}`)
}
function withNote(a){let value=$('noteText').value.trim();if(!value)return $('error').textContent='Please add a note first.';submit(a,{value})}
function csv(){
 let a=document.createElement('a'),table=['ID,Priority,Team,Asset,Status,Opened UTC,Due UTC,Closed UTC',...board.tickets.map(t=>[t.id,t.priority,t.team,t.asset,t.status,new Date(t.created).toISOString(),new Date(t.due).toISOString(),t.closed?new Date(t.closed).toISOString():''].join(','))]
 a.href=URL.createObjectURL(new Blob([table.join('\n')],{type:'text/csv'}));a.download='incidents.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)
}
if(sim)refresh();else signIn()
setInterval(()=>{if(board&&!box.open&&!['INPUT','SELECT'].includes(document.activeElement.tagName))refresh()},15000)
