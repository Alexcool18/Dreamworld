/* Presupuestos de criaturas, botón de atrás, estadísticas con MVP y draft del 3c3 competitivo. */

/* ---------- puntos ---------- */
const FASES={f1:['Primera fase',100],f2:['Segunda fase',120],f3:['Tercera fase',140],leg:['Legendario',160],libre:['Libre',Infinity]};
const POR_NIVEL=4, NIVEL_MAX=100, PS_PUNTO=2.25, VEL_PUNTO=2, COSTE_PASO=15;
const coste=x=>Math.round((+x.hp||0)/PS_PUNTO+(+x.ataque||0)+(+x.defensa||0)+(+x.atqEsp||0)+(+x.defEsp||0)+(+x.velocidad||0)/VEL_PUNTO+(+x.pasos||0)*COSTE_PASO);
const nivelDe=x=>Math.min(NIVEL_MAX,Math.max(1,Math.round(+x.nivel)||1));
const presupuesto=x=>(FASES[x.fase]||FASES.libre)[1]+(nivelDe(x)-1)*POR_NIVEL;
const costeText=x=>{const max=presupuesto(x),n=coste(x);
  return max===Infinity?`Puntos usados: <b>${n}</b> (sin límite).`:`Puntos usados: <b class="${n>max?'tb':''}">${n} / ${max}</b>${n>max?` · te pasas ${n-max}`:` · quedan ${max-n}`}.`};
const faseLine=x=>`<div class="muted">${(FASES[x.fase]||FASES.libre)[0]} · nivel ${nivelDe(x)} · ${coste(x)} puntos</div>`;

/* ---------- botón de atrás ---------- */
// pantalla anterior de cada menú; las partidas no lo tienen (se salen con «Abandonar»)
function backTarget(){
  const fija={rival:'mode',mode:'home',edit:'home',info:'home',creatures:'edit',moves:'edit',arenas:'edit',pasivas:'edit',editor:'creatures',mazos:'creatures',arenaEditor:'arenas',pasivaEditor:'pasivas',draft:'rival',deploy:'arenaPick',fRules:'arenaPick'};
  const s=S.screen;
  if(s==='team')return S.team?'team0':S.sport?'mode':'rival';
  if(s==='loadout')return S.comp?'draft':'team'+S.slot.t;
  if(s==='arenaPick')return S.comp?'draft':'team1';
  if(s==='moveEditor')return S.back;
  if(s==='mazoEditor')return S.deckBack;
  if(s==='fDeploy'){const m=S.match;return m.period===1&&!m.turn&&!m.score[0]&&!m.score[1]?'fRules':null}
  return fija[s]||null;
}
const backButton=()=>S.screen!=='mode'&&!S.ver&&backTarget()?`<div style="margin-bottom:10px"><button data-${S.screen[0]==='f'?'fb':'act'}="goback">← Atrás</button></div>`:'';
function goBack(){
  const t=backTarget();if(!t)return;
  if(S.screen==='deploy')S.battle=null;
  if(S.screen==='fDeploy')S.match=null;
  if(t.startsWith('team')&&t.length===5){S.team=+t[4];S.screen='team'}else S.screen=t;
  S.confirmDel=null;scrollTo(0,0);render();
}

/* ---------- estadísticas y MVP ---------- */
const stat=u=>u.st??={dmg:0,ko:0,clash:0,save:0,goal:0,assist:0,heal:0,buff:0};
const puntos=u=>{const s=stat(u);return Math.floor(s.dmg/10)+Math.floor((s.heal||0)/10)+5*(s.buff||0)+10*s.ko+5*s.clash+10*s.save+25*s.goal+10*s.assist};
function statsTable(units,winner,football){
  const list=[...units].sort((a,b)=>puntos(b)-puntos(a)||(b.team===winner)-(a.team===winner));
  const cols=football?[['goal','Goles'],['assist','Asist.'],['save','Atajadas'],['clash','Choques'],['buff','Apoyos']]:[['dmg','Daño'],['ko','KO'],['heal','Curado'],['buff','Mejoras']];
  return `<h3 style="margin-top:14px">👑 MVP: ${tag(list[0])} (${puntos(list[0])} puntos)</h3>
  <div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%;text-align:center">
   <tr><th style="text-align:left">Criatura</th>${cols.map(c=>`<th style="padding:2px 6px">${c[1]}</th>`).join('')}<th>Puntos</th></tr>
   ${list.map(u=>`<tr style="border-top:1px solid var(--line)"><td style="text-align:left;padding:4px 0">${tag(u)}</td>${cols.map(c=>`<td>${stat(u)[c[0]]||0}</td>`).join('')}<td><b>${puntos(u)}</b></td></tr>`).join('')}</table></div>
  <p class="muted">${football?'5 por choque ganado, 10 por atajada, 25 por gol, 10 por asistencia y 5 por cada apoyo a un compañero.':'1 punto por cada 10 PS de daño y por cada 10 PS curados, 10 por derribo (KO) y 5 por cada mejora dada a un aliado.'}</p>`;
}

/* ---------- 3c3 competitivo ---------- */
const DRAFT_MIN=10, PICK_ORDER=[0,1,1,0,0,1]; // A elige 1.º, 4.º y 5.º; B, 2.º, 3.º y 6.º
function startDraft(){
  S.comp=true;S.sport=false;S.size=3;S.picks=[[],[]];S.draftC={first:Math.random()<.5?0:1,bans:[],order:[]};
  S.screen='draft';scrollTo(0,0);
}
// a quién le toca y si veta o elige; null cuando el draft ha terminado
function draftTurn(){
  const d=S.draftC,first=d.first;
  if(d.bans.length<4)return{ban:true,team:d.bans.length%2?1-first:first};
  if(d.order.length<6)return{ban:false,team:PICK_ORDER[d.order.length]?1-first:first};
  return null;
}
function draftScreen(){
  const d=S.draftC,t=draftTurn(),name=id=>`${face(mon(id))} ${esc(mon(id).nombre)}`;
  const banned=d.bans.map((id,i)=>({id,team:i%2?1-d.first:d.first}));
  const column=team=>`<div class="card" style="margin:0"><h3 class="${team?'tb':'ta'}">${nombreLado(team)}${team===d.first?' (empieza)':''}</h3>
    <div class="muted">Vetos: ${banned.filter(b=>b.team===team).map(b=>name(b.id)).join(', ')||'—'}</div>
    ${S.picks[team].map((q,i)=>`<div class="row" style="margin-top:6px"><b>${name(q.id)}</b>${t?'':`<button data-act="loadout" data-t="${team}" data-i="${i}">🎒 ${esc(deckOf(mon(q.id),q.deck).nombre)} · objetos ${itemCount(q)}/${SLOTS}</button>`}</div>`).join('')}</div>`;
  const taken=new Set([...d.bans,...S.picks.flat().map(q=>q.id)]);
  if(S.ver&&t){const x=S.ver,banned_=d.bans.includes(x),used=taken.has(x);
    return `<h2 class="${t.team?'tb':'ta'}">Jugador ${t.team+1}: ${t.ban?'veta':'elige'}</h2>`+sheet('data-act="draft"',t.ban?'Vetar':'Fijar',used,banned_?'Está vetada.':used?'Ya está elegida.':'')}
  return `<div class="card"><h2 ${t?`class="${t.team?'tb':'ta'}"`:''}>${t?(esBot(t.team)?`🤖 El bot está ${t.ban?'vetando':'eligiendo'}…`:`Jugador ${t.team+1}: ${t.ban?'veta una criatura':'elige una criatura'}`):'Equipos listos'}</h2>
    <p class="muted">Cada jugador veta 2. Después, quien empieza elige 1.º, 4.º y 5.º, y el otro 2.º, 3.º y 6.º.</p>
    <div class="row">${d.bans.length?'<button data-act="draftundo">Deshacer</button>':''}${t?'':'<button class="main" data-act="go" data-v="arenaPick">Siguiente: arena</button>'}</div></div>
   <div class="grid">${column(0)}${column(1)}</div>
   ${t&&!esBot(t.team)?portraits(x=>d.bans.includes(x.id)?{n:'Vetada',cls:'off'}:taken.has(x.id)?{n:'Elegida',cls:'off'}:{n:'',cls:''}):''}`;
}
function draftClick(id){
  const t=draftTurn();if(!t)return;
  if(t.ban)S.draftC.bans.push(id);
  else{S.picks[t.team].push({id,items:{}});S.draftC.order.push(t.team)}
}
function draftUndo(){
  const d=S.draftC;
  if(d.order.length)S.picks[d.order.pop()].pop();else d.bans.pop();
}
