/* Bot del jugador 2 para el combate (2c2, 3c3 y competitivo). Puntúa las jugadas posibles y elige una.
   Nunca mira la mano, el mazo ni los objetos del rival: para calcular el peligro usa solo sus movimientos, que son públicos. */
const NIVELES={facil:'Fácil',normal:'Normal',dificil:'Difícil'};
// ruido: cuánto se equivoca · peligro: cuánto le importa lo que puedan hacerle
const PERFIL={facil:{ruido:.9,peligro:.1,equipo:0,fuerza:false,segundas:0,despiste:.5},
  normal:{ruido:.5,peligro:.6,equipo:1,fuerza:true,segundas:2,despiste:.2,obj:.6},
  dificil:{ruido:0,peligro:1,equipo:1,fuerza:true,segundas:16,preve:true}};
const perfil=()=>PERFIL[S.bot]||PERFIL.normal;
const esBot=t=>!!S.bot&&!S.sport&&t===1;
const turnoBot=()=>S.screen==='battle'&&!!S.battle&&S.battle.winner===null&&esBot(current().team);
const azar=l=>l[Math.floor(Math.random()*l.length)];
const nombreLado=t=>esBot(t)?'Bot':'Jugador '+(t+1);

/* ---------- equipo, objetos y draft ---------- */
// cuatro objetos según las estadísticas; se pueden cambiar antes del combate
function botItems(x){
  const out={};
  for(const k of[x.ataque>=x.atqEsp?'supAtq':'supAtqEsp',x.defensa>=x.defEsp?'supDef':'supDefEsp','senuelo',Math.max(x.defensa,x.defEsp)>=70?'espinas':'hurto'])out[k]=(out[k]||0)+1;
  return out;
}
// ventaja de tipos de x frente a los rivales (positiva si le conviene)
const ventaja=(x,rivales)=>rivales.reduce((n,f)=>n+Math.max(...x.tipos.map(t=>factor(t,f.tipos)))-Math.max(...f.tipos.map(t=>factor(t,x.tipos))),0);
function equipoAleatorio(){
  const rivales=S.picks[0].map(q=>mon(q.id));
  const uno=()=>[...monsters].sort(()=>Math.random()-.5).slice(0,S.size);
  let mejor=uno();
  if(S.bot==='dificil'){ // busca ventaja de tipos entre varios equipos al azar
    const nota=l=>l.reduce((n,x)=>n+ventaja(x,rivales),0)+Math.random()*.5;
    let v=nota(mejor);for(let i=0;i<40;i++){const l=uno(),w=nota(l);if(w>v){v=w;mejor=l}}
  }
  S.picks[1]=mejor.map(x=>({id:x.id,items:botItems(x)}));
}
function draftBot(){
  const d=S.draftC,t=draftTurn();if(!t||!esBot(t.team))return;
  const usados=new Set([...d.bans,...S.picks.flat().map(q=>q.id)]),libres=monsters.filter(x=>!usados.has(x.id));
  const rivales=S.picks[0].map(q=>mon(q.id));
  const nota=x=>Math.random()*(S.bot==='dificil'?1:6)+(S.bot==='facil'?0:t.ban?ventaja(x,libres.filter(y=>y!==x))*.4:ventaja(x,rivales));
  const x=libres.map(x=>[nota(x),x]).sort((a,b)=>b[0]-a[0])[0][1];
  draftClick(x.id);
  if(!t.ban)S.picks[1].at(-1).items=botItems(x);
  render();
}
// deshacer en el draft contra el bot: retira también lo que eligió él después de tu última decisión
function deshacerDraft(){
  const d=S.draftC,dueno=()=>d.order.length?d.order.at(-1):((d.bans.length-1)%2?1-d.first:d.first);
  while((d.order.length||d.bans.length)&&esBot(dueno()))draftUndo();
  if(d.order.length||d.bans.length)draftUndo();
}

/* ---------- colocación ---------- */
function colocarBot(){
  const B=S.battle,u=deploying();if(!u||!esBot(u.team))return;
  const open=openArea(B.arena),libres=celdas().filter(p=>zoneOf(p.c,p.r)===1&&open.has(p.c+','+p.r)&&!unitAt(p.c,p.r));
  if(!libres.length)return;
  const cerca=[...u.movs,u.basicC,u.basicD].filter(a=>a.tipo==='cuerpo'&&a.dano>0).length;
  const delante=u.ataque>u.atqEsp||u.defensa+u.defEsp>=130||cerca>=3;
  const aliados=B.units.filter(x=>x.team===1&&x.c>=0),rivales=B.units.filter(x=>x.team===0&&x.c>=0);
  const nota=p=>{
    let v=(delante?-1:1)*dxDe(p.c,p.r)*4;
    if(aliados.length)v+=Math.min(3,Math.min(...aliados.map(a=>dist(a,p))))*3;
    if(rivales.length)v-=Math.abs(p.r-rivales.reduce((n,x)=>n+x.r,0)/rivales.length)*(delante?1.5:.5);
    const t=tile(p.c,p.r);if(t==='lava')v-=40;else if(t==='maleza')v+=5;else if(t==='pantano')v-=8;
    return v+Math.random()*3;
  };
  const p=S.bot==='facil'?azar(libres):libres.map(p=>[nota(p),p]).sort((a,b)=>b[0]-a[0])[0][1];
  place(p.c,p.r);
}

/* ---------- cálculo de jugadas ---------- */
// ejecuta fn como si u estuviera en p
function desde(u,p,fn){const{c,r}=u;u.c=p.c;u.r=p.r;try{return fn()}finally{u.c=c;u.r=r}}
const vivos=t=>S.battle.units.filter(x=>x.team===t&&x.hp>0);
const ataquesDe=f=>[...f.movs,f.basicC,f.basicD].filter(a=>a.dano>0&&cost(a)<=f.energy);
const alcanceDe=a=>DASH.includes(a.area)?a.avance+1:(a.tipo==='cuerpo'?1:rng(a))+(a.area==='zona'?a.radio:0);
// dónde puede ponerse cada rival en su próximo turno
function zonasRivales(u){
  return vivos(1-u.team).map(f=>({f,celdas:[{c:f.c,r:f.r},...[...reachable(f).keys()].map(k=>{const[c,r]=k.split(',').map(Number);return{c,r}})],ataques:ataquesDe(f)}));
}
// daño que puede recibir u en p antes de volver a jugar
function peligro(u,p,zonas){
  const golpes=desde(u,p,()=>zonas.map(({f,celdas:cs,ataques})=>{
    if(!ataques.length)return 0;
    const d=Math.min(...cs.map(x=>dist(x,p)));
    return Math.max(0,...ataques.filter(a=>d<=alcanceDe(a)).map(a=>damageOf(f,a,u)));
  })).sort((a,b)=>b-a);
  return golpes.reduce((n,x,i)=>n+x*(i?.6:1),0);
}
const retardados=team=>new Set((S.battle.pending||[]).filter(p=>S.battle.units[p.by].team!==team).flatMap(p=>p.cells.map(x=>x.c+','+x.r)));
// cuánto conviene acabar el turno en p
function valorCasilla(u,p,ctx){
  const k=p.c+','+p.r,t=tile(p.c,p.r),trap=trapAt(p.c,p.r),herido=u.hp<u.maxhp*.35;
  const dano=peligro(u,p,ctx.zonas);
  let v=-ctx.peligro*(Math.min(1,dano/u.hp)*40+(dano>=u.hp?25:0))*(herido?1.8:1);
  if(t==='lava'&&!is(u,'Fuego','Aire'))v-=35;
  if(trap?.kind==='dano'&&!(trap.by===idxB(u)&&trap.self>0))v-=35;
  if(trap?.kind==='cura'&&u.hp<u.maxhp)v+=15;
  if(t==='pantano'&&!is(u,'Aire'))v-=5;
  if(t==='maleza')v+=3;
  if(ctx.retardo.has(k))v-=30;
  // posibilidad de atacar el turno que viene; si está muy herido, prefiere resguardarse
  if(!herido&&ctx.rivales.length){
    const falta=Math.max(0,Math.min(...ctx.rivales.map(f=>dist(p,f)))-(eff(u,'pasos')+ctx.alcance));
    v+=falta?-6*falta:14;
    v-=Math.min(...ctx.rivales.map(f=>dist(p,f)))*.3;
  }
  const junto=ctx.aliados.filter(a=>dist(a,p)===1).length;
  if(ctx.areas)v-=junto*4*ctx.equipo;
  if(ctx.equipo&&ctx.aliados.some(a=>a.hp<a.maxhp*.35&&dist(a,p)<=2))v+=4;
  return v;
}
function contexto(u){
  const B=S.battle,pf=perfil(),rivales=vivos(1-u.team),aliados=vivos(u.team).filter(x=>x!==u);
  const propios=ataquesDe(u),mios=vivos(u.team),suyos=rivales;
  const suma=l=>l.reduce((n,x)=>n+x.hp/x.maxhp,0)/Math.max(1,l.length);
  // si va ganando claramente o la partida se alarga, se vuelve más agresivo
  const osado=(mios.length>suyos.length&&suma(mios)>suma(suyos))||B.round>=12?.5:1;
  return{rivales,aliados,zonas:zonasRivales(u),retardo:retardados(u.team),peligro:pf.peligro*osado,equipo:pf.equipo,
    alcance:propios.length?Math.max(...propios.map(alcanceDe)):1,
    areas:rivales.some(f=>ataquesDe(f).some(a=>a.area&&a.area!=='linea'))};
}
// casillas que merece la pena señalar con un movimiento
function objetivos(u,a,ctx){
  const todas=celdas(),cerca=(lista,n)=>todas.filter(p=>lista.some(x=>dist(x,p)<=n));
  const equipo=[u,...ctx.aliados];
  if(a.dano>0){
    const blancos=ctx.rivales.concat((S.battle.dolls||[]).filter(d=>d.team!==u.team&&muñecoVivo(d)));
    if(a.area==='zona')return cerca(blancos,a.radio);
    if(a.area==='linea'||!a.area)return blancos.map(f=>({c:f.c,r:f.r}));
    return cerca([u],1);
  }
  if(a.obs){
    const heridos=ctx.aliados.concat(u).filter(x=>x.hp<x.maxhp*.6);
    return cerca(a.obs==='cura'?equipo:ctx.rivales.concat(a.obs==='muro'?heridos:[]),a.area==='zona'?a.radio:1);
  }
  if(!forAllies(a))return[{c:u.c,r:u.r}];
  return a.area==='zona'?cerca(equipo,a.radio):a.area==='anillo'?[{c:u.c,r:u.r}]:equipo.map(x=>({c:x.c,r:x.r}));
}
// puntuación de usar a sobre esos objetivos; null si no se debe hacer
function puntuar(u,a,golpeados,celdasA,ctx){
  if(a.dano>0){
    let v=0,aRival=0,aAliado=0,cae=false,muere=false,espinas=0;
    for(const t of golpeados){
      const amigo=t.team===u.team;
      if(!amigo&&t.decoy){v+=6-a.dano*.1;continue} // mejor gastar un golpe flojo en el señuelo
      if(t.doll){const x=S.battle.units[t.of],n=Math.min(t.hp,x.hp,damageOf(u,a,t))/x.maxhp*100;
        if(amigo){aAliado+=n;v-=n*1.3}else{aRival+=n;v+=n}continue}
      const d=damageOf(u,a,t),real=Math.min(t.hp,d)*(1-(t.shield||0)/100),ko=d>=t.hp;
      if(amigo){aAliado+=real;muere||=ko;v-=real/t.maxhp*130+(ko?150:0);continue}
      aRival+=real;cae||=ko&&!t.shield;
      v+=real/t.maxhp*100+(ko&&!t.shield?90:0)+ctx.equipo*(1-t.hp/t.maxhp)*15+(t.shield?4-a.dano*.1:0);
      if(t.thorns>t.turns)espinas+=real*.2;
      if(a.roba>0)v+=Math.min(u.maxhp-u.hp,real*a.roba/100)/u.maxhp*50;
    }
    // fuego amigo: solo si derriba a un rival sin derribar al aliado, o quita al rival al menos el doble
    if(aAliado){if(muere||!(cae||aRival>=2*aAliado))return null;v-=25}
    if(!aRival&&!v)return null;
    v-=espinas/u.maxhp*60;
    if(a.retardo)v*=S.bot==='dificil'&&golpeados.every(t=>reachable(t).size<8)?.8:.5;
    return v;
  }
  let v=0;
  const amenaza=x=>peligro(x,x,x.team===u.team?ctx.zonas:[]);
  if(a.cura>0)for(const t of golpeados){const h=Math.min(t.maxhp-t.hp,+a.cura);if(h>=8)v+=h/t.maxhp*90+(t.hp<t.maxhp*.35?18:0)}
  if(a.bstat){
    const lista=a.bto==='aliados'?golpeados:[u];
    for(const t of lista){if((t.mods||[]).some(m=>m.stat===a.bstat&&m.until>t.turns))continue;
      if(ctx.rivales.some(f=>dist(f,t)<=7))v+=a.bstat.startsWith('atq')||a.bstat==='ataque'?11:9}
  }
  if(a.escudo>0&&!u.shield&&amenaza(u)>u.hp*.2)v+=a.escudo/100*30;
  if(a.obs){
    const dentro=lista=>lista.filter(x=>celdasA.some(p=>same(p,x)));
    if(a.obs==='dano')v+=dentro(ctx.rivales).reduce((n,t)=>n+Math.min(t.hp,+a.oval)/t.maxhp*70,0)-dentro(ctx.aliados).length*20;
    else if(a.obs==='cura')v+=dentro([u,...ctx.aliados]).reduce((n,t)=>n+Math.min(t.maxhp-t.hp,+a.oval)/t.maxhp*60,0)-dentro(ctx.rivales).length*20;
    else if(a.obs==='muro'){ // cuánto peligro quita a los heridos
      const protegidos=[u,...ctx.aliados].filter(x=>x.hp<x.maxhp*.6);
      if(protegidos.length){
        const antes=protegidos.reduce((n,x)=>n+Math.min(x.hp,amenaza(x))/x.maxhp,0),tiles=S.battle.arena.tiles,puestas=[];
        for(const p of celdasA){const k=p.c+','+p.r;if(canPlace(a,p)){tiles[k]='roca';puestas.push(k)}}
        const zonas=zonasRivales(u),despues=protegidos.reduce((n,x)=>n+Math.min(x.hp,peligro(x,x,zonas))/x.maxhp,0);
        for(const k of puestas)delete tiles[k];
        v+=(antes-despues)*40*ctx.equipo;
      }
    }
  }
  return v>0?v:null;
}
// todas las formas de usar la carta k desde donde está u
function jugadasCarta(u,k,ctx){
  const B=S.battle,base=cardMove(u,u.hand[k]),out=[],vistas=new Set();
  if(cost(base)>u.energy)return out;
  const potencias=perfil().fuerza&&boostable(base)&&base.dano>0?[0,1,2,3]:[0];
  const probar=(extra,golpeados,celdasA,datos,clave)=>{
    for(const n of potencias){
      const gasto=cost(base)+extra+n;if(gasto>u.energy)break;
      const s=puntuar(u,{...base,fuerza:n},golpeados,celdasA,ctx);if(s===null)continue;
      out.push({tipo:'carta',k,a:base,potencia:n,extra,golpeados,celdas:celdasA,clave,score:s-(cost(base)*.8+(extra+n)*4.5)*(perfil().gasto??1),...datos});
    }
  };
  if(DASH.includes(base.area)){
    for(const d of dashes(u,base))for(const t of d.zone.map(p=>unitAt(p.c,p.r)).filter(t=>t&&t.team!==u.team)){
      const golpeados=dashTargets(u,base,d,t);
      desde(u,d.end,()=>{const antes=out.length;probar(0,golpeados,d.zone,{dash:d,elegido:t},'d'+d.dir);
        for(let i=antes;i<out.length;i++)out[i].score+=ctx.peligro*(peligro(u,{c:u.c,r:u.r},ctx.zonas)>=u.hp?-20:0)});
    }
    return out;
  }
  const power=B.power;B.power=0;
  for(const p of objetivos(u,base,ctx)){
    const cs=affected(u,base,p);if(!cs)continue;
    const extra=extraOf(u,base,p);if(extra&&!perfil().fuerza)continue;
    const clave=sig(cs)+':'+extra;if(vistas.has(clave))continue;vistas.add(clave);
    let golpeados=cs.map(x=>unitAt(x.c,x.r)).filter(t=>t&&(t!==u||base.dano===0));
    if(base.dano===0)golpeados=golpeados.filter(t=>t.team===u.team&&!t.doll);
    probar(extra,golpeados,cs,{p},clave);
  }
  B.power=power;
  return out;
}
const elegir=(lista,nota)=>{
  const{ruido:r,despiste=0}=perfil();let mejor=null,v=-Infinity;
  if(lista.length>1&&Math.random()<despiste){ // se despista: cualquiera de la mitad menos mala
    return azar([...lista].sort((a,b)=>nota(b)-nota(a)).slice(0,Math.ceil(lista.length/2)+1))}
  for(const x of lista){const w=nota(x),n=w+(Math.random()-.5)*r*Math.max(20,Math.abs(w));if(n>v){v=n;mejor=x}}
  return mejor;
};
function mejorCarta(u,ctx,sin=-1){
  let mejor=null;
  const todas=u.hand.flatMap((_,k)=>k===sin?[]:jugadasCarta(u,k,ctx));
  mejor=elegir(todas,j=>j.score);
  return mejor&&mejor.score>2?mejor:null;
}
// valor de la mejor jugada desde aquí contando una posible segunda carta
function conSegunda(u,j,ctx,p){
  const foto={c:u.c,r:u.r,energy:u.energy},hps=S.battle.units.map(x=>x.hp),dhp=(S.battle.dolls||[]).map(x=>x.hp),power=S.battle.power;
  u.energy-=cost(j.a)+j.extra+j.potencia;
  if(j.dash){u.c=j.dash.end.c;u.r=j.dash.end.r}
  if(j.a.dano>0&&!j.a.retardo)for(const t of j.golpeados)t.hp=Math.max(0,t.hp-damageOf(u,{...j.a,fuerza:j.potencia},t));
  const vivosCtx={...ctx,rivales:ctx.rivales.filter(x=>x.hp>0)};
  const otra=vivosCtx.rivales.length?mejorCarta(u,vivosCtx,j.k):null;
  let v=null;
  if(perfil().preve){ // cuánto peligro queda contando los rivales que caerían, y cuánto se les deja a punto de caer
    Object.assign(u,{c:foto.c,r:foto.r});const fin=j.dash?j.dash.end:p;
    v=desde(u,fin,()=>valorCasilla(u,fin,{...vivosCtx,zonas:ctx.zonas.filter(z=>z.f.hp>0)}));
  }
  S.battle.units.forEach((x,i)=>x.hp=hps[i]);(S.battle.dolls||[]).forEach((x,i)=>x.hp=dhp[i]);Object.assign(u,foto);S.battle.power=power;
  return{ataque:j.score+(otra?otra.score*.8:0),v};
}
const casillasDe=u=>[{c:u.c,r:u.r,extra:0},...[...reachable(u)].filter(([k])=>k!==u.c+','+u.r).map(([k,extra])=>{const[c,r]=k.split(',').map(Number);return{c,r,extra}})]
  .filter(p=>!p.extra||perfil().fuerza);

/* ---------- qué hacer ahora ---------- */
function pensarTurno(){
  const B=S.battle,u=current(),ctx=contexto(u);
  if(B.phase===3)return pensarBonus(u,ctx);
  if(B.phase===1){
    const opciones=casillasDe(u).map(p=>desde(u,p,()=>{
      const gastada=p.extra;u.energy-=gastada;
      const j=mejorCarta(u,ctx),v=valorCasilla(u,p,ctx);
      u.energy+=gastada;
      return{p,j,v,total:(j?j.score+v*(perfil().pos??.6):v-25)-p.extra*4};
    }));
    // afina las mejores casillas contando la segunda carta
    const conAtaque=opciones.filter(o=>o.j).sort((a,b)=>b.total-a.total).slice(0,perfil().segundas);
    for(const o of conAtaque)desde(u,o.p,()=>{u.energy-=o.p.extra;const s=conSegunda(u,o.j,ctx,o.p);o.total=s.ataque+(s.v??o.v)*(perfil().pos??.6)-o.p.extra*4;u.energy+=o.p.extra});
    const o=elegir(opciones,o=>o.total);
    return o.p.c===u.c&&o.p.r===u.r?{tipo:'seguir',texto:'se queda donde está'}:{tipo:'mover',p:o.p,texto:'se mueve'};
  }
  const j=mejorCarta(u,ctx);
  if(j&&!(S.bot==='facil'&&B.used&&Math.random()<.5))return j;
  if(!B.used){ // sin nada útil que jugar: recolocarse
    const aqui=valorCasilla(u,{c:u.c,r:u.r},ctx);
    const o=elegir(casillasDe(u).map(p=>({p,v:desde(u,p,()=>valorCasilla(u,p,ctx))-p.extra*5})),o=>o.v);
    if(o&&o.v>aqui+3&&!(o.p.c===u.c&&o.p.r===u.r))return{tipo:'mover',p:o.p,texto:'busca una posición mejor'};
  }
  return{tipo:'seguir',texto:'pasa a la acción bonus'};
}
function pensarBonus(u,ctx){
  const aqui={c:u.c,r:u.r},dano=peligro(u,aqui,ctx.zonas),riesgo=Math.min(1,dano/u.hp);
  const atacara=ctx.rivales.some(f=>dist(u,f)<=eff(u,'pasos')+ctx.alcance);
  const lista=[{tipo:'fin',v:0,texto:'termina su turno'}],pf=perfil();
  const anadir=(v,o)=>v>0&&lista.push({v:o.tipo==='objeto'?v*(pf.obj??1):v,...o});
  anadir((u.maxhp-u.hp)/u.maxhp>.04?6:0,{tipo:'bonus',k:'descanso',texto:'descansa'});
  anadir(riesgo*14,{tipo:'bonus',k:'proteger',texto:'se protege'});
  anadir(atacara?9-riesgo*4:2,{tipo:'bonus',k:'guardia',texto:'se pone en guardia'});
  anadir(u.energy<=4&&!u.recharge?11:0,{tipo:'bonus',k:'recarga',texto:'recarga esfuerzo'});
  anadir(!atacara&&u.hand.length<=MAXHAND-2?10:2,{tipo:'bonus',k:'foco',texto:'se concentra'});
  u.bag.forEach((slot,n)=>{
    const k=slot.k,it=ITEMS[k];if(slot.used||itemBlocked(u,k))return;
    const o={tipo:'objeto',n,texto:'usa '+it.n};
    if(k==='pocion')anadir((u.maxhp-u.hp)/u.maxhp>=.2?16+(1-u.hp/u.maxhp)*16:0,o);
    else if(k==='vudu'){ // muñeco del rival más castigado al que ahora no llega, junto a sí
      const f=[...ctx.rivales].sort((a,b)=>a.hp/a.maxhp-b.hp/b.maxhp).find(f=>dist(u,f)>eff(u,'pasos')+ctx.alcance),p=huecosVudu(u)[0];
      if(f&&p)anadir(14,{tipo:'vudu',n,of:S.battle.units.indexOf(f),p,texto:'usa Vudú'});
    }
    else if(k==='senuelo')anadir(riesgo>.3?12+riesgo*14:0,o);
    else if(k==='espinas')anadir(u.thorns>u.turns?0:riesgo>.3?10+riesgo*10:0,o);
    else if(k==='hurto')anadir(atacara&&u.hp<u.maxhp*.7?14:0,o);
    else if(k==='cinturon'){
      const a=itemMove(k);let mejor=null;
      for(const d of dashes(u,a))desde(u,d.end,()=>{const golpeados=dashTargets(u,a,d),s=puntuar(u,a,golpeados,d.zone,ctx);if(s!==null&&(!mejor||s>mejor.s))mejor={s,d,golpeados}});
      if(mejor)anadir(mejor.s,{tipo:'cinturon',n,a,dash:mejor.d,golpeados:mejor.golpeados,texto:'usa '+it.n});
    }
    else if(it.stat&&!(u.buffs[it.stat]>u.turns)){
      const s=it.stat,ofensivo=s==='ataque'||s==='atqEsp';
      const util=ofensivo?atacara&&ataquesDe(u).some(a=>(a.tipo==='cuerpo')===(s==='ataque'))
        :s==='defensa'||s==='defEsp'?riesgo>.25:s==='pasos'?!atacara:atacara;
      anadir(util?(ofensivo?15:12):0,o);
    }
  });
  const p=passive(u.pasiva);
  if(p?.cond==='bonus'&&p.efecto!=='moverbonus'&&passiveLeft(u)>0)
    anadir(p.efecto==='curar'?(u.hp<u.maxhp*.7?18:0):p.efecto==='esfuerzo'?(u.energy<=4?14:0):atacara?14:0,{tipo:'pasiva',texto:'activa '+p.nombre});
  if(canNerve(u)){
    const base=valorCasilla(u,aqui,ctx);
    const o=casillasDe(u).map(p=>({p,v:desde(u,p,()=>valorCasilla(u,p,ctx))-p.extra*4})).sort((a,b)=>b.v-a.v)[0];
    if(o&&!(o.p.c===u.c&&o.p.r===u.r))anadir(o.v-base,{tipo:'nervio',p:o.p,texto:'se mueve otra vez'});
  }
  return elegir(lista,x=>x.v);
}
function hacer(j){
  const B=S.battle,u=current();
  if(j.tipo==='mover'){B.mode='move';return clickHex(j.p.c,j.p.r)}
  if(j.tipo==='nervio'){B.mode='nerve';return clickHex(j.p.c,j.p.r)}
  if(j.tipo==='carta'){
    B.mode=j.k;B.power=j.potencia;
    if(j.dash){u.c=j.dash.end.c;u.r=j.dash.end.r;return play(j.a,dashTargets(u,j.a,j.dash,j.elegido))}
    return play(j.a,j.golpeados,j.extra,j.celdas);
  }
  if(j.tipo==='cinturon'){B.belt=j.n;u.c=j.dash.end.c;u.r=j.dash.end.r;return belt(j.a,j.golpeados)}
  if(j.tipo==='vudu'){B.vudu={n:j.n,of:j.of};B.mode='vudu';return clickVudu(j.p.c,j.p.r)}
  if(j.tipo==='objeto')return useItem(j.n);
  if(j.tipo==='bonus')return bonus(j.k);
  if(j.tipo==='pasiva'){usePassive(u);B.bonus=true;return endTurn()}
  if(j.tipo==='fin')return endTurn();
  setPhase(B.phase+1);render();
}
// casillas que se resaltan antes de ejecutar la jugada
function marcas(j){
  const k=p=>p.c+','+p.r;
  return{texto:j.texto||(j.a?'usa '+j.a.nombre:''),dest:j.p&&j.tipo!=='carta'?k(j.p):j.dash?k(j.dash.end):null,
    hits:j.golpeados?.length?j.golpeados.map(k):j.a&&j.celdas?j.celdas.map(k):[]};
}

/* ---------- ritmo ---------- */
let botTimer=null,botPlan=null;
const pausa=()=>S.botRapido?220:900;
function pendiente(){
  if(!S.bot||S.sport)return null;
  if(S.screen==='draft'){const t=draftTurn();return t&&esBot(t.team)&&!S.ver?'draft':null}
  if(S.screen==='deploy'&&S.battle){const u=deploying();return u&&esBot(u.team)?'colocar':null}
  return turnoBot()?'turno':null;
}
function avanzarBot(){
  botTimer=null;
  const que=pendiente();
  if(que==='draft')return draftBot();
  if(que==='colocar')return colocarBot();
  if(que!=='turno'){botPlan=null;return}
  const B=S.battle,u=current();
  try{
    if(botPlan&&botPlan.b===B&&botPlan.u===u){const j=botPlan.j;botPlan=null;B.botVe=null;return hacer(j)}
    const j=pensarTurno();
    botPlan={b:B,u,j};B.botVe=marcas(j);render();
  }catch(e){console.error(e);botPlan=null;B.botVe=null;endTurn()}
}
// se llama después de cada dibujo: si le toca al bot, programa su siguiente paso
function botTick(){
  if(botTimer!==null||!pendiente())return;
  botTimer=setTimeout(avanzarBot,pausa());
}
function saltarTurno(){
  clearTimeout(botTimer);botTimer=null;
  const B=S.battle,u=current();
  for(let i=0;i<20&&S.battle===B&&turnoBot()&&current()===u;i++)avanzarBot();
  render();
}

/* ---------- pantallas ---------- */
function rival(){
  return `<div class="stack"><h2>¿Contra quién juegas?</h2><button data-act="rival" data-v="">👥 Otro jugador</button>
    ${Object.entries(NIVELES).map(([k,n])=>`<button data-act="rival" data-v="${k}">🤖 Bot ${n.toLowerCase()}</button>`).join('')}
    <p class="muted" style="text-align:center">El bot lleva siempre el equipo 2. No ve tu mano y tú no ves la suya.</p></div>`;
}
const panelBot=u=>`<h3>🤖 Turno del bot (${NIVELES[S.bot].toLowerCase()})</h3>
  <p>${u.nombre&&S.battle.botVe?`${tag(u)} ${esc(S.battle.botVe.texto)}…`:'Pensando…'}</p>
  <div class="row"><button data-act="rapido" class="${S.botRapido?'on':''}">⏩ Acelerar</button><button data-act="saltar">⏭ Saltar su turno</button></div>`;
