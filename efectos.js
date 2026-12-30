/* Efectos de los movimientos (curas, mejoras, obstáculos, impactos retardados) y plantilla de 10 criaturas. */

const isSupport=a=>a.dano===0;
const forAllies=a=>a.cura>0||(!!a.bstat&&a.bto==='aliados');
const OBS={muro:['🌳','Arbusto que corta el paso'],cura:['💚','Zona curativa'],dano:['🌵','Zarzas que dañan'],stat:['🌀','Zona que altera estadísticas']};
const idxB=u=>S.battle.units.indexOf(u);
const signed=n=>(n>0?'+':'')+n;

/* ---------- mejoras temporales ---------- */
// no se acumulan sobre la misma estadística: la nueva sustituye a la anterior
function addMod(t,a){
  t.mods=(t.mods||[]).filter(m=>m.stat!==a.bstat);
  t.mods.push({stat:a.bstat,pct:+a.bpct,until:t.turns+ +a.bdur});
  log_(`→ ${tag(t)}: +${a.bpct}% de ${BSTATS[a.bstat]} durante ${a.bdur} turnos.`);
}
const expireMods=u=>{u.mods=(u.mods||[]).filter(m=>m.until>u.turns)};
function heal(t,n,why=''){
  const h=Math.min(t.maxhp-t.hp,n);t.hp+=h;log(`→ ${tag(t)} recupera ${h} PS${why}.`);
}

/* ---------- obstáculos ---------- */
const trapAt=(c,r)=>S.battle.traps?.[c+','+r];
// un muro necesita una casilla vacía; el resto, una por la que se pueda pasar
const canPlace=(a,p)=>inside(p)&&!['roca','foso'].includes(tile(p.c,p.r))&&!(a.obs==='muro'&&(tile(p.c,p.r)||unitAt(p.c,p.r)));
function removeTrap(k){
  if(S.battle.traps[k].kind==='muro')delete S.battle.arena.tiles[k];
  delete S.battle.traps[k];
}
function placeTraps(a,cells){
  const B=S.battle;B.traps??={};let n=0;
  for(const p of cells){
    if(!canPlace(a,p))continue;
    const k=p.c+','+p.r;
    if(B.traps[k])removeTrap(k);
    if(a.obs==='muro'){if(!canPlace(a,p))continue;B.arena.tiles[k]='roca'}
    B.traps[k]={kind:a.obs,val:+a.oval,stat:a.ostat,self:+a.oself,by:B.current,round:B.round+ +a.odur,name:a.nombre};n++;
  }
  if(n)log(`${OBS[a.obs][0]} ${esc(a.nombre)} ocupa ${n} ${n>1?'casillas':'casilla'} durante ${a.odur} turnos.`);
}
// duran hasta que vuelve a tocarle a quien los puso, tantas rondas después
function expireTraps(){
  const B=S.battle;
  for(const[k,t]of Object.entries(B.traps||{}))if(B.round>t.round||(B.round===t.round&&B.current===t.by))removeTrap(k);
}
// efecto de pisar un obstáculo (una vez por turno y casilla); true si termina el combate
function trapTouch(u){
  const t=trapAt(u.c,u.r);if(!t||!u.hp||t.kind==='muro')return false;
  const mark=u.turns+':'+u.c+','+u.r;if(u.trapMark===mark)return false;u.trapMark=mark;
  if(idxB(u)===t.by&&t.self>0){heal(u,t.self,` con ${esc(t.name)}`);return false}
  if(t.kind==='cura')heal(u,t.val,` con ${esc(t.name)}`);
  else if(t.kind==='dano')return hurt(u,t.val,esc(t.name));
  return false;
}
const trapPct=(u,k)=>{
  if(u.maxhp===undefined||!S.battle)return 0;
  const t=trapAt(u.c,u.r);
  return t?.kind==='stat'&&t.stat===k&&!(idxB(u)===t.by&&t.val<0)?t.val:0;
};

/* ---------- impactos retardados ---------- */
const pendingCells=()=>new Set((S.battle.pending||[]).flatMap(p=>p.cells.map(x=>x.c+','+x.r)));
// cae al empezar el turno de quien lo lanzó; true si termina el combate
function resolvePending(){
  const B=S.battle,u=current(),mine=(B.pending||[]).filter(p=>p.by===B.current);
  B.pending=(B.pending||[]).filter(p=>p.by!==B.current&&B.units[p.by].hp>0);
  for(const p of mine){
    log(`⚡ Cae ${esc(p.a.nombre)} de ${tag(u)}.`);
    for(const cell of p.cells){const t=unitAt(cell.c,cell.r);if(t)hit(u,p.a,t)}
    checkWinner(u);
    if(B.winner!==null)return true;
  }
  return false;
}
function checkWinner(u){
  const B=S.battle,alive=t=>B.units.some(x=>x.team===t&&x.hp>0);
  if(!alive(1-u.team))B.winner=u.team;else if(!alive(u.team))B.winner=1-u.team;
}
// resuelve la carta una vez elegidas las casillas
function applyMove(u,a,targets,cells){
  const B=S.battle;
  if(a.retardo){
    (B.pending??=[]).push({by:B.current,a,cells});
    log('→ La zona queda marcada: el impacto caerá al empezar su próximo turno.');return;
  }
  if(a.dano===0)targets=targets.filter(t=>!t.doll); // a los muñecos no se les cura ni se les mejora
  if(a.dano>0){for(const t of targets)hit(u,a,t)}
  else if(a.cura>0)for(const t of targets){const before=t.hp;heal(t,+a.cura);stat(u).heal=(stat(u).heal||0)+t.hp-before}
  if(a.bstat){
    if(a.dano===0&&a.bto==='aliados')for(const t of targets){addMod(t,a);if(t!==u)stat(u).buff=(stat(u).buff||0)+1}
    else if(u.hp)addMod(u,a);
  }
  if(a.escudo>0){u.shield=+a.escudo;log(`→ ${tag(u)} queda protegido: ${a.escudo}% de absorber el próximo golpe.`)}
  if(a.obs)placeTraps(a,cells);
}

/* ---------- en la carta: contra quién es efectiva ---------- */
function vsLine(u,a){
  if(!(a.dano>0))return '';
  const foes=(S.sport?S.match:S.battle).units.filter(x=>x.team!==u.team&&(x.maxhp===undefined||x.hp>0));
  const line=(list,color)=>list.length?`<span style="color:var(${color});font-weight:600">${list.map(x=>esc(x.nombre)).join(', ')}</span>`:'';
  const out=[line(foes.filter(x=>factor(a.elem,x.tipos)>1),'--good'),line(foes.filter(x=>factor(a.elem,x.tipos)<1),'--hit')].filter(Boolean);
  return out.length?`<span style="display:block;font-size:11px;margin-top:3px">${out.join(' · ')}</span>`:'';
}

/* ---------- fútbol: cartas de apoyo ---------- */
// las curas quitan el debilitamiento; obstáculos y señuelos no tienen efecto en este modo
const fbSupport=a=>isSupport(a)&&!a.obs&&!a.escudo;
function supportTargets(u,a){
  if(!forAllies(a))return[u];
  const range=baseRange(a);
  if(a.area==='anillo')return M().units.filter(x=>x.team===u.team&&dist(u,x)<=1);
  return M().units.filter(x=>x.team===u.team&&dist(u,x)<=range);
}
function footballSupport(i){
  const m=M(),u=cur(),k=m.sel;if(typeof k!=='number')return;
  const a=cardOf(u,k),t=U(i);
  if(!fbSupport(a)||cost(a)>u.energy||!supportTargets(u,a).includes(t))return;
  const list=a.area==='anillo'?supportTargets(u,a):a.area==='zona'?m.units.filter(x=>x.team===u.team&&dist(x,t)<=a.radio):[t];
  spend(u,k,0);m.used++;flog(`${tag(u)} usa ${esc(a.nombre)}.`);
  for(const x of list){
    let helped=false;
    if(a.cura>0&&x.down){x.down=false;helped=true;flog(`→ ${tag(x)} se recupera.`)}
    if(a.bstat){addMod(x,a);helped=true}
    if(helped&&x!==u)stat(u).buff=(stat(u).buff||0)+1;
  }
  afterCard();render();
}
function supportPanel(u,a){
  const list=supportTargets(u,a);
  return `<div class="row" style="margin-top:8px">${a.area==='anillo'?`<button class="main" data-fb="support" data-v="${idx(u)}">Usar ${esc(a.nombre)}</button>`
    :list.map(x=>`<button data-fb="support" data-v="${idx(x)}">${face(x)} ${x===u?'Usar en mí':'Usar en '+esc(x.nombre)}</button>`).join('')}</div>
    ${a.cura>0?'<p class="muted">En fútbol no hay PS: la cura quita el debilitamiento 💫.</p>':''}`;
}

/* ---------- plantilla ---------- */
(()=>{
  const VKEY='arena-hex-plantilla';
  let done=false;try{done=localStorage.getItem(VKEY)==='2'}catch(e){}
  if(done)return;
  if(!passive('p_nerv'))passives.push({id:'p_nerv',nombre:'Nerviosismo',cond:'siempre',umbral:25,clima:'lluvia',terreno:'lago',efecto:'moverbonus',elem:'propio',stat:'ataque',val:1});

  // nombre, daño, clase, alcance, tipo, esfuerzo y efectos
  const add=(id,nombre,dano,tipo,alcance,elem,esfuerzo,extra={})=>{
    if(!move(id))moves.push(fill({id,nombre,dano,tipo,alcance,elem,esfuerzo,cartas:3,...extra}));return id};
  const buff=(bstat,extra={})=>({bstat,bpct:25,bdur:2,bto:'aliados',...extra});
  const NEW=[
   {id:'c5',nombre:'Curandera',tipos:['Planta','Místico'],icono:'🧝',s:[144,30,55,62,80,3,40],movs:[
     add('n_savia','Savia curativa',0,'distancia',3,'Planta',4,{cura:40}),
     add('n_polen','Polen sanador',0,'distancia',3,'Planta',5,{cura:22,area:'zona',radio:1}),
     add('n_liana','Látigo de liana',26,'cuerpo',1,'Planta',3),
     add('n_destello','Destello místico',26,'distancia',4,'Místico',4)]},
   {id:'c6',nombre:'Pájaro',tipos:['Aire'],icono:'🦅',s:[108,75,38,20,35,5,130],pasiva:'p_nerv',movs:[
     add('n_picotazo','Picotazo',28,'cuerpo',1,'Aire',3),
     add('n_picado','Picado',30,'cuerpo',1,'Aire',5,{area:'asalto',avance:3}),
     add('n_ala','Ala cortante',22,'cuerpo',1,'Aire',4,{area:'arco'}),
     add('n_rasante','Vuelo rasante',22,'cuerpo',1,'Neutro',4,{area:'asalto',avance:4})]},
   {id:'c7',nombre:'Rata eléctrica',tipos:['Eléctrico'],icono:'🐀',s:[99,25,42,88,50,3,124],movs:[
     add('n_chispa','Chispazo',24,'distancia',5,'Eléctrico',3),
     add('n_rayol','Rayo perforante',26,'distancia',6,'Eléctrico',5,{area:'linea'}),
     add('n_rayoa','Rayo anunciado',42,'distancia',5,'Eléctrico',5,{area:'zona',radio:1,retardo:'1'}),
     add('n_calambre','Calambrazo',30,'distancia',4,'Eléctrico',4)]},
   {id:'c8',nombre:'Diablillo',tipos:['Oscuro'],icono:'😈',s:[135,92,30,50,36,3,86],bd0:2,movs:[
     add('n_aranazo','Arañazo sombrío',30,'cuerpo',1,'Oscuro',4),
     add('n_vampiro','Mordida vampírica',26,'cuerpo',1,'Oscuro',4,{roba:30}),
     add('n_muneco','Muñeco de sombra',0,'cuerpo',1,'Oscuro',3,{escudo:50}),
     add('n_tridente','Tridente',24,'cuerpo',1,'Neutro',4,{area:'atraviesa'})]},
   {id:'c9',nombre:'Horno',tipos:['Artificial'],icono:'♨️',s:[180,30,100,30,91,1,20],movs:[
     add('n_brasas','Brasas vivas',0,'distancia',3,'Artificial',3,buff('ataque')),
     add('n_chapa','Chapa templada',0,'distancia',3,'Artificial',4,buff('defensa',{area:'zona',radio:1})),
     add('n_caldera','Caldera a presión',0,'distancia',3,'Artificial',3,buff('atqEsp')),
     add('n_portazo','Portazo',24,'cuerpo',1,'Artificial',3)]},
   {id:'c10',nombre:'Jardinero',tipos:['Planta'],icono:'🧑‍🌾',s:[144,62,50,62,49,3,48],movs:[
     add('n_tijera','Tijeretazo',28,'cuerpo',1,'Planta',3),
     add('n_semillas','Lluvia de semillas',24,'distancia',3,'Planta',4),
     add('n_zarzal','Zarzal',0,'distancia',3,'Planta',4,{area:'zona',radio:1,obs:'dano',oval:15,odur:3,oself:10}),
     add('n_seto','Seto espinoso',0,'distancia',3,'Planta',3,{obs:'muro',odur:2})]}];

  const set=(x,[hp,ataque,defensa,atqEsp,defEsp,pasos,velocidad])=>Object.assign(x,{hp,ataque,defensa,atqEsp,defEsp,pasos,velocidad,fase:'f3',nivel:55,hp15:true});
  // las cuatro originales, reequilibradas conservando movimientos, mazos y pasiva
  for(const[id,s]of[['d1',[189,65,80,35,52,2,20]],['d2',[135,60,46,68,48,3,58]],['d3',[135,80,49,25,42,4,80]],['d4',[117,30,40,90,74,2,80]]]){
    const x=mon(id);if(x)set(x,s);
  }
  for(const{s,...x}of NEW)if(!mon(x.id))monsters.push(set({pasiva:'p1',mazos:[],...x},s));
  save();savePassives();
  try{localStorage.setItem(VKEY,'2')}catch(e){}
})();
