// Live glass logo. mode 'reel': over the reel. 'green': slow spin over the green glow. 'agency': looping letter animation.
window.glassHero=(cv,{mode='reel',clip='',still='',behind=false,calm=false,paused=()=>false,at=()=>({x:0,y:.11,s:1})})=>{let R;try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true})}catch{cv.remove();return null}
R.setPixelRatio(Math.min(devicePixelRatio,2));const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(35,1,.1,80);cam.position.z=10;
const reel=mode==='reel',v=document.createElement('video');v.muted=v.loop=v.playsInline=true;if(reel)v.src=clip;
const tx=t=>{t.minFilter=t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;return t},blank=new THREE.Texture();
const U={a:{value:reel?tx(new THREE.TextureLoader().load(still)):blank},b:{value:reel?tx(new THREE.VideoTexture(v)):blank},m:{value:0},d:{value:.2},s:{value:1},o:{value:1},h:{value:new THREE.Color('#39ff14')},g:{value:reel?0:1}};
const mat=new THREE.ShaderMaterial({depthWrite:false,depthTest:false,blending:THREE.NoBlending,uniforms:U,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,.9999,1.);}',
fragmentShader:`varying vec2 u;uniform sampler2D a,b;uniform float m,d,s,o,g;uniform vec3 h;
float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec3 c;if(g>.5){vec2 q=(u-vec2(.5,.06))*vec2(min(s,1.6),1.);float r=length(q);c=h*(1.1*exp(-r*r*26.)+.22*exp(-r*r*5.)+.012)+vec3(.5)*exp(-r*r*70.);c*=d;}
else{float A=1920./900.;vec2 k=s>A?vec2(1.,A/s):vec2(s/A,1.);vec2 p=(u-.5)*k+.5;c=pow(mix(texture(a,p).rgb,texture(b,p).rgb,m),vec3(2.2))*d;}
gl_FragColor=vec4(c*o,o);
#include <colorspace_fragment>
gl_FragColor.rgb+=(n(gl_FragCoord.xy)+n(gl_FragCoord.xy+7.)-1.)/255.*o;}`});
const bg=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);bg.frustumCulled=false;bg.renderOrder=-10;sc.add(bg);
// bright inside the letters, dim around them; 'behind' leaves the surround clear so YouTube shows through
bg.onBeforeRender=r=>{const t=r.getRenderTarget();U.d.value=t?(reel?1.5:2.3):(reel?.13:.7);U.o.value=!t&&behind?0:1;mat.uniformsNeedUpdate=true};
const L=[[[15,122,66,107,66,310,178,280,178,80,230,68,230,240,135,340,108,346,15,292]],[[267,60,397,38,473,118,473,182,300,206,300,260,466,234,466,280,253,314,253,286,322,158,428,141,428,80,267,105]],[[521,23,640,12,733,90,733,261,683,264,683,59,571,66,571,270,521,274]],[[889,10,1078,21,1078,68,940,58,940,103,1030,108,1030,155,940,149,940,216,1078,227,1078,273,961,264,889,154]],[[1126,28,1234,42,1327,138,1327,309,1276,300,1276,226,1175,210,1175,284,1126,278],[1175,82,1276,97,1274,212,1222,172,1175,164]],[[1391,72,1511,100,1589,200,1589,292,1511,350,1391,322],[1440,130,1541,156,1541,310,1440,286]]];
const glass=new THREE.Group();sc.add(glass);
{const es=new THREE.Scene();es.background=new THREE.Color(.05,.09,.07);const box=(x,y,z,w,h,c,k)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k)}));m.position.set(x,y,z);m.scale.set(w,h,.6);m.lookAt(0,0,0);es.add(m)};
 box(0,9,3,7,2,'#ffffff',7);box(-9,2,5,1.6,6,'#d9fff0',5);box(9,-1,4,1.4,5,'#ffd9b8',5);box(0,-8,2,7,2,'#37c27c',5);box(0,3,10,1,1,'#fff',12);
 const pm=new THREE.PMREMGenerator(R);sc.environment=pm.fromScene(es,.03).texture}
const gm=new THREE.MeshPhysicalMaterial({color:'#ffffff',transmission:1,roughness:0,thickness:1.5,ior:1.5,iridescence:.35,iridescenceIOR:1.3,clearcoat:1,clearcoatRoughness:0,envMapIntensity:reel?1.1:1.8});
const K=6.4/1600;
L.forEach(a=>{const o=a[0];let x0=1e9,x1=0;for(let i=0;i<o.length;i+=2){x0=Math.min(x0,o[i]);x1=Math.max(x1,o[i])}const cx=(x0+x1)/2;
 const pts=p=>{const v=[],r=[];for(let i=0;i<p.length;i+=2)v.push(new THREE.Vector2((p[i]-cx)*K,(180-p[i+1])*K));
  v.forEach((q,i)=>{const a=v[(i+v.length-1)%v.length],b=v[(i+1)%v.length],t=x=>q.clone().lerp(x,Math.min(.45,.085/q.distanceTo(x))),A=t(a),C=t(b);for(let k=0;k<=6;k++){const u=k/6;r.push(new THREE.Vector2((1-u)*(1-u)*A.x+2*u*(1-u)*q.x+u*u*C.x,(1-u)*(1-u)*A.y+2*u*(1-u)*q.y+u*u*C.y))}});return r};
 const s=new THREE.Shape(pts(o));if(a[1])s.holes.push(new THREE.Path(pts(a[1])));
 const g=new THREE.ExtrudeGeometry(s,{depth:.06,bevelEnabled:true,bevelThickness:.19,bevelSize:.1,bevelOffset:-.07,bevelSegments:18});g.translate(0,0,-.03);
 const m=new THREE.Mesh(g,gm);m.position.x=m.hx=(cx-800)*K;m.in=0;m.out=0;glass.add(m)});


let px=0,py=0,mx=0,my=0,asp=1,run=true,seen=true;const t0=performance.now();
const mv=e=>{mx=e.clientX/innerWidth*2-1;my=1-e.clientY/innerHeight*2};addEventListener('pointermove',mv);
const size=()=>{const w=cv.clientWidth,h=cv.clientHeight;if(!w)return;asp=w/h;R.setSize(w,h,false);cam.aspect=asp;cam.updateProjectionMatrix();U.s.value=asp};
const ro=new ResizeObserver(size);ro.observe(cv);size();
const io=new IntersectionObserver(([e])=>{seen=e.isIntersecting;if(reel)seen&&!paused()?v.play().catch(()=>{}):v.pause()});io.observe(cv);
v.addEventListener('playing',()=>{const t=performance.now(),f=()=>{U.m.value=Math.min(1,(performance.now()-t)/900);U.m.value<1&&run&&requestAnimationFrame(f)};f()},{once:true});
const HUE=['#39ff14','#14d8ff','#ff4fd0','#ffb114'].map(c=>new THREE.Color(c)),ease=x=>x<0?0:x>1?1:x*x*x*(x*(x*6-15)+10);
const tick=()=>{if(!run)return;requestAnimationFrame(tick);if(!seen||paused())return;px+=(mx-px)*.05;py+=(my-py)*.05;
const t=calm?0:(performance.now()-t0)/1000,a=at();glass.scale.setScalar(Math.min(1.2,6.306*asp/7.2)*a.s);glass.position.set(a.x*6.306*asp,a.y*6.306,0);
glass.rotation.set(-py*.08,mode==='green'?Math.sin(t*.45)*.75+px*.1:px*.12,0);
const T=6,p=t%T,c=Math.floor(t/T);
if(mode==='agency')U.h.value.copy(HUE[c%4]).lerp(HUE[(c+1)%4],ease((p-3)/1.8));
glass.children.forEach((m,i)=>{const e=mode==='agency'?ease((p-2.6-i*.14)/1.5):0;m.position.set(m.hx,Math.sin(e*Math.PI)*.55,Math.sin(e*Math.PI)*.9);m.rotation.set(0,(i-2.5)*.03+e*Math.PI*2,0)});R.render(sc,cam)};tick();
return()=>{run=false;v.pause();v.removeAttribute('src');v.load();ro.disconnect();io.disconnect();removeEventListener('pointermove',mv);R.dispose();R.forceContextLoss()}};
