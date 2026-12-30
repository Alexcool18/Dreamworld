/* Mazos, objetos como acción bonus y habilidades pasivas. Comparte estado con el juego principal. */

/* ---------- pasivas ---------- */
const PKEY='arena-hex-pasivas';
const MAREA={id:'p1',nombre:'Marea',cond:'ps',umbral:25,clima:'lluvia',terreno:'lago',efecto:'dano',elem:'propio',stat:'ataque',val:50};
let passives=[{...MAREA}];
try{const s=JSON.parse(localStorage.getItem(PKEY));if(Array.isArray(s))passives=s}catch(e){}
const savePassives=()=>{try{localStorage.setItem(PKEY,JSON.stringify(passives))}catch(e){}};
const passive=id=>passives.find(p=>p.id===id);
const STATN={ataque:'Ataque',defensa:'Defensa',atqEsp:'Ataque especial',defEsp:'Defensa especial',velocidad:'Velocidad'};
const CONDS={bonus:'Como acción bonus (usos limitados)',siempre:'Siempre',ps:'Con pocos PS',clima:'Con un clima concreto',terreno:'Sobre un terreno'};
const EFFECTS={dano:'Más daño con un tipo',stat:'Más de una estadística',pasos:'Pasos de más',esfuerzo:'Esfuerzo de más cada turno',curar:'Curar PS al final del turno',moverbonus:'Moverse otra vez como acción bonus'};
const LIMITS={dano:[5,200],stat:[5,200],pasos:[1,3],esfuerzo:[1,5],curar:[1,50],moverbonus:[1,1]};
function passiveText(p){
  const c=p.cond==='ps'?`Con menos del ${p.umbral}% de PS`:p.cond==='clima'?`Con clima ${WEATHER[p.clima].n.toLowerCase()}`:p.cond==='terreno'?`Sobre ${TERRAIN[p.terreno].n.toLowerCase()}`:'Siempre';
  if(p.cond==='bonus'){
    const q={...p,cond:'siempre'},usos=+p.usos?`${p.usos} ${p.usos>1?'usos':'uso'}`:'usos infinitos';
    const e=p.efecto==='moverbonus'?'te mueves otra vez':p.efecto==='esfuerzo'?`ganas ${p.val} de esfuerzo al momento`:p.efecto==='curar'?`recuperas un ${p.val}% de PS al momento`:passiveText(q).slice(9,-1)+' hasta el final de tu siguiente turno';
    return `Acción bonus (${usos} por combate, máximo 1 por turno): ${e}.`;
  }
  const e=p.efecto==='moverbonus'?'puedes moverte una vez más como acción bonus, una vez por combate':p.efecto==='dano'?`+${p.val}% de daño con ataques ${p.elem==='propio'?'de su propio tipo':'de tipo '+p.elem}`:p.efecto==='stat'?`+${p.val}% de ${STATN[p.stat]}`:
    p.efecto==='pasos'?`+${p.val} ${p.val>1?'pasos':'paso'}`:p.efecto==='esfuerzo'?`+${p.val} de esfuerzo al final de cada turno`:`recupera un ${p.val}% de PS al final de cada turno`;
  return `${c}: ${e}.`;
}
// la pasiva de u si ahora mismo está activa. En fútbol no hay PS: «pocos PS» es «tu equipo va perdiendo»
function activePassive(u){
  const p=passive(u.pasiva);if(!p)return null;
  if(p.cond==='siempre')return p;
  if(p.cond==='bonus')return u.boost>0?p:null; // solo tras activarla
  const fb=u.maxhp===undefined,env=fb?S.match:S.battle.arena;
  if(p.cond==='ps')return (fb?S.match.score[u.team]<S.match.score[1-u.team]:u.hp<u.maxhp*p.umbral/100)?p:null;
  if(p.cond==='clima')return env.clima===p.clima?p:null;
  return env.tiles[u.c+','+u.r]===p.terreno?p:null;
}
// usos que le quedan a una pasiva activable (Nerviosismo y similares: uno por combate)
const passiveLeft=u=>{const p=passive(u.pasiva);if(!p)return 0;const max=p.cond==='bonus'?(+p.usos||Infinity):p.efecto==='moverbonus'?1:Infinity;return max-(u.pused||0)};
const canNerve=u=>{const p=passive(u.pasiva);return p?.efecto==='moverbonus'&&(p.cond==='bonus'||!!activePassive(u))&&passiveLeft(u)>0};
// botón de la pasiva como acción bonus (las de moverse usan su propio botón)
const abilityButton=(u,attr)=>{const p=passive(u.pasiva);if(!p||p.cond!=='bonus'||p.efecto==='moverbonus')return '';
  const n=passiveLeft(u),off=n<=0||(p.efecto==='curar'&&u.maxhp===undefined);
  return `<div class="row" style="margin-top:8px"><button ${attr} ${off?'disabled':''}>✨ ${esc(p.nombre)} (${n===Infinity?'∞':n} ${n===1?'uso':'usos'})</button></div><p class="muted">${passiveText(p)}</p>`};
function usePassive(u){
  const p=passive(u.pasiva);if(!p||p.cond!=='bonus'||p.efecto==='moverbonus'||passiveLeft(u)<=0)return false;
  u.pused=(u.pused||0)+1;log_(`${tag(u)} activa ${esc(p.nombre)}.`);
  if(p.efecto==='esfuerzo')u.energy=Math.min(ENERGY,u.energy+p.val);
  else if(p.efecto==='curar'){const h=Math.min(u.maxhp-u.hp,Math.round(u.maxhp*p.val/100));u.hp+=h;log_(`→ ${tag(u)} recupera ${h} PS.`)}
  else u.boost=2; // lo que queda de este turno y el siguiente
  return true;
}
const passiveDmg=(u,elem)=>{const p=activePassive(u);
  return p?.efecto==='dano'&&(p.elem==='propio'?u.tipos.includes(elem):p.elem===elem)?1+p.val/100:1};
const passiveLine=x=>{const p=passive(x.pasiva);return `<div class="muted">✨ ${p?`<b>${esc(p.nombre)}:</b> ${passiveText(p)}`:'Sin pasiva.'}</div>`};

function passiveList(){
  return `<div class="row" style="margin-bottom:12px"><button class="main" data-act="newpas">Nueva pasiva</button>${go('edit','Volver')}</div>
  <div class="grid">${byName(passives).map(p=>{const us=monsters.filter(x=>x.pasiva===p.id);return `<div class="card" style="margin:0"><h3>✨ ${esc(p.nombre)}</h3><p>${passiveText(p)}</p>
   <div class="muted">${us.length?'La tienen: '+us.map(x=>esc(x.nombre)).join(', '):'Nadie la tiene'}</div>
   <div class="row" style="margin-top:8px"><button data-act="editpas" data-id="${p.id}">Editar</button><button data-act="delpas" data-id="${p.id}">${S.confirmDel===p.id?'¿Seguro? Borrar':'Borrar'}</button></div></div>`}).join('')||'<p>No hay pasivas.</p>'}</div>`;
}
function passiveEditor(){
  const p=S.pdraft;
  const sel=(k,l,o)=>`<label>${l}<select data-f="${k}">${Object.entries(o).map(([v,t])=>`<option value="${v}" ${p[k]===v?'selected':''}>${t}</option>`).join('')}</select></label>`;
  const num=(k,l,min,max)=>`<label>${l}<input data-f="${k}" type="number" min="${min}" max="${max}" value="${esc(p[k])}"></label>`;
  const unit={dano:'Daño extra (%)',stat:'Aumento (%)',pasos:'Pasos',esfuerzo:'Esfuerzo',curar:'PS recuperados (%)'}[p.efecto];
  return `<form class="card" id="form"><h2>${passive(p.id)?'Editar':'Nueva'} pasiva</h2>
  <div class="row"><label>Nombre<input data-f="nombre" maxlength="24" value="${esc(p.nombre)}"></label></div>
  <h3 style="margin-top:12px">Cuándo se activa</h3><div class="row">${sel('cond','Condición',CONDS)}
   ${p.cond==='ps'?num('umbral','Por debajo del (% de PS)',1,100):''}
   ${p.cond==='clima'?sel('clima','Clima',Object.fromEntries(Object.entries(WEATHER).map(([k,w])=>[k,w.n]))):''}
   ${p.cond==='terreno'?sel('terreno','Terreno',Object.fromEntries(Object.entries(TERRAIN).filter(([k])=>k!=='roca').map(([k,t])=>[k,t.n]))):''}</div>
  <h3 style="margin-top:12px">Qué hace</h3><div class="row">${sel('efecto','Efecto',EFFECTS)}
   ${p.efecto==='dano'?sel('elem','Tipo de ataque',{propio:'El propio de la criatura',...Object.fromEntries(['Neutro',...TYPES].map(t=>[t,t]))}):''}
   ${p.efecto==='stat'?sel('stat','Estadística',STATN):''}
   ${p.efecto==='moverbonus'?'':num('val',unit,...LIMITS[p.efecto])}</div>
  ${p.cond==='bonus'?`<div class="row" style="margin-top:10px"><label>Usos por combate (0 = infinitos)<input data-f="usos" type="number" min="0" max="99" value="${esc(p.usos??1)}"></label></div>
   <p class="muted">Sustituye a la acción bonus de ese turno: como mucho un uso por turno.</p>`:''}
  <p class="muted">En fútbol no hay PS: «con pocos PS» se activa cuando tu equipo va perdiendo, y curar no tiene efecto.</p>
  <p id="err" class="tb"></p>
  <div class="row"><button class="main">Guardar pasiva</button><button type="button" data-act="go" data-v="pasivas">Cancelar</button></div></form>`;
}
const blankPassive=()=>{let n=1;while(passive('p'+n))n++;return{...MAREA,id:'p'+n,nombre:'',cond:'siempre',val:10}};
function savePassive(){
  const p={...S.pdraft},bad=[];
  p.nombre=p.nombre.trim();if(!p.nombre)bad.push('el nombre');
  p.umbral=p.cond==='ps'?int(p.umbral,1,100):25;if(p.umbral===null)bad.push('el porcentaje de PS (1 a 100)');
  p.val=p.efecto==='moverbonus'?1:int(p.val,...LIMITS[p.efecto]);if(p.val===null)bad.push(`el valor (${LIMITS[p.efecto].join(' a ')})`);
  if(p.cond==='bonus'){p.usos=int(p.usos??1,0,99);if(p.usos===null)bad.push('los usos (0 a 99)')}
  if(bad.length)return fail(bad);
  const i=passives.findIndex(x=>x.id===p.id);if(i<0)passives.push(p);else passives[i]=p;
  savePassives();S.screen='pasivas';render();
}

/* ---------- mazos ---------- */
const DIST_MAX=4; // movimientos distintos por mazo
const BASICS={bc:{nombre:'Básico cuerpo a cuerpo',dano:15,tipo:'cuerpo',alcance:1},bd:{nombre:'Básico a distancia',dano:10,tipo:'distancia',alcance:3}};
const basic=k=>({...BASICS[k],elem:'Neutro',area:'',radio:1});
const deckSize=d=>Object.values(d.movs).reduce((a,b)=>a+b,0)+d.bc+d.bd;
const deckValid=(x,d)=>{const ids=Object.keys(d.movs);return ids.every(i=>x.movs.includes(i))&&ids.length<=DIST_MAX&&deckSize(d)===DECK};
function defaultDeck(x){
  const movs={};let n=0;
  for(const id of x.movs.slice(0,DIST_MAX)){const c=Math.min(move(id).cartas,DECK-n);if(c){movs[id]=c;n+=c}}
  const fis=x.ataque>=x.atqEsp;
  const esp=x.bd0?Math.min(x.bd0,DECK-n):fis?0:DECK-n;
  return{id:'',nombre:'Predeterminado',movs,bc:DECK-n-esp,bd:esp};
}
const deckOf=(x,id)=>(x.mazos||[]).find(d=>d.id===id&&deckValid(x,d))||defaultDeck(x);
function deckTiles(x,d){
  return `<div class="hand" style="margin-top:8px">${Object.entries(d.movs).filter(([i])=>move(i)).map(([i,n])=>tile_(n,'',moveText(move(i)))).join('')}
   ${['bc','bd'].filter(k=>d[k]).map(k=>tile_(d[k],BASICS[k].nombre,`${BASICS[k].dano} daño · neutro · ${k==='bc'?'físico':'especial, distancia 3'}`)).join('')}</div>`;
}
function deckList(){
  const x=mon(S.deckFor);
  const card=(d,own)=>`<div class="card"><h3>${esc(d.nombre)} <span class="muted">${deckSize(d)}/${DECK}</span></h3>
   ${own&&!deckValid(x,d)?'<p class="tb">Incompleto: no se puede usar hasta que lo edites.</p>':''}${deckTiles(x,d)}
   <div class="row" style="margin-top:8px">${own?`<button data-act="editdeck" data-id="${d.id}">Editar mazo</button><button data-act="deldeck" data-id="${d.id}">${S.confirmDel===d.id?'¿Seguro? Borrar':'Borrar'}</button>`:'<button data-act="copydeck">Crear una copia editable</button>'}</div></div>`;
  return `<div class="row" style="margin-bottom:12px"><button class="main" data-act="newdeck">Crear mazo</button>${go('creatures','Volver')}</div>
   <h2>${face(x)} Mazos de ${esc(x.nombre)}</h2>${card(defaultDeck(x),false)}${(x.mazos||[]).map(d=>card(d,true)).join('')}`;
}
function openDeck(monId,deck,back){
  const x=mon(monId);
  let d=deck&&JSON.parse(JSON.stringify(deck));
  if(!d)d={id:'',nombre:`Mazo ${(x.mazos||[]).length+1}`,movs:{},bc:0,bd:0};
  for(const i in d.movs)if(!x.movs.includes(i))delete d.movs[i]; // movimientos que la criatura ya no tiene
  S.deckFor=monId;S.ddraft=d;S.deckBack=back;S.screen='mazoEditor';scrollTo(0,0);
}
function deckEditor(){
  const x=mon(S.deckFor),d=S.ddraft,n=deckSize(d),distinct=Object.keys(d.movs).length;
  const row=(key,count,label,canAdd)=>`<div class="card" style="margin:0"><div>${label}</div><div class="row" style="margin-top:6px">
    <button type="button" data-act="count" data-id="${key}" data-v="-1" ${count?'':'disabled'} aria-label="Quitar copia">−</button><b>${count}</b>
    <button type="button" data-act="count" data-id="${key}" data-v="1" ${canAdd&&n<DECK?'':'disabled'} aria-label="Añadir copia">+</button></div></div>`;
  return `<form id="form"><div class="card"><h2>${face(x)} Mazo de ${esc(x.nombre)}</h2>
   <div class="row"><label>Nombre<input data-f="nombre" maxlength="24" value="${esc(d.nombre)}"></label></div>
   <p><b>${n}/${DECK}</b> cartas · <b>${distinct}/${DIST_MAX}</b> movimientos distintos</p>
   <p id="err" class="tb"></p><div class="row"><button class="main">Guardar mazo</button><button type="button" data-act="canceldeck">Cancelar</button></div></div>
   <h3>Movimientos</h3><div class="grid">${x.movs.map(i=>row(i,d.movs[i]||0,moveText(move(i)),d.movs[i]||distinct<DIST_MAX)).join('')}</div>
   <h3 style="margin-top:12px">Ataques básicos</h3><div class="grid">${['bc','bd'].map(k=>row(k,d[k],`<b>${BASICS[k].nombre}</b><br><span class="muted">${BASICS[k].dano} daño · neutro · ${k==='bc'?'usa Ataque':'usa Ataque especial, distancia 3'}</span>`,true)).join('')}</div></form>`;
}
function countCard(key,v){
  const d=S.ddraft;
  if(v>0&&deckSize(d)>=DECK)return;
  if(key==='bc'||key==='bd'){d[key]=Math.max(0,d[key]+v);return}
  if(v>0&&!d.movs[key]&&Object.keys(d.movs).length>=DIST_MAX)return;
  d.movs[key]=(d.movs[key]||0)+v;if(d.movs[key]<=0)delete d.movs[key];
}
function saveDeck(){
  const x=mon(S.deckFor),d=JSON.parse(JSON.stringify(S.ddraft)),bad=[];
  d.nombre=d.nombre.trim();if(!d.nombre)bad.push('el nombre');
  if(deckSize(d)!==DECK)bad.push(`tiene que sumar ${DECK} cartas (lleva ${deckSize(d)})`);
  if(bad.length)return fail(bad);
  x.mazos??=[];
  if(!d.id){d.id='k'+Date.now();x.mazos.push(d)}else x.mazos[x.mazos.findIndex(k=>k.id===d.id)]=d;
  if(S.deckBack==='loadout')S.picks[S.slot.t][S.slot.i].deck=d.id;
  save();S.screen=S.deckBack;render();
}
// botones de estas pantallas; devuelve false si la acción no es suya
function extraClick(act,d){
  if(act==='newpas'){S.pdraft=blankPassive();S.screen='pasivaEditor'}
  else if(act==='editpas'){S.pdraft={...passive(d.id)};S.screen='pasivaEditor'}
  else if(act==='delpas'){
    if(S.confirmDel===d.id){passives=passives.filter(p=>p.id!==d.id);for(const x of monsters)if(x.pasiva===d.id)x.pasiva='';S.confirmDel=null;savePassives();save()}
    else S.confirmDel=d.id;
  }
  else if(act==='decks'){S.deckFor=d.id;S.screen='mazos';scrollTo(0,0)}
  else if(act==='newdeck')openDeck(S.deckFor,null,'mazos');
  else if(act==='newdeckhere')openDeck(S.picks[S.slot.t][S.slot.i].id,null,'loadout');
  else if(act==='copydeck')openDeck(S.deckFor,{...defaultDeck(mon(S.deckFor)),nombre:`Mazo ${(mon(S.deckFor).mazos||[]).length+1}`},'mazos');
  else if(act==='editdeck')openDeck(S.deckFor,mon(S.deckFor).mazos.find(k=>k.id===d.id),'mazos');
  else if(act==='deldeck'){
    const x=mon(S.deckFor);
    if(S.confirmDel===d.id){x.mazos=x.mazos.filter(k=>k.id!==d.id);S.confirmDel=null;save()}else S.confirmDel=d.id;
  }
  else if(act==='count')countCard(d.id,+d.v);
  else if(act==='canceldeck')S.screen=S.deckBack;
  else if(act==='usedeck')S.picks[S.slot.t][S.slot.i].deck=d.id;
  else return false;
  return true;
}
