const AnimalSprites=(()=>{
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
// sprites: tamaño original en px de cada personaje (sprites/<id>.png); en el juego se usan las versiones de sprites/game/
const SPR={lombriz:[319,298],hormiga:[263,292],caracol:[314,259],escarabajo:[330,292],avestruz:[307,356],vaquita:[214,237],abeja:[289,286],mosca:[280,252],
  mosquito:[236,291],saltamontes:[353,309],mantis:[371,321],arana:[309,218],escorpion:[324,277],oruga:[328,261],mariposa:[245,278]};
const sprURL=id=>'sprites/game/'+id+'.png';
// cuerpo del bicho: el sprite y, detrás, la misma silueta un poco más grande con el color del equipo
const STEX={},SGEO={},SK=.104;
function sprTex(id){return STEX[id]||(STEX[id]=new THREE.TextureLoader().load(sprURL(id)))}
const OUTV='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  OUTF='uniform sampler2D map;uniform vec3 col;varying vec2 vUv;void main(){float a=texture2D(map,vUv).a;if(a<.1)discard;gl_FragColor=vec4(col,.95);}';
// Cuatro cuadros por paso. Sólo se deforman las zonas móviles del dibujo.
// Coordenadas UV desde abajo. El contorno comparte la misma pose que el cuerpo.
const GAIT={
  lombriz:'crawl',oruga:'crawl',caracol:'slide',saltamontes:'hop',
  abeja:'fly',mosca:'fly',mosquito:'fly',mariposa:'fly',
  arana:'scuttle',escorpion:'scuttle',escarabajo:'scuttle',
  avestruz:'stride',hormiga:'stride',mantis:'stride',vaquita:'stride'
};
function stepGeo(id,frame){
  if(frame<0)return SGEO[id];
  const key=id+frame;if(SGEO[key])return SGEO[key];
  const [w,h]=SPR[id],kind=GAIT[id],g=new THREE.PlaneGeometry(w*SK,h*SK,16,12).translate(0,h*SK/2-1.5,0);
  const {position:p,uv}=g.attributes,s=[0,1,0,-1][frame],c=[1,0,-1,0][frame];
  for(let i=0;i<p.count;i++){
    const x=uv.getX(i),y=uv.getY(i);
    let dx=0,dy=0;
    if(kind==='crawl'||kind==='slide'){
      const amp=kind==='slide'?.45:1,tail=Math.max(0,1-x*1.6)*Math.max(0,1-y*1.6);
      dx=amp*tail*5*(1-c);
      dy=amp*Math.sin(x*Math.PI)*Math.max(0,1-y*2)*2.8*(1+s);
    }else if(kind==='fly'){
      const wing=Math.max(0,1-x*1.9)*clamp((y-.35)*3,0,1);
      dx=wing*4*(1-c);dy=wing*5*s;
    }else{
      const many=kind==='scuttle',leg=clamp(1-y/(many?.46:.32),0,1);
      const side=many?Math.sin(x*Math.PI*5):clamp((x-.48)*6,-1,1);
      dx=leg*side*c*(many?2:3);
      dy=leg*Math.max(0,side*s)*4;
    }
    p.setXY(i,p.getX(i)+dx,p.getY(i)+dy);
  }
  return SGEO[key]=g
}
function spriteBody(id,col){const[w,h]=SPR[id]||SPR.lombriz;
  const g=SGEO[id]||(SGEO[id]=new THREE.PlaneGeometry(w*SK,h*SK).translate(0,h*SK/2-1.5,0)),grp=new THREE.Group();
  const out=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:{map:{value:sprTex(id)},col:{value:new THREE.Color(col)}},vertexShader:OUTV,fragmentShader:OUTF,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
  out.scale.set(1.08,1.06,1);out.position.set(0,-.8,-.6);
  const body=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:sprTex(id),transparent:true,alphaTest:.03,depthWrite:false,side:THREE.DoubleSide}));
  grp.add(out,body);grp.userData.animal=id;return grp}
const HIT_LEAN={lombriz:.32,oruga:-.18,caracol:.06,avestruz:-.31,hormiga:.24,mantis:-.23,
  vaquita:.42,arana:.08,escorpion:-.2,escarabajo:.28,saltamontes:.36,abeja:-.48,mosca:.52,mosquito:-.62,mariposa:.34};
// Compresión, salto, vuelco y caída dentro de los 1,2 s antes de la explosión.
// [escala x, escala y, giro, altura del centro en unidades del semialto]
const BYE=[[1.2,.65,0,.65],[.84,1.22,.18,1.58],[1,1,.65,2.1],[1,1,1.4,1.85],
  [1,.94,2.45,1.3],[1.24,.56,Math.PI,.56],[1,.85,Math.PI,.85],[1.12,.66,Math.PI,.66]];
// Las mismas cuatro poses sirven para caminar y festejar. El festejo exagera
// el gesto propio del animal y añade un remate. [desplazamiento, altura, giro, escala vertical]
function gesture(id,f,joy){
  const s=[0,1,0,-1][f],c=[1,0,-1,0][f],up=Math.abs(s),h=(1-c)/2;
  switch(id){
    case 'lombriz':return [0,0,(joy?.35:.08)*s,1-(joy?.29:.12)*c]; // resorte
    case 'oruga':return [2*s,joy?8*h:0,-.16*c,1+(joy?.3:.12)*s]; // onda
    case 'caracol':return [0,0,joy?.43*h:.045*s,1+(joy?.16:.05)*c]; // asoma
    case 'avestruz':return [0,(joy?16:4)*up,(joy?.32:.13)*c,1-.08*c]; // patada
    case 'hormiga':return [s,joy?12*h:2*up,joy?.23*s:-.12+.05*c,1-.07*up]; // marcha
    case 'mantis':return [2*s,joy?6*up:h,joy?.36*c:-.17*h,1+.12*s]; // reverencia
    case 'vaquita':return [0,(joy?14:3)*h,(joy?.45:.16)*s,1-.12*c]; // balanceo
    case 'arana':return [(joy?9:2)*s,joy?6*up:up,.07*c,1-(joy?.21:.07)*up]; // paso lateral
    case 'escorpion':return [0,joy?9*h:up,(joy?.34:.13)*s,1+.08*c]; // aguijón arriba
    case 'escarabajo':return [0,joy?15*h:2*h,joy?-.3*s:-.09*h,1-(joy?.24:.12)*c]; // pisotón
    case 'saltamontes':return [0,[0,5,8,4][f]*(joy?3:1),-.18*s,[.74,1.14,1,.95][f]];
    case 'abeja':return [(joy?8:1)*c,(joy?12:5)+(joy?8:2)*s,-.15+.13*c,1]; // círculo
    case 'mosca':return [(joy?7:2)*s,(joy?14:4)*up+2,.16*s,1]; // zigzag
    case 'mosquito':return [joy?8*s:0,3+(joy?17:6)*h,-.24*c,1+.07*s]; // picada
    case 'mariposa':return [(joy?10:2)*s,(joy?16:6)*h+3,(joy?.4:.18)*s,1-.07*c];
    default:return [0,0,0,1];
  }
}
// Gestos breves, ocho cuadros. La fase también se puede fijar en la página de pruebas.
function idlePose(id,f){
  const k=[.25,.65,1,1,.85,.55,.3,.1][f],s=[0,1,0,-1][f%4],tap=f%2;
  switch(id){
    case 'lombriz':return [0,0,-.17*s*k,1+(f<2?-.18:.26)*k];
    case 'oruga':return [2*s,k,.14*s,1-.16*k];
    case 'caracol':return [-3*k,0,.08*k,1-.32*k];
    case 'avestruz':return [0,0,-.23*Math.abs(s),1-.16*Math.abs(s)];
    case 'hormiga':return [s,tap*2,.09*s,1-.06*tap];
    case 'mantis':return [0,0,.22*(f<4?1:-1)*k,1+.06*k];
    case 'vaquita':return [0,k,.16*s,1+.06*s];
    case 'arana':return [4*s*k,0,.06*s,1-.14*tap];
    case 'escorpion':return [0,0,.21*k,1+.13*k];
    case 'escarabajo':return [0,0,-.1*k,1+(f<2?-.13:.14)*k];
    case 'saltamontes':return [0,0,-.12*k,1-.24*k];
    case 'abeja':return [s,7*k,-.08*k,1];
    case 'mosca':return [5*s,4*tap,.17*s,1];
    case 'mosquito':return [3*s,8*k,-.22*s,1+.06*k];
    case 'mariposa':return [3*s*k,6*k,.14*s,1-.04*k];
  }
}
// Elasticidad del salto y de la caída.
const SPRING={lombriz:1.35,oruga:1.18,caracol:.52,avestruz:1.12,hormiga:.95,mantis:1.05,
  vaquita:.84,arana:.72,escorpion:.68,escarabajo:.57,saltamontes:1.55,abeja:.55,mosca:.42,mosquito:.65,mariposa:.48};
function animate(u,dt,{TT,WALK,aiming,death,skip,step,confetti,charge=0,crouch=0,tired=false,idleFrame,random=Math.random}){
  const ph=u.x*.07+u.team,b=u.bod,body=b.children[1];
  const vx=dt>0?(u.x-(u.px??u.x))/dt:0;u.px=u.x;
  if(u.grounded&&u.wasAir){u.land=.22;u.impact=clamp(u.fallSpeed/350,.35,1.4)}
  u.wasAir=!u.grounded;u.fallSpeed=u.vy;
  const id=b.userData.animal,kind=GAIT[id];
  const spring=SPRING[id],moving=Math.abs(vx)>8;
  const calm=!u.doom&&!u.frozen&&!u.rope&&!u.jet&&skip==null&&!(u.cheerT>0||u.hitT>0||u.flipT>0);
  const resting=calm&&u.grounded&&!moving&&!u.vx&&!charge&&!crouch&&!(u.land>0||u.kickT>0||u.duckT>0);
  if(!resting)u.idleWait=null;
  else if(idleFrame==null){
    if(u.idleWait==null)u.idleWait=5+10*random();
    u.idleWait-=dt;
    if(u.idleWait<=0){
      idleFrame=Math.min(7,Math.floor(-u.idleWait*8));
      if(u.idleWait<=-1)u.idleWait=null;
    }
  }
  let sx=1,sy=1,rz=0,oy=0,ox=0,frame=-1;
  if(!u.grounded){const v=clamp(u.vy/700,-1,1);sy=1-v*.25*spring;sx=1+v*.15*spring;rz=-clamp(u.vx/700,-1,1)*.35*u.facing;
    if(calm){frame=kind==='fly'?Math.floor(TT*12)%4:v<0?1:3;rz+=v*HIT_LEAN[id]*u.facing}}
  else if(u.vx){rz=-clamp(u.vx/400,-1,1)*.3*u.facing;sy=.92;sx=1.06}
  else if(!u.doom&&moving){
    u.wp=((u.wp||0)+Math.min(Math.abs(vx),WALK)*dt)%24;
    frame=Math.floor(u.wp/6);
    [ox,oy,rz,sy]=gesture(id,frame,false);sx=1.5-.5*sy;ox*=u.facing;rz*=u.facing;
  }else{sy=1+Math.sin(TT*2.6+ph)*.035;sx=1-Math.sin(TT*2.6+ph)*.015;rz=Math.sin(TT*1.3+ph)*.03;
    if(aiming)rz+=clamp(u.aim,-1,1)*.1}
  if(resting&&idleFrame>=0){
    [ox,oy,rz,sy]=idlePose(id,idleFrame);frame=idleFrame%4;
    sx=1.5-.5*sy;ox*=u.facing;rz*=u.facing;
  }
  if(u.land>0){
    const k=u.land/.22*spring*u.impact;u.land-=dt;sy*=1-.19*k;sx*=1+.13*k;
  }
  if(calm&&u.grounded){
    if(tired){
      const breath=Math.sin(TT*4+ph);sy*=.9+.055*breath;rz-=u.facing*(.12+.05*breath);
    }
    if(crouch){sy*=1-.18*spring*crouch;sx*=1+.12*spring*crouch}
    if(charge){sy*=1-.12*charge;rz-=u.facing*.11*charge;ox+=Math.sin(TT*64)*charge*charge*1.35}
    if(u.kickT>0){
      const k=[-.15,.24,.68,1][Math.min(3,Math.floor(u.kickT/.05))]*u.kick;
      ox-=u.facing*5*k;rz+=u.facing*.18*k;sy*=1-.1*k;
    }else if(u.duckT>0){
      const k=clamp(Math.min((.48-u.duckT)*12,u.duckT*5),0,1);
      sy*=1-.36*k;sx*=1+.18*k;rz-=u.facing*.14*k;
    }
  }
  if(u.kickT>0)u.kickT-=dt;
  if(u.duckT>0)u.duckT=calm?u.duckT-dt:0;
  let face=u.facing;
  if(u.hitT>0){
    const t=u.hitT,k=[0,-.3,.45,1][Math.min(3,Math.floor(t*10))];u.hitT-=dt;
    const squash=kind==='slide'?.42:kind==='crawl'?.32:kind==='fly'?.1:.22;
    sy*=1-squash*k;sx*=1+squash*k*.65;ox=-3*k*face;
    rz+=face*k*HIT_LEAN[id];
    frame=k>0?2:0;body.material.color.setRGB(1,1-t*1.4,1-t*1.4);
  }else if(u.hitT!==undefined){u.hitT=undefined;body.material.color.setRGB(1,1,1)}
  if(u.cheerT>0){u.cheerT-=dt;
    const j=Math.floor((2-u.cheerT)*8);
    if(u.hitT===undefined&&j<15){
      frame=j%4;
      [ox,oy,rz,sy]=gesture(id,frame,true);
      if(j>=4&&j<12)face=-face;
      ox*=face;rz*=face;sx=1.5-.5*sy;
    }
    if(confetti&&Math.random()<dt*14)confetti()}
  if(u.flipT>0){u.flipT=u.grounded&&u.flipT<.6?0:u.flipT-dt;const k=1-Math.max(0,u.flipT)/.75;const d=u.flipD||u.facing;face=d;rz=k*Math.PI*2*d;const hc=17;ox+=hc*Math.sin(rz);oy+=hc-hc*Math.cos(rz)}
  if(skip!=null){const k=skip*2.2,h=Math.abs(Math.sin(k*Math.PI));oy+=h*16;sy*=1+(h-.4)*.12;sx*=1-(h-.4)*.08;rz=0;const j=Math.floor(k);if(j!==u.skJ){u.skJ=j;step()}}
  if(u.doom&&death!=null){
    const j=clamp(Math.floor((1.2-death)*8),0,BYE.length-1);
    const [x,y,a,lift]=BYE[j],r=SPR[id][1]*SK*.65*(u.big||1);
    const jump=[0,.35,1,.85,.3,0,0,0][j];
    frame=j%4;sx=x;sy=y;rz=a*face;
    let height=lift;
    if(kind==='fly'){ox=6*Math.sin(a*3);height+=.65*jump;rz*=-1}
    else if(kind==='hop')height+=jump;
    else if(kind==='scuttle')rz*=-1;
    else if(kind==='crawl'||kind==='slide'){
      rz*=.12;sy=[.68,1.32,1.14,.86,.54,.27,.46,.32][j];sx=1.5-.5*sy;height=sy;
    }
    // El último impulso repite el gesto del animal antes de caer.
    const [side,bounce,turn]=gesture(id,frame,true);
    ox+=side*jump;rz+=face*turn*jump;height+=bounce*jump*.025;
    ox+=r*sy*Math.sin(rz);oy=r*(height-sy*Math.cos(rz));
  }
  b.children[0].geometry=body.geometry=stepGeo(id,frame);
  b.position.set(ox,oy,0);b.scale.set(face*1.3*sx*(u.big||1),1.3*sy*(u.big||1),1.3);b.rotation.set(0,0,rz)}
/* ---------- piezas: todo lo que es de varias formas se une en una sola malla (menos draw calls) ---------- */
const GEO={},_o=new THREE.Object3D();
const geoS=()=>GEO.s||(GEO.s=new THREE.SphereGeometry(1,14,10));
const geoC=(a,b,h)=>{const k='c'+a+'_'+b+'_'+h;return GEO[k]||(GEO[k]=new THREE.CylinderGeometry(a,b,h,8))};
const geoT=(a,t)=>{const k='t'+a+'_'+t;return GEO[k]||(GEO[k]=new THREE.TorusGeometry(a,t,6,18))};
const geoB=(w,h,d)=>{const k='b'+w+'_'+h+'_'+d;return GEO[k]||(GEO[k]=new THREE.BoxGeometry(w,h,d))};
function part(geo,col,x,y,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){_o.position.set(x,y,z);_o.rotation.set(rx,ry,rz);_o.scale.set(sx,sy,sz);_o.updateMatrix();return{geo,col,m:_o.matrix.clone()}}
const M=c=>new THREE.Color(c);
const S=(r,c,x,y,z=0,sx=1,sy=1,sz=1)=>part(geoS(),c,x,y,z,0,0,0,r*sx,r*sy,r*sz);
const C=(a,b,h,c,x,y,z=0,rx=0,ry=0,rz=0)=>part(geoC(a,b,h),c,x,y,z,rx,ry,rz);
const T=(a,t,c,x,y,z=0,rx=0,ry=0,rz=0)=>part(geoT(a,t),c,x,y,z,rx,ry,rz);
const B=(w,h,d,c,x,y,z=0,rx=0,ry=0,rz=0)=>part(geoB(w,h,d),c,x,y,z,rx,ry,rz);
function mergeParts(L){let nv=0,ni=0;for(const p of L){nv+=p.geo.attributes.position.count;ni+=p.geo.index?p.geo.index.count:p.geo.attributes.position.count}
  const P=new Float32Array(nv*3),N=new Float32Array(nv*3),Cc=new Float32Array(nv*3),I=new Uint32Array(ni),v=new THREE.Vector3(),nm=new THREE.Matrix3();let vo=0,io=0;
  for(const p of L){const pa=p.geo.attributes.position,na=p.geo.attributes.normal;nm.getNormalMatrix(p.m);
    for(let i=0;i<pa.count;i++){const o=(vo+i)*3;v.fromBufferAttribute(pa,i).applyMatrix4(p.m);P[o]=v.x;P[o+1]=v.y;P[o+2]=v.z;v.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();N[o]=v.x;N[o+1]=v.y;N[o+2]=v.z;Cc[o]=p.col.r;Cc[o+1]=p.col.g;Cc[o+2]=p.col.b}
    const ix=p.geo.index;if(ix)for(let i=0;i<ix.count;i++)I[io++]=ix.getX(i)+vo;else for(let i=0;i<pa.count;i++)I[io++]=i+vo;vo+=pa.count}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('color',new THREE.BufferAttribute(Cc,3));g.setIndex(new THREE.BufferAttribute(I,1));g.computeBoundingSphere();return g}

// Centro del borde inferior del gorro y ancho, relativos al PNG. Giro en radianes.
// La visera queda visible y marca la dirección de la mirada.
const HAT={
  lombriz:[.565,.217,.535,.46],hormiga:[.51,.355,.61,.32],caracol:[.64,.204,.46,.36],
  escarabajo:[.53,.275,.34,.45],avestruz:[.42,.19,.56,.4],vaquita:[.645,.388,.63,.4],
  abeja:[.625,.31,.49,.38],mosca:[.68,.197,.49,.39],mosquito:[.59,.24,.46,.39],
  saltamontes:[.66,.333,.45,.3],mantis:[.61,.248,.36,.11],arana:[.56,.31,.415,.25],
  escorpion:[.555,.467,.36,.26],oruga:[.705,.303,.435,.26],mariposa:[.655,.38,.48,.29]
};
let hatGeo,hatMaterial;
function santaHat(id){
  const [u,v,width,angle]=HAT[id],[w,h]=SPR[id],sz=width*w*SK/1.12;
  if(!hatGeo){
    // Una sola superficie curva evita huecos entre los tres tramos al inclinar el gorro.
    const cone=new THREE.LatheGeometry([[.5,.08],[.43,.4],[.31,.72],[.18,.92],[0,1.08]]
      .map(([r,y])=>new THREE.Vector2(r,y)),16);
    const pos=cone.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)-.33*pos.getY(i)**5);
    cone.computeVertexNormals();
    const white=M(0xf7f7f2);
    hatGeo=mergeParts([part(cone,M(0xd92b34),0,0),C(.56,.56,.2,white,0,.08),S(.14,white,-.43,1.05,0,1,1.3)]);
  }
  hatMaterial??=new THREE.MeshLambertMaterial({vertexColors:true});
  const m=new THREE.Mesh(hatGeo,hatMaterial);
  m.scale.set(sz,sz*.72,sz*.24);
  m.position.set((u-.5)*w*SK,(1-v)*h*SK-1.5,2);
  m.rotation.z=angle;
  return m
}
return {SPR,sprURL,spriteBody,animate,santaHat,M,S,C,T,B,part,mergeParts};
})();

