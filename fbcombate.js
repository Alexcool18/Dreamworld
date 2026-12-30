/* ---------- fútbol con la misma interfaz que el combate (sin PS) ---------- */
const fbMueve=m=>m.moves===0||(m.moves===1&&!m.used);
const fbJuegaCarta=m=>m.used<PERTURN&&m.moves+(m.walk?1:0)<2;
function fbPasar(){const m=M();m.phase=3;m.moving=false;m.sel=null;m.aim=false;m.target=null;m.menu=quedaObjeto(cur())?null:'accion'}
// sin movimientos ni cartas, se abre directamente «Pasar»
function fbLibre(){const m=M();m.phase=1;if(!fbMueve(m)&&!fbJuegaCarta(m))fbPasar()}
// tocar tu criatura empieza o cierra su movimiento
function fbTocarCriatura(c,r){
  const m=M(),u=cur();
  if(m.first||m.phase!==1||u.c!==c||u.r!==r||m.sel==='belt')return false;
  m.info=false;m.target=null;m.bend=null;
  if(m.moving){if(m.walk)endMove();else m.moving=false}
  else if(fbMueve(m)){m.moving=true;m.walk=0;m.sel=null;m.aim=false}
  render();return true;
}
// equipo al que le toca decidir ahora (el que puede rendirse)
function fbDecide(){
  const m=M();
  if(S.screen==='fDeploy'){const u=placing();return u?u.team:m.kickTeam}
  if(S.screen==='fPens'){const P=m.pens;if(P.n<12)return PEN_ORDER[P.n];return U(P.slots[P.i%6][P.stage?'k':'s']).team}
  const p=m.prompt;
  if(p)return U(p.type==='clash'?(p.stage?p.d:p.a):p.u).team;
  return thrower().team;
}
function fbMandos(act,d){
  const m=S.match;if(!m)return false;
  if(act==='info'){m.info=!m.info;m.rendir=false}
  else if(act==='ver2')m.ver=m.ver===d.v?null:d.v;
  else if(act==='pasar'){
    m.info=false;m.rendir=false;
    if(m.phase!==3){if(m.walk)endMove();fbPasar()}
    else{
      if(!m.nerveSpent){m.nerve=false;m.moving=false}
      if(m.menu&&quedaObjeto(cur())){m.menu=null;m.sel=null;m.aim=false}
      else if(!m.nerveSpent){m.phase=1;m.menu=null;m.sel=null;m.aim=false}
    }
  }
  else if(act==='menu2'){m.menu=d.v;m.sel=null;m.aim=false}
  else if(act==='rendir')m.rendir=true;
  else if(act==='norendir')m.rendir=false;
  else if(act==='sirendir'){
    const t=fbDecide();
    Object.assign(m,{over:true,surrender:t,prompt:null,shot:null,first:null,ver:null,info:false,moving:false,sel:null,aim:false,bend:null});
    flog(`<b>El equipo ${t+1} se rinde.</b>`);S.screen='fMatch';
  }
  else return false;
  return true;
}

/* ---------- piezas ---------- */
const roster=()=>[0,1].map(t=>M().units.filter(u=>u.team===t).map(u=>`<div class="fila">${tag(u)} ${u.tipos.map(chip).join(' ')} <span class="muted">ATQ ${u.ataque} · DEF ${u.defensa} · esfuerzo ${u.energy}${u.down?' · 💫 debilitado':''}${isKeeper(u)?' · 🧤 portero':''}${holder()===u?' · ⚽':''}${effects(u)?' · '+effects(u):''}</span></div>`).join('')).join('<hr>');
const fbZona=(marks,encima='')=>{const m=M();
  return `<div class="pz" ${PAISAJES[m.paisaje]?`style="background-image:url(paisaje-${m.paisaje}.jpg)"`:''}>
    <div class="view" id="view"><div style="--z:${S.zoom||1}">${field(marks)}</div></div>
    <button class="clima" data-fb="ver2" data-v="clima" aria-label="Clima y terreno">${WEATHER[m.clima].i}</button>${fbMarcador()}${encima}${fbVentana()}</div>`};
// Marcador: goles a cada lado y, si el partido va por tiempo, la ronda en medio
function fbMarcador(){
  const m=M(),porTiempo=m.rules.mode!=='goals';
  const medio=m.pens?`<b>${m.pens.goals[0]}-${m.pens.goals[1]}</b><small>Penaltis</small>`
    :porTiempo?`<b>${m.turn}/${periodLength()}</b><small>${m.period===3?'Prórroga':m.period+'ª parte'}</small>`:'';
  const lado=t=>`<span class="gol g${t}" aria-label="Equipo ${t+1}: ${m.score[t]}">${m.score[t]}</span>`;
  return `<div class="marcador${medio?'':' junto'}">${lado(0)}${medio?`<span class="medio">${medio}</span>`:''}${lado(1)}</div>`;
}
function fbVentana(){
  const m=M(),v=m.ver;if(!v)return '';
  const orden=()=>{const li=(l,n=0)=>l.map((i,k)=>`<div class="fila">${k+1+n}. ${tag(U(i))} <span class="muted">equipo ${U(i).team+1} · vel ${Math.round(eff(U(i),'velocidad'))}</span></div>`).join('');
    const todos=m.units.map((u,i)=>i).sort((a,b)=>eff(U(b),'velocidad')-eff(U(a),'velocidad')||U(b).tie-U(a).tie);
    return S.screen==='fMatch'?`<b>Ronda ${m.round}: quedan</b>${li([m.current,...m.queue])}<b>Ronda siguiente</b>${li(todos)}`:`<b>Orden de la ronda</b>${li(todos)}`};
  const[titulo,cuerpo]={cronica:['📜 Crónica',m.log.map(l=>`<div>${l}</div>`).join('')||'Aún no ha pasado nada.'],
    orden:['⏱️ Jerarquía de turnos',orden()],equipos:['👥 Equipos',roster()],clima:['Clima y terreno',fieldLegend()]}[v];
  return `<div class="ventana"><div class="cabeza"><b>${titulo}</b><button data-fb="ver2" data-v="${v}" aria-label="Cerrar">✕</button></div><div class="cuerpo">${cuerpo}</div></div>`;
}
function fbBotonesInfo(){
  const m=M();
  if(m.rendir)return `<div class="huecos"><div class="aviso">¿Seguro que se rinde el equipo ${fbDecide()+1}?</div><button class="carta roja" data-fb="sirendir">🏳️<b>Sí, rendirse</b></button><button class="carta" data-fb="norendir"><b>No</b></button></div>`;
  return `<div class="huecos">${[['cronica','📜','Crónica'],['orden','⏱️','Jerarquía de turnos'],['equipos','👥','Equipos']].map(([k,i,n])=>`<button class="carta ${m.ver===k?'on':''}" data-fb="ver2" data-v="${k}">${i}<b>${n}</b></button>`).join('')}
    <button class="carta" data-fb="rendir">🏳️<b>Rendirse</b></button></div>`;
}
const fbFicha=(u,energia=true)=>ficha({...u,maxhp:undefined,energy:energia?u.energy:undefined,
  nombre:u.nombre+(M().ball&&holder()&&idx(holder())===idx(u)?' ⚽':'')+(M().placed&&isKeeper(u)?' 🧤':'')});
const fbMesa=(u,cartas,boton,energia)=>mesa(u?fbFicha(u,energia):`<div class="datos"><div class="nombre">${M().pens?'Penaltis':'Saque'}</div></div>`,
  `<button data-fb="info" class="${M().info?'on':''}">Info</button>${boton}`,M().info?fbBotonesInfo():cartas);
const fbOpcion=(attrs,icono,nombre,texto='',off=false,on=false,cl='')=>`<button class="carta ${cl} ${on?'on':''}" ${attrs} ${off?'disabled':''}>${icono}<b>${esc(nombre)}</b>${texto?`<span class="dato">${texto}</span>`:''}</button>`;
const huecos=(cartas,cl='')=>`<div class="huecos ${cl}">${cartas}</div>`;
function fbCartas(u,act,sel,fuerza,activa,extra=''){
  const cartas=u.hand.map((c,k)=>{const a=cardOf(u,k),on=sel===k,
      alcance=a.area?CORTO[a.area]+(a.area==='zona'?' '+a.radio:''):a.tipo==='distancia'?'alc. '+a.alcance:'';
    return `<button class="carta mano ${on?'on':''}" data-fb="${act}" data-v="${k}" style="--el:${a.elem==='Neutro'?'#8a8276':COLOR[a.elem]}" ${activa(a)?'':'disabled'}>
      <b>${esc(a.nombre)}</b><span class="dato">${a.dano===0?'✨ apoyo':(a.tipo==='cuerpo'?'⚔️ ':'🏹 ')+(a.dano+(on&&boostable(a)?FUERZA*(fuerza||0):0))}${a.esfuerzo!==undefined?' · ⚡'+a.esfuerzo:''}</span>
      <span class="dato">${a.elem}${alcance?' · '+alcance:''}${effectText(a)}</span><span class="vs">${vsLine(u,a)}</span></button>`}).join('');
  const vacios=Math.max(0,MAXHAND-u.hand.length-(extra?extra.split('<button').length-1:0));
  return huecos(cartas+extra+Array.from({length:vacios},(_,i)=>`<div class="hueco">${i?'':`<span>Mazo ${u.deck.length}</span>`}</div>`).join(''));
}
const fbFuerzas=(u,a,n)=>a&&boostable(a)&&a.dano>0?`<div class="fuerzas">${[1,2,3].map(i=>`<button data-fb="force" data-v="${i}" class="${n===i?'on':''}" ${cost(a)+i<=u.energy?'':'disabled'}>+${i*FUERZA} daño ⚡${i}</button>`).join('')}</div>`:'';
const fbEfecto=()=>{const m=M();return `<div class="fuerzas"><button data-fb="curve" data-v="0" class="${m.curve?'':'on'}">➡️ Sin efecto</button><button data-fb="curve" data-v="1" class="${m.curve?'on':''}">↪️ Con efecto</button></div>
  <div>${!m.curve?'Toca una casilla de la línea para tirar recto.':m.bend?'Toca la casilla marcada otra vez para tirar recto, o una línea verde para darle rosca.':'Toca dónde quieres que gire y después el destino.'}${m.curve&&m.noTurn?' <b class="tb">Dentro de la portería el balón no gira.</b>':''}</div>`};
const fbLado=h=>h?`<div class="lateral">${h}</div>`:'';

/* ---------- lo que hay que decidir: choques, pases, atajadas y turnos ---------- */
// elegir carta (o ninguna) para un choque, una atajada o un penalti
function fbSelector(u,titulo,ayuda,usar,pasarDe,fn,extra=''){
  const m=M(),a=m.pick===null||m.pick===undefined?null:cardOf(u,m.pick);
  return{u,lado:`<b class="${u.team?'tb':'ta'}">${titulo}</b><div>${ayuda}</div>${fbFuerzas(u,a,m.force)}`,
    cartas:fbCartas(u,'pick',m.pick,m.force,c=>playable(u,c),
      fbOpcion(`data-fb="${fn}" data-v="1"`,'✅',usar,'',!a,false,'elige')+extra+fbOpcion(`data-fb="${fn}" data-v="0"`,'⏹️',pasarDe))};
}
function fbAviso(){
  const m=M(),p=m.prompt;
  if(p.type==='take'){const u=U(p.u);return{u,
    lado:`<b class="${u.team?'tb':'ta'}">Jugador ${u.team+1}: ${esc(u.nombre)} puede recibir el pase</b><div>El balón lleva ${Math.round(m.shot.power)} de potencia. De primeras sale con (esa potencia + la de tu tiro) × 0,75.</div>`,
    cartas:huecos(fbOpcion('data-fb="react" data-v="2"','⚡','Lanzar de primeras')+fbOpcion('data-fb="react" data-v="1"','🦶','Controlar')+fbOpcion('data-fb="react" data-v="0"','⏹️','Dejarlo pasar'))}}
  if(p.type==='save'){const u=U(p.u);return fbSelector(u,`Jugador ${u.team+1}: ¿atajada${isKeeper(u)?' con tu portero':''}?`,`El balón lleva <b>${Math.round(m.shot.power)}</b> de potencia, tipo ${chip(m.shot.elem)}. Atajas con defensa × daño de la carta × eficacia. La parada floja no gasta carta: tu mejor defensa × ${bareMul(u)}.`,'Atajar','No atajar','react',
    fbOpcion('data-fb="react" data-v="3"','🧤','Parada floja',`Atajada de ${bareSave(u)}`))}
  const a=U(p.a),d=U(p.d),u=p.stage?d:a,balon=holder()===u,ataca=balon||(!p.stage&&holder()!==d);
  return fbSelector(u,`${balon?'Regate':ataca?'Ataque':'Defensa'} de ${esc(u.nombre)} (jugador ${u.team+1})`,
    `Choque contra ${tag(p.stage?a:d)}${p.stage?` (usa ${esc(p.aCard.nombre)})`:' · inicias tú: ×1,15'}. Cuenta tu ${ataca?'ataque':'defensa'}. Sin carta pierdes.`,'Usar carta','Sin carta','clash');
}
function fbPrimeras(){
  const m=M(),u=thrower(),a=typeof m.sel==='number'?cardOf(u,m.sel):null;
  const total=a?Math.round((m.first.carry+atkOf(u,a)*(a.dano+FUERZA*(boostable(a)?m.power||0:0))*wmul(a.elem)*passiveDmg(u,a.elem))*.75):0;
  return{u,lado:`<b class="${u.team?'tb':'ta'}">De primeras: ${esc(u.nombre)} (jugador ${u.team+1})</b><div>Traes ${m.first.carry} de potencia.${a?` Saldrá con <b>${total}</b>.`:' Elige una carta o tira sin ella.'}</div>${a?fbFuerzas(u,a,m.power):''}${m.sel!==null?fbEfecto():''}`,
    cartas:fbCartas(u,'sel',m.sel,m.power,c=>playable(u,c),
      fbOpcion('data-fb="nocard"','👟','Sin carta',`${Math.round((m.first.carry+bestAtk(u)*F.NOCARD)*.75)} en total`,false,m.sel==='none')+fbOpcion('data-fb="keep"','🦶','Solo controlar'))};
}
function fbMenu(u){
  const m=M(),balon=holder()===u;
  if(!m.menu)return huecos(fbOpcion('data-fb="menu2" data-v="accion"','✨','Acción','Foco, proteger…')+fbOpcion('data-fb="menu2" data-v="objeto"','🎒','Objeto',`Te quedan ${u.bag.filter(s=>!s.used).length}`));
  if(m.menu==='objeto')return huecos(u.bag.map((s,n)=>{const it=ITEMS[s.k];return s.used?'':fbOpcion(`data-fb="item" data-v="${n}"`,it.i,it.n,s.k==='senuelo'?'Ganas el próximo choque con balón':s.k==='cinturon'?'Avanzas 3 y disputas el balón':it.d,itemBlocked(u,s.k),m.sel==='belt'&&m.belt===n)}).join(''));
  const p=passive(u.pasiva),propia=p&&p.cond==='bonus'&&p.efecto!=='moverbonus';
  return huecos(['proteger','guardia','recarga','foco'].map(k=>fbOpcion(`data-fb="bonus" data-v="${k}"`,BONUS[k].i,BONUS[k].n,CORTAS[k]||BONUS[k].d)).join('')
    +fbOpcion('data-fb="weak"','🥾','Pase flojo',`Potencia ${Math.round(bestAtk(u)*F.WEAK)}`,!balon,m.aim)
    +(canNerve(u)||m.nerve?fbOpcion('data-fb="nerve"','🐦',p.nombre,'Moverte otra vez',false,m.nerve):'')
    +(propia?fbOpcion('data-fb="ability"','✨',p.nombre,passiveText(p),passiveLeft(u)<=0):'')
    +fbOpcion('data-fb="end"','⏹️','Nada','Terminar el turno'));
}
function fbTurno(){
  const m=M(),u=cur(),balon=holder()===u,a=typeof m.sel==='number'?cardOf(u,m.sel):null;
  let lado='';
  if(m.moving)lado=`<b>👣 Movimiento</b><div>Avanza casilla a casilla. Toca tu criatura para terminar.</div><div>Pasos: ${m.walk>=99?'agotados':`${m.walk}/${eff(u,'pasos')}`} (+${EXTRA} a ⚡1)</div>`;
  else if(m.sel==='belt')lado='<b>Protocinturón</b><div>Toca una casilla marcada para avanzar.</div>';
  else if(m.sel==='none')lado=`<b>👟 Tiro sin carta</b>${fbEfecto()}`;
  else if(a){
    lado=`<b>${esc(a.nombre)}</b>${fbFuerzas(u,a,m.power)}`;
    if(a.dano===0)lado+=supportPanel(u,a);
    else if(DASH.includes(a.area))lado+='<div>Toca una casilla marcada para avanzar en esa dirección.</div>';
    else lado+=(balon?`<div class="fuerzas"><button data-fb="aim" class="${m.aim?'on':''}">⚽ Lanzar</button></div>`:'')
      +(m.aim?fbEfecto():`<div>${balon?'O toca a un rival marcado para chocar.':'Toca a un rival marcado para chocar; las áreas, dos toques.'}</div>`);
  }else if(m.phase===3&&m.aim)lado=`<b>🥾 Pase flojo</b>${fbEfecto()}`;
  const cartas=m.phase===3?fbMenu(u)
    :fbCartas(u,'sel',m.sel,m.power,c=>fbJuegaCarta(m)&&(playable(u,c)||(fbSupport(c)&&cost(c)<=u.energy)),
      balon?fbOpcion('data-fb="nocard"','👟','Sin carta',`Tiro de ${Math.round(bestAtk(u)*F.NOCARD)}`,!fbJuegaCarta(m),m.sel==='none'):'');
  return{u,lado,cartas};
}

/* ---------- pantallas ---------- */
function fbFinal(win,pens){
  const m=M(),s=m.surrender;
  return `<div class="final"><div class="card"><h2 class="${win===1?'tb':'ta'}">${win<0?'Empate':`¡Gana el equipo ${win+1}${pens?' en los penaltis':''}!`}</h2>
    ${s===undefined?'':`<p class="muted">🏳️ El equipo ${s+1} se ha rendido.</p>`}
    <div class="row"><button class="main" data-fb="rematch">Revancha</button><button data-fb="quit">Volver al menú</button></div>${statsTable(m.units,win,true)}
    <details><summary>Crónica</summary><div class="muted">${m.log.map(l=>`<div>${l}</div>`).join('')}</div></details></div></div>`;
}
function fMatch(){
  const m=M();
  if(m.over){const win=m.surrender!==undefined?1-m.surrender:m.score[0]===m.score[1]?-1:m.score[0]>m.score[1]?0:1;
    return `<div id="combate">${fbZona({})}${fbFinal(win)}</div>`}
  const v=m.prompt?fbAviso():m.first?fbPrimeras():fbTurno(),u=v.u,propio=!m.prompt&&!m.first;
  const atascado=m.phase===3&&m.nerveSpent&&!(m.menu&&quedaObjeto(cur()));
  const forzado=m.phase===3&&!fbMueve(m)&&!fbJuegaCarta(m)&&!(m.menu&&quedaObjeto(cur()));
  const boton=`<button data-fb="pasar" ${!propio||atascado||forzado?'disabled':''}>${propio&&m.phase===3?'Volver':'Pasar'}</button>`;
  const estado=[propio&&m.used?`Cartas ${m.used}/${PERTURN}`:'',propio&&m.moves?'Ya te has movido':'',u.down?'💫 Debilitado':'',effects(u)].filter(Boolean).join(' · ');
  const guia=propio&&m.phase===1&&!m.moving&&m.sel===null&&!m.moves&&!m.used?`<div class="guia">${m.kicking?'Saque: t':'T'}oca tu criatura para moverte, o una carta</div>`:'';
  return `<div id="combate">${fbZona(marksFor(),(estado?`<div class="estado">${estado}</div>`:'')+guia+fbLado(v.lado))}${fbMesa(u,v.cartas,boton)}</div>`;
}
function fDeploy(){
  const m=M(),u=placing(),marks={};
  if(u)for(let r=0;r<F.ROWS;r++)for(let c=0;c<F.COLS;c++)if(inArea(u.team,c,r)&&canEnter(u,c,r))marks[c+','+r]='free';
  const cartas=u?huecos(m.units.filter(x=>x.team===u.team&&x.c===-9).map(x=>`<button class="carta elegir ${x===u?'on':''}" data-fb="choose" data-v="${idx(x)}">${face(x)}<b>${esc(x.nombre)}</b></button>`).join(''))
    :huecos(m.units.filter(x=>x.team===m.kickTeam).map(x=>`<button class="carta elegir" data-fb="kick" data-v="${idx(x)}">${face(x)}<b>${esc(x.nombre)}${x.down?' 💫':''}</b></button>`).join(''));
  const texto=u?`Jugador ${u.team+1}: coloca a ${esc(u.nombre)} en tu área.${m.placed.some(i=>U(i).team===u.team)?'':' El primero será el portero 🧤.'}`:`Jugador ${m.kickTeam+1}: ¿quién saca?`;
  return `<div id="combate">${fbZona(marks,`<div class="guia">${texto}</div>`)}${fbMesa(u,cartas,`<button data-fb="undo" ${m.placed.length?'':'disabled'}>Deshacer</button>`,false)}</div>`;
}
function fPens(){
  const m=M(),P=m.pens,name=i=>i===null?'<span class="muted">—</span>':tag(U(i));
  const tabla=P.slots.map((x,i)=>`<div class="fila"><b>${i+1}.</b> Tira ${name(x.s)} · Para ${name(x.k)}</div>`).join('');
  const historia=P.history.map(l=>`<div>${l}</div>`).join('');
  if(m.over){const win=P.goals[0]>P.goals[1]?0:1;return `<div id="combate">${fbZona({})}${fbFinal(win,true)}</div>`}
  const boton='<button disabled>Pasar</button>';
  if(P.n<12){const t=PEN_ORDER[P.n];
    const asignar=`<div class="ventana penaltis"><div class="cabeza"><b class="${t?'tb':'ta'}">Jugador ${t+1}: asigna un puesto</b></div><div class="cuerpo">${openSlots(t).map(o=>`<div class="row fila"><b>${o.i+1}. ${o.role==='s'?'Tirar':'Parar'}:</b>${freeFor(t,o.role).map(u=>`<button data-fb="assign" data-v="${o.i}" data-role="${o.role}" data-u="${u}">${face(U(u))} ${esc(U(u).nombre)}</button>`).join('')}</div>`).join('')}<hr>${tabla}</div></div>`;
    return `<div id="combate">${fbZona({},asignar)}${fbMesa(null,huecos(''),boton)}</div>`;
  }
  const slot=P.slots[P.i%6],u=U(P.stage?slot.k:slot.s);
  const v=P.stage?fbSelector(u,`Para ${esc(u.nombre)} (jugador ${u.team+1})`,`El tiro sale con ${P.shot.power} y pierde un 21% hasta la portería. Sin carta paras con tu mejor defensa × ${F.NOCARD}.`,'Atajar','Sin carta','pen')
    :fbSelector(u,`Penalti ${P.i+1}: tira ${esc(u.nombre)} (jugador ${u.team+1})`,`Sin carta tiras con potencia ${Math.round(bestAtk(u)*F.NOCARD)}.`,'Tirar','Sin carta','pen');
  return `<div id="combate">${fbZona({},fbLado(v.lado+(historia?`<hr>${historia}`:'')))}${fbMesa(u,v.cartas,boton)}</div>`;
}
