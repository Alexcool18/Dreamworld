/* Efectos de sonido sintetizados (sin archivos): botones, confirmaciones, inicio, movimiento y golpes. */
const sonido=(()=>{
  const KEY='arena-hex-sonido';
  let activo=true,ctx=null,ruido=null,ultimoOk=-1,ultimoGolpe=-1;
  try{activo=localStorage.getItem(KEY)!=='0'}catch(e){}
  // el audio solo puede arrancar tras un toque, así que se crea en el primero
  function audio(){
    if(!activo)return null;
    try{ctx??=new(window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();return ctx}catch(e){return null}
  }
  function envolvente(c,t,dur,vol){
    const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    g.connect(c.destination);return g;
  }
  function tono(c,forma,f1,f2,inicio,dur,vol){
    const t=c.currentTime+inicio,o=c.createOscillator();o.type=forma;
    o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);
    o.connect(envolvente(c,t,dur,vol));o.start(t);o.stop(t+dur+.02);
  }
  function chasquido(c){
    if(!ruido){ruido=c.createBuffer(1,c.sampleRate*.09,c.sampleRate);const d=ruido.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
    return ruido;
  }
  function pisada(c,inicio){
    const t=c.currentTime+inicio,s=c.createBufferSource(),f=c.createBiquadFilter();
    s.buffer=chasquido(c);f.type='lowpass';f.frequency.value=800;s.connect(f);f.connect(envolvente(c,t,.08,.3));s.start(t);
  }
  // grave y con cuerpo: confirmar ataque, movimiento o criatura (no se duplica si coinciden botón y acción)
  function confirmar(c){
    if(c.currentTime-ultimoOk<.08&&ultimoOk>=0)return;ultimoOk=c.currentTime;
    tono(c,'triangle',330,330,0,.08,.26);tono(c,'triangle',247,220,.07,.17,.3);tono(c,'sine',123,110,.07,.2,.22);
  }
  // golpe seco: caída grave más chasquido; los golpes de área suenan como uno solo
  function golpe(c){
    if(c.currentTime-ultimoGolpe<.1&&ultimoGolpe>=0)return;ultimoGolpe=c.currentTime;
    const t=c.currentTime+.14,s=c.createBufferSource(),f=c.createBiquadFilter();
    tono(c,'sine',190,45,.14,.24,.6);tono(c,'square',110,40,.14,.09,.14);
    s.buffer=chasquido(c);f.type='lowpass';f.frequency.value=2200;s.connect(f);f.connect(envolvente(c,t,.09,.5));s.start(t);
  }
  return{
    confirmar(){const c=audio();if(c)confirmar(c)},
    golpe(){const c=audio();if(c)golpe(c)},
    boton(){const c=audio();if(c)tono(c,'triangle',620,880,0,.07,.12)},
    inicio(){const c=audio();if(!c)return;tono(c,'sine',196,131,0,.55,.4);tono(c,'triangle',392,262,0,.45,.22);tono(c,'square',98,98,0,.3,.07)},
    // confirmación al elegir la casilla y, a continuación, un paso por cada casilla recorrida
    mover(pasos=1){const c=audio();if(!c)return;confirmar(c);
      for(let i=0;i<Math.min(6,Math.max(2,pasos));i++)pisada(c,.28+i*.12)},
    get activo(){return activo},
    alternar(){activo=!activo;try{localStorage.setItem(KEY,activo?'1':'0')}catch(e){}return activo}
  };
})();
(()=>{
  const b=document.createElement('button');b.type='button';b.id='mudo';
  const pintar=()=>{b.textContent=sonido.activo?'🔊':'🔇';b.setAttribute('aria-label',sonido.activo?'Silenciar':'Activar sonido')};
  pintar();document.body.appendChild(b);
  // botones que cierran una decisión: criatura, ataque, objeto, acción o paso al siguiente
  const ACT=['pick','draft','next','end','bonus','use','ability','usedeck','arena','fight','start'];
  const FB=['sel','pick','nocard','weak','support','item','next','end','bonus','ability','react','clash','pen','kick','assign','begin'];
  const esConfirmar=x=>{const{act,fb,v}=x.dataset;
    return x.classList.contains('main')||ACT.includes(act)||(act==='mode'&&v!=='move')||FB.includes(fb)};
  // en captura: suena antes de que la pantalla se vuelva a dibujar
  document.addEventListener('click',e=>{
    const x=e.target.closest('button');if(!x||x.disabled)return;
    if(x===b){sonido.alternar();pintar();sonido.boton();return}
    if(x.classList.contains('play'))sonido.inicio();else if(esConfirmar(x))sonido.confirmar();else sonido.boton();
  },true);
})();
