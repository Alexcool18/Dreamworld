/* ---------- pantalla de combate: arena arriba y «mesa» abajo, todo sin deslizar ---------- */
const puedeMover=B=>B.moves===0||(B.moves===1&&!B.used);
const puedeCarta=B=>B.used<PERTURN&&B.moves<2;
const quedaObjeto=u=>u.bag.some(s=>!s.used&&!itemBlocked(u,s.k));
function pasar(){const B=S.battle;setPhase(3);B.menu=quedaObjeto(current())?null:'accion'}
// tocar tu criatura abre o cierra sus opciones de movimiento; devuelve true si el toque era para eso
function tocarCriatura(c,r){
  const B=S.battle,u=current();
  if(u.c!==c||u.r!==r||B.phase!==1)return false;
  if(B.mode==='belt')return false;
  if(typeof B.mode==='number'&&affected(u,cardMove(u,u.hand[B.mode]),{c,r}))return false; // carta que se usa sobre uno mismo
  B.mode=B.mode==='move'||!puedeMover(B)?null:'move';B.aim=null;B.power=0;B.info=false;render();return true;
}
const rendido=()=>{const B=S.battle,t=S.screen==='deploy'?deploying()?.team:current().team;return S.bot?0:t};
/* ---------- Vudú: muñecos que trasladan el daño a la criatura copiada ---------- */
const muñecoVivo=d=>d.hp>0&&S.battle.units[d.of].hp>0;
const huecosVudu=u=>neighbors(u.c,u.r).filter(p=>!unitAt(p.c,p.r)&&!['roca','foso'].includes(tile(p.c,p.r))&&trapAt(p.c,p.r)?.kind!=='muro');
function crearMuneco(of,c,r){
  const B=S.battle,u=current(),x=B.units[of],hp=Math.max(1,Math.round(x.maxhp*.25));
  (B.dolls??=[]).push({doll:true,of,by:B.current,round:B.round,left:4,id:x.id,icono:x.icono,team:x.team,nombre:'Muñeco de '+x.nombre,
    tipos:[...x.tipos],ataque:x.ataque,defensa:x.defensa,atqEsp:x.atqEsp,defEsp:x.defEsp,pasos:x.pasos,velocidad:x.velocidad,
    hp,maxhp:hp,c,r,buffs:{},mods:[],turns:0,movs:[],pasiva:''});
  log(`${tag(u)} crea un 🪆 muñeco de ${tag(x)}.`);
}
function clickVudu(c,r){
  const B=S.battle,u=current(),v=B.vudu,o=unitAt(c,r);
  if(v.of===null){if(o&&!o.doll){v.of=B.units.indexOf(o);render()}return}
  if(!huecosVudu(u).some(p=>p.c===c&&p.r===r))return;
  u.bag[v.n].used=true;B.bonus=true;B.mode=null;crearMuneco(v.of,c,r);endTurn();
}
function hitDoll(u,a,d){
  const x=S.battle.units[d.of],dmg=damageOf(u,a,d),lost=Math.min(d.hp,dmg),real=Math.min(x.hp,lost);
  d.hp-=lost;x.hp-=real;
  if(x.team!==u.team){stat(u).dmg+=real;if(!x.hp)stat(u).ko++}
  log(`→ 🪆 ${tag(d)} recibe ${dmg}: ${tag(x)} pierde ${real} PS.${d.hp?'':' El muñeco queda debilitado.'}${x.hp?'':` <b>${esc(x.nombre)} cae derrotado.</b>`}`);
  if(x.team===u.team)return;
  for(const pct of[a.drain?50:0,a.roba>0?+a.roba:0])if(pct&&u.hp){const h=Math.min(u.maxhp-u.hp,Math.round(real*pct/100));if(h){u.hp+=h;log(`→ ${tag(u)} recupera ${h} PS.`)}}
}
// dura los 3 turnos siguientes de quien lo creó (o 3 rondas, si este cae antes)
function expireDolls(fin){
  const B=S.battle;
  B.dolls=(B.dolls||[]).filter(d=>{
    if(!muñecoVivo(d))return false;
    if(fin&&idxB(fin)===d.by)d.left--;
    if(d.left>0&&B.round<=d.round+3)return true;
    log(`El 🪆 ${tag(d)} desaparece.`);return false;
  });
}

function combateClick(act,d){
  const B=S.battle;if(!B)return false;
  if(act==='info'){B.info=!B.info;B.rendir=false;if(B.info&&!turnoBot()){B.mode=null;B.aim=null;B.power=0}}
  else if(act==='ver2'){B.ver=B.ver===d.v?null:d.v}
  else if(act==='pasar'){B.info=false;B.rendir=false;
    if(B.phase!==3)pasar();
    else if(B.mode==='vudu'){B.mode=null;B.vudu=null}
    else if(B.menu&&quedaObjeto(current())){B.menu=null;B.mode=null;B.aim=null}
    else{setPhase(1);B.menu=null}}
  else if(act==='vudude'){B.vudu.of=+d.v}
  else if(act==='menu2'){B.menu=d.v||null;B.mode=null;B.aim=null}
  else if(act==='rendir')B.rendir=true;
  else if(act==='norendir')B.rendir=false;
  else if(act==='sirendir'){const t=rendido();if(t===undefined)return false;
    B.winner=1-t;B.surrender=t;B.ver=null;B.info=false;B.mode=null;B.botVe=null;S.screen='battle';
    log(`<b>${S.bot?'Te has rendido':`El equipo ${t+1} se rinde`}.</b>`)}
  else return false;
  return true;
}

/* ---------- piezas ---------- */
const arenaZona=(mapa,encima='')=>{const p=S.battle.arena.paisaje;
  return `<div class="pz" ${PAISAJES[p]?`style="background-image:url(paisaje-${p}.jpg)"`:''}>
    <div class="view" id="view"><div style="--z:${S.zoom||1}">${mapa}</div></div>
    <button class="clima" data-act="ver2" data-v="clima" aria-label="Clima y terreno">${WEATHER[S.battle.arena.clima].i}</button>${encima}</div>`};
function ventana(){
  const B=S.battle,v=B.ver;if(!v)return '';
  const vida=t=>B.units.filter(x=>x.team===t).map(x=>`<div class="fila">${tag(x)} ${x.tipos.map(chip).join(' ')} <span class="muted">${x.hp}/${x.maxhp} PS${x.hp?' · esfuerzo '+x.energy:''}${x.hp&&effects(x)?' · '+effects(x):''}</span><div class="bar"><i style="width:${100*x.hp/x.maxhp}%;background:var(${t?'--b':'--a'})"></i></div></div>`).join('');
  const orden=()=>{const vivos=l=>l.filter(i=>B.units[i].hp>0),li=(l,n=0)=>l.map((i,k)=>`<div class="fila">${k+1+n}. ${tag(B.units[i])} <span class="muted">equipo ${B.units[i].team+1} · vel ${Math.round(eff(B.units[i],'velocidad'))}</span></div>`).join('');
    const todos=B.units.map((u,i)=>i).filter(i=>B.units[i].hp>0).sort((a,b)=>eff(B.units[b],'velocidad')-eff(B.units[a],'velocidad')||B.units[b].tie-B.units[a].tie);
    return S.screen==='deploy'?`<b>Orden al empezar</b>${li(todos)}`:`<b>Ronda ${B.round}: quedan</b>${li([B.current,...vivos(B.queue)])}<b>Ronda siguiente</b>${li(todos)}`};
  const[titulo,cuerpo]={cronica:['📜 Crónica',B.log.map(l=>`<div>${l}</div>`).join('')||'Aún no ha pasado nada.'],
    orden:['⏱️ Jerarquía de turnos',orden()],vida:['❤️ Vida',vida(0)+'<hr>'+vida(1)+(B.dolls||[]).filter(muñecoVivo).map(d=>`<div class="fila">🪆 ${tag(d)} <span class="muted">${d.hp}/${d.maxhp} PS</span></div>`).join('')],
    clima:['Clima y terreno',legend(B.arena)]}[v];
  return `<div class="ventana"><div class="cabeza"><b>${titulo}</b><button data-act="ver2" data-v="${v}" aria-label="Cerrar">✕</button></div><div class="cuerpo">${cuerpo}</div></div>`;
}
const botonesInfo=puedeRendir=>{const B=S.battle,t=rendido();
  if(B.rendir)return `<div class="huecos"><div class="aviso">${S.bot?'¿Seguro que te rindes?':`¿Seguro que se rinde el equipo ${t+1}?`}</div><button class="carta roja" data-act="sirendir">🏳️<b>Sí, rendirse</b></button><button class="carta" data-act="norendir"><b>No</b></button></div>`;
  return `<div class="huecos">${[['cronica','📜','Crónica'],['orden','⏱️','Jerarquía de turnos'],['vida','❤️','Vida']].map(([k,i,n])=>`<button class="carta ${B.ver===k?'on':''}" data-act="ver2" data-v="${k}">${i}<b>${n}</b></button>`).join('')}
    <button class="carta" data-act="rendir" ${puedeRendir?'':'disabled'}>🏳️<b>Rendirse</b></button></div>`};
const retrato=u=>`<div class="avatar ${u.team?'eb':'ea'}">${FOTOS.has(u.id)?`<img src="cara-${u.id}.jpg" alt="${esc(u.nombre)}">`:`<span>${esc(u.icono)}</span>`}</div>`;
function ficha(u){
  const barra=(txt,n,max,color,cl)=>`<div class="medidor ${cl}"><i style="width:${100*n/max}%;background:${color}"></i><span>${txt} ${n}/${max}</span></div>`;
  return `<div class="datos">${retrato(u)}
    <div class="nombre ${u.team?'tb':'ta'}">${esc(u.nombre)}</div>
    ${u.maxhp===undefined?'':barra('PS',u.hp,u.maxhp,u.team?'#d0552f':'#2f7fd0','ps')}
    ${u.energy===undefined?'':barra('Esfuerzo',u.energy,ENERGY,'#c99b1d','es')}
    <div class="tipos">${u.tipos.map(chip).join('')}</div>
    <div class="cifras"><div>${u.maxhp===undefined?'':`PS ${u.maxhp} · `}Def ${u.defensa} · Def esp ${u.defEsp}</div><div>Pasos ${u.pasos} · Vel ${u.velocidad} · Atq ${u.ataque} · Atq esp ${u.atqEsp}</div></div></div>`;
}
function cartaBoton(u,card,k){
  const B=S.battle,a=cardMove(u,card);
  const alcance=a.area?CORTO[a.area]+(a.area==='zona'?' '+a.radio:''):a.tipo==='distancia'?'alc. '+a.alcance:'';
  return `<button class="carta mano ${B.mode===k?'on':''}" data-act="mode" data-v="${k}" style="--el:${a.elem==='Neutro'?'#8a8276':COLOR[a.elem]}" ${puedeCarta(B)&&cost(a)<=u.energy?'':'disabled'} title="${esc(a.nombre)}">
    <b>${esc(a.nombre)}</b><span class="dato">${a.dano===0?'✨ apoyo':(a.tipo==='cuerpo'?'⚔️ ':'🏹 ')+(a.dano+(B.mode===k&&boostable(a)?FUERZA*(B.power||0):0))}${a.esfuerzo!==undefined?' · ⚡'+a.esfuerzo:''}</span>
    <span class="dato">${a.elem}${alcance?' · '+alcance:''}${effectText(a)}</span><span class="vs">${vsLine(u,a)}</span></button>`;
}
function mano(u){
  const B=S.battle,n=Math.max(MAXHAND,u.hand.length),next=u.deck[0];
  return `<div class="huecos">${u.hand.map((c,k)=>cartaBoton(u,c,k)).join('')}${Array.from({length:n-u.hand.length},(_,i)=>`<div class="hueco">${i?'':`<span>Mazo ${u.deck.length}${next?.seen?`<br>Siguiente: ${esc(cardMove(u,next).nombre)}`:''}</span>`}</div>`).join('')}</div>`;
}
// resumen corto para que quepa en la carta (el texto completo está en Info del juego)
const CORTAS={descanso:'Recuperas 5% de PS',proteger:'+10% defensas, −1 paso',guardia:'+7% ataques, +1 paso',recarga:'Recuperas más esfuerzo',foco:'Dos seguidos: +1 carta',pocion:'Recuperas 25% de PS',vudu:'Muñeco contiguo a ti'};
function menuPasar(u){
  const B=S.battle;
  const op=(attrs,icono,nombre,texto,off,on)=>`<button class="carta ${on?'on':''}" ${attrs} ${off?'disabled':''}>${icono}<b>${esc(nombre)}</b><span class="dato">${texto}</span></button>`;
  if(!B.menu)return `<div class="huecos">${op('data-act="menu2" data-v="accion"','✨','Acción','Foco, descanso…')}${op('data-act="menu2" data-v="objeto"','🎒','Objeto',`Te quedan ${u.bag.filter(s=>!s.used).length}`)}</div>`;
  if(B.mode==='vudu'&&B.vudu.of===null)return `<div class="huecos">${B.units.map((x,i)=>x.hp>0?`<button class="carta elegir ${x.team?'eb':'ea'}" data-act="vudude" data-v="${i}">${face(x)}<b>${esc(x.nombre)}</b></button>`:'').join('')}</div>`;
  if(B.menu==='objeto')return `<div class="huecos">${u.bag.map((s,n)=>{const it=ITEMS[s.k];return s.used?'':op(`data-act="use" data-v="${n}" title="${esc(it.d)}"`,it.i,it.n,CORTAS[s.k]||it.d,itemBlocked(u,s.k),(B.mode==='belt'&&B.belt===n)||(B.mode==='vudu'&&B.vudu.n===n))}).join('')}</div>`;
  const p=passive(u.pasiva),propia=p&&p.cond==='bonus'&&p.efecto!=='moverbonus';
  return `<div class="huecos">${Object.entries(BONUS).map(([k,x])=>op(`data-act="bonus" data-v="${k}" title="${esc(x.d)}"`,x.i,x.n,CORTAS[k]||x.d,k==='descanso'&&u.hp===u.maxhp)).join('')}
    ${canNerve(u)?op('data-act="nerve"','🐦',p.nombre,'Moverte otra vez',false,B.mode==='nerve'):''}
    ${propia?op('data-act="ability"','✨',p.nombre,passiveText(p),passiveLeft(u)<=0):''}
    ${op('data-act="end"','⏹️','Nada','Terminar el turno')}</div>`;
}
// ayuda y opciones de lo que esté seleccionado, a un lado de la arena
function lateral(u){
  const B=S.battle;let h='';
  if(B.mode==='move'||B.mode==='nerve')h=`<b>👣 Movimiento</b><div>Toca el destino.</div><div><span class="key" style="background:var(--mv)"></span>${eff(u,'pasos')} pasos</div>${Array.from({length:Math.min(EXTRA,u.energy)},(_,i)=>`<div><span class="key" style="background:var(--m${i+1})"></span>+${i+1} (⚡${i+1})</div>`).join('')}`;
  else if(B.mode==='vudu')h=`<b>🪆 Vudú</b><div>${B.vudu.of===null?'Elige a quién copiar (abajo o en el tablero).':`Muñeco de ${esc(B.units[B.vudu.of].nombre)}: toca una casilla marcada junto a ti.`}</div>`;
  else if(B.mode==='belt')h='<b>Protocinturón</b><div>Toca la línea para elegir dirección y vuelve a tocar para confirmar.</div>';
  else if(typeof B.mode==='number'){
    const a=cardMove(u,u.hand[B.mode]),fuerza=boostable(a)&&a.dano>0;
    const ayuda=DASH.includes(a.area)?`Toca la línea para elegir dirección y vuelve a tocar para confirmar${a.area==='asalto'?', o toca al enemigo':''}.`
      :a.dano===0?(a.obs?'Toca una casilla marcada.':!forAllies(a)?'Toca tu propia casilla.':'Toca a un aliado (o a ti).')+(a.area&&a.area!=='anillo'?' Dos toques para confirmar.':'')
      :a.area?(a.area==='anillo'?'Toca una casilla marcada.':'Toca para ver la zona y otra vez para confirmar.')+' También daña a tus aliados.':'Toca al objetivo.';
    h=`<b>${esc(a.nombre)}</b>${fuerza?`<div class="fuerzas">${[1,2,3].map(n=>`<button data-act="power" data-v="${n}" class="${B.power===n?'on':''}" ${cost(a)+n<=u.energy?'':'disabled'}>+${n*FUERZA} daño ⚡${n}</button>`).join('')}</div>`:''}
      <div>${ayuda}${a.retardo?' Caerá al empezar tu próximo turno.':''}${maxExtra(u,a)?` Amarillo a rojo: alcance extra, ⚡1 por casilla.`:''}</div>`;
  }
  return h?`<div class="lateral">${h}</div>`:'';
}
const mesa=(fichaHtml,botones,cartas)=>`<div class="mesa"><div class="orla"></div>${fichaHtml}<div class="fila2"><div class="mandos">${botones}</div>${cartas}</div></div>`;

/* ---------- pantallas ---------- */
function battle(){
  const B=S.battle,u=current();
  if(B.winner!==null){
    const s=B.surrender;
    return `<div id="combate">${arenaZona(board())}<div class="final"><div class="card">
      <h2 class="${B.winner?'tb':'ta'}">${S.bot?(B.winner?'🤖 ¡Gana el bot!':'¡Has ganado al bot!'):`¡Gana el equipo ${B.winner+1}!`}</h2>
      ${s===undefined?'':`<p class="muted">🏳️ ${S.bot?'Te has rendido':`El equipo ${s+1} se ha rendido`}.</p>`}
      <div class="row"><button class="main" data-act="start">Revancha</button><button data-act="menu">Volver al menú</button></div>${statsTable(B.units,B.winner,false)}
      <details><summary>Crónica</summary><div class="muted">${B.log.map(l=>`<div>${l}</div>`).join('')}</div></details></div></div></div>`;
  }
  const bot=turnoBot(),ef=effects(u);
  const cartas=B.info?botonesInfo(true)
    :bot?`<div class="huecos bot">${panelBot(u)}</div>`
    :B.phase===3?menuPasar(u):mano(u);
  const mandos=`<button data-act="info" class="${B.info?'on':''}">Info</button>
    <button data-act="pasar" ${bot||(B.phase===3&&!puedeMover(B)&&!puedeCarta(B)&&B.mode!=='vudu'&&!(B.menu&&quedaObjeto(u)))?'disabled':''}>${B.phase===3&&!bot?'Volver':'Pasar'}</button>`;
  const estado=[bot?'':B.used?`Cartas ${B.used}/${PERTURN}`:'',!bot&&B.moves?'Ya te has movido':'',ef].filter(Boolean).join(' · ');
  const guia=!bot&&B.phase===1&&B.mode===null&&!B.moves&&!B.used?'<div class="guia">Toca tu criatura para moverte, o una carta</div>':'';
  return `<div id="combate">${arenaZona(board(),(estado?`<div class="estado">${estado}</div>`:'')+guia+(bot?'':lateral(u))+ventana())}
    ${mesa(ficha(u),mandos,cartas)}</div>`;
}
function deploy(){
  const B=S.battle,u=deploying(),open=openArea(B.arena);let h='',units='';
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
    if(!hay(B.arena,c,r))continue;
    const[x,y]=center(c,r),t=tile(c,r),z=zoneOf(c,r),o=unitAt(c,r);
    let cl='hex tx'+(t?' t-'+t:z>=0?' z'+z:'');
    if(u&&!esBot(u.team)&&z===u.team&&!o&&open.has(c+','+r))cl+=' free';
    h+=tex(t,x,y,B.arena,c+','+r)+`<polygon class="${cl}" points="${points(x,y)}" data-c="${c}" data-r="${r}"/>`;
    if(o)units+=`<g class="unit">${token(o,x,y,30)}</g>`;
  }
  const mandos=`<button data-act="info" class="${B.info?'on':''}">Info</button><button data-act="undo" ${B.placed.length?'':'disabled'}>Deshacer</button>`;
  const cartas=B.info?botonesInfo(!!u)
    :!u?'<div class="huecos"><button class="carta empezar" data-act="fight"><b>⚔️ Empezar combate</b></button></div>'
    :esBot(u.team)?`<div class="huecos bot"><h3>🤖 El bot está colocando a ${esc(u.nombre)}…</h3></div>`
    :`<div class="huecos">${B.units.map((x,i)=>x.team===u.team&&x.c<0?`<button data-act="choose" data-v="${i}" class="carta elegir ${x===u?'on':''}">${face(x)}<b>${esc(x.nombre)}</b></button>`:'').join('')}</div>`;
  const texto=u&&!esBot(u.team)?`<div class="guia">${S.bot?'':`Jugador ${u.team+1}: `}coloca a ${esc(u.nombre)} en una casilla marcada</div>`:'';
  return `<div id="combate">${arenaZona(svg(h+units,'',B.arena.forma),texto+ventana())}
    ${mesa(u?ficha({...u,energy:undefined}):'<div class="datos"><div class="nombre">Todo listo</div></div>',mandos,cartas)}</div>`;
}

/* ---------- zoom en combate: amplía desde el centro de lo que se ve (vale también con la pantalla girada) ---------- */
function zoomCombate(z){
  const v=document.getElementById('view');if(!v)return;
  const inner=v.firstElementChild,fx=(v.scrollLeft+v.clientWidth/2)/inner.offsetWidth,fy=(v.scrollTop+v.clientHeight/2)/inner.offsetHeight;
  S.zoom=Math.max(1,Math.min(3,z));inner.style.setProperty('--z',S.zoom);
  v.scrollLeft=fx*inner.offsetWidth-v.clientWidth/2;v.scrollTop=fy*inner.offsetHeight-v.clientHeight/2;
}
