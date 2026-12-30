/* Modo fútbol 3c3. Usa las criaturas, cartas, tipos y arenas del juego principal; su estado vive en S.match. */
const F={COLS:11,ROWS:9,LOSS:.07,NOCARD:5,WEAK:3};
const HALVES=[15,30,45], EXTRA_TIME=15; // en turnos; un turno es el de una sola criatura
const M=()=>S.match, U=i=>M().units[i], cur=()=>U(M().current);

/* ---------- campo ---------- */
const goalCol=(side,r)=>side?F.COLS-(r&1):-1;
const goalSide=(c,r)=>r>=3&&r<=5?(c===-1?0:c===goalCol(1,r)?1:-1):-1;
const inField=(c,r)=>r>=0&&r<F.ROWS&&c>=0&&c<F.COLS-(r&1);
const valid=(c,r)=>inField(c,r)||goalSide(c,r)>=0;
const depth=(side,c,r)=>side?F.COLS-1-(r&1)-c:c; // distancia en columnas a la línea de fondo
const inArea=(side,c,r)=>{const m=depth(side,c,r);return inField(c,r)&&m<3&&r>=m&&r<=8-m};
const around=p=>DIRS.map((_,i)=>step(p,i)).filter(n=>valid(n.c,n.r));
const terr=(c,r)=>M().tiles[c+','+r];
const at=(c,r)=>M().units.find(u=>u.c===c&&u.r===r);
const holder=()=>M().ball.holder===null?null:U(M().ball.holder);
const idx=u=>M().units.indexOf(u);
const flog=t=>M().log.unshift(t);
const ballPos=()=>holder()||M().ball;
const wmul=elem=>WEATHER[M().clima].m[elem]??1;
const canEnter=(u,c,r)=>{const t=terr(c,r);return valid(c,r)&&goalSide(c,r)!==u.team&&!at(c,r)&&t!=='roca'&&(t!=='foso'||is(u,'Aire'))};

// la primera criatura que coloca cada equipo es su portero
const isKeeper=u=>M().placed.find(i=>U(i).team===u.team)===idx(u);
// casilla del recorrido donde un portero que está en su área puede intentar atajar: la primera libre de su área, o su portería
const keeperSpot=(u,path)=>isKeeper(u)&&inArea(u.team,u.c,u.r)?path.findIndex(p=>(inArea(u.team,p.c,p.r)&&(!at(p.c,p.r)||at(p.c,p.r)===u))||goalSide(p.c,p.r)===u.team):-1;

// parada floja: cualquiera puede intentarla sin carta, con su mejor defensa × 3 (× 5 el portero dentro de su área)
const gkReady=u=>isKeeper(u)&&inArea(u.team,u.c,u.r);
const bareMul=u=>gkReady(u)?F.NOCARD:F.WEAK;
const bareSave=u=>Math.round(Math.max(eff(u,'defensa'),eff(u,'defEsp'))*bareMul(u));

/* ---------- preparación ---------- */
function newMatch(){
  const R=S.rules,units=[];
  S.picks.forEach((team,t)=>team.forEach(q=>{
    const x=fighter(q);delete x.items.hurto;delete x.items.espinas;
    units.push({...x,team:t,c:-9,r:-9,tie:Math.random(),down:false});
  }));
  // las estadísticas de combate se escalan según los PS de cada criatura
  const avg=units.reduce((a,u)=>a+u.hp,0)/units.length;
  for(const u of units){const k=u.hp/avg;for(const s of['ataque','defensa','atqEsp','defEsp'])u[s]=Math.max(1,Math.round(u[s]*k));makeDeck(u)}
  const a=chosen(),tiles={};
  for(const key in a.tiles){const[c,r]=key.split(',').map(Number);
    if(inField(c,r)&&!inArea(0,c,r)&&!inArea(1,c,r)&&!(c===5&&r===4))tiles[key]=a.tiles[key]}
  const campo=[];for(let r=0;r<F.ROWS;r++)for(let c=0;c<F.COLS;c++)if(inField(c,r))campo.push(c+','+r);
  const suelos=a.id==='e5'&&mismoSuelo(a.suelos,lineasEstadio(FORMA_BASE))?lineasEstadio(campo):{...a.suelos};
  S.match={units,tiles,suelo:a.suelo,suelos,paisaje:a.paisaje,clima:a.clima,rules:{...R},score:[0,0],period:1,round:0,turn:0,chain:[],queue:[],current:0,log:[],
    ball:{holder:null,c:5,r:4},over:false,prompt:null,shot:null,pens:null};
  S.zoom=1;S.mapHidden=false;
  kickoff(0);
}
function kickoff(team){
  const m=M();
  for(const u of m.units){u.c=u.r=-9;u.down=false}
  Object.assign(m,{kickTeam:team,chain:[],first:null,bend:null,info:false,ver:null,walk:0,moving:false,placed:[],queue:[],ball:{holder:null,c:5,r:4},prompt:null,shot:null,sel:null,aim:false});
  S.screen='fDeploy';render();scrollTo(0,0);
}
const placing=()=>{const m=M(),list=m.units.filter(u=>u.team===m.placed.length%2&&u.c===-9);return list.find(u=>idx(u)===m.choice)||list[0]};
function fbPlace(c,r){
  const u=placing();if(!u)return;
  if(!inArea(u.team,c,r)||!canEnter(u,c,r))return;
  u.c=c;u.r=r;M().placed.push(idx(u));M().choice=null;render();
}
function kick(i){
  const m=M(),u=U(i);m.ball={holder:i,c:u.c,r:u.r};m.kicking=true; // saca desde donde está colocado
  touch(i);S.screen='fMatch';flog(`— Saque del equipo ${u.team+1}: ${tag(u)} —`);scrollTo(0,0);startTurn(i);
}

/* ---------- posesión y deshacer ---------- */
// quién ha ido tocando el balón dentro del mismo equipo: el último marca y el anterior asiste
function touch(i){
  const m=M(),c=m.chain??=[],last=c.at(-1);
  if(last===i)return;
  if(last!==undefined&&U(last).team!==U(i).team)c.length=0;
  c.push(i);
}
/* ---------- turnos ---------- */
function startTurn(i){
  const m=M(),u=U(i);m.current=i;
  turnDraw(u);
  if(u.down){u.down=false;flog(`${tag(u)} está debilitado y pierde el turno.`);return finishTurn(u)}
  Object.assign(m,{phase:1,walk:0,moves:0,used:0,sel:null,aim:false,moving:false,menu:null,info:false,rendir:false,ver:null,target:null,power:0,prompt:null,first:null,bend:null,nerve:false,nerveSpent:false,multi:null,target:null});
  render();
}
function finishTurn(u){
  const p=activePassive(u);u.energy=Math.min(ENERGY,u.energy+(u.recharge?RECHARGE:REGEN)+(p?.efecto==='esfuerzo'?p.val:0));u.recharge=false;
  if(u.stance&&!--u.stance.left)u.stance=null;
  if(u.boost)u.boost--;
  expireMods(u);nextTurn_();
}
function endFootballTurn(){const u=cur();u.ending=false;finishTurn(u)}
function nextTurn_(){
  const m=M();
  if(m.kicking){m.kicking=false;m.queue=[]}
  // el final de la parte se comprueba antes de preparar la siguiente ronda
  if(m.rules.mode==='time'&&m.turn>=periodLength())return endPeriod();
  if(!m.queue.length){
    m.round++;
    m.queue=m.units.map((u,i)=>i).sort((a,b)=>eff(U(b),'velocidad')-eff(U(a),'velocidad')||U(b).tie-U(a).tie);
  }
  flog(`— Turno ${++m.turn} —`);
  startTurn(m.queue.shift());
}
const periodLength=()=>M().period===3?EXTRA_TIME:M().rules.len;
function endPeriod(){
  const m=M(),tied=m.score[0]===m.score[1],t=m.rules.tie;
  if(m.period===1){m.period=2;m.round=m.turn=0;flog('— Descanso —');return kickoff(1)}
  if(tied&&m.period===2&&(t==='extra'||t==='both')){m.period=3;m.round=m.turn=0;flog('— Prórroga —');return kickoff(0)}
  if(tied&&(t==='pens'||(t==='both'&&m.period===3)))return startPens();
  m.over=true;S.screen='fMatch';render();
}
function goal(team){
  const m=M();m.score[team]++;m.shot=null;m.prompt=null;m.kicking=false;
  flog(`⚽ <b>¡GOL del equipo ${team+1}!</b> (${m.score[0]}-${m.score[1]})`);
  const[before,last]=m.chain.length>1?m.chain.slice(-2):[undefined,m.chain.at(-1)];
  if(last!==undefined&&U(last).team===team){stat(U(last)).goal++;if(before!==undefined)stat(U(before)).assist++}
  if(m.rules.mode==='goals'&&m.score[team]>=m.rules.goals){m.over=true;return render()}
  if(m.rules.mode==='time'&&m.turn>=periodLength())return endPeriod();
  kickoff(1-team);
}

/* ---------- movimiento paso a paso ---------- */
function stepInfo(u,n){
  const m=M(),steps=eff(u,'pasos'),t=terr(n.c,n.r);
  let cost=(t==='lago'&&!is(u,'Agua','Aire'))||(t==='lava'&&!is(u,'Fuego','Aire'))?2:1;
  if(!m.walk)cost=Math.min(cost,steps);
  const total=m.walk+cost,extra=Math.max(0,total-steps)-Math.max(0,m.walk-steps);
  return total<=steps+EXTRA&&extra<=u.energy?{total,extra,level:Math.max(0,total-steps)}:null;
}
const walkTargets=u=>new Map(around(u).filter(n=>canEnter(u,n.c,n.r)).map(n=>[n.c+','+n.r,stepInfo(u,n)]).filter(x=>x[1]));
function walk(c,r){
  const m=M(),u=cur(),info=walkTargets(u).get(c+','+r);if(!info)return;
  sonido.mover();
  u.c=c;u.r=r;u.energy-=info.extra;m.walk=info.total;
  if(m.nerve&&!m.nerveSpent){m.nerveSpent=true;u.pused=(u.pused||0)+1}
  if(terr(c,r)==='pantano'&&!is(u,'Aire'))m.walk=99;
  if(m.ball.holder===null&&m.ball.c===c&&m.ball.r===r){m.ball.holder=idx(u);touch(idx(u));flog(`${tag(u)} se hace con el balón.`)}
  if(carried(u))return;
  if(contact(u))return;
  if(!walkTargets(u).size){if(m.nerve)m.moving=false;else endMove()}
  render();
}
// llevar el balón dentro de la portería rival es gol
function carried(u){if(holder()===u&&goalSide(u.c,u.r)===1-u.team){goal(u.team);return true}return false}
// pasar junto a un rival (con balón) provoca un choque automático
function contact(u){
  const h=holder();
  const other=h===u?M().units.find(x=>x.team!==u.team&&!x.down&&dist(u,x)===1):h&&h.team!==u.team&&!h.down&&dist(u,h)===1?h:null;
  if(!other)return false;
  M().walk=99;openClash(u,other,null,M().nerve?'bonus':'move');return true;
}
function endMove(){
  const m=M();m.moving=false;
  if(m.phase===3)return; // movimiento de Nerviosismo, ya dentro de «Pasar»
  if(m.walk)m.moves++;
  m.walk=0;m.sel=null;m.aim=false;fbLibre();
}

/* ---------- choques ---------- */
const cardOf=(u,k)=>cardMove(u,u.hand[k]);
const playable=(u,a)=>a.dano>0&&cost(a)<=u.energy; // las cartas de apoyo no sirven para chocar ni tirar
function spend(u,k,extra){const a=cardOf(u,k);u.energy-=cost(a)+extra;u.deck.push(...u.hand.splice(k,1));if(a.bstat&&a.dano>0)addMod(u,a);return a}
const atkOf=(u,a)=>eff(u,a.tipo==='cuerpo'?'ataque':'atqEsp');
const defOf=(u,a)=>eff(u,a.tipo==='cuerpo'?'defensa':'defEsp')*(terr(u.c,u.r)==='maleza'?1.25:1);
const bestAtk=u=>Math.max(eff(u,'ataque'),eff(u,'atqEsp'));
// lee la carta elegida en el selector, la gasta y devuelve sus datos (null = sin carta)
function takePick(u){
  const m=M();if(m.pick===null||m.pick===undefined)return null;
  const boost=boostable(cardOf(u,m.pick))?m.force||0:0,a=spend(u,m.pick,boost);
  return{...a,fuerza:boost};
}
function openClash(a,d,card,from){
  const m=M(),carrier=holder()===a?a:holder()===d?d:null;
  m.sel=null;m.aim=false;m.pick=null;m.force=0;
  m.prompt={type:'clash',a:idx(a),d:idx(d),stage:card?1:0,aCard:card,from};
  if(carrier?.decoy){carrier.decoy=false;flog(`🎎 El señuelo de ${tag(carrier)} gana el choque.`);return settle(carrier===a?a:d,carrier===a?d:a)}
  render();
}
function clashPick(use){
  const m=M(),p=m.prompt,u=U(p.stage?p.d:p.a);
  if(use&&m.pick===null)return;
  const card=use?takePick(u):null;m.pick=null;m.force=0;
  const a=U(p.a),d=U(p.d);
  if(!p.stage){
    if(!card){flog(`${tag(a)} no usa carta.`);return settle(d,a)}
    p.aCard=card;p.stage=1;return render();
  }
  if(!card){flog(`${tag(d)} no responde.`);return settle(a,d)}
  const carrier=holder()===d?d:a; // ataca quien lleva el balón; si nadie lo lleva, quien inicia
  const value=(x,c,rival,initiator)=>Math.round((x===carrier?atkOf(x,c):defOf(x,c))*golpe(c)*factor(c.elem,rival.tipos)*wmul(c.elem)*passiveDmg(x,c.elem)*(initiator?1.15:1));
  const va=value(a,p.aCard,d,true),vd=value(d,card,a,false);
  flog(`Choque: ${tag(a)} ${va} (${esc(p.aCard.nombre)}) contra ${tag(d)} ${vd} (${esc(card.nombre)}).`);
  const aWins=va>vd||(va===vd&&a===holder()); // en empate gana el portador, o quien defiende
  settle(aWins?a:d,aWins?d:a);
}
function settle(winner,loser){
  const m=M(),p=m.prompt,from=p.from;m.prompt=null;
  stat(winner).clash++;
  if(holder()===loser){m.ball.holder=idx(winner);touch(idx(winner));flog(`${tag(winner)} recupera el balón.`)}
  sonido.golpe();loser.down=true;flog(`💫 ${tag(loser)} queda debilitado.`);
  if(carried(winner))return;
  if(m.multi){ // ataque de área: siguiente choque, salvo que quien ataca haya caído
    const q=m.multi;
    if(loser!==cur())while(q.rest.length){const t=U(q.rest.shift());if(!t.down)return openClash(cur(),t,q.card,'card')}
    m.multi=null;
  }
  if(loser===cur())return endFootballTurn();
  if(from==='bonus')return endFootballTurn();
  if(from==='move')endMove();else afterCard();
  render();
}
function afterCard(){const m=M();m.sel=null;m.aim=false;fbLibre()}

/* ---------- acciones con cartas ---------- */
const extraRange=(u,a)=>a.tipo==='distancia'&&boostable(a)?Math.max(0,Math.min(EXTRA,u.energy-cost(a)-(M().power||0))):0;
const baseRange=a=>a.tipo==='cuerpo'?1:Math.max(1,a.alcance-(M().clima==='niebla'?1:0));
// ¿puede u provocar un choque contra t con esta carta?
function canChallenge(u,a,t){
  if(t.team===u.team||t.down)return false;
  const d=dist(u,t);
  if(d===1)return true;
  if(a.tipo!=='distancia'||inArea(t.team,t.c,t.r))return false; // el área protege a quien la defiende
  if(a.area==='linea'&&!DIRS.some((_,i)=>same(step(u,i,d),t)))return false;
  return d<=baseRange(a)+extraRange(u,a);
}
// ataques sin balón: se usan como en combate, con su alcance y su área; cada rival alcanzado provoca un choque
const reachOf=(u,a)=>a.tipo==='cuerpo'?1:baseRange(a)+extraRange(u,a);
const fieldCells=()=>{const l=[];for(let r=0;r<F.ROWS;r++)for(let c=0;c<F.COLS;c++)if(inField(c,r))l.push({c,r});return l};
const shielded=(u,a,t)=>a.tipo==='distancia'&&dist(u,t)>1&&inArea(t.team,t.c,t.r); // el área protege a quien la defiende
function fbAffected(u,a,p){
  const d=dist(u,p),reach=reachOf(u,a),ok=x=>inField(x.c,x.r);
  if(!ok(p)&&!at(p.c,p.r))return null;
  if(a.area==='zona')return d>=1&&d<=reach?fieldCells().filter(x=>dist(p,x)<=a.radio&&!same(x,u)):null;
  if(a.area==='linea'){
    for(let i=0;i<6;i++){let line=Array.from({length:Math.max(baseRange(a),Math.min(d,reach))},(_,k)=>step(u,i,k+1)).filter(ok);
      const rock=line.findIndex(x=>terr(x.c,x.r)==='roca');if(rock>=0)line=line.slice(0,rock);
      if(line.some(x=>same(x,p)))return line}
    return null;
  }
  if(!a.area)return d>=1&&d<=reach?[p]:null;
  if(d!==1)return null;
  const dir=DIRS.findIndex((_,i)=>same(step(u,i),p));
  if(a.area==='anillo')return around(u).filter(ok);
  if(a.area==='arco')return[dir-1,dir,dir+1].map(i=>step(u,i)).filter(ok);
  if(a.area==='atraviesa')return[p,step(p,dir)].filter(ok);
  return[p,...around(p)].filter(x=>ok(x)&&!same(x,u));
}
const victims=(u,a,cells)=>cells.map(x=>at(x.c,x.r)).filter(t=>t&&t.team!==u.team&&!t.down&&!shielded(u,a,t));
function fbAttack(u,a,p){
  const m=M(),cells=fbAffected(u,a,p);if(!cells)return;
  const list=victims(u,a,cells);
  // en las áreas (salvo el giro) el primer toque enseña la zona y el segundo la confirma
  if(a.area&&a.area!=='anillo'&&!(m.target&&sig(fbAffected(u,a,m.target)||[])===sig(cells))){m.target=p;return render()}
  if(!list.length){m.target=p;return render()}
  const extra=a.tipo==='distancia'?Math.max(0,dist(u,p)-baseRange(a)):0,boost=boostable(a)?m.power||0:0,used=spend(u,m.sel,boost+extra);
  sonido.confirmar();
  m.used++;m.target=null;flog(`${tag(u)} usa ${esc(used.nombre)} contra ${list.map(tag).join(', ')}.`);
  const card={...used,fuerza:boost};
  m.multi={card,rest:list.slice(1).map(idx)};
  openClash(u,list[0],card,'card');
}
function dashLine(u,dir,n){
  const path=[];let last=0;
  for(let k=1;k<=n;k++){const p=step(u,dir,k);
    if(!valid(p.c,p.r)||goalSide(p.c,p.r)===u.team||at(p.c,p.r))break;
    const t=terr(p.c,p.r);if(t==='roca'||(t==='foso'&&!is(u,'Aire')))break;
    path.push(p);if(t!=='foso')last=path.length;if(t==='pantano'&&!is(u,'Aire'))break;}
  return path.slice(0,last);
}
// a quién golpea un avance: al rival del balón (o a uno cercano si lo llevas), o al que quede justo delante
function dashFoe(u,dir){
  const foes=M().units.filter(x=>x.team!==u.team&&!x.down&&dist(u,x)===1),front=foes.find(x=>same(x,step(u,dir)));
  if(holder()===u)return front||foes[0];
  return foes.find(x=>holder()===x)||front;
}
function doDash(dir,path){
  const m=M(),u=cur(),k=m.sel,c=cardOf(u,k),boost=boostable(c)?m.power||0:0,a={...spend(u,k,boost),fuerza:boost};
  m.used++;m.sel=null;
  flog(`${tag(u)} usa ${esc(a.nombre)}.`);
  for(const p of path){if(m.ball.holder===null&&m.ball.c===p.c&&m.ball.r===p.r){m.ball.holder=idx(u);touch(idx(u));flog(`${tag(u)} se hace con el balón.`)}u.c=p.c;u.r=p.r}
  if(carried(u))return;
  const t=dashFoe(u,dir);
  if(t)return openClash(u,t,a,'card');
  afterCard();render();
}
function useFootballItem(n){
  const m=M(),u=cur(),slot=u.bag[n],k=slot?.k,it=ITEMS[k];
  if(!it||slot.used||m.phase!==3||itemBlocked(u,k))return;
  if(k==='cinturon'){const on=m.sel!=='belt';m.sel=on?'belt':null;m.belt=on?n:null;m.aim=false;return render()}
  if(it.stat)u.buffs[it.stat]=u.turns+3;
  if(k==='senuelo')u.decoy=true;
  slot.used=true;flog(`${tag(u)} usa ${it.n}.`);endFootballTurn();
}
// protocinturón: avance y disputa como acción bonus
function doBelt(path,dir){
  const m=M(),u=cur(),a=itemMove('cinturon');
  u.bag[m.belt].used=true;m.sel=null;flog(`${tag(u)} usa ${a.nombre}.`);
  for(const p of path){if(m.ball.holder===null&&m.ball.c===p.c&&m.ball.r===p.r){m.ball.holder=idx(u);touch(idx(u));flog(`${tag(u)} se hace con el balón.`)}u.c=p.c;u.r=p.r}
  if(carried(u))return;
  const t=dashFoe(u,dir);
  if(t)return openClash(u,t,a,'bonus');
  endFootballTurn();
}

/* ---------- lanzamientos ---------- */
function ray(u,dir){
  const path=[];
  for(let k=1;;k++){const p=step(u,dir,k);if(!valid(p.c,p.r)||terr(p.c,p.r)==='roca')break;path.push(p);if(goalSide(p.c,p.r)>=0)break}
  return path;
}
// quién está lanzando: la criatura del turno o quien recibe de primeras
const thrower=()=>M().first?U(M().first.u):cur();
// recorrido con rosca: recto hasta la casilla k y desde ahí en otra dirección
function bendPath(u,d,k,d2){
  const first=ray(u,d);if(d2===undefined)return first;
  const corner=first[k],second=goalSide(corner.c,corner.r)>=0?[]:ray(corner,d2);
  return first.slice(0,k+1).concat(second);
}
const bends=d=>[(d+1)%6,(d+5)%6]; // la rosca solo gira a las dos direcciones contiguas
function aimAt(p){
  const m=M(),u=thrower(),b=m.bend,weak=!m.first&&m.phase===3;
  if(!m.curve){for(let d=0;d<6;d++)if(ray(u,d).some(x=>same(x,p)))return shoot(d,weak);return}
  if(b){
    const first=ray(u,b.d);
    if(same(first[b.k],p))return shoot(b.d,weak);
    for(const d2 of bends(b.d))if(bendPath(u,b.d,b.k,d2).slice(b.k+1).some(x=>same(x,p)))return shoot(b.d,weak,b.k,d2);
  }
  for(let d=0;d<6;d++){const k=ray(u,d).findIndex(x=>same(x,p));if(k>=0){m.noTurn=goalSide(p.c,p.r)>=0;if(!m.noTurn)m.bend={d,k};return render()}}
}
function shoot(dir,weak,k,d2){
  const m=M(),u=thrower(),f=m.first,path=bendPath(u,dir,k,d2);if(!path.length)return;
  sonido.confirmar();
  let power,elem='Neutro',label;
  if(weak){power=bestAtk(u)*F.WEAK;label='un pase flojo'}
  else if(m.sel==='none'){power=bestAtk(u)*F.NOCARD;label='un tiro sin carta'}
  else{const c=cardOf(u,m.sel),boost=boostable(c)?m.power||0:0,a=spend(u,m.sel,boost);
    power=atkOf(u,a)*(a.dano+FUERZA*boost)*wmul(a.elem)*passiveDmg(u,a.elem);elem=a.elem;label=esc(a.nombre)}
  if(!weak&&!f)m.used++;
  // de primeras: (lo que traía el balón + este tiro) × 0,75
  if(f)power=(f.carry+power)*.75;
  power=Math.round(power);
  flog(`${tag(u)} lanza${f?' <b>de primeras</b>':''} el balón con ${label}${d2===undefined?'':' y rosca'}: potencia ${power}.`);
  touch(idx(u));
  m.shot={path,start:power,power,k:0,elem,shooter:idx(u),touched:[...(f?f.touched:[]),idx(u)],tried:[],queue:[],after:f?f.after:weak?'end':'card'};
  m.ball={holder:null,c:u.c,r:u.r};m.sel=null;m.aim=false;m.power=0;m.bend=null;m.first=null;
  advanceShot();
}
// criaturas que pueden reaccionar cuando el balón llega a la casilla k del recorrido
function reactors(k){
  const s=M().shot,cell=s.path[k-1];
  return M().units.filter(u=>{
    const i=idx(u);if(i===s.shooter||u.down||s.tried.includes(i))return false;
    const own=s.path.findIndex(p=>same(p,u));
    // un compañero puede recibirlo si el balón pasa por su casilla o por una contigua
    if(u.team===U(s.shooter).team)return !s.touched.includes(i)&&dist(u,cell)<=1;
    const spot=keeperSpot(u,s.path);
    if(spot>=0)return own>=0&&own<spot?own===k-1:spot===k-1;
    return own>=0?own===k-1:dist(u,cell)===1;
  }).sort((a,b)=>(a.team===U(s.shooter).team)-(b.team===U(s.shooter).team)).map(idx); // primero los rivales
}
function advanceShot(){
  const m=M(),s=m.shot,loss=s.start*F.LOSS;
  for(;;){
    while(s.queue.length){
      const i=s.queue[0],u=U(i),ally=u.team===U(s.shooter).team;
      m.prompt={type:ally?'take':'save',u:i};m.pick=null;m.force=0;return render();
    }
    if(s.k){
      const cell=s.path[s.k-1],side=goalSide(cell.c,cell.r);
      if(side>=0)return goal(1-side);
      if(s.power<=0)return stopBall();
    }
    if(s.k>=s.path.length)return stopBall();
    s.k++;s.power-=loss;m.ball={holder:null,...s.path[s.k-1]};s.queue=reactors(s.k);
  }
}
function stopBall(taker){
  const m=M(),s=m.shot;
  if(taker===undefined){
    let k=s.k;while(k>1&&terr(s.path[k-1].c,s.path[k-1].r)==='foso'&&!at(s.path[k-1].c,s.path[k-1].r))k--;
    const p=s.path[k-1],u=at(p.c,p.r);m.ball={holder:u?idx(u):null,c:p.c,r:p.r};
    if(u)touch(idx(u));
    flog(u?`${tag(u)} se queda el balón.`:'El balón se detiene.');
  }else{m.ball={holder:taker,c:U(taker).c,r:U(taker).r};touch(taker);flog(`${tag(U(taker))} se queda el balón.`)}
  const after=s.after;m.shot=null;m.prompt=null;
  if(after==='end')return endFootballTurn();
  afterCard();render();
}
function reactShot(accept){
  const m=M(),s=m.shot,p=m.prompt,u=U(p.u);
  const bare=accept===3&&p.type==='save'; // parada floja, sin carta
  if(accept&&!bare&&p.type==='save'&&m.pick===null)return;
  s.queue.shift();s.tried.push(p.u);m.prompt=null;
  if(accept===2&&p.type==='take'){ // recibe y decide cómo lanzar de primeras
    touch(p.u);m.first={u:p.u,carry:Math.round(s.power),after:s.after,touched:s.touched};m.shot=null;
    m.ball={holder:p.u,c:u.c,r:u.r};m.sel=null;m.aim=false;m.power=0;m.bend=null;m.moving=false;
    flog(`${tag(u)} recibe el balón.`);return render();
  }
  if(accept&&p.type==='take')return stopBall(p.u);
  if(accept){
    const c=bare?null:takePick(u),v=bare?bareSave(u):Math.round(defOf(u,c)*golpe(c)*factor(c.elem,[s.elem])*wmul(c.elem)*passiveDmg(u,c.elem));
    s.power-=v;const stopped=s.power<=s.start*F.LOSS;flog(`🧤 ${tag(u)} intenta la atajada ${c?`con ${esc(c.nombre)}`:'con una parada floja'}: ${v}. ${stopped?'<b>¡Detenido!</b>':`El balón sigue con ${Math.round(s.power)}.`}`);
    // si ya no le queda fuerza para otra casilla, se la queda quien ha intentado la atajada
    if(stopped){
      stat(u).save++;
      const cell=s.path[s.k-1]; // el portero se desplaza hasta donde ha atajado (nunca dentro de su portería)
      if(isKeeper(u)&&canEnter(u,cell.c,cell.r)){u.c=cell.c;u.r=cell.r}
      return stopBall(p.u);
    }
  }
  m.pick=null;m.force=0;advanceShot();
}

/* ---------- penaltis ---------- */
const PEN_ORDER=[0,1,1,0,0,1,1,0,0,1,1,0];
function startPens(){
  const m=M();
  for(const u of m.units){draw(u);u.energy=Math.min(ENERGY,u.energy+2);u.stance=null}
  m.pens={slots:Array.from({length:6},()=>({s:null,k:null})),n:0,i:0,stage:0,goals:[0,0],history:[]};
  flog('— Penaltis: todos roban una carta y ganan 2 de esfuerzo —');S.screen='fPens';render();scrollTo(0,0);
}
const openSlots=t=>M().pens.slots.flatMap((x,i)=>{const role=i%2===t?'s':'k';return x[role]===null?[{i,role}]:[]});
const freeFor=(t,role)=>M().units.map((u,i)=>i).filter(i=>U(i).team===t&&!M().pens.slots.some(x=>x[role]===i));
function penAssign(i,role,u){
  const P=M().pens,t=PEN_ORDER[P.n];
  if(!openSlots(t).some(o=>o.i===i&&o.role===role)||!freeFor(t,role).includes(u))return;
  P.slots[i][role]=u;P.n++;
  if(P.n===11){const last=openSlots(PEN_ORDER[11])[0];P.slots[last.i][last.role]=freeFor(PEN_ORDER[11],last.role)[0];P.n=12}
  M().pick=null;M().force=0;render();
}
function penPick(use){
  const m=M(),P=m.pens,slot=P.slots[P.i%6],u=U(P.stage?slot.k:slot.s);
  if(use&&m.pick===null)return;
  const c=use?takePick(u):null;m.pick=null;m.force=0;
  if(!P.stage){
    P.shot={elem:c?c.elem:'Neutro',power:Math.round(c?atkOf(u,c)*golpe(c)*wmul(c.elem)*passiveDmg(u,c.elem):bestAtk(u)*F.NOCARD),name:c?c.nombre:'sin carta'};
    P.stage=1;return render();
  }
  const save=Math.round(c?defOf(u,c)*golpe(c)*factor(c.elem,[P.shot.elem])*wmul(c.elem)*passiveDmg(u,c.elem):Math.max(eff(u,'defensa'),eff(u,'defEsp'))*F.NOCARD);
  const arrives=Math.round(P.shot.power*(1-3*F.LOSS)),isGoal=arrives>save,team=P.i%2;
  if(isGoal){P.goals[team]++;stat(U(slot.s)).goal++}else stat(u).save++;
  P.history.unshift(`Penalti ${P.i+1}: ${tag(U(slot.s))} (${esc(P.shot.name)}, llega con ${arrives}) contra ${tag(u)} (${save}) — <b>${isGoal?'¡GOL!':'PARADO'}</b>`);
  P.i++;P.stage=0;
  if(P.i>=6&&P.i%2===0&&P.goals[0]!==P.goals[1])m.over=true;
  render();
}

/* ---------- pantallas ---------- */
const FW=W*(F.COLS+2)+8, FH=R*1.5*(F.ROWS-1)+R*2+8;
function field(marks={}){
  let h='',top='';
  for(let r=0;r<F.ROWS;r++)for(let c=-1;c<=F.COLS;c++){
    if(!valid(c,r))continue;
    const[x0,y]=center(c,r),x=x0+W,side=goalSide(c,r),t=terr(c,r),u=at(c,r),k=c+','+r;
    let cl='hex tx';
    if(side>=0)cl+=' goal g'+side;else if(t)cl+=' t-'+t;else if(inArea(0,c,r))cl+=' z0';else if(inArea(1,c,r))cl+=' z1';
    if(marks[k])cl+=' '+marks[k];
    if(u&&u===marks.cur)cl+=' cur';
    h+=tex(side>=0?'red':t,x,y,S.match,k)+`<polygon class="${cl}" points="${points(x,y)}" data-c="${c}" data-r="${r}"/>`;
    if(u)top+=`<g class="unit" opacity="${u.down?.45:1}">${token(u,x,y,30)}${u.down?`<text x="${x+18}" y="${y-14}" font-size="20">💫</text>`:''}${isKeeper(u)?`<text x="${x-20}" y="${y-14}" font-size="20">🧤</text>`:''}</g>`;
  }
  const b=ballPos();
  if(S.screen==='fMatch'){const[x,y]=center(b.c,b.r),carried_=!!holder();
    top+=`<text class="unit" x="${x+W+(carried_?18:0)}" y="${y+(carried_?30:10)}" text-anchor="middle" font-size="${carried_?26:30}">⚽</text>`}
  return `<svg viewBox="0 0 ${FW} ${FH}">${h}${top}</svg>`;
}
const aimingShot=()=>{const m=M();if(m.first)return m.sel!==null;return m.phase===3?m.aim&&!m.moving:!m.moving&&(m.sel==='none'||m.aim)};
function marksFor(){
  const m=M(),marks={};
  if(m.over||m.prompt)return marks;
  const u=thrower();marks.cur=u;
  if(aimingShot()&&m.bend){
    const{d,k}=m.bend,first=ray(u,d);
    first.forEach(p=>marks[p.c+','+p.r]='at');
    for(const d2 of bends(d))bendPath(u,d,k,d2).slice(k+1).forEach(p=>marks[p.c+','+p.r]='mv');
    marks[first[k].c+','+first[k].r]='dest';
  }
  else if(m.first){if(aimingShot())DIRS.forEach((_,d)=>ray(u,d).forEach(p=>marks[p.c+','+p.r]='at'))}
  else if(m.moving&&(m.phase<3||m.nerve))for(const[k,x]of walkTargets(u))marks[k]='mv'+(x.level?' mv'+Math.min(3,x.level):'');
  else if(aimingShot())DIRS.forEach((_,d)=>ray(u,d).forEach(p=>marks[p.c+','+p.r]='at'));
  else if(m.sel==='belt')DIRS.forEach((_,d)=>dashLine(u,d,3).forEach(p=>marks[p.c+','+p.r]='at'));
  else if(typeof m.sel==='number'){const a=cardOf(u,m.sel);
    if(a.dano===0){}
    else if(DASH.includes(a.area))DIRS.forEach((_,d)=>dashLine(u,d,a.avance).forEach(p=>marks[p.c+','+p.r]='at'));
    else if(holder()===u){for(const t of m.units)if(canChallenge(u,a,t))marks[t.c+','+t.r]='hit'}
    else{
      for(const p of fieldCells())if(fbAffected(u,a,p))marks[p.c+','+p.r]='at';
      if(a.area==='anillo')for(const t of victims(u,a,around(u)))marks[t.c+','+t.r]='hit';
      else if(!a.area){for(const p of fieldCells())if(fbAffected(u,a,p))for(const t of victims(u,a,[p]))marks[t.c+','+t.r]='hit'}
      else if(m.target){for(const x of fbAffected(u,a,m.target)||[])marks[x.c+','+x.r]='hit'}
    }}
  return marks;
}
const fieldLegend=()=>{const used=[...new Set(Object.values(M().tiles))],w=WEATHER[M().clima];
  return `<div class="card"><div><b>${w.i} ${w.n}</b> <span class="muted">${Object.keys(w.m).length||M().clima==='niebla'?w.d.split('. Quita')[0]:'Sin efectos en este modo.'}</span></div>
   <div class="muted">Las zonas azul y roja son las áreas; la columna exterior, las porterías.</div>${used.map(t=>`<div class="muted">${ticon(t)} <b>${TERRAIN[t].n}:</b> ${t==='lava'?'Cuesta 2 pasos, salvo para Fuego y Aire.':t==='roca'?'No se puede pasar y detiene el balón.':t==='maleza'?'+25% de defensa en choques y atajadas.':TERRAIN[t].d}</div>`).join('')}</div>`};
function fRules(){
  const r=S.rules,opt=(k,v,t)=>`<button data-fb="rule" data-k="${k}" data-v="${v}" class="${r[k]===v?'on':''}">${t}</button>`;
  return `<div class="card"><h2>Reglas del partido</h2><h3>Duración</h3><div class="row">${opt('mode','time','Por tiempo')}${opt('mode','goals','A goles')}</div>
   ${r.mode==='time'?`<h3 style="margin-top:12px">Dos partes de</h3><p class="muted">Cada turno es el de una sola criatura.</p><div class="row">${HALVES.map(n=>opt('len',n,n+' turnos')).join('')}</div>
     <h3 style="margin-top:12px">Si hay empate</h3><div class="row">${opt('tie','extra',`Prórroga (${EXTRA_TIME} turnos)`)}${opt('tie','pens','Penaltis')}${opt('tie','both','Prórroga y penaltis')}${opt('tie','draw','Empate')}</div>`
    :`<h3 style="margin-top:12px">Gana quien anote</h3><div class="row">${[2,3,4,5].map(n=>opt('goals',n,n+' goles')).join('')}</div>`}
   <div class="row" style="margin-top:16px"><button class="main" data-fb="begin">Desplegar equipos</button></div></div>`;
}
const fbScreens={fRules:()=>fRules(),fDeploy:()=>fDeploy(),fMatch:()=>fMatch(),fPens:()=>fPens()};

/* ---------- toques y botones ---------- */
function fbHex(c,r){
  if(S.screen==='fDeploy')return fbPlace(c,r);
  const m=M();if(S.screen!=='fMatch'||m.over||m.prompt)return;
  const u=cur(),p={c,r};
  if(m.first){if(aimingShot())aimAt(p);return}
  if(fbTocarCriatura(c,r))return;
  if(m.moving&&(m.phase<3||m.nerve))return walk(c,r);
  if(aimingShot())return aimAt(p);
  if(m.sel==='belt'){for(let d=0;d<6;d++){const path=dashLine(u,d,3);if(path.some(x=>same(x,p)))return doBelt(path,d)}return}
  if(typeof m.sel!=='number')return;
  const a=cardOf(u,m.sel);
  if(a.dano===0)return;
  if(DASH.includes(a.area)){for(let d=0;d<6;d++){const path=dashLine(u,d,a.avance);if(path.some(x=>same(x,p)))return doDash(d,path)}return}
  if(holder()!==u)return fbAttack(u,a,p);
  const t=at(c,r);if(!t||!canChallenge(u,a,t))return;
  const extra=a.tipo==='distancia'?Math.max(0,dist(u,t)-baseRange(a)):0,boost=boostable(a)?m.power||0:0,used=spend(u,m.sel,boost+extra);
  sonido.confirmar();
  m.used++;flog(`${tag(u)} usa ${esc(used.nombre)} contra ${tag(t)}.`);
  openClash(u,t,{...used,fuerza:boost},'card');
}
function fbClick(e){
  const h=e.target.closest('polygon');if(h)return fbHex(+h.dataset.c,+h.dataset.r);
  const b=e.target.closest('button[data-fb]');if(!b)return;
  const d=b.dataset,act=d.fb,m=S.match,v=d.v;
  if(act==='zoom')return +v?zoomTo((S.zoom||1)*(+v>0?1.25:.8)):zoomTo(1);
  if(act==='goback')return goBack();
  if(fbMandos(act,d))return render();
  if(m&&act!=='force')m.bend=null;
  if(act==='curve'){m.curve=!!+v;m.noTurn=false}
  else if(act==='rule')S.rules[d.k]=isNaN(v)?v:+v;
  else if(act==='begin'||act==='rematch')return newMatch();
  else if(act==='quit'){S.match=null;S.screen='home'}
  else if(act==='choose')m.choice=+v;
  else if(act==='undo'){const u=U(m.placed.pop());u.c=u.r=-9}
  else if(act==='kick')return kick(+v);
  else if(act==='pick'){m.pick=+v;m.force=0}
  else if(act==='force'){if(m.prompt||S.screen==='fPens')m.force=m.force===+v?0:+v;else m.power=m.power===+v?0:+v}
  else if(act==='clash')return clashPick(+v);
  else if(act==='react')return reactShot(+v);
  else if(act==='keep'){const f=m.first;m.first=null;m.sel=null;if(f.after==='end')return endFootballTurn();afterCard()}
  else if(act==='assign')return penAssign(+v,d.role,+d.u);
  else if(act==='pen')return penPick(+v);
  else if(act==='sel'){if(!m.first&&m.walk)endMove();m.target=null;m.sel=m.sel===+v?null:+v;m.moving=false;m.aim=false;m.power=0}
  else if(act==='nocard'){if(!m.first&&m.walk)endMove();m.sel=m.sel==='none'?null:'none';m.moving=false;m.aim=false}
  else if(act==='aim')m.aim=!m.aim;
  else if(act==='item')return useFootballItem(+v);
  else if(act==='weak'){m.aim=!m.aim;m.sel=null;m.nerve=false;m.moving=false}
  else if(act==='ability'){if(m.phase!==3||!usePassive(cur()))return;return endFootballTurn()}
  else if(act==='nerve'){if(m.nerveSpent)return;m.nerve=!m.nerve;m.moving=m.nerve;m.walk=0;m.aim=false;m.sel=null}
  else if(act==='support')return footballSupport(+v);
  else if(act==='end')return endFootballTurn();
  else if(act==='bonus'){const u=cur();flog(`${tag(u)} usa ${BONUS[v].n}.`);if(v==='recarga')u.recharge=true;else if(v==='foco')focus(u);else u.stance={k:v,left:2};return endFootballTurn()}
  render();
}
