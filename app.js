(()=>{'use strict';
/* ---------- discourage right-click / dev-tools shortcuts (deterrent only; real security is server-side) ---------- */
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('keydown',e=>{
 const k=(e.key||'').toLowerCase(),mod=e.ctrlKey||e.metaKey;
 if(e.key==='F12'||(mod&&e.shiftKey&&['i','j','c','k'].includes(k))||(e.metaKey&&e.altKey&&['i','j','c','u'].includes(k))||(mod&&k==='u')){e.preventDefault();e.stopPropagation()}
},true);
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const xmlText=SEED_XML;
const xml=new DOMParser().parseFromString(xmlText,'application/xml');
if(xml.querySelector('parsererror')){document.body.innerHTML='<p style="padding:30px">There is a problem with the embedded XML demo data.</p>';return}

/* ---------- dates ---------- */
const pad=n=>String(n).padStart(2,'0');
const today=new Date();today.setHours(0,0,0,0);
const ds=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const addDays=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return d};
const rel=s=>{if(!s)return '';if(/^[+-]\d+$/.test(s))return ds(addDays(+s));const m=/^m(\d+)$/.exec(s);if(m)return ds(new Date(today.getFullYear(),today.getMonth(),Math.min(+m[1],today.getDate())));return s};
const pd=s=>{if(!s)return null;const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const fmt=(s,o={weekday:'short',month:'short',day:'numeric'})=>{const d=pd(s);return d?new Intl.DateTimeFormat('en',o).format(d):''};
const todayS=ds(today),diff=(a,b)=>Math.round((a-b)/864e5);
const kes=n=>'KES '+new Intl.NumberFormat('en-KE',{maximumFractionDigits:0}).format(Math.round(n||0));
const id=p=>p+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);

/* ---------- parse XML ---------- */
const all=sel=>[...xml.querySelectorAll(sel)];
const group=(g,i,o={})=>all(`${g} > ${i}`).map(n=>{const r={};for(const a of n.attributes)r[a.name]=a.value;(o.num||[]).forEach(k=>{if(k in r)r[k]=+r[k]});(o.bool||[]).forEach(k=>{if(k in r)r[k]=r[k]==='true'});(o.date||[]).forEach(k=>{if(k in r)r[k]=rel(r[k])});return r});
const one=sel=>{const n=xml.querySelector(sel),r={};if(n)for(const a of n.attributes)r[a.name]=a.value;return r};
const profile=one('profile');
const data={
 units:group('units','unit',{num:['credits','progress']}),
 assessments:group('assessments','assessment',{date:['date']}),
 tasks:group('tasks','task',{bool:['done'],date:['due']}),
 notes:group('notes','note'),
 labProjects:group('labProjects','labProject',{num:['progress']}),
 learningGoals:group('learningGoals','learningGoal',{num:['progress']}),
 channels:group('channels','channel'),
 posts:group('posts','post',{date:['date']}),
 researchProjects:group('researchProjects','researchProject'),
 rq:one('researchQuestion'),
 moodLog:group('moodLog','entry',{date:['date']}),
 gratitude:group('gratitude','entry',{date:['date']}),
 people:group('people','person',{date:['lastContact'],num:['every']}),
 familyTasks:group('familyTasks','familyTask',{bool:['done'],date:['due']}),
 occasions:group('occasions','occasion',{date:['date']}),
 dreams:group('dreams','dream',{num:['progress','year']}),
 ambitions:group('ambitions','ambition'),
 ambitionSteps:group('ambitionSteps','step',{bool:['done']}),
 misc:one('misc'),
 events:group('events','event',{date:['date']}),
 volunteering:group('volunteering','contribution',{date:['date'],num:['hours']}),
 communityProjects:group('communityProjects','project',{num:['progress']}),
 skills:group('skills','skill',{num:['progress']}),
 opportunities:group('opportunities','opportunity',{num:['estimate']}),
 picnics:group('picnics','picnic',{date:['date']}),
 transactions:group('transactions','transaction',{date:['date'],num:['amount']}),
 savingsGoal:+(xml.querySelector('transactions')?.getAttribute('savingsGoal')||0),
 capacity:3,pastUnits:group('pastUnits','unit',{num:['credits','progress']}),taskCats:group('taskCats','o'),assessTypes:group('assessTypes','o'),eventTypes:group('eventTypes','o'),dreamCats:group('dreamCats','o'),postKinds:group('postKinds','o'),txCats:group('txCats','o'),
 saved:[]
};
const cfg={
 breathing:group('breathing','pattern',{num:['inhale','hold','exhale','hold2']}),
 grounding:group('grounding','step',{num:['n']}),
 pmr:group('pmr','step'),
 affirmations:group('affirmations','a'),
 prompts:group('gratitudePrompts','p'),
 care:group('careActions','action'),
 hobbies:group('hobbies','hobby'),
 values:group('values','value'),
 sources:group('sources','source')
};
const pristine=JSON.stringify({data,cfg,profile});
let token='',version=0,dirty=false,saving=false,timer=0,blocked=false;
const AUTH='fieldnotes-session';
const server=async(action,...args)=>{
 // text/plain keeps this a "simple" request: Apps Script cannot answer a CORS preflight
 const res=await fetch(window.API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,args})});
 if(!res.ok)throw new Error('HTTP '+res.status);
 return res.json();
};
const status=t=>{$('#saveState').textContent=t};
const persist=()=>{if(!token||blocked)return;dirty=true;status('Unsaved changes');clearTimeout(timer);timer=setTimeout(flush,900)};
async function flush(){
 clearTimeout(timer);
 if(!dirty||saving||!token||blocked)return;
 saving=true;dirty=false;status('Saving…');
 try{
  const r=await server('saveState',token,JSON.stringify({data,cfg,profile}),version);
  if(r.ok){version=r.version;status(dirty?'Unsaved changes':'Saved')}
  else{dirty=true;status('Not saved');if(r.expired){leave();$('#loginErr').textContent=r.error+' Unsaved changes will be saved after you sign in.'}else{blocked=!!r.conflict;alert(r.error)}}
 }catch(e){dirty=true;status('Not saved - retrying');timer=setTimeout(flush,8000)}
 saving=false;
 if(dirty&&token&&!blocked&&$('#saveState').textContent==='Unsaved changes')flush();
}
window.addEventListener('beforeunload',e=>{if(dirty||saving){e.preventDefault();e.returnValue=''}});
const ui={ch:null,fStatus:'open',fPrio:'all',fUnit:'all',fView:'list',aUnit:'all',breath:'b1',pmr:0,affirm:0,gprompt:0,quietMin:5};

/* ---------- helpers ---------- */
const ICONS=new Set(["activity", "apple", "armchair", "arrow-right", "battery-medium", "biceps-flexed", "book-open", "briefcase", "bug", "cake", "calendar-days", "chart-column", "check", "cherry", "chevron-left", "circle-check", "circle-help", "cloud", "cloud-lightning", "cloud-sun", "coffee", "compass", "cooking-pot", "dna", "download", "droplet", "ear", "eye", "factory", "file-text", "flag", "flame", "flask-conical", "flower", "flower-2", "footprints", "gift", "globe", "graduation-cap", "hand", "handshake", "heart", "heart-handshake", "hourglass", "house", "leaf", "lightbulb", "link", "lock-open", "log-out", "mail", "map-pin", "message-circle", "microscope", "milk", "mirror-round", "moon", "move-vertical", "music", "package", "pause", "pencil", "phone", "piggy-bank", "pin", "play", "rainbow", "receipt", "recycle", "refresh-cw", "rotate-ccw", "salad", "scale", "scroll-text", "search", "shield-check", "shopping-basket", "smile", "smile-plus", "sparkles", "square", "star", "stethoscope", "sun", "target", "trash-2", "tree-pine", "trending-up", "undo-2", "user-round", "users", "wallet", "wheat", "wind", "wrench"]);
const ic=(n,d='pin')=>`<svg class="i" aria-hidden="true"><use href="#i-${ICONS.has(n)?n:d}"/></svg>`;
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2200)};
const U=c=>data.units.find(u=>u.code===c)||data.pastUnits.find(u=>u.code===c)||{code:c||'General',title:c||'General',icon:'pin',color:'gray'};
const unitBadge=c=>{const u=U(c);return `<span class="badge c-${esc(u.color)}">${esc(u.code)}</span>`};
const PR={high:['High','c-rose'],medium:['Normal','c-peach'],low:['Low','c-green']},PO={high:0,medium:1,low:2};
const prBadge=p=>`<span class="badge ${PR[p]?.[1]||'c-gray'}">${PR[p]?.[0]||p}</span>`;
const typeBadge=t=>/CAT|Exam|Quiz|Test/.test(t)?'c-rose':/Lab/.test(t)?'c-sky':/Assign/.test(t)?'c-peach':'c-green';
const ICON={CAT:'file-text',Exam:'file-text',Assignment:'pencil','Lab report':'microscope',Appointment:'stethoscope','Campus event':'graduation-cap',Community:'handshake',Personal:'heart',Volunteering:'leaf',Picnic:'shopping-basket',Birthday:'gift',Family:'users',Occasion:'tree-pine'};
const empty=m=>`<div class="empty"><svg viewBox="0 0 80 60"><circle cx="58" cy="16" r="9" fill="#fbd9e6"/><path d="M0 60Q25 28 45 48T80 40V60Z" fill="#ead3f3"/><path d="M20 60c-2-14 3-24 14-30 2 14-3 24-14 30z" fill="#a06cc4" opacity=".7"/></svg>${m}</div>`;
const sortTasks=a=>[...a].sort((x,y)=>PO[x.priority]-PO[y.priority]||(x.due||'9').localeCompare(y.due||'9'));
const openTasks=()=>data.tasks.filter(t=>!t.done);
const bar=(v,cls='')=>`<div class="progress ${cls}"><i style="width:${Math.max(0,Math.min(100,v))}%"></i></div>`;
const nextBday=m=>{if(!/^\d\d-\d\d$/.test(m||''))return null;const[mm,dd]=m.split('-').map(Number);let d=new Date(today.getFullYear(),mm-1,dd);if(d<today)d=new Date(today.getFullYear()+1,mm-1,dd);return ds(d)};
const contact=p=>{const since=diff(today,pd(p.lastContact)||today),ratio=since/(p.every||14);return{since,cls:ratio>=1?'c-rose':ratio>=.7?'c-peach':'c-green',label:ratio>=1?'Time to reach out':ratio>=.7?'Soon':'All good',due:ratio>=1}};

/* ---------- agenda ---------- */
function agenda(){
 const a=[];
 data.events.forEach(e=>a.push({coll:'events',id:e.id,date:e.date,time:e.time,type:e.type,title:e.title,meta:[e.place,e.note].filter(Boolean).join(' · ')}));
 data.assessments.forEach(x=>a.push({coll:'assessments',id:x.id,date:x.date,type:x.type,title:x.title,meta:U(x.unit).title+' · deadline'}));
 data.volunteering.forEach(v=>a.push({coll:'volunteering',id:v.id,date:v.date,type:'Volunteering',title:v.title,meta:v.role}));
 data.picnics.forEach(p=>a.push({date:p.date,type:'Picnic',title:p.title,meta:p.note}));
 data.occasions.forEach(o=>a.push({coll:'occasions',id:o.id,date:o.date,type:'Occasion',title:o.title,meta:'Family occasion'}));
 data.familyTasks.filter(f=>!f.done&&f.due).forEach(f=>a.push({date:f.due,type:'Family',title:f.title,meta:f.who}));
 data.people.forEach(p=>{const b=nextBday(p.birthday);if(b&&diff(pd(b),today)<=45)a.push({date:b,type:'Birthday',title:p.name+"'s birthday",meta:p.relation})});
 return a.filter(x=>x.date&&x.date>=todayS).sort((x,y)=>x.date.localeCompare(y.date)||(x.time||'').localeCompare(y.time||''));
}
const agendaRow=a=>`<div class="agenda"><div class="atime">${fmt(a.date)}${a.time?'<br>'+esc(a.time):''}</div><div class="emoji-box" style="width:34px;height:34px;flex-basis:34px;font-size:16px">${ic(ICON[a.type],'pin')}</div><div class="row-main"><div class="atype">${esc(a.type)}</div><div class="atitle">${esc(a.title)}</div><div class="ameta">${esc(a.meta||'')}</div></div>${a.coll?`<button class="x" data-edit="${a.coll}:${esc(a.id)}"><svg class="i" aria-hidden="true"><use href="#i-pencil"/></svg></button><button class="x" data-rm="${a.coll}:${esc(a.id)}">×</button>`:''}</div>`;
const stat=(ico,cls,l,v,f)=>`<div class="stat"><span class="sico ${cls}">${ic(ico)}</span><div><div class="sl">${l}</div><div class="sv">${v}</div><div class="sf">${f}</div></div></div>`;
const MOODS=[['sun','Good'],['cloud-sun','Okay'],['cloud','Low'],['cloud-lightning','Stressed'],['moon','Tired']];
const todayMood=()=>data.moodLog.find(m=>m.date===todayS)?.mood||'';

/* ---------- renders ---------- */
function fillUnitSelects(){$$('select[data-units]').forEach(s=>{const cur=s.value,m=s.dataset.units;s.innerHTML=(m==='all'?'<option value="all">All units</option>':'')+data.units.map(u=>`<option value="${esc(u.code)}">${esc(u.code)} · ${esc(u.title)}</option>`).join('')+(m!=='plain'?'<option value="General">General (no unit)</option>':'');if([...s.options].some(o=>o.value===cur))s.value=cur})}

function renderHome(){
 const h=new Date().getHours();
 $('#heroEyebrow').textContent=new Intl.DateTimeFormat('en',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(today).toUpperCase();
 $('#heroTitle').textContent=`${h<12?'Good morning':h<17?'Good afternoon':'Good evening'}, ${profile.name||'friend'}`;
 const ag=agenda(),wk=ds(addDays(7)),weekItems=ag.filter(a=>a.date<wk).length;
 const exams=data.assessments.filter(a=>/CAT|Exam|Quiz|Test/.test(a.type)&&a.date>=todayS).length;
 const reach=data.people.filter(p=>contact(p).due).length;
 $('#homeStats').innerHTML=stat('circle-check','c-green','Open tasks',openTasks().length,'across all units')+stat('calendar-days','c-lilac','Next 7 days',weekItems,'dates to keep close')+stat('file-text','c-rose','CATs &amp; exams',exams,'small review blocks')+stat('users','c-peach','To reach out',reach,'people to check in on')+stat('flower','c-sky','Mood today',todayMood()||'—','private check-in');
 $('#homeFocus').innerHTML=sortTasks(openTasks()).slice(0,3).map(t=>`<div class="row"><span class="emoji-box ${'c-'+U(t.unit).color}">${ic(U(t.unit).icon)}</span><div class="row-main"><div class="rt">${esc(t.title)}</div><div class="rs">${esc(U(t.unit).title)}${t.due?' · due '+fmt(t.due):''}</div></div>${prBadge(t.priority)}</div>`).join('')||empty('Nothing open. Enjoy the breathing space.');
 $('#homeAgenda').innerHTML=ag.slice(0,4).map(agendaRow).join('')||empty('No upcoming dates yet.');
 $('#homeUnits').innerHTML=data.units.map(u=>`<div class="row"><span class="emoji-box c-${esc(u.color)}">${ic(u.icon)}</span><div class="row-main"><div class="rt">${esc(u.title)} <span class="tiny muted">${u.progress}%</span></div>${bar(u.progress)}</div></div>`).join('');
 $('#homeMood').innerHTML=MOODS.map(([i,l])=>`<button class="mood ${todayMood()===l?'sel':''}" data-mood="${l}">${ic(i)}<small>${l}</small></button>`).join('');
 $('#homeAffirm').textContent=(cfg.affirmations[ui.affirm%cfg.affirmations.length]||{}).text||'';
 $('#homePeople').innerHTML=[...data.people].sort((a,b)=>contact(b).since/b.every-contact(a).since/a.every).slice(0,3).map(p=>`<div class="row"><span class="avatar-lg c-rose" style="width:38px;height:38px;flex-basis:38px;font-size:19px">${ic(p.emoji)}</span><div class="row-main"><div class="rt">${esc(p.name)}</div><div class="rs">${contact(p).since} days since last contact</div></div><span class="badge ${contact(p).cls}">${contact(p).label}</span></div>`).join('')||empty('Add people you care about.');
 const d=data.dreams[Math.floor(today.getDate())%Math.max(1,data.dreams.length)];
 $('#homeDream').innerHTML=d?`<div class="dream c-lilac"><div class="big">${ic(d.emoji)}</div><h3>${esc(d.title)}</h3><div class="rs">${esc(d.category)} · by ${d.year}</div><div class="tiny">${esc(d.why)}</div>${bar(d.progress,'rose')}</div>`:empty('Add your first dream.');
 $('#homeResearch').innerHTML=[...data.posts].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3).map(p=>{const c=data.channels.find(c=>c.id===p.channel);return `<div class="row"><span class="emoji-box c-${esc(c?.color||'sky')}">${ic(KIND[p.kind],'pin')}</span><div class="row-main"><div class="rt">${esc(p.title)}</div><div class="rs"># ${esc(c?.name||'general')} · ${esc(p.kind)}</div></div></div>`}).join('')||empty('No notes yet.');
}

function renderStudy(){
 const sorted=[...data.assessments].sort((a,b)=>a.date.localeCompare(b.date));
 $('#cStudy').textContent=sorted.filter(a=>a.date>=todayS).length;
 $('#unitCards').innerHTML=data.units.map(u=>{const nx=sorted.find(a=>a.unit===u.code&&a.date>=todayS),ot=openTasks().filter(t=>t.unit===u.code).length;return `<div class="ucard c-${esc(u.color)}"><div style="display:flex;justify-content:space-between"><span class="big">${ic(u.icon)}</span><span class="code">${esc(u.code)} · ${u.credits} cr</span></div><h3>${esc(u.title)}</h3><div class="rs">${esc(u.detail)}<br><svg class="i" aria-hidden="true"><use href="#i-user-round"/></svg> ${esc(u.lecturer||'')}</div>${bar(u.progress)}<div class="tiny muted">${u.progress}% through the unit</div><div class="tags">${nx?`<span class="badge ${typeBadge(nx.type)}">Next: ${esc(nx.type)} · ${fmt(nx.date,{month:'short',day:'numeric'})}</span>`:''}<span class="badge c-gray">${ot} open tasks</span></div><button class="btn small" data-unit-tasks="${esc(u.code)}" style="margin-top:8px">View tasks <svg class="i" aria-hidden="true"><use href="#i-arrow-right"/></svg></button></div>`}).join('');
 const row=a=>`<div class="row"><div class="datebox"><b>${pd(a.date)?.getDate()}</b><small>${fmt(a.date,{month:'short'})}</small></div><div class="row-main"><div class="rt">${esc(a.title)}</div><div class="rs">${esc(U(a.unit).title)} · ${fmt(a.date)}</div><div class="tags"><span class="badge ${typeBadge(a.type)}">${esc(a.type)}</span>${prBadge(a.priority)}</div></div><button class="x" data-del="assessments:${esc(a.id)}">×</button></div>`;
 const ex=sorted.filter(a=>/CAT|Exam|Quiz|Test/.test(a.type)),as=sorted.filter(a=>!/CAT|Exam|Quiz|Test/.test(a.type)&&(ui.aUnit==='all'||a.unit===ui.aUnit));
 $('#assignList').innerHTML=as.map(row).join('')||empty('No coursework here.');
 $('#examList').innerHTML=ex.map(row).join('')||empty('No CATs or exams.');
 const cal=weekStripHtml();$('#weekStrip').innerHTML=cal;
 const gc=g=>`<div class="ucard c-green"><div class="code">${esc(g.area)} · ${g.progress}%</div><h3>${esc(g.title)}</h3><div class="rs">${esc(g.practice)}</div>${bar(g.progress)}<input type="range" min="0" max="100" value="${g.progress}" data-slide="learningGoals:${esc(g.id)}" style="accent-color:var(--green2)"></div>`;
 $('#learnCards').innerHTML=data.learningGoals.map(gc).join('')||empty('Add a learning goal.');
 $('#labCards').innerHTML=data.labProjects.map(p=>`<div class="ucard c-sky"><div class="code">${esc(p.stage)} · ${p.progress}%</div><h3><svg class="i" aria-hidden="true"><use href="#i-flask-conical"/></svg> ${esc(p.title)}</h3><div class="rs">${esc(p.note)}</div>${bar(p.progress)}<input type="range" min="0" max="100" value="${p.progress}" data-slide="labProjects:${esc(p.id)}"></div>`).join('');
}
function weekStripHtml(){return Array.from({length:7},(_,i)=>{const d=addDays(i),s=ds(d),n=agenda().filter(a=>a.date===s).length;return `<div class="day ${i===0?'today':''}"><small>${new Intl.DateTimeFormat('en',{weekday:'short'}).format(d)}</small><b>${d.getDate()}</b><div class="dots">${'<i></i>'.repeat(Math.min(n,3))}</div></div>`}).join('')}

function taskRow(t){const od=!t.done&&t.due&&t.due<todayS;return `<div class="trow p-${esc(t.priority)} ${t.done?'done':''}"><input class="check" type="checkbox" data-task="${esc(t.id)}" ${t.done?'checked':''} aria-label="Done: ${esc(t.title)}"><div class="row-main"><div class="ttitle">${esc(t.title)}</div><div class="tmeta">${unitBadge(t.unit)}${prBadge(t.priority)}<span class="badge c-gray">${esc(t.category)}</span>${t.due?`<span class="badge ${od?'c-rose':'c-gray'}">${od?'Overdue · ':'Due '}${fmt(t.due,{month:'short',day:'numeric'})}</span>`:''}</div>${t.notes?`<div class="tnote"><svg class="i" aria-hidden="true"><use href="#i-file-text"/></svg> ${esc(t.notes)}</div>`:''}<details class="tnotes"><summary>${t.notes?'Edit notes':'Add notes'}</summary><textarea class="input" rows="2" data-tasknote="${esc(t.id)}" placeholder="Notes…">${esc(t.notes||'')}</textarea></details></div><button class="x" data-del="tasks:${esc(t.id)}" aria-label="Delete task">×</button></div>`}
function renderTodo(){
 $('#cTodo').textContent=openTasks().length;
 let list=data.tasks.filter(t=>(ui.fStatus==='all'||(ui.fStatus==='done')===t.done)&&(ui.fPrio==='all'||t.priority===ui.fPrio)&&(ui.fUnit==='all'||t.unit===ui.fUnit));
 list=sortTasks(list);let html='';
 if(ui.fView==='list')html=list.map(taskRow).join('');
 else if(ui.fView==='unit')html=[...data.units.map(u=>u.code),'General'].map(c=>{const g=list.filter(t=>t.unit===c);return g.length?`<div class="group-h">${unitBadge(c)} ${esc(U(c).title)} <span class="muted tiny">${g.length}</span></div>${g.map(taskRow).join('')}`:''}).join('');
 else html=['high','medium','low'].map(p=>{const g=list.filter(t=>t.priority===p);return g.length?`<div class="group-h">${prBadge(p)} priority <span class="muted tiny">${g.length}</span></div>${g.map(taskRow).join('')}`:''}).join('');
 $('#taskList').innerHTML=html||empty('Nothing in this view. Add a task or change filters.');
 $('#todoFocus').innerHTML=sortTasks(openTasks()).slice(0,3).map((t,i)=>`<div class="row"><span class="badge c-rose">0${i+1}</span><div class="row-main"><div class="rt">${esc(t.title)}</div><div class="rs">${esc(U(t.unit).title)}${t.due?' · '+fmt(t.due):''}</div></div></div>`).join('')||empty('All clear.');
 $('#todoUnits').innerHTML=[...data.units.map(u=>u.code),'General'].map(c=>{const a=data.tasks.filter(t=>t.unit===c);if(!a.length)return '';const d=a.filter(t=>t.done).length;return `<div class="row"><span class="emoji-box c-${U(c).color}">${ic(U(c).icon)}</span><div class="row-main"><div class="rt">${esc(U(c).title)} <span class="tiny muted">${d}/${a.length} done</span></div>${bar(d/a.length*100)}</div></div>`}).join('')||empty('No tasks yet.');
 $('#capacity').value=data.capacity;const msgs=['Plenty of room. Good time to start something new.','A comfortable week. Keep your rest blocks.','Balanced. Pick one priority at a time.','Quite full. Move one thing to another day.','Very full. Ask for help, and protect sleep.'];$('#capMsg').textContent=msgs[data.capacity-1];
 $('#notesBoard').innerHTML=data.notes.map(n=>`<div class="sticky c-${esc(n.color)}"><button class="x" data-del="notes:${esc(n.id)}">×</button><b>${esc(n.title)}</b>${esc(n.text)}</div>`).join('')||empty('Pin a note.');
}

const KIND={Question:'circle-help',Idea:'lightbulb',Source:'book-open',Experiment:'flask-conical',Data:'chart-column',Reflection:'flower'};
const STAGES=['Idea','Reading','Planning','Doing','Writing'];
function renderResearch(){
 if(!data.channels.find(c=>c.id===ui.ch))ui.ch=data.channels[0]?.id;
 const ch=data.channels.find(c=>c.id===ui.ch),posts=id=>data.posts.filter(p=>p.channel===id);
 $('#cResearch').textContent=data.posts.length;
 $('#resStats').innerHTML=stat('#','c-sky','Channels',data.channels.length,'topics you follow')+stat('file-text','c-green','Notes',data.posts.length,'across channels')+stat('book-open','c-peach','To read',data.posts.filter(p=>p.status==='To read').length,'sources waiting')+stat('flask-conical','c-rose','Projects',data.researchProjects.length,'in the pipeline');
 $('#chList').innerHTML=data.channels.map(c=>`<button class="chan c-${esc(c.color)} ${c.id===ui.ch?'active':''}" data-chan="${esc(c.id)}"><span class="chan-ico">${ic(c.icon)}</span><span><b># ${esc(c.name)}</b><small>${posts(c.id).length} notes</small></span></button>`).join('');
 $('#chHead').innerHTML=ch?`<div class="ph"><span class="pico c-${esc(ch.color)}">${ic(ch.icon)}</span><div><h2># ${esc(ch.name)}</h2><p>${esc(ch.topic||'')}</p></div><button class="btn small" data-del="channels:${esc(ch.id)}">Delete channel</button></div>`:'';
 $('#chFeed').innerHTML=ch?([...posts(ch.id)].sort((a,b)=>b.date.localeCompare(a.date)).map(p=>`<div class="post"><div class="emoji-box c-${esc(ch.color)}">${ic(KIND[p.kind],'pin')}</div><div class="row-main"><div class="tags" style="margin:0 0 4px"><span class="badge c-${esc(ch.color)}">${esc(p.kind)}</span>${p.kind==='Source'?`<button class="badge ${p.status==='Read'?'c-green':'c-peach'}" style="border:0;cursor:pointer" data-toggle-src="${esc(p.id)}">${p.status==='Read'?'<svg class="i" aria-hidden="true"><use href="#i-check"/></svg> Read':'To read'}</button>`:''}<span class="tiny muted">${fmt(p.date)}</span></div><div class="rt">${esc(p.title)}</div>${p.text?`<p>${esc(p.text)}</p>`:''}${/^https?:/i.test(p.link||'')?`<a class="tiny" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer"><svg class="i" aria-hidden="true"><use href="#i-link"/></svg> Open link</a>`:''}</div><button class="x" data-del="posts:${esc(p.id)}">×</button></div>`).join('')||empty('No notes in this channel yet. Post your first question.')):empty('Create a channel to begin.');
 $('#kanban').innerHTML=STAGES.map((s,si)=>`<div class="kcol"><h4>${s}<span class="muted">${data.researchProjects.filter(p=>p.stage===s).length}</span></h4>${data.researchProjects.filter(p=>p.stage===s).map(p=>{const c=data.channels.find(c=>c.id===p.channel);return `<div class="kcard"><b>${esc(p.title)}</b>${esc(p.note||'')}${c?`<div class="tags"><span class="badge c-${esc(c.color)}"># ${esc(c.name)}</span></div>`:''}<div class="kmove"><button class="x" data-move="${esc(p.id)}:-1" ${si===0?'disabled':''}><svg class="i" aria-hidden="true"><use href="#i-chevron-left"/></svg></button><button class="x" data-del="researchProjects:${esc(p.id)}">×</button><button class="x" data-move="${esc(p.id)}:1" ${si===4?'disabled':''}><svg class="i" aria-hidden="true"><use href="#i-play"/></svg></button></div></div>`}).join('')}</div>`).join('');
 $('#srcGrid').innerHTML=cfg.sources.map(s=>`<a class="src" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"><div class="emoji-box c-sky">${ic(s.icon)}</div><div><b>${esc(s.title)}</b><span>${esc(s.desc)}</span></div></a>`).join('');
 const rq=data.rq||{},f=(k,l,p)=>`<label>${l}<textarea class="input" rows="2" data-rq="${k}" placeholder="${p}">${esc(rq[k]||'')}</textarea></label>`;
 $('#rqBox').innerHTML=f('question','1 · Research question','What do you want to find out?')+f('hypothesis','2 · Hypothesis','What do you expect, and why?')+f('method','3 · Method','How will you test it?')+f('variables','4 · Variables','Independent, dependent, controlled')+f('next','5 · Next step','The smallest useful action');
}

function renderCalendar(){
 const ag=agenda(),wk=ds(addDays(7));
 $('#cCal').textContent=data.events.filter(e=>e.date>=todayS).length;
 $('#calStats').innerHTML=stat('calendar-days','c-green','Next 7 days',ag.filter(a=>a.date<wk).length,'all dates')+stat('stethoscope','c-rose','Appointments',data.events.filter(e=>e.type==='Appointment'&&e.date>=todayS).length,'check-ins')+stat('graduation-cap','c-lilac','Campus &amp; community',data.events.filter(e=>/Campus|Community/.test(e.type)&&e.date>=todayS).length,'places to show up')+stat('file-text','c-peach','Deadlines',data.assessments.filter(a=>a.date>=todayS&&a.date<wk).length,'this week');
 $('#calWeek').innerHTML=weekStripHtml();
 $('#calAgenda').innerHTML=ag.map(agendaRow).join('')||empty('Your calendar has space.');
}

function renderMind(){
 $('#moodRow').innerHTML=MOODS.map(([i,l])=>`<button class="mood ${todayMood()===l?'sel':''}" data-mood="${l}">${ic(i)}<small>${l}</small></button>`).join('');
 const tips={Good:'Lovely. Notice what helped today.',Okay:'Steady is fine. Keep your rest blocks.',Low:'Be gentle. Try a small care action or message someone safe.',Stressed:'Try box breathing, then pick just one task.',Tired:'A 2-minute quiet pause or an early night may help.'},m=todayMood();
 $('#moodTip').innerHTML=m?`<strong>${m}</strong>${tips[m]}`:'Choose how you feel. No need to fix it right away.';
 const last=Array.from({length:7},(_,i)=>ds(addDays(i-6)));
 $('#moodLog').innerHTML=last.map(d=>{const e=data.moodLog.find(x=>x.date===d),mi=MOODS.find(x=>x[1]===e?.mood)?.[0]||'·';return `<div>${mi!=='·'?ic(mi):'·'}<small>${fmt(d,{weekday:'short'})}</small></div>`}).join('');
 $('#affirmBox').textContent=(cfg.affirmations[ui.affirm%cfg.affirmations.length]||{}).text||'';
 $('#patterns').innerHTML=cfg.breathing.map(b=>`<button class="pattern ${b.id===ui.breath?'active':''}" data-pattern="${esc(b.id)}"><b>${esc(b.name)}</b> · ${b.inhale}-${b.hold}-${b.exhale}${b.hold2?'-'+b.hold2:''}<small>${esc(b.desc)}</small></button>`).join('');
 $('#groundList').innerHTML=cfg.grounding.map(g=>`<div class="sense c-green"><div class="n">${ic(g.icon)}</div><div><label style="display:flex;gap:8px;align-items:center;font-weight:700"><input class="check" type="checkbox"> ${g.n} ${esc(g.sense)}</label><div class="rs">${esc(g.prompt)}</div><input class="input" style="margin-top:6px" placeholder="Name them quietly or type here…"></div></div>`).join('');
 pmrShow();
 $('#qLens').innerHTML=[2,5,10].map(n=>`<button class="mood ${ui.quietMin===n?'sel':''}" data-qmin="${n}">${n}<small>min</small></button>`).join('');
 if(!quiet.t)$('#qTime').textContent=pad(ui.quietMin)+':00';
 $('#gratPrompt').textContent=(cfg.prompts[ui.gprompt%cfg.prompts.length]||{}).text||'Today I am grateful for…';
 $('#gratList').innerHTML=[...data.gratitude].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8).map(g=>`<div class="row"><span class="emoji-box c-rose"><svg class="i" aria-hidden="true"><use href="#i-flower"/></svg></span><div class="row-main"><div class="rt">${esc(g.text)}</div><div class="rs">${fmt(g.date)}</div></div><button class="x" data-del="gratitude:${esc(g.id)}">×</button></div>`).join('')||empty('Your gratitude journal is waiting.');
 $('#careList').innerHTML=cfg.care.map((a,i)=>`<div class="row"><span class="emoji-box c-green">${ic(a.icon,'leaf')}</span><div class="row-main"><div class="rt">${esc(a.title)}</div><div class="rs">${esc(a.detail)}</div></div></div>`).join('');
 $('#brTarget').textContent=$('#brCycleSel').value;
}

function personCard(p){const c=contact(p),nb=nextBday(p.birthday);return `<div class="person"><div class="avatar-lg c-${esc(p.group==='Family'?'rose':'green')}">${ic(p.emoji)}</div><div class="row-main"><div style="display:flex;justify-content:space-between;gap:8px"><div><div class="rt" style="font-size:14px">${esc(p.name)}</div><div class="rs">${esc(p.relation)}${nb?' · <svg class="i" aria-hidden="true"><use href="#i-gift"/></svg> '+fmt(nb,{month:'short',day:'numeric'}):''}</div></div><button class="x" data-del="people:${esc(p.id)}">×</button></div><div class="tags"><span class="badge ${c.cls}">${c.label}</span><span class="badge c-gray">${c.since} days ago · every ${p.every}d</span></div>${p.note?`<div class="tnote"><svg class="i" aria-hidden="true"><use href="#i-file-text"/></svg> ${esc(p.note)}</div>`:''}<div class="acts"><button class="btn small" data-reached="${esc(p.id)}"><svg class="i" aria-hidden="true"><use href="#i-check"/></svg> Reached out today</button></div></div></div>`}
function renderPeople(){
 $('#cPeople').textContent=data.people.filter(p=>contact(p).due).length;
 const fam=data.people.filter(p=>p.group==='Family'),fr=data.people.filter(p=>p.group!=='Family'),bd=data.people.map(p=>({p,d:nextBday(p.birthday)})).filter(x=>x.d&&diff(pd(x.d),today)<=60);
 $('#peopleStats').innerHTML=stat('users','c-rose','Family',fam.length,'people at home')+stat('users','c-green','Friends &amp; mentors',fr.length,'your circle')+stat('phone','c-peach','To reach out',data.people.filter(p=>contact(p).due).length,'overdue check-ins')+stat('house','c-lilac','Family tasks',data.familyTasks.filter(f=>!f.done).length,'open');
 $('#famList').innerHTML=fam.map(personCard).join('')||empty('Add a family member.');
 $('#friendList').innerHTML=fr.map(personCard).join('')||empty('Add a friend or mentor.');
 $('#dutyList').innerHTML=data.familyTasks.map(f=>`<div class="trow p-medium ${f.done?'done':''}"><input class="check" type="checkbox" data-fam="${esc(f.id)}" ${f.done?'checked':''}><div class="row-main"><div class="ttitle">${esc(f.title)}</div><div class="tmeta">${f.who?`<span class="badge c-rose"><svg class="i" aria-hidden="true"><use href="#i-users"/></svg> ${esc(f.who)}</span>`:''}${f.due?`<span class="badge c-gray">${fmt(f.due)}</span>`:''}</div>${f.note?`<div class="tnote">${esc(f.note)}</div>`:''}</div><button class="x" data-del="familyTasks:${esc(f.id)}">×</button></div>`).join('')||empty('No family plans yet.');
 $('#bdayList').innerHTML=[...bd.sort((a,b)=>a.d.localeCompare(b.d)).map(x=>`<div class="row"><span class="emoji-box c-rose"><svg class="i" aria-hidden="true"><use href="#i-gift"/></svg></span><div class="row-main"><div class="rt">${esc(x.p.name)}</div><div class="rs">${fmt(x.d)} · in ${diff(pd(x.d),today)} days</div></div></div>`),...data.occasions.filter(o=>o.date>=todayS).map(o=>`<div class="row"><span class="emoji-box c-gold"><svg class="i" aria-hidden="true"><use href="#i-tree-pine"/></svg></span><div class="row-main"><div class="rt">${esc(o.title)}</div><div class="rs">${fmt(o.date)}</div></div></div>`)].join('')||empty('No birthdays in the next 60 days.');
 $$('[data-misc]').forEach(t=>t.value=data.misc[t.dataset.misc]||'');
}

function renderDreams(){
 $('#dreamGrid').innerHTML=data.dreams.map((d,i)=>`<div class="dream c-${['lilac','rose','green','peach','sky','gold'][i%6]}"><div style="display:flex;justify-content:space-between"><span class="big">${ic(d.emoji)}</span><button class="x" data-del="dreams:${esc(d.id)}">×</button></div><h3>${esc(d.title)}</h3><div class="tags" style="margin:0"><span class="badge">${esc(d.category)}</span><span class="badge c-gray">by ${d.year}</span></div><div class="tiny" style="margin-top:4px"><svg class="i" aria-hidden="true"><use href="#i-message-circle"/></svg> ${esc(d.why||'')}</div>${bar(d.progress,'rose')}<input type="range" min="0" max="100" value="${d.progress}" data-slide="dreams:${esc(d.id)}"><div class="tiny muted">${d.progress}% there</div>${d.nextStep?`<button class="btn small" data-dream-task="${esc(d.id)}"><svg class="i" aria-hidden="true"><use href="#i-arrow-right"/></svg> Make "${esc(d.nextStep.slice(0,28))}${d.nextStep.length>28?'…':''}" a task</button>`:''}</div>`).join('')||empty('Add your first dream.');
 const H=['This semester','1 year','3 years','5 years','10 years'];
 $('#timeline').innerHTML=H.map(h=>`<div class="tcol"><h4>${h}</h4>${data.ambitions.filter(a=>a.horizon===h).map(a=>{const st=data.ambitionSteps.filter(s=>s.ambition===a.id),dn=st.filter(s=>s.done).length;return `<div class="amb"><div style="display:flex;justify-content:space-between"><b>${ic(a.icon,'flag')} ${esc(a.title)}</b><button class="x" data-del="ambitions:${esc(a.id)}">×</button></div>${st.length?bar(dn/st.length*100):''}${st.map(s=>`<label><input type="checkbox" data-step="${esc(s.id)}" ${s.done?'checked':''}> ${esc(s.text)}</label>`).join('')}</div>`}).join('')||'<div class="tiny muted">Nothing yet</div>'}</div>`).join('');
 $('#valueChips').innerHTML=cfg.values.map(v=>`<span class="chip c-${esc(v.color)}">${esc(v.title)}</span>`).join('');
 $$('[data-misc]').forEach(t=>t.value=data.misc[t.dataset.misc]||'');
}


function renderGrowth(){
 $('#projList').innerHTML=data.communityProjects.map(p=>`<div class="person"><div class="emoji-box c-sky"><svg class="i" aria-hidden="true"><use href="#i-handshake"/></svg></div><div class="row-main"><div class="rt">${esc(p.title)}</div><div class="rs">${esc(p.role||'Contributor')} · ${esc(p.note||'')}</div>${bar(p.progress)}</div><button class="x" data-del="communityProjects:${esc(p.id)}">×</button></div>`).join('')||empty('No projects yet.');
 const hrs=data.volunteering.filter(v=>v.date>=todayS).reduce((s,v)=>s+(+v.hours||0),0);$('#volHours').textContent=hrs;
 $('#volList').innerHTML=data.volunteering.map(v=>`<div class="row"><div class="datebox"><b>${pd(v.date)?.getDate()||'—'}</b><small>${fmt(v.date,{month:'short'})}</small></div><div class="row-main"><div class="rt">${esc(v.title)}</div><div class="rs">${esc(v.role)} · ${v.hours} hours</div></div><button class="x" data-del="volunteering:${esc(v.id)}">×</button></div>`).join('')||empty('No volunteering planned.');
 $('#skillList').innerHTML=data.skills.map((s,i)=>`<div class="row"><span class="emoji-box c-lilac"><svg class="i" aria-hidden="true"><use href="#i-wrench"/></svg></span><div class="row-main"><div class="rt">${esc(s.title)} <span class="tiny muted">${s.progress}%</span></div><div class="rs">${esc(s.next)}</div>${bar(s.progress)}</div><button class="x" data-del="skills:${s.id}">×</button></div>`).join('');
 $('#oppList').innerHTML=data.opportunities.map(o=>`<div class="ucard c-peach"><span class="badge">${esc(o.kind)}</span><h3>${esc(o.title)}</h3><div class="rs">${esc(o.skills)}</div><div class="tiny">${esc(o.note)}</div><div class="note-box c-gold"><strong>Example only</strong>KES ${new Intl.NumberFormat('en-KE').format(o.estimate)} ${esc(o.unit)}</div><button class="btn small" data-save-opp="${esc(o.id)}">${data.saved.includes(o.id)?'<svg class="i" aria-hidden="true"><use href="#i-check"/></svg> Saved idea':'Save this idea'}</button></div>`).join('');
 $('#picnicList').innerHTML=data.picnics.map((p,i)=>`<div class="row"><span class="emoji-box c-green"><svg class="i" aria-hidden="true"><use href="#i-shopping-basket"/></svg></span><div class="row-main"><div class="rt">${esc(p.title)}</div><div class="rs">${fmt(p.date,{weekday:'long',month:'short',day:'numeric'})} · ${esc(p.note)}</div></div><button class="x" data-del="picnics:${p.id}">×</button></div>`).join('')||empty('No picnic planned yet.');
 $('#hobbyList').innerHTML=cfg.hobbies.map(h=>`<div class="row"><span class="emoji-box c-rose">${ic(h.icon,'flower')}</span><div class="row-main"><div class="rt">${esc(h.title)}</div><div class="rs">${esc(h.detail)}</div></div></div>`).join('');
}
function render0(){fillUnitSelects();renderHome();renderStudy();renderTodo();renderResearch();renderCalendar();renderMind();renderPeople();renderDreams();renderGrowth();$('#fUnit').value=ui.fUnit;$('#aUnit').value=ui.aUnit}

/* ---------- breathing ---------- */
const br={timer:null,running:false};
function stopBreath(silent){clearInterval(br.timer);br.running=false;const b=$('#bloom');if(b){b.style.transitionDuration='1s';b.style.transform='scale(.55)'}if($('#brLabel')){$('#brLabel').textContent=silent?'Ready when you are':'Well done';$('#brCount').textContent='·';$('#brStart').innerHTML='<svg class="i" aria-hidden="true"><use href="#i-play"/></svg> Start'}}
function startBreath(){
 stopBreath(true);const p=cfg.breathing.find(b=>b.id===ui.breath);if(!p)return;
 const seq=[['Breathe in',p.inhale,'in'],['Hold',p.hold,'h'],['Breathe out',p.exhale,'out'],['Rest',p.hold2,'h']].filter(s=>s[1]>0),target=+$('#brCycleSel').value;
 let idx=0,cycles=0;br.running=true;$('#brCycles').textContent=0;$('#brTarget').textContent=target;$('#brStart').innerHTML='<svg class="i" aria-hidden="true"><use href="#i-pause"/></svg> Running';
 const phase=()=>{const[l,s,k]=seq[idx],b=$('#bloom');let left=s;$('#brLabel').textContent=l;$('#brCount').textContent=left;if(k!=='h'){b.style.transitionDuration=s+'s';b.style.transform=k==='in'?'scale(1)':'scale(.55)'}
  br.timer=setInterval(()=>{left--;if(left>0){$('#brCount').textContent=left;return}clearInterval(br.timer);idx++;if(idx>=seq.length){idx=0;cycles++;$('#brCycles').textContent=cycles;if(cycles>=target){stopBreath(false);toast('Lovely. You finished your breathing session.');return}}phase()},1000)};
 phase();
}

/* ---------- muscle release ---------- */
const pmr={t:null,run:false};
function pmrShow(){const s=cfg.pmr[ui.pmr]||{};$('#pmrStep').textContent=`STEP ${ui.pmr+1} OF ${cfg.pmr.length}`;$('#pmrIcon').innerHTML=ic(s.icon,'leaf');$('#pmrArea').textContent=s.area||'';if(!pmr.run){$('#pmrState').textContent='Press play';$('#pmrTip').textContent=`Tense: ${s.tense||''}. Release: ${s.release||''}.`}}
function pmrStop(){clearTimeout(pmr.t);pmr.run=false;if($('#pmrPlay'))$('#pmrPlay').innerHTML='<svg class="i" aria-hidden="true"><use href="#i-play"/></svg> Guide me'}
function pmrPlay(){pmrStop();pmr.run=true;$('#pmrPlay').innerHTML='<svg class="i" aria-hidden="true"><use href="#i-pause"/></svg> Pause';const go=()=>{const s=cfg.pmr[ui.pmr];$('#pmrStep').textContent=`STEP ${ui.pmr+1} OF ${cfg.pmr.length}`;$('#pmrIcon').innerHTML=ic(s.icon,'leaf');$('#pmrArea').textContent=s.area;$('#pmrState').textContent='Tense… (5 sec)';$('#pmrTip').textContent=s.tense;pmr.t=setTimeout(()=>{$('#pmrState').textContent='Release… (10 sec)';$('#pmrTip').textContent=s.release;pmr.t=setTimeout(()=>{if(ui.pmr<cfg.pmr.length-1){ui.pmr++;go()}else{pmrStop();$('#pmrState').textContent='All done';$('#pmrTip').textContent='Notice how your body feels now.'}},10000)},5000)};go()}

/* ---------- quiet minutes ---------- */
const quiet={t:null};
const qPrompts=['Let your shoulders drop.','Notice your breath without changing it.','If thoughts come, let them float by like clouds.','Feel your feet on the floor.','Soften your jaw and forehead.','You are safe to rest here.'];
function quietStop(){clearInterval(quiet.t);quiet.t=null;$('#qTime').textContent=pad(ui.quietMin)+':00';$('#qPrompt').textContent='Pick a length, then sit, rest, and let your thoughts pass like clouds.'}
function quietStart(){quietStop();let left=ui.quietMin*60,n=0;const show=()=>{$('#qTime').textContent=pad(Math.floor(left/60))+':'+pad(left%60)};show();$('#qPrompt').textContent=qPrompts[0];quiet.t=setInterval(()=>{left--;if(left%30===0){n++;$('#qPrompt').textContent=qPrompts[n%qPrompts.length]}show();if(left<=0){clearInterval(quiet.t);quiet.t=null;$('#qPrompt').textContent='Gently return. Well done.';toast('Quiet minutes complete.')}},1000)}

/* ---------- navigation & events ---------- */
function goto(p){$$('.nav button').forEach(n=>n.classList.toggle('active',n.dataset.page===p));$$('.page').forEach(x=>x.classList.toggle('active',x.id==='page-'+p));if(p!=='mind'){stopBreath(true);pmrStop()}window.scrollTo({top:0,behavior:'smooth'})}
document.addEventListener('click',e=>{
 const g=e.target.closest('[data-page],[data-go]');if(g){goto(g.dataset.page||g.dataset.go);return}
 const tab=e.target.closest('.tab');if(tab){const grp=tab.parentElement.dataset.tabs;$$('.tab',tab.parentElement).forEach(t=>t.classList.toggle('active',t===tab));$$(`[data-pane^="${grp}:"]`).forEach(p=>p.classList.toggle('active',p.dataset.pane===`${grp}:${tab.dataset.tab}`));if(grp!=='mind'){}else{stopBreath(true);pmrStop()}return}
 const op=e.target.closest('[data-open]');if(op){$('#'+op.dataset.open).showModal();return}
 if(e.target.matches('[data-close]')){e.target.closest('dialog').close();return}
 const m=e.target.closest('[data-mood]');if(m){data.moodLog=data.moodLog.filter(x=>x.date!==todayS);data.moodLog.push({date:todayS,mood:m.dataset.mood});persist();renderHome();renderMind();toast('Check-in saved. Thanks for noticing.');return}
 const ut=e.target.closest('[data-unit-tasks]');if(ut){ui.fUnit=ut.dataset.unitTasks;ui.fStatus='open';$('#fStatus').value='open';goto('todo');renderTodo();$('#fUnit').value=ui.fUnit;return}
 const ch=e.target.closest('[data-chan]');if(ch){ui.ch=ch.dataset.chan;renderResearch();return}
 const ts=e.target.closest('[data-toggle-src]');if(ts){const p=data.posts.find(x=>x.id===ts.dataset.toggleSrc);if(p){p.status=p.status==='Read'?'To read':'Read';persist();renderResearch();renderHome()}return}
 const mv=e.target.closest('[data-move]');if(mv){const[i,d]=mv.dataset.move.split(':'),p=data.researchProjects.find(x=>x.id===i);if(p){const n=STAGES.indexOf(p.stage)+ +d;if(n>=0&&n<STAGES.length){p.stage=STAGES[n];persist();renderResearch()}}return}
 const del=e.target.closest('[data-del]');if(del){const[k,v]=del.dataset.del.split(':');if(Array.isArray(data[k])){if(/^\d+$/.test(v)&&!data[k][0]?.id)data[k].splice(+v,1);else data[k]=data[k].filter(x=>x.id!==v);if(k==='channels'){data.posts=data.posts.filter(p=>p.channel!==v)}if(k==='ambitions'){data.ambitionSteps=data.ambitionSteps.filter(s=>s.ambition!==v)}persist();render();undoToast()}return}
 const pt=e.target.closest('[data-pattern]');if(pt){ui.breath=pt.dataset.pattern;stopBreath(true);renderMind();return}
 const rc=e.target.closest('[data-reached]');if(rc){const p=data.people.find(x=>x.id===rc.dataset.reached);if(p){p.lastContact=todayS;persist();render();toast(`Lovely. Marked ${p.name} as contacted today.`)}return}
 const dt=e.target.closest('[data-dream-task]');if(dt){const d=data.dreams.find(x=>x.id===dt.dataset.dreamTask);if(d){data.tasks.unshift({id:id('t'),unit:'General',category:'Personal',priority:'medium',done:false,due:ds(addDays(7)),title:d.nextStep,notes:'From my dream: '+d.title});persist();render();toast('Added to your to-do list.')}return}
 const so=e.target.closest('[data-save-opp]');if(so){const i=so.dataset.saveOpp;data.saved=data.saved.includes(i)?data.saved.filter(x=>x!==i):[...data.saved,i];persist();renderGrowth();return}
 const qm=e.target.closest('[data-qmin]');if(qm){ui.quietMin=+qm.dataset.qmin;quietStop();renderMind();return}
});
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.matches('[data-task]')){const k=data.tasks.find(x=>x.id===t.dataset.task);if(k){k.done=t.checked;persist();render();toast(k.done?'Done. Nice work.':'Task reopened.')}}
 else if(t.matches('[data-tasknote]')){const k=data.tasks.find(x=>x.id===t.dataset.tasknote);if(k){k.notes=t.value;persist();renderTodo();toast('Notes saved.')}}
 else if(t.matches('[data-fam]')){const k=data.familyTasks.find(x=>x.id===t.dataset.fam);if(k){k.done=t.checked;persist();render()}}
 else if(t.matches('[data-step]')){const k=data.ambitionSteps.find(x=>x.id===t.dataset.step);if(k){k.done=t.checked;persist();renderDreams()}}
 else if(t.matches('[data-rq]')){data.rq[t.dataset.rq]=t.value;persist();toast('Saved.')}
 else if(t.matches('[data-misc]')){data.misc[t.dataset.misc]=t.value;persist();toast('Saved on this device.')}
 else if(t.id==='fStatus'){ui.fStatus=t.value;renderTodo()}
 else if(t.id==='fPrio'){ui.fPrio=t.value;renderTodo()}
 else if(t.id==='fUnit'){ui.fUnit=t.value;renderTodo()}
 else if(t.id==='fView'){ui.fView=t.value;renderTodo()}
 else if(t.id==='aUnit'){ui.aUnit=t.value;renderStudy()}
 else if(t.id==='brCycleSel'){$('#brTarget').textContent=t.value}
});
document.addEventListener('input',e=>{const t=e.target;if(t.matches('[data-slide]')){const[k,v]=t.dataset.slide.split(':'),o=data[k].find(x=>x.id===v);if(o){o.progress=+t.value;persist();clearTimeout(input.t);input.t=setTimeout(()=>{renderDreams();renderStudy()},300)}}else if(t.id==='capacity'){data.capacity=+t.value;persist();renderTodo()}});
const input={};
$('#btnAffirm').onclick=()=>{ui.affirm=Math.floor(Math.random()*cfg.affirmations.length);renderMind();renderHome()};
$('#brStart').onclick=()=>{if(!br.running)startBreath()};$('#brStop').onclick=()=>stopBreath(true);
$('#groundReset').onclick=()=>{$$('#groundList input').forEach(i=>{i.checked=false;if(i.type!=='checkbox')i.value=''})};
$('#pmrPrev').onclick=()=>{pmrStop();ui.pmr=Math.max(0,ui.pmr-1);pmrShow()};$('#pmrNext').onclick=()=>{pmrStop();ui.pmr=Math.min(cfg.pmr.length-1,ui.pmr+1);pmrShow()};$('#pmrPlay').onclick=()=>pmr.run?(pmrStop(),pmrShow()):pmrPlay();
$('#qStart').onclick=quietStart;$('#qStop').onclick=quietStop;

/* ---------- forms ---------- */
const forms={
 task:f=>{data.tasks.unshift({id:id('t'),unit:f.unit,category:f.category,priority:f.priority,done:false,due:f.due||'',title:f.title,notes:f.notes||''});return 'Task added. Make the first step small.'},
 note:f=>{data.notes.unshift({id:id('n'),title:f.title,text:f.text,color:f.color});return 'Note pinned.'},
 assessment:f=>{data.assessments.push({id:id('a'),type:f.type,unit:f.unit,title:f.title,date:f.date,status:'Upcoming',priority:'medium'});return 'Assessment added.'},
 learning:f=>{data.learningGoals.unshift({id:id('g'),title:f.title,area:f.area,practice:f.practice,progress:0});return 'Learning goal added.'},
 channel:f=>{const c={id:id('c'),icon:f.icon||'flask-conical',name:f.name.toLowerCase().replace(/\s+/g,'-'),topic:f.topic||'',color:f.color};data.channels.push(c);ui.ch=c.id;return 'Channel created.'},
 post:f=>{if(!ui.ch)return 'Create a channel first.';data.posts.unshift({id:id('r'),channel:ui.ch,kind:f.kind,title:f.title,text:f.text||'',link:f.link||'',date:todayS,status:f.kind==='Source'?'To read':''});return 'Posted to channel.'},
 rproj:f=>{data.researchProjects.push({id:id('rp'),title:f.title,stage:f.stage,note:f.note||'',channel:ui.ch||''});return 'Project added to the pipeline.'},
 event:f=>{data.events.push({id:id('e'),title:f.title,type:f.type,date:f.date,time:f.time||'',place:f.place||'',note:f.note||''});return 'Added to your calendar.'},
 person:f=>{data.people.push({id:id('p'),group:f.group,name:f.name,relation:f.relation,emoji:f.emoji||'smile',birthday:f.birthday||'',lastContact:todayS,every:+f.every||14,note:f.note||''});return 'Person added.'},
 famtask:f=>{data.familyTasks.unshift({id:id('f'),title:f.title,who:f.who||'',due:f.due||'',done:false,note:f.note||''});return 'Family plan saved.'},
 dream:f=>{data.dreams.unshift({id:id('d'),emoji:f.emoji||'sparkles',title:f.title,category:f.category,year:+f.year,why:f.why||'',nextStep:f.nextStep||'',progress:0});return 'Dream added. Start with one small step.'},
 ambition:f=>{const a={id:id('am'),title:f.title,horizon:f.horizon,icon:'flag'};data.ambitions.push(a);(f.steps||'').split('\n').map(s=>s.trim()).filter(Boolean).forEach(s=>data.ambitionSteps.push({id:id('s'),ambition:a.id,text:s,done:false}));return 'Ambition added.'},
 contrib:f=>{if(f.type==='Project')data.communityProjects.unshift({id:id('cp'),title:f.title,stage:'Active',role:f.role,note:f.role,progress:0});else data.volunteering.unshift({id:id('v'),title:f.title,role:f.role,date:f.date||todayS,hours:+f.hours||0});return 'Contribution added.'},
 skill:f=>{data.skills.push({id:id('sk'),title:f.title,next:f.next,progress:0});return 'Skill added.'},
 picnic:f=>{data.picnics.unshift({id:id('pc'),title:f.title,date:f.date,note:f.note||'Add details to remember.'});return 'Picnic saved.'},
 gratitude:f=>{data.gratitude.unshift({id:id('gr'),date:todayS,text:f.text});ui.gprompt++;return 'Saved. Thank you for noticing the good.'}
};
document.addEventListener('submit',e=>{const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();const h=forms[form.dataset.form];if(!h)return;const msg=h(Object.fromEntries(new FormData(form)));form.reset();form.closest('dialog')?.close();persist();render();toast(msg)});

/* ===== CRUD layer: add / edit / delete for every list ===== */
const COLORS=[['green','Plum'],['rose','Rose'],['lilac','Lilac'],['peach','Peach'],['sky','Sky blue'],['gold','Honey']];
const EMO=["flower", "heart", "sparkles", "star", "book-open", "flask-conical", "microscope", "leaf", "graduation-cap", "file-text", "flag", "target", "users", "user-round", "house", "calendar-days", "mail", "coffee", "droplet", "salad", "apple", "cake", "shield-check", "globe", "factory", "music", "sun", "moon", "briefcase", "lightbulb"];
const SC={},FRONT=['tasks','notes','posts','transactions','gratitude','dreams','familyTasks','picnics','volunteering','communityProjects','learningGoals'];
const def=(k,title,pl,get,f,d)=>SC[k]={title,pl,get,d:d||{},pre:k.slice(0,2),f:f.split(';').map(x=>{const[n,l,t]=x.split('|');return{n,l,t:t.replace('*',''),req:t.includes('*')}})};
const LB=r=>r.title||r.name||r.text||r.sense||r.area||r.mood||r.date||'(untitled)';
const SB=r=>[r.code,r.unit,r.type,r.category,r.date,r.due,r.stage,r.relation,r.sem].filter(Boolean).join(' · ');
const UF='code|Unit code|t*;title|Unit name|t*;detail|Short description|t;icon|Icon|e;color|Colour|color;lecturer|Lecturer|t;credits|Credits|n;progress|Progress %|r',UD={color:'green',icon:'book-open',credits:3,progress:0};
def('units','Unit','Units (this semester)',()=>data.units,UF,UD);
def('pastUnits','Past unit','Past-semester units',()=>data.pastUnits,UF+';sem|Semester|t',UD);
def('assessments','Assessment','Assessments',()=>data.assessments,'title|Title|t*;unit|Unit|unit;type|Type|list:assessTypes;date|Due date|d*;status|Status|s:Not started,In progress,Upcoming,Done;priority|Priority|s:high,medium,low',{status:'Upcoming',priority:'medium'});
def('tasks','Task','To-do tasks',()=>data.tasks,'title|Task|t*;unit|Unit|unit;priority|Priority|s:high,medium,low;category|Category|list:taskCats;due|Due|d;done|Done|b;notes|Notes|a',{priority:'medium',done:false});
def('notes','Note','Sticky notes',()=>data.notes,'title|Title|t*;text|Note|a*;color|Colour|color',{color:'rose'});
def('labProjects','Lab project','Lab projects',()=>data.labProjects,'title|Title|t*;stage|Stage|t;note|Note|a;progress|Progress %|r',{progress:0});
def('learningGoals','Learning goal','Learning goals',()=>data.learningGoals,'title|Goal|t*;area|Unit or area|t;practice|One small practice|t;progress|Progress %|r',{progress:0});
def('channels','Channel','Research channels',()=>data.channels,'name|Name|t*;icon|Icon|e;topic|Topic|t;color|Colour|color',{icon:'flask-conical',color:'lilac'});
def('posts','Research note','Research notes',()=>data.posts,'title|Title|t*;channel|Channel|chan;kind|Kind|list:postKinds;date|Date|d;text|Details|a;link|Link|t;status|Status|s:,To read,Read',{});
def('researchProjects','Research project','Research projects',()=>data.researchProjects,'title|Title|t*;stage|Stage|s:Idea,Reading,Planning,Doing,Writing;note|Note|t;channel|Channel|chan',{stage:'Idea'});
def('sources','Source','Trusted sources',()=>cfg.sources,'title|Name|t*;url|Link|t;desc|Description|t;icon|Icon|e',{icon:'book-open'});
def('moodLog','Mood entry','Mood history',()=>data.moodLog,'date|Date|d*;mood|Mood|mood',{});
def('gratitude','Gratitude entry','Gratitude journal',()=>data.gratitude,'date|Date|d*;text|Gratitude|a*',{});
def('people','Person','People',()=>data.people,'name|Name|t*;group|Group|s:Family,Friends & mentors;relation|Relationship|t*;emoji|Avatar|e;birthday|Birthday (MM-DD)|t;lastContact|Last contact|d;every|Check in every (days)|n;note|Note|a',{emoji:'smile',every:14,group:'Family'});
def('familyTasks','Family task','Family responsibilities',()=>data.familyTasks,'title|What|t*;who|With / for whom|t;due|Date|d;done|Done|b;note|Note|t',{done:false});
def('occasions','Occasion','Occasions',()=>data.occasions,'title|Occasion|t*;date|Date|d*',{});
def('dreams','Dream','Dreams',()=>data.dreams,'title|Dream|t*;emoji|Emoji|e;category|Category|list:dreamCats;year|Target year|n;why|Why it matters|t;nextStep|First small step|t;progress|Progress %|r',{emoji:'sparkles',year:2030,progress:0});
def('ambitions','Ambition','Ambitions',()=>data.ambitions,'title|Ambition|t*;icon|Icon|e;horizon|Horizon|s:This semester,1 year,3 years,5 years,10 years;steps|Steps (one per line)|a',{icon:'flag',horizon:'1 year'});
def('values','Value','My values',()=>cfg.values,'title|Value|t*;color|Colour|color',{color:'lilac'});
def('events','Event','Calendar events',()=>data.events,'title|Title|t*;type|Type|list:eventTypes;date|Date|d*;time|Time|tm;place|Place or link|t;note|Note|a',{});
def('volunteering','Volunteering','Volunteering',()=>data.volunteering,'title|Title|t*;role|Role / next step|t;date|Date|d;hours|Hours|n',{hours:2});
def('communityProjects','Community project','Community projects',()=>data.communityProjects,'title|Title|t*;role|Your role|t;stage|Stage|t;note|Note|t;progress|Progress %|r',{stage:'Active',progress:0});
def('skills','Skill','Skills',()=>data.skills,'title|Skill|t*;next|Next small practice|t;progress|Progress %|r',{progress:0});
def('opportunities','Opportunity','Opportunities',()=>data.opportunities,'title|Title|t*;kind|Kind|t;skills|Skills used|t;estimate|Example amount (KES)|n;unit|Per|t;note|Note|a',{estimate:0,unit:'per project'});
def('picnics','Picnic plan','Picnic plans',()=>data.picnics,'title|Plan|t*;date|Date|d*;note|Bring / remember|a',{});
def('hobbies','Hobby','Hobbies & small joys',()=>cfg.hobbies,'title|Hobby|t*;icon|Icon|e;detail|Detail|t',{icon:'flower'});
def('care','Care action','Small-care actions',()=>cfg.care,'title|Action|t*;icon|Icon|e;detail|Detail|t',{icon:'coffee'});
def('breathing','Breathing pattern','Breathing patterns',()=>cfg.breathing,'name|Name|t*;desc|Description|t;inhale|Inhale (sec)|n;hold|Hold (sec)|n;exhale|Exhale (sec)|n;hold2|Rest (sec)|n',{inhale:4,hold:0,exhale:6,hold2:0});
def('grounding','Grounding step','Grounding steps',()=>cfg.grounding,'n|How many|n;icon|Icon|e;sense|Sense (e.g. things you can SEE)|t*;prompt|Prompt|t',{n:3,icon:'eye'});
def('pmr','Muscle-release step','Muscle-release steps',()=>cfg.pmr,'area|Body area|t*;icon|Icon|e;tense|Tense|t;release|Release|t',{icon:'leaf'});
def('affirmations','Affirmation','Affirmations',()=>cfg.affirmations,'text|Affirmation|a*',{});
def('prompts','Gratitude prompt','Gratitude prompts',()=>cfg.prompts,'text|Prompt|t*',{});
[['taskCats','Task category'],['assessTypes','Assessment type'],['eventTypes','Event type'],['dreamCats','Dream category'],['postKinds','Research note kind']].forEach(([k,t])=>def(k,t,'Dropdown · '+t+'s',()=>data[k],'name|Name|t*',{}));
def('profile','Profile','My profile',()=>[{id:'me',name:profile.name,program:profile.program,term:profile.term}],'name|Your name|t*;program|Programme|t;term|Current semester|t',{});
const ensureIds=()=>{[data,cfg].forEach(o=>Object.values(o).forEach(a=>{if(Array.isArray(a))a.forEach((r,i)=>{if(r&&typeof r==='object'&&!r.id)r.id=r.code||id('x')+i})}))};
const opts=(t,cur)=>{let o;
 if(t.startsWith('s:'))o=t.slice(2).split(',').map(v=>[v,v||'— none —']);
 else if(t==='unit')o=[...data.units.map(u=>[u.code,`${u.code} · ${u.title}`]),['General','<svg class="i" aria-hidden="true"><use href="#i-pin"/></svg> General (no unit)']];
 else if(t==='chan')o=[['','— none —'],...data.channels.map(c=>[c.id,'# '+c.name])];
 else if(t==='color')o=COLORS;else if(t==='mood')o=MOODS.map(m=>[m[1],m[1]]);
 else o=data[t.slice(5)].map(r=>[r.name,r.name]);
 if(cur!=null&&cur!==''&&!o.some(x=>x[0]===cur))o.push([cur,data.pastUnits.some(u=>u.code===cur)?`${cur} (past semester)`:cur]);
 return o};
const fld=(f,v)=>{v=v??'';const a=`name="${f.n}"${f.req?' required':''}`;let i;
 if(f.t==='a')i=`<textarea class="input" ${a} rows="3">${esc(v)}</textarea>`;
 else if(f.t==='n')i=`<input class="input" type="number" step="any" ${a} value="${esc(v)}">`;
 else if(f.t==='d')i=`<input class="input" type="date" ${a} value="${esc(v)}">`;
 else if(f.t==='tm')i=`<input class="input" type="time" ${a} value="${esc(v)}">`;
 else if(f.t==='r')i=`<input type="range" min="0" max="100" name="${f.n}" value="${v||0}" style="accent-color:var(--green2)">`;
 else if(f.t==='b')i=`<input type="checkbox" class="check" name="${f.n}" ${v?'checked':''}>`;
 else if(f.t==='e')i=`<input type="hidden" ${a} value="${esc(v)}"><div class="emopick">${EMO.map(e=>`<button type="button" data-emo="${e}" title="${e}" aria-label="${e}" class="${e===v?'sel':''}">${ic(e)}</button>`).join('')}</div>`;
 else if(f.t==='t')i=`<input class="input" ${a} value="${esc(v)}">`;
 else{const lk=f.t.startsWith('list:')?f.t.slice(5):'';i=`<select class="input" ${a}${lk?` data-lk="${lk}"`:''}>${opts(f.t,v).map(o=>`<option value="${esc(o[0])}"${o[0]===v?' selected':''}>${esc(o[1])}</option>`).join('')}${lk?'<option value="__new">+ Add new value…</option>':''}</select>`}
 return `<label>${f.l}${i}</label>`};
const dlg=document.createElement('dialog');dlg.id='crud';document.body.appendChild(dlg);
let cur=null,snap='',mg='units';
function edit(k,key){const S=SC[k];if(!S)return;const rec=key?S.get().find(r=>String(r.id)===String(key)):null;cur={k,rec};
 const v=rec?{...rec}:{...S.d};if(k==='ambitions'&&rec)v.steps=data.ambitionSteps.filter(s=>s.ambition===rec.id).map(s=>s.text).join('\n');
 dlg.innerHTML=`<div class="dialog-head"><h2>${rec?'Edit':'Add'} · ${S.title}</h2><button class="btn small" type="button" data-close>Close</button></div><form class="form-grid" id="crudForm">${S.f.map(f=>fld(f,v[f.n])).join('')}<div class="form-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save <svg class="i" aria-hidden="true"><use href="#i-sparkles"/></svg></button></div></form>`;dlg.showModal()}
document.addEventListener('submit',e=>{if(e.target.id!=='crudForm')return;e.preventDefault();const S=SC[cur.k],fd=new FormData(e.target),v={};
 S.f.forEach(f=>{let x=f.t==='b'?e.target.elements[f.n].checked:fd.get(f.n);if(f.t==='n'||f.t==='r')x=(x===''||x==null)?0:+x;v[f.n]=x});
 const steps=v.steps;delete v.steps;let r=cur.rec;
 if(cur.k==='profile'){profile.name=v.name;profile.program=v.program;profile.term=v.term}
 else if(r){if(cur.k==='units'&&r.code!==v.code){[...data.tasks,...data.assessments].forEach(x=>{if(x.unit===r.code)x.unit=v.code});r.id=v.code}Object.assign(r,v)}
 else{r={id:cur.k==='units'?v.code:id(S.pre),...S.d,...v};FRONT.includes(cur.k)?S.get().unshift(r):S.get().push(r)}
 if(cur.k==='ambitions'){const old=data.ambitionSteps.filter(s=>s.ambition===r.id),L=(steps||'').split('\n').map(s=>s.trim()).filter(Boolean);data.ambitionSteps=data.ambitionSteps.filter(s=>s.ambition!==r.id).concat(L.map(t=>{const o=old.find(z=>z.text===t);return{id:o?.id||id('s'),ambition:r.id,text:t,done:!!o?.done}}))}
 dlg.close();persist();render();toast('Saved')});
const take=()=>{snap=JSON.stringify({d:data,c:cfg,p:profile})};
function undoToast(m='Removed'){const t=$('#toast');t.innerHTML=m+' <button class="undo" id="undoBtn">Undo</button>';t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),6000)}
function restore(){const s=JSON.parse(snap);[[data,s.d],[cfg,s.c],[profile,s.p]].forEach(([o,n])=>{Object.keys(o).forEach(k=>delete o[k]);Object.assign(o,n)});persist();render();toast('Brought it back')}
function rm(k,key){const S=SC[k],arr=S.get(),i=arr.findIndex(r=>String(r.id)===String(key));if(i<0)return;take();const r=arr[i];arr.splice(i,1);
 if(k==='ambitions')data.ambitionSteps=data.ambitionSteps.filter(s=>s.ambition!==r.id);if(k==='channels')data.posts=data.posts.filter(p=>p.channel!==r.id);persist();render();undoToast()}
function newSem(){const n=(prompt('Name of your new semester (e.g. Semester 1 · 2027):')||'').trim();if(!n)return;take();
 data.units.forEach(u=>data.pastUnits.push({...u,sem:profile.term||'Previous semester'}));data.units.length=0;profile.term=n;persist();render();undoToast('New semester started — old units saved under Past units.')}
const SELMAP=[['[data-form=task] [name=category]','taskCats'],['#assessmentDialog [name=type]','assessTypes'],['#eventDialog [name=type]','eventTypes'],['#dreamDialog [name=category]','dreamCats'],['[data-form=post] [name=kind]','postKinds']];
function syncSel(){SELMAP.forEach(([q,l])=>{const s=$(q);if(!s)return;const c=s.value;s.dataset.lk=l;s.innerHTML=data[l].map(r=>`<option>${esc(r.name)}</option>`).join('')+'<option value="__new">+ Add new value…</option>';if(c&&[...s.options].some(o=>o.value===c))s.value=c})}
document.addEventListener('change',e=>{const s=e.target;if(!s.matches('select')||s.value!=='__new')return;const lk=s.dataset.lk,n=(prompt('Type the new value to add to this list:')||'').trim();
 if(!n||!data[lk]){s.selectedIndex=0;return}if(!data[lk].some(r=>r.name===n))data[lk].push({id:id('o'),name:n});persist();syncSel();
 if(![...s.options].some(o=>o.value===n))s.insertBefore(new Option(n,n),s.querySelector('[value=__new]'));s.value=n;toast('Added “'+n+'”')},true);
document.addEventListener('click',e=>{if(e.target.closest('[data-del]'))take()},true);
document.addEventListener('click',e=>{const t=e.target;let b;
 if(b=t.closest('[data-edit]')){const[k,...r]=b.dataset.edit.split(':');edit(k,r.join(':'))}
 else if(b=t.closest('[data-rm]')){const[k,...r]=b.dataset.rm.split(':');rm(k,r.join(':'))}
 else if(b=t.closest('[data-add]'))edit(b.dataset.add,'');
 else if(b=t.closest('[data-manage]')){mg=b.dataset.manage;goto('manage');renderManage()}
 else if(b=t.closest('[data-restore]')){const i=data.pastUnits.findIndex(u=>u.id===b.dataset.restore);if(i>-1){const[u]=data.pastUnits.splice(i,1);delete u.sem;data.units.push(u);persist();render();toast('Unit is back in this semester')}}
 else if(b=t.closest('[data-emo]')){b.closest('label').querySelector('input').value=b.dataset.emo;b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('sel',x===b))}
 else if(t.id==='undoBtn')restore();
 else if(t.closest('[data-sem]'))newSem();
 else if(t.id==='mgAdd')edit(mg,'')});
$('#mgSel').addEventListener('change',e=>{mg=e.target.value;renderManage()});
function renderManage(){const sel=$('#mgSel');sel.innerHTML=Object.entries(SC).map(([k,s])=>`<option value="${k}">${esc(s.pl)} (${s.get().length})</option>`).join('');sel.value=mg;const S=SC[mg];
 $('#mgAdd').style.display=mg==='profile'?'none':'';
 $('#mgList').innerHTML=S.get().map(r=>`<div class="row"><span class="emoji-box c-${esc(r.color||'green')}">${ic(r.icon||r.emoji,'gift')}</span><div class="row-main"><div class="rt">${esc(LB(r))}</div><div class="rs">${esc(SB(r))}</div></div>${mg==='pastUnits'?`<button class="btn small" data-restore="${esc(r.id)}"><svg class="i" aria-hidden="true"><use href="#i-undo-2"/></svg> Restore</button>`:''}<button class="x" data-edit="${mg}:${esc(r.id)}" title="Edit"><svg class="i" aria-hidden="true"><use href="#i-pencil"/></svg></button>${mg==='profile'?'':`<button class="x" data-rm="${mg}:${esc(r.id)}" title="Delete">×</button>`}</div>`).join('')||empty('Nothing here yet. Tap “+ Add new”.')}
function decorate(){
 $$('[data-del]').forEach(b=>{if(b.previousElementSibling?.dataset.edit)return;if(!SC[b.dataset.del.split(':')[0]])return;b.insertAdjacentHTML('beforebegin',`<button class="x" data-edit="${esc(b.dataset.del)}" title="Edit"><svg class="i" aria-hidden="true"><use href="#i-pencil"/></svg></button>`)});
 const card=(el,k,key)=>{if(el.nextElementSibling?.classList.contains('cardacts'))return;el.insertAdjacentHTML('afterend',`<div class="cardacts"><button class="btn small" data-edit="${k}:${esc(key)}"><svg class="i" aria-hidden="true"><use href="#i-pencil"/></svg> Edit</button><button class="btn small" data-rm="${k}:${esc(key)}"><svg class="i" aria-hidden="true"><use href="#i-trash-2"/></svg> Delete</button></div>`)};
 $$('[data-slide]').forEach(el=>{const[k,v]=el.dataset.slide.split(':');if(k==='learningGoals'||k==='labProjects')card(el,k,v)});
 $$('[data-unit-tasks]').forEach(el=>card(el,'units',el.dataset.unitTasks));
 $$('[data-save-opp]').forEach(el=>card(el,'opportunities',el.dataset.saveOpp));
 [['#hobbyList','hobbies','+ Add / edit hobbies'],['#careList','care','+ Add / edit care actions'],['#valueChips','values','+ Add / edit values'],['#srcGrid','sources','+ Add / edit sources'],['#patterns','breathing','+ Add / edit patterns'],['#groundList','grounding','+ Add / edit steps'],['#bdayList','occasions','+ Add / edit occasions'],['#moodLog','moodLog','<svg class="i" aria-hidden="true"><use href="#i-pencil"/></svg> Mood history'],['#gratList','prompts','<svg class="i" aria-hidden="true"><use href="#i-pencil"/></svg> Gratitude prompts'],['#affirmBox','affirmations','+ Add / edit affirmations'],['.pmr-card','pmr','+ Add / edit steps']].forEach(([q,k,t])=>{const c=$(q);if(c&&!c.nextElementSibling?.dataset.manage)c.insertAdjacentHTML('afterend',`<button class="btn small mg" data-manage="${k}">${t}</button>`)})}
let dt;new MutationObserver(()=>{clearTimeout(dt);dt=setTimeout(decorate,30)}).observe($('#app'),{childList:true,subtree:true});
function render(){ensureIds();syncSel();render0();$('#whoPill').textContent=(profile.program||'')+' · '+(profile.term||'');renderManage()}
ensureIds();

/* ---------- export / reset / auth ---------- */
if($('#btnXml'))$('#btnXml').onclick=()=>{const doc=document.implementation.createDocument('','studentWorkspace');const root=doc.documentElement;for(const[k,v]of Object.entries({...data,...cfg,profile})){if(Array.isArray(v)){const g=doc.createElement(k);v.forEach(it=>{const e=doc.createElement(k.replace(/s$/,'')||'item');if(typeof it==='object')for(const[a,val]of Object.entries(it))e.setAttribute(a,String(val));g.appendChild(e)});root.appendChild(g)}else if(v&&typeof v==='object'){const e=doc.createElement(k);for(const[a,val]of Object.entries(v))e.setAttribute(a,String(val));root.appendChild(e)}}const blob=new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(doc)],{type:'application/xml'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='fieldnotes-my-data.xml';a.click();URL.revokeObjectURL(a.href);toast('Your data was downloaded.')};
if($('#btnReset'))$('#btnReset').onclick=async()=>{if(!confirm('Delete everything in your planner? This cannot be undone.'))return;restore();persist();await flush();enter()};
function restore(){const p=JSON.parse(pristine),name=profile.name;for(const[t,v]of[[data,p.data],[cfg,p.cfg],[profile,p.profile]]){Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,v)}profile.name=name}
function enter(){$('#login').classList.add('hidden');$('#app').classList.remove('hidden');$('#todayText').textContent=new Intl.DateTimeFormat('en',{weekday:'long',day:'numeric',month:'long'}).format(today);$('#avatar').textContent=(profile.name||'F')[0].toUpperCase();render()}
let owner='';
function start(t,session){
 token=t;
 try{sessionStorage.setItem(AUTH,t)}catch{}
 // keep edits that could not be saved when the same person signs back in
 if(dirty&&owner===session.name&&version===session.version){enter();flush();return}
 owner=session.name;version=session.version;dirty=false;blocked=false;
 profile.name='';restore();
 if(session.state){const s=JSON.parse(session.state);Object.assign(data,s.data);Object.assign(cfg,s.cfg);Object.assign(profile,s.profile)}
 if(!profile.name)profile.name=session.name;
 ensureIds();status('Saved');enter();
}
function leave(){token='';try{sessionStorage.removeItem(AUTH)}catch{}stopBreath(true);pmrStop();quietStop();$$('dialog[open]').forEach(d=>d.close());$('#app').classList.add('hidden');showAuth('loginForm');$('#login').classList.remove('hidden');$('#loginPass').value=''}
$('#btnLogout').onclick=async()=>{await flush();if((dirty||saving)&&!confirm('Some changes are not saved yet. Sign out anyway?'))return;const t=token;dirty=false;leave();restore();server('logout',t).catch(()=>{})};

function showAuth(id){$$('form.auth',$('#login')).forEach(f=>f.classList.toggle('hidden',f.id!==id));$('#loginErr').textContent=''}
$$('[data-auth]').forEach(b=>b.onclick=()=>showAuth(b.dataset.auth));
function onSubmit(sel,fn){$(sel).addEventListener('submit',async e=>{e.preventDefault();const b=$('button:not([type=button])',e.target),err=$(sel==='#passForm'?'#passErr':'#loginErr');b.disabled=true;err.textContent='';try{await fn(err)}catch(x){err.textContent='Could not reach the server. Try again.'}b.disabled=false})}
onSubmit('#loginForm',async err=>{const r=await server('login',$('#loginUser').value,$('#loginPass').value);if(r.ok){$('#loginPass').value='';start(r.token,r.session)}else err.textContent=r.error});
onSubmit('#forgotForm',async err=>{const r=await server('requestReset',$('#forgotUser').value);showAuth('resetForm');err.textContent=r.message});
onSubmit('#resetForm',async err=>{const r=await server('confirmReset',$('#forgotUser').value,$('#resetCode').value,$('#resetPass').value);if(!r.ok){err.textContent=r.error;return}$('#resetForm').reset();showAuth('loginForm');err.textContent=r.message});
$('#btnPass').onclick=()=>{$('#passForm').reset();$('#passErr').textContent='';$('#passDialog').showModal()};
$('#passClose').onclick=()=>$('#passDialog').close();
onSubmit('#passForm',async err=>{const r=await server('changePassword',token,$('#passOld').value,$('#passNew').value);if(r.ok){$('#passDialog').close();toast('Password updated.')}else err.textContent=r.error});
let old='';try{old=sessionStorage.getItem(AUTH)||''}catch{}
if(old)server('resume',old).then(r=>{if(r.ok)start(old,r.session);else try{sessionStorage.removeItem(AUTH)}catch{}}).catch(()=>{});
})();