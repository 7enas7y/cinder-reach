// Rendering core: renderer, camera, lights, vertex-coloured geometry builder, particles, gore, telegraphs, audio.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { tex, fleshNoise } from './char.js';
export { THREE };

export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const irnd = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- renderer ---------- */
export const canvas = document.getElementById('gl');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping; // the film pass at the end does tone mapping
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;
export const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x201010, 34, 80);
scene.background = new THREE.Color(0x201010);
export const camera = new THREE.PerspectiveCamera(40, 1, 1, 160);
export const YAW = Math.PI / 4;
export const view = { w: 1, h: 1, dist: 28, zoom: 1, shake: 0, pr: Math.min(devicePixelRatio || 1, 2) };

export const hemi = new THREE.HemisphereLight(0xffffff, 0x442222, .3);
export const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 21, bottom: -21, near: 5, far: 90 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.5;
export const back = new THREE.DirectionalLight(0xff4040, 0.8);
export const lamp = new THREE.PointLight(0xffc8a0, 0, 32, 1.35);
for (const l of [hemi, sun, back, lamp]) l.layers.enable(1);
scene.add(hemi, sun, sun.target, back, back.target, lamp);

/* reflected light: a small painted sky per zone, filtered for every roughness */
const pmrem = new THREE.PMREMGenerator(renderer), envs = {};
export function setEnv(key, sky, sunC, ground, k = 1) {
  if (!envs[key]) {
    const W = 128, H = 64, d = new Float32Array(W * H * 4), S = new THREE.Color(sky), U = new THREE.Color(sunC), G = new THREE.Color(ground);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const e = (j / (H - 1) - .5) * Math.PI, az = i / W * Math.PI * 2, y = Math.sin(e), o = (j * W + i) * 4, cl = .75 + .25 * Math.sin(az * 3 + 2 * Math.sin(e * 5)) * Math.cos(e * 7 + az); let r, g, b; if (y > 0) { const h = Math.pow(1 - y, 3); r = S.r * cl * (.55 + h); g = S.g * cl * (.55 + h); b = S.b * cl * (.55 + h); } else { const f = .55 + y * .3; r = G.r * f; g = G.g * f; b = G.b * f; } const q = Math.max(0, Math.cos(e - .95) * .5 + .5 * Math.cos(az - 2.2) * Math.cos(e)); const s = Math.pow(Math.max(0, q), 40) * 26 + Math.pow(Math.max(0, q), 6) * .7; d[o] = (r + U.r * s) * k; d[o + 1] = (g + U.g * s) * k; d[o + 2] = (b + U.b * s) * k; d[o + 3] = 1; }
    const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true; envs[key] = pmrem.fromEquirectangular(t).texture; t.dispose();
  }
  scene.environment = envs[key];
}

/* ---------- film pipeline: HDR scene → bloom → grade ---------- */
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }), mk = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), b1 = mk(), b2 = mk(), b3 = mk(), b4 = mk(), air = mk();
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(); quad.frustumCulled = false; qs.add(quad);
const pass = (u, f) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;' + f });
const mBright = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 d;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec3 s=texture2D(t,u+d*vec2(float(i%2)*2.-1.,float(i/2)*2.-1.)).rgb;s=min(s,vec3(24.));c+=s/(1.+max(s.r,max(s.g,s.b))*.12);}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.9,2.2,l),1.);}');
const mBlur = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,u).rgb*.227;c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;c+=(texture2D(t,u+d*3.231).rgb+texture2D(t,u-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}');
export const grade = { t: { value: null }, a: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, time: { value: 0 }, exp: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, hurt: { value: 0 }, dim: { value: 1 } };
const mFilm = pass(grade, `uniform sampler2D t,a,b;uniform vec2 px;uniform float time,exp,hurt,dim;uniform vec3 tint;
  vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 q=v*(v+.0245786)-.000090537,w=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(q/w),0.,1.);}
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 q=u-.5;float r=dot(q,q);vec2 ca=q*r*(.0022+hurt*.05);vec3 c=vec3(texture2D(t,u+ca).r,texture2D(t,u).g,texture2D(t,u-ca).b);
    vec3 n=(texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*.25;c=max(vec3(0.),c+clamp(c-n,-.25,.25)*.55);
    c+=texture2D(a,u).rgb*.55+texture2D(b,u).rgb*.65;c*=exp*dim*1.55*(1.-r*1.55);c=aces(c);float l=dot(c,vec3(.2126,.7152,.0722));float rd=clamp((c.r-max(c.g,c.b))*4.,0.,1.);c=mix(vec3(l),c,mix(.74,1.06,rd));c=max(c,0.);c+=vec3(-.006,.004,.008)*(1.-l);c=max(c,0.);c=mix(c,c*c*(3.-2.*c),.32);c*=mix(tint,vec3(1.),.45+.55*l);
    c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));c+=(h(u*vec2(913.,717.)+fract(time)*17.)-.5)*.028;gl_FragColor=vec4(c,1.);}`);
/* Air pass, at half size: contact shading in corners, ground mist that drifts, the torch beam in the dust, and shafts from the sun. */
export const airU = { d: { value: rt.depthTexture }, tv: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(.05, 320) }, px: { value: new THREE.Vector2() }, cam: { value: new THREE.Matrix4() }, cp: { value: new THREE.Vector3() }, time: { value: 0 }, gy: { value: 0 }, mist: { value: 0 }, fogC: { value: new THREE.Color() }, tp: { value: new THREE.Vector3() }, td: { value: new THREE.Vector3() }, tk: { value: 0 }, sun: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() } };
const mAir = pass(airU, `uniform sampler2D d;uniform vec2 tv,nf,px;uniform mat4 cam;uniform vec3 cp,fogC,tp,td,sun,sunC;uniform float time,gy,mist,tk;
  float Z(vec2 q){float z=texture2D(d,q).r;return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}vec3 P(vec2 q){q=(floor(q/px)+.5)*px;float z=Z(q);return vec3((q*2.-1.)*tv*z,-z);}
  float h(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.7)))*43758.5);}float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
  void main(){vec2 u0=(floor(u/px+.25)+.5)*px;vec3 p=P(u0);float z=-p.z,jt=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec3 r=P(u0+vec2(px.x,0.)),l=P(u0-vec2(px.x,0.)),t=P(u0+vec2(0.,px.y)),b=P(u0-vec2(0.,px.y));vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(b.z-p.z)?t-p:p-b;vec3 n=normalize(cross(dx,dy));
    float ao=0.;if(z<42.){float R=.75,s=min(R/(z*tv.y)*.5,.16);for(int i=0;i<9;i++){float k=(float(i)+.5+jt*.6)/9.,a=float(i)*2.4+jt*6.283;vec2 o=vec2(cos(a)*tv.y/tv.x,sin(a))*k*s;vec3 v=P(u0+o)-p;float q=dot(v,v);ao+=max(0.,dot(v,n)-.012*z*.3-.01)/(q+.02)*max(0.,1.-q/(R*R));}ao=clamp(1.-ao*.34,.22,1.);ao=mix(ao,1.,smoothstep(20.,42.,z));}else ao=1.;
    vec3 ray=(cam*vec4(p/z,0.)).xyz;float far=min(z,38.),st=far/7.,T=1.;vec3 S=vec3(0.);float dl=length(ray);
    for(int i=0;i<7;i++){float s=(float(i)+jt)*st;vec3 w=cp+ray*s;float hy=max(0.,w.y-gy),den=mist*(exp(-hy*1.15)*.13*smoothstep(.25,.85,ns(vec3(w.x*.22+time*.12,hy*.5-time*.05,w.z*.22+time*.07))*.7+ns(w*.7-time*.1)*.3)+.0035);
      vec3 e=w-tp;float L=length(e)+.001,c=dot(e/L,td),bm=smoothstep(.8,.97,c)*tk/(1.+L*L*.09);float dt=exp(-den*st*dl);S+=T*(1.-dt)*(fogC+vec3(1.,.86,.68)*bm*1.6);S+=T*vec3(1.,.86,.68)*bm*.0035*st;T*=dt;}
    if(sun.z>0.){float g=0.;vec2 q=(sun.xy-u)*.9;for(int i=0;i<8;i++){vec2 c=u+q*(float(i)+jt)/8.;g+=(c.x<0.||c.x>1.||c.y<0.||c.y>1.)?0.:step(.99995,texture2D(d,c).r);}vec2 a=(sun.xy-u)*vec2(tv.x/tv.y,1.);S+=sunC*g*.125*exp(-dot(a,a)*3.2)*sun.z*.3;}
    gl_FragColor=vec4(S,T*ao);}`);
const mAirOn = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 d;void main(){vec4 c=texture2D(t,u+d*vec2(1.,.4))+texture2D(t,u+d*vec2(-.4,1.))+texture2D(t,u-d*vec2(1.,.4))+texture2D(t,u-d*vec2(-.4,1.));gl_FragColor=c*.25;}');
Object.assign(mAirOn, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
const run = (m, dst) => { quad.material = m; renderer.setRenderTarget(dst); renderer.render(qs, qc); };
export function renderFrame(dt = .016) {
  renderer.info.reset(); if (view.lite) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = !!(view.tick = !view.tick); } renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.shadowMap.autoUpdate = true;
  if (view.fp && view.air !== false && !(view.lite && view.pr < 1)) {
    const U = airU, tn = Math.tan(camera.fov * Math.PI / 360); U.tv.value.set(tn * camera.aspect, tn); U.nf.value.set(camera.near, camera.far); U.px.value.set(1 / rt.width, 1 / rt.height); U.cam.value.copy(camera.matrixWorld); U.cp.value.setFromMatrixPosition(camera.matrixWorld); U.time.value += dt;
    run(mAir, air); mAirOn.uniforms.t.value = air.texture; mAirOn.uniforms.d.value.set(1 / air.width, 1 / air.height); renderer.autoClear = false; run(mAirOn, rt); renderer.autoClear = true;
  }
  if (view.hands) { // hands and weapon go on top, so walls never swallow them
    const bg = scene.background; scene.background = null; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.clearDepth(); camera.layers.set(1); renderer.render(scene, camera); camera.layers.set(0); renderer.autoClear = true; renderer.shadowMap.autoUpdate = true; scene.background = bg;
  }
  const W = b1.width, H = b1.height, w = b3.width, h = b3.height;
  mBright.uniforms.t.value = rt.texture; mBright.uniforms.d.value.set(1 / rt.width, 1 / rt.height); run(mBright, b1);
  const blur = (s, d, x, y) => { mBlur.uniforms.t.value = s.texture; mBlur.uniforms.d.value.set(x, y); run(mBlur, d); };
  blur(b1, b2, 1 / W, 0); blur(b2, b1, 0, 1 / H); blur(b1, b3, 1.5 / W, 1.5 / H); blur(b3, b4, 1.4 / w, 0); blur(b4, b3, 0, 1.4 / h); blur(b3, b4, 2.6 / w, 0); blur(b4, b3, 0, 2.6 / h);
  grade.t.value = rt.texture; grade.a.value = b1.texture; grade.b.value = b3.texture; grade.px.value.set(1 / rt.width, 1 / rt.height); grade.time.value += dt; run(mFilm, null);
}
export function resize() {
  view.w = innerWidth; view.h = innerHeight; renderer.setPixelRatio(view.pr); renderer.setSize(view.w, view.h, false);
  const W = Math.round(view.w * view.pr), H = Math.round(view.h * view.pr); rt.setSize(W, H); air.setSize(W >> 1 || 1, H >> 1 || 1); b1.setSize(W >> 2 || 1, H >> 2 || 1); b2.setSize(W >> 2 || 1, H >> 2 || 1); b3.setSize(W >> 4 || 1, H >> 4 || 1); b4.setSize(W >> 4 || 1, H >> 4 || 1);
  camera.aspect = view.w / view.h; const half = Math.tan(camera.fov * Math.PI / 360); if (view.fp) { camera.updateProjectionMatrix(); return; } view.dist = clamp(10.2 / (2 * half * camera.aspect), 19, 30); camera.updateProjectionMatrix();
}

/* ---------- geometry builder: bevelled boxes, smooth cylinders and eroded rocks merged into one mesh ---------- */
const hs3 = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const sm = t => t * t * (3 - 2 * t);
export function noise3(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z), f = (a, b, c) => hs3(X + a, Y + b, Z + c); return lerp(lerp(lerp(f(0, 0, 0), f(1, 0, 0), u), lerp(f(0, 1, 0), f(1, 1, 0), u), v), lerp(lerp(f(0, 0, 1), f(1, 0, 1), u), lerp(f(0, 1, 1), f(1, 1, 1), u), v), w); }
const flatN = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
const rocks = []; // a few eroded boulders, reused at any size and angle
function rockGeo(i) { return rocks[i] ||= (() => { const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, o = i * 17.3, M = new Map(); for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); let d = .62 + noise3(x * 1.3 + o, y * 1.3, z * 1.3) * .62 + (noise3(x * 3 + o, y * 3, z * 3) - .5) * .3 + (noise3(x * 8 + o, y * 8, z * 8) - .5) * .09; const cut = Math.round((noise3(x * .9 + o + 5, y * .9, z * .9)) * 5) / 5; d = d * (.82 + cut * .34); p.setXYZ(k, x * d, y * d, z * d); } g.computeVertexNormals(); const n = g.attributes.normal; for (let k = 0; k < p.count; k++) { const q = `${p.getX(k).toFixed(3)},${p.getY(k).toFixed(3)},${p.getZ(k).toFixed(3)}`, e = M.get(q) || [0, 0, 0]; e[0] += n.getX(k); e[1] += n.getY(k); e[2] += n.getZ(k); M.set(q, e); } for (let k = 0; k < p.count; k++) { const e = M.get(`${p.getX(k).toFixed(3)},${p.getY(k).toFixed(3)},${p.getZ(k).toFixed(3)}`), l = Math.hypot(...e) || 1; n.setXYZ(k, e[0] / l, e[1] / l, e[2] / l); } return g; })(); }
const smallRock = (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), d = .7 + noise3(x * 1.7 + 3, y * 1.7, z * 1.7) * .6; p.setXYZ(k, x * d, y * d, z * d); } return flatN(g); })();
const prim = { sph: new THREE.IcosahedronGeometry(1, 3), oct: flatN(new THREE.OctahedronGeometry(1, 0)) }, cyls = {}, boxes = {};
const cyl = (top, seg) => cyls[top + '_' + seg] ||= new THREE.CylinderGeometry(top, 1, 1, seg, 1).toNonIndexed();
function bevel(w, h, d) { // chamfered box so edges catch light
  const k = [w, h, d].map(v => v.toFixed(2)).join(), B = Math.min(w, h, d) * .14; if (boxes[k]) return boxes[k]; const P = [], x = w / 2, y = h / 2, z = d / 2, V = (sx, sy, sz, ax) => [sx * (x - (ax === 0 ? 0 : B)), sy * (y - (ax === 1 ? 0 : B)), sz * (z - (ax === 2 ? 0 : B))];
  const tri = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]]; n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0 ? P.push(...a, ...c, ...b) : P.push(...a, ...b, ...c); }, qd = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (const s of [-1, 1]) { qd(V(s, -1, -1, 0), V(s, 1, -1, 0), V(s, 1, 1, 0), V(s, -1, 1, 0)); qd(V(-1, s, -1, 1), V(1, s, -1, 1), V(1, s, 1, 1), V(-1, s, 1, 1)); qd(V(-1, -1, s, 2), V(1, -1, s, 2), V(1, 1, s, 2), V(-1, 1, s, 2)); }
  for (const s of [-1, 1]) for (const q of [-1, 1]) { qd(V(s, q, -1, 0), V(s, q, 1, 0), V(s, q, 1, 1), V(s, q, -1, 1)); qd(V(s, -1, q, 0), V(s, 1, q, 0), V(s, 1, q, 2), V(s, -1, q, 2)); qd(V(-1, s, q, 1), V(1, s, q, 1), V(1, s, q, 2), V(-1, s, q, 2)); for (const r of [-1, 1]) tri(V(s, q, r, 0), V(s, q, r, 1), V(s, q, r, 2)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return boxes[k] = g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _n3 = new THREE.Matrix3(), _n = new THREE.Vector3();
export class Geo { // t: surface type — 0 rock, 1 metal, 2 organic, 3 crystal
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.mt = []; this.t = 0; this.inst = []; this.fluid = []; this.glows = []; }
  put(geom, x, y, z, sx, sy, sz, col, o = {}) {
    const r = o.r || [0, 0, 0]; _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(sx, sy, sz)); if (o.m) _m.premultiply(o.m); _n3.getNormalMatrix(_m); _c.set(col); const a = geom.attributes.position, b = geom.attributes.normal, t = o.t ?? this.t;
    for (let i = 0; i < a.count; i++) { _p.fromBufferAttribute(a, i).applyMatrix4(_m); _n.fromBufferAttribute(b, i).applyMatrix3(_n3).normalize(); this.p.push(_p.x, _p.y, _p.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(_c.r, _c.g, _c.b); this.g.push(o.glow || 0); this.mt.push(t); } return this;
  }
  box(w, h, d, x, y, z, c, o) { return this.put(bevel(w, h, d), x, y, z, 1, 1, 1, c, o); }
  ico(rx, ry, rz, x, y, z, c, o) { return o?.glow ? this.put(prim.sph, x, y, z, rx, ry, rz, c, o) : rx + ry + rz > 1.2 ? this.put(rockGeo(Math.abs(Math.round(x * 7 + z * 13)) % 5), x, y, z, rx * 1.15, ry * 1.15, rz * 1.15, c, o) : this.put(smallRock, x, y, z, rx, ry, rz, c, o); }
  sph(rx, ry, rz, x, y, z, c, o) { return this.put(prim.sph, x, y, z, rx, ry, rz, c, o); }
  oct(rx, ry, rz, x, y, z, c, o) { return this.put(prim.oct, x, y, z, rx, ry, rz, c, { t: 3, ...o }); }
  cyl(r, h, x, y, z, c, o = {}) { return this.put(cyl(o.top ?? 1, o.seg ? Math.max(o.seg, o.seg < 6 ? 8 : 18) : 12), x, y, z, r, h, r, c, o); }
  cone(r, h, x, y, z, c, o = {}) { return this.put(cyl(0.001, o.seg === 4 ? 4 : 9), x, y, z, r, h, r, c, o); }
  place(n, x, y, z, ry, s = 1, blood = 0, rx = 0) { this.inst.push({ n, x, y, z, ry, s, blood, rx }); return this; }
  // darken what sits close to the ground, standing in for ambient occlusion
  settle(gy, h = 1.1) { for (let i = 0; i < this.p.length; i += 3) { if (this.g[i / 3]) continue; const k = clamp((this.p[i + 1] - gy(this.p[i], this.p[i + 2])) / h, 0, 1), f = .42 + .58 * Math.sqrt(k); this.c[i] *= f; this.c[i + 1] *= f; this.c[i + 2] *= f; } return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.g, 1)); g.setAttribute('mt', new THREE.Float32BufferAttribute(this.mt, 1)); g.computeBoundingSphere(); return g; }
}

/* scenery material: photo textures projected from three sides, so any shape can wear them */
const TRI = `vec3 tw=pow(abs(vNw),vec3(4.));tw/=tw.x+tw.y+tw.z;`;
function patchProp(sh) {
  Object.assign(sh.uniforms, { tR: { value: tex('t_rock', true) }, tRn: { value: tex('t_rock_n') }, tM: { value: tex('t_w0', true) }, tMn: { value: tex('t_w0_n') } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow,mt;varying float vGlow,vMt;varying vec3 vWp,vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow;vMt=mt;vec4 wp0=vec4(position,1.);vec3 wn0=normal;\n#ifdef USE_INSTANCING\nwp0=instanceMatrix*wp0;wn0=mat3(instanceMatrix)*wn0;\n#endif\nvWp=(modelMatrix*wp0).xyz;vNw=normalize(mat3(modelMatrix)*wn0);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${fleshNoise}\nvarying float vGlow,vMt;varying vec3 vWp,vNw;uniform sampler2D tR,tRn,tM,tMn;vec3 pn=vec3(0.);float pr=.8,pm=0.;
    vec3 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}
    void trn(sampler2D t,vec3 p,vec3 w,float k){vec3 a=texture2D(t,p.zy).rgb,b=texture2D(t,p.xz).rgb,c=texture2D(t,p.xy).rgb;pr=a.b*w.x+b.b*w.y+c.b*w.z;a.xy=a.xy*2.-1.;b.xy=b.xy*2.-1.;c.xy=c.xy*2.-1.;pn=(vec3(0.,-a.y,a.x)*w.x+vec3(b.x,0.,-b.y)*w.y+vec3(c.x,-c.y,0.)*w.z)*k;}`)
    .replace('#include <color_fragment>', `${TRI}
      if(vGlow>0.){diffuseColor.rgb=vec3(.02);pr=.4;}
      else if(vMt<.5){vec3 q=vWp*.34;vec3 t=tri(tR,q,tw);diffuseColor.rgb=vColor.rgb*t*3.6*(.7+.6*ns(vWp*.9));trn(tRn,q,tw,1.5);float up=smoothstep(.55,.9,vNw.y);pr=mix(pr,.95,up*.4);}
      else if(vMt<1.5){vec3 q=vWp*.42;vec3 t=tri(tM,q,tw);float f=ns(vWp*1.7)*.42+ns(vWp*5.3+3.)*.28+ns(vWp*14.)*.18+ns(vWp*37.)*.12;float r=smoothstep(.36,.68,f);vec3 rust=mix(vec3(.2,.075,.03),vec3(.34,.15,.06),ns(vWp*21.));diffuseColor.rgb=mix(vColor.rgb*(.6+t.g*1.4),rust*(.5+t.r*1.6),r*.7)*(.7+.5*ns(vWp*vec3(9.,1.2,9.)));trn(tMn,q,tw,1.);pr=mix(pr*.7,.9,r);pm=.6*(1.-r);}
      else if(vMt<2.5){float n=ns(vWp*6.)*.6+ns(vWp*17.)*.4;diffuseColor.rgb=vColor.rgb*(.55+.8*n);float e=.03;pn=vec3(ns(vWp*9.+vec3(e*9.,0.,0.))-ns(vWp*9.),ns(vWp*9.+vec3(0.,e*9.,0.))-ns(vWp*9.),ns(vWp*9.+vec3(0.,0.,e*9.))-ns(vWp*9.))*-1.6;pr=.28+.45*n;}
      else{float n=ns(vWp*3.);diffuseColor.rgb=vColor.rgb*(.35+.5*n);pr=.07+.18*n;pn=vec3(n-.5)*.25;}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=pr;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=pm;')
    .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(pn,0.)).xyz);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vGlow*2.2;if(vMt>2.5&&vGlow<=0.)totalEmissiveRadiance+=vColor.rgb*(.05+.55*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.5));');
}
export function mat() { const m = new THREE.MeshStandardMaterial({ vertexColors: true }); m.onBeforeCompile = patchProp; m.customProgramCacheKey = () => 'prop'; return m; }
export const propMat = mat();
export const goreMat = (() => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .2 }); m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${fleshNoise}\nvarying vec3 vO;`).replace('#include <color_fragment>', '#include <color_fragment>\nfloat gn=ns(vO*24.);diffuseColor.rgb=mix(diffuseColor.rgb*(.4+gn),vec3(.55,.3,.22),smoothstep(.74,.86,ns(vO*15.+4.))*.6);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=.14+gn*.3;'); }; return m; })();

/* ---------- particles: one Points cloud, additive or solid per particle ---------- */
const PN = 1400;
const P = { x: new Float32Array(PN), y: new Float32Array(PN), z: new Float32Array(PN), vx: new Float32Array(PN), vy: new Float32Array(PN), vz: new Float32Array(PN), life: new Float32Array(PN), max: new Float32Array(PN), size: new Float32Array(PN), grav: new Float32Array(PN), drag: new Float32Array(PN), blood: new Uint8Array(PN), i: 0 };
const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 4), pSize = new Float32Array(PN), pBase = new Float32Array(PN * 4);
const pg = new THREE.BufferGeometry();
pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
pg.setAttribute('col', new THREE.BufferAttribute(pCol, 4).setUsage(THREE.DynamicDrawUsage));
pg.setAttribute('size', new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage));
const pm = new THREE.ShaderMaterial({
  uniforms: { uS: { value: 1 }, uK: { value: .52 } }, transparent: true, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
  vertexShader: 'attribute vec4 col;attribute float size;varying vec4 v;varying float z;uniform float uS,uK;void main(){v=col;z=size;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;float k=col.a>0.&&size<.85?uK:1.;gl_PointSize=min(max(size*k*uS/-m.z,1.5),uS*.55);if(-m.z<.45)gl_PointSize=0.;}',
  // additive sparks, wet droplets with a highlight, or soft drifting mist, by size
  fragmentShader: `varying vec4 v;varying float z;void main(){vec2 q=gl_PointCoord*2.-1.;float d=length(q);if(d>1.)discard;if(v.a<=0.){float a=pow(1.-d,2.2);gl_FragColor=vec4(v.rgb*a*(1.+3.*pow(1.-d,6.)),0.);return;}
    if(z>.85){float a=pow(1.-d,1.5)*.5*v.a;gl_FragColor=vec4(v.rgb*a/max(v.a,.001)*.8,a);return;}
    float h=sqrt(1.-d*d);vec3 n=vec3(q.x,-q.y,h);float s=pow(max(0.,dot(n,normalize(vec3(-.5,.7,.6)))),24.);float a=smoothstep(1.,.8,d);gl_FragColor=vec4((v.rgb*(.35+.75*h)+vec3(.9)*s*v.a)*a,v.a*a);}`,
});
const points = new THREE.Points(pg, pm); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
const colCache = {};
const rgb = h => colCache[h] ||= new THREE.Color(h);
// solid: alpha-blended (blood, dust); otherwise additive glow
export function part(x, y, z, vx, vy, vz, life, size, color, o = {}) {
  const i = P.i = (P.i + 1) % PN, c = rgb(color), k = (o.a ?? 1), kk = o.solid ? k : k * 3.2;
  P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz; P.life[i] = P.max[i] = life; P.size[i] = size;
  P.grav[i] = o.g || 0; P.drag[i] = o.d || 0; P.blood[i] = o.blood || 0;
  pBase[i * 4] = c.r * kk; pBase[i * 4 + 1] = c.g * kk; pBase[i * 4 + 2] = c.b * kk; pBase[i * 4 + 3] = o.solid ? k : 0;
}
export function burst(x, y, z, n, color, sp = 6, size = .5, life = .5, o = {}) {
  for (let i = 0; i < n; i++) { const a = rnd(TAU), u = rnd(-.3, 1), s = rnd(.3, 1) * sp; part(x, y, z, Math.cos(a) * s, u * s, Math.sin(a) * s, rnd(.5, 1) * life, size * rnd(.5, 1.2), color, { d: 3, ...o }); }
}
export function bolt(ax, ay, az, bx, by, bz, color) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2.2) + 2; let ox = 0, oz = 0;
  for (let i = 0; i <= n; i++) { const t = i / n; ox = ox * .6 + rnd(-.28, .28); oz = oz * .6 + rnd(-.28, .28); const e = Math.sin(t * Math.PI); part(lerp(ax, bx, t) + ox * e, lerp(ay, by, t) + rnd(-.2, .2) * e, lerp(az, bz, t) + oz * e, 0, 0, 0, .2, .75, color); }
}

/* ---------- blood decals ---------- */
export let groundY = () => 0; export const setGround = f => { groundY = f; };
function boxBlur(a, n, r) { const b = new Float32Array(a.length), w = 2 * r + 1; for (let y = 0; y < n; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * n + clamp(x, 0, n - 1)]; for (let x = 0; x < n; x++) { b[y * n + x] = s / w; s += a[y * n + Math.min(n - 1, x + r + 1)] - a[y * n + Math.max(0, x - r)]; } } for (let x = 0; x < n; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[clamp(y, 0, n - 1) * n + x]; for (let y = 0; y < n; y++) { a[y * n + x] = s / w; s += b[Math.min(n - 1, y + r + 1) * n + x] - b[Math.max(0, y - r) * n + x]; } } }
// four splashes grown from droplets that merge like real liquid; also yields a surface normal so pools catch light
function splatTexture() {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }), R = rng(91); g.fillStyle = '#fff'; const blob = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill(); g.restore(); };
  for (let q = 0; q < 4; q++) { const cx = (q % 2) * 512 + 256, cy = (q >> 1) * 512 + 256, dir = R() * TAU, bias = q === 3 ? 0 : .45; g.save(); g.beginPath(); g.rect(cx - 250, cy - 250, 500, 500); g.clip();
    for (let i = 0; i < 26; i++) { const a = R() * TAU, d = Math.sqrt(R()) * (q === 3 ? 135 : 88), s = 18 + R() * 44; blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, s, s * (.6 + R() * .4), a); }
    for (let i = 0; i < 170; i++) { const a = R() < bias ? dir + (R() - .5) * 1.5 : R() * TAU, d = 90 + Math.pow(R(), 1.6) * 150, s = (1.5 + Math.pow(R(), 5) * 17) * (1.25 - d / 330); blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, s * (1.2 + R() * 1.8), s, a); }
    for (let i = 0; i < 9; i++) { const a = dir + (R() - .5) * (i < 6 ? 1.3 : 6), L = 110 + R() * 110; for (let k = 0; k < 14; k++) { const t = k / 14; blob(cx + Math.cos(a + t * .1) * L * (.5 + t * .5), cy + Math.sin(a + t * .1) * L * (.5 + t * .5), 13 * (1 - t * .8), 8 * (1 - t * .75), a); } } g.restore(); }
  const im = g.getImageData(0, 0, N, N), A = new Float32Array(N * N); for (let i = 0; i < A.length; i++) A[i] = im.data[i * 4 + 3] / 255; boxBlur(A, N, 3); boxBlur(A, N, 2); for (let i = 0; i < A.length; i++) A[i] = clamp((A[i] - .4 + (noise3((i % N) * .06, (i / N | 0) * .06, 1) - .5) * .25) * 6, 0, 1); const H = A.slice(); boxBlur(H, N, 7); boxBlur(H, N, 5);
  const nm = document.createElement('canvas'); nm.width = nm.height = N; const g2 = nm.getContext('2d'), o = g2.createImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, h = (a, b) => H[clamp(b, 0, N - 1) * N + clamp(a, 0, N - 1)], dx = (h(x - 1, y) - h(x + 1, y)) * 9, dy = (h(x, y - 1) - h(x, y + 1)) * 9, l = 1 / Math.hypot(dx, dy, 1), rip = (noise3(x * .03, y * .03, 7) - .5) * .3; o.data[i * 4] = (dx * l * .5 + .5 + rip) * 255; o.data[i * 4 + 1] = (dy * l * .5 + .5 + rip) * 255; o.data[i * 4 + 2] = H[i] * 255; o.data[i * 4 + 3] = 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = A[i] * 255; } g.putImageData(im, 0, 0); g2.putImageData(o, 0, 0); return [c, nm];
}
const [splatC, splatN] = splatTexture(); export const splatCanvas = splatC;
const DN = 420;
const dg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const dInfo = new THREE.InstancedBufferAttribute(new Float32Array(DN * 4), 4), dColA = new THREE.InstancedBufferAttribute(new Float32Array(DN * 3), 3);
dg.setAttribute('info', dInfo); dg.setAttribute('dcol', dColA);
const cTex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
export const decalMat = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, roughness: .1, envMapIntensity: 2.6 });
decalMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { sA: { value: cTex(splatC) }, sN: { value: cTex(splatN) } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 info;attribute vec3 dcol;varying vec2 vU;varying float vAl;varying vec3 vC;varying vec2 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU=uv*.5+info.xy;vAl=info.z;vC=dcol;vR=normalize(instanceMatrix[0].xz+1e-6);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D sA,sN;varying vec2 vU;varying float vAl;varying vec3 vC;varying vec2 vR;').replace('#include <color_fragment>', 'vec3 sn=texture2D(sN,vU).rgb;float sa=texture2D(sA,vU).a;if(sa*vAl<.02)discard;float th=smoothstep(.35,.95,sn.b);diffuseColor.rgb=vC*mix(.62,.3,th);diffuseColor.a=smoothstep(.1,.7,sa)*vAl;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.42,.09,th);').replace('#include <normal_fragment_maps>', 'vec2 q=sn.xy*2.-1.;vec3 wn=vec3(q.x*vR.x+q.y*vR.y,0.,q.x*vR.y-q.y*vR.x);normal=normalize(normal+(viewMatrix*vec4(wn*1.1,0.)).xyz);'); };
const decals = new THREE.InstancedMesh(dg, decalMat, DN); decals.frustumCulled = false; decals.receiveShadow = true; decals.renderOrder = 1; scene.add(decals);
const D = Array.from({ length: DN }, () => null); let di = 0; const growing = new Set();
const _up = new THREE.Vector3(0, 1, 0), _nv = new THREE.Vector3(), _q2 = new THREE.Quaternion();
for (let i = 0; i < DN; i++) decals.setMatrixAt(i, _m.makeScale(0, 0, 0));
export function decal(x, z, size, color = 0x7a0208, grow = 0, alpha = .92) {
  const i = di = (di + 1) % DN, y = groundY(x, z), e = .5;
  _nv.set(groundY(x - e, z) - groundY(x + e, z), 1, groundY(x, z - e) - groundY(x, z + e)).normalize();
  if (D[i]) growing.delete(D[i]); const c = rgb(color); dInfo.setXYZW(i, irnd(0, 1) * .5, irnd(0, 1) * .5, alpha, 0); dColA.setXYZ(i, c.r, c.g, c.b); dInfo.needsUpdate = dColA.needsUpdate = true;
  const d = D[i] = { i, x, y: y + .05 + (i % 9) * .004, z, s: size, q: new THREE.Quaternion().setFromUnitVectors(_up, _nv).multiply(_q2.setFromAxisAngle(_up, rnd(TAU))), t: grow ? .15 : 1, g: grow };
  placeDecal(d); if (grow) growing.add(d);
}
function placeDecal(d) { const s = d.s * d.t; decals.setMatrixAt(d.i, _m.compose(_p.set(d.x, d.y, d.z), d.q, _s.set(s * 1.25, 1, s * 1.25))); decals.instanceMatrix.needsUpdate = true; }
export const inBlood = (x, z) => D.some(d => d && d.s > 1.6 && Math.abs(d.x - x) < d.s * .3 && Math.abs(d.z - z) < d.s * .3);

/* ---------- gibs: meat, bone, gut chunks + flying body parts ---------- */
const GN = 150;
const lump = (sx, sy, sz, o, c1, c2, bend = 0) => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(c1), b = new THREE.Color(c2), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = .6 + noise3(x * 2 + o, y * 2, z * 2) * .75, k = noise3(x * 3 + o, y * 3 + 9, z * 3); p.setXYZ(i, x * d * sx + Math.sin(z * bend) * .14 * Math.sign(bend), y * d * sy, z * d * sz); t.copy(a).lerp(b, k > .62 ? 1 : k * .4); c.set([t.r, t.g, t.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; };
const boneG = () => { const g = lump(.05, .05, .3, 4, 0xb8a684, 0x5a1010), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), f = 1 + smoothEnd(Math.abs(z) / .3) * 1.3; p.setX(i, p.getX(i) * f); p.setY(i, p.getY(i) * f); } g.computeVertexNormals(); return g; };
const smoothEnd = t => { t = clamp((t - .55) / .45, 0, 1); return t * t; };
const gibKinds = [lump(.2, .13, .17, 1, 0x5a0508, 0x9a3a34), boneG(), lump(.075, .075, .42, 7, 0x7a1c22, 0xb06a62, 9)].map(g => { const m = new THREE.InstancedMesh(g, goreMat, GN); m.frustumCulled = false; for (let i = 0; i < GN; i++) m.setMatrixAt(i, _m.makeScale(0, 0, 0)); scene.add(m); return { m, list: [], i: 0 }; });
export function gib(x, y, z, vx, vy, vz, kind = irnd(0, 2), scale = 1, col = 0x7a0208) {
  const k = gibKinds[kind], i = k.i = (k.i + 1) % GN;
  k.list[i] = { x, y, z, vx, vy, vz, rx: rnd(TAU), ry: rnd(TAU), wx: rnd(-14, 14), wy: rnd(-14, 14), s: scale * rnd(.7, 1.4), t: 0, col, rest: 0 };
}
const limbs = [], dropLimb = i => { const [l] = limbs.splice(i, 1); scene.remove(l.m); l.m.geometry.dispose(); };
export function limb(piece, vx, vy, vz, color, scale = 1, hold = 18) {
  if (!piece) return; const { geo, mats, mat4 } = piece, m = new THREE.Mesh(geo, mats); m.castShadow = true; m.applyMatrix4(mat4); scene.add(m);
  limbs.push({ m, vx, vy, vz, wx: rnd(-11, 11), wz: rnd(-11, 11), t: 0, col: color, rest: 0, hold, h: .16 * scale, drip: 0 });
  if (limbs.length > 64) dropLimb(0);
}
export function clearGore() { while (limbs.length) dropLimb(0); for (const k of gibKinds) { for (let i = 0; i < GN; i++) { k.list[i] = null; k.m.setMatrixAt(i, _m.makeScale(0, 0, 0)); } k.m.instanceMatrix.needsUpdate = true; } for (let i = 0; i < DN; i++) { D[i] = null; decals.setMatrixAt(i, _m.makeScale(0, 0, 0)); } growing.clear(); decals.instanceMatrix.needsUpdate = true; }

export function spray(x, y, z, dx, dz, n, col = 0xa0060c, pow = 7) {
  for (let i = 0; i < n; i++) { const s = rnd(.25, 1) * pow, sp = .55; part(x, y, z, (dx + rnd(-sp, sp)) * s, rnd(.1, .8) * pow * .7, (dz + rnd(-sp, sp)) * s, rnd(.5, 1.1), rnd(.14, .42), col, { solid: 1, g: 20, d: .6, blood: 1 }); }
}
export function goreBlast(x, z, y, size, col, dx = 0, dz = 0) {
  const n = Math.round(14 * size);
  for (let i = 0; i < n; i++) { const a = rnd(TAU), s = rnd(2, 8); gib(x, y, z, Math.cos(a) * s + dx * 4, rnd(3, 10), Math.sin(a) * s + dz * 4, undefined, .8 + size * .35, col); }
  spray(x, y, z, 0, 0, 0); for (let i = 0; i < 34 * size; i++) { const a = rnd(TAU), s = rnd(2, 10); part(x, y, z, Math.cos(a) * s + dx * 3, rnd(1, 11), Math.sin(a) * s + dz * 3, rnd(.6, 1.2), rnd(.2, .6), col, { solid: 1, g: 22, d: .5, blood: 1 }); }
  burst(x, y, z, 8, col, 3, 2.2 * size, .45, { solid: 1, a: .55 });
  decal(x, z, 3.2 + size * 2, col, 1); for (let i = 0; i < 3 + size * 2; i++) { const a = rnd(TAU), r = rnd(1.2, 3.2) * size; decal(x + Math.cos(a) * r, z + Math.sin(a) * r, rnd(1, 2.4), col); }
}

/* ---------- ground telegraphs and shockwaves ---------- */
const teles = Array.from({ length: 34 }, () => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 10, 10).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color() }, p: { value: 0 }, k: { value: 0 }, a: { value: 1 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -40, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 c;uniform float p,k,a;varying vec2 u;void main(){float o;
      if(k<.5){float d=length(u);if(d>1.)discard;o=smoothstep(.9,.98,d)*1.1+(d<p?.17:.05);}
      else if(k<1.5){vec2 q=abs(u);o=smoothstep(.86,.97,q.x)*.9+((u.y*.5+.5)<p?.19:.06);}
      else if(k<2.5){float d=length(u);if(d>1.)discard;o=smoothstep(.55,.95,d)*(1.-smoothstep(.95,1.,d))*(1.-p)*1.6;}
      else{float d=length(u);if(d>1.)discard;o=pow(1.-d,1.6)*(1.-p)*.9;}
      gl_FragColor=vec4(c*o*a*1.1,1.);}`,
  }));
  m.visible = false; m.renderOrder = 2; scene.add(m); return { m, t: 0, d: 0 };
}); let ti = 0;
// lay the marking over the bumps in the ground
function drape(t, x, z, a) { const p = t.m.geometry.attributes.position, b = groundY(x, z), c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < p.count; i++) { const u = ((i % 11) / 10 - .5) * t.sx, v = (Math.floor(i / 11) / 10 - .5) * t.sz; p.setY(i, groundY(x + u * c + v * s, z - u * s + v * c) - b); } p.needsUpdate = true; t.m.frustumCulled = false; }
function tele(kind, x, z, sx, sz, ang, dur, color) {
  const t = teles[ti = (ti + 1) % teles.length]; t.t = 0; t.d = dur; t.k = kind; t.m.visible = true;
  t.m.position.set(x, groundY(x, z) + .1, z); t.m.rotation.y = ang; t.sx = sx; t.sz = sz; t.m.scale.set(sx, 1, sz); drape(t, x, z, ang);
  const u = t.m.material.uniforms; u.c.value.set(color); u.p.value = 0; u.k.value = kind; return t;
}
export const teleCircle = (x, z, r, dur, color = 0xff2418) => tele(0, x, z, r * 2, r * 2, 0, dur, color);
export const teleLine = (x, z, ang, len, w, dur, color = 0xff2418) => tele(1, x + Math.sin(ang) * len / 2, z + Math.cos(ang) * len / 2, w, len, ang + Math.PI, dur, color);
export const ring = (x, z, r, dur = .4, color = 0xffc080) => tele(2, x, z, r * 2, r * 2, 0, dur, color);
export const flash = (x, z, r, dur = .3, color = 0xffa040) => tele(3, x, z, r * 2, r * 2, 0, dur, color);

/* ---------- glowing projectiles ---------- */
const SN = 220;
export const shots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial(), SN);
shots.frustumCulled = false; shots.setColorAt(0, new THREE.Color()); scene.add(shots);
export function drawShots(list) {
  let n = 0;
  for (const s of list) { if (n >= SN) break; const a = Math.atan2(s.vx, s.vz); shots.setMatrixAt(n, _m.compose(_p.set(s.x, s.y, s.z), _q.setFromAxisAngle(_up, a), _s.set(s.size * .26, s.size * .26, s.size * (s.long || 1.8) * .8))); shots.setColorAt(n, _c.set(s.color).multiplyScalar(6).addScalar(.35)); n++; }
  shots.count = n; shots.instanceMatrix.needsUpdate = true; shots.instanceColor.needsUpdate = true;
}

/* ---------- weather ---------- */
const WN = 260, wPos = new Float32Array(WN * 3), wG = new THREE.BufferGeometry(); for (let i = 0; i < WN * 3; i++) wPos[i] = rnd(40);
wG.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
const wM = new THREE.PointsMaterial({ size: .16, transparent: true, opacity: .7, depthWrite: false }); const weather = new THREE.Points(wG, wM); weather.frustumCulled = false; scene.add(weather);
export const sky = { wx: 2, wy: -1, wz: 1, color: new THREE.Color(0xffffff), size: .16 };

/* ---------- per-frame effects update ---------- */
export function fxUpdate(dt, cx, cz) {
  pm.uniforms.uK.value = view.fp ? .2 : .52; pm.uniforms.uS.value = view.h * view.pr / (2 * Math.tan(camera.fov * Math.PI / 360));
  for (let i = 0; i < PN; i++) {
    if (P.life[i] <= 0) { pSize[i] = 0; continue; }
    P.life[i] -= dt; const f = Math.max(0, 1 - P.drag[i] * dt);
    P.vx[i] *= f; P.vz[i] *= f; P.vy[i] = P.vy[i] * f - P.grav[i] * dt;
    P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
    if (P.blood[i] && P.vy[i] < 0) { const gy = groundY(P.x[i], P.z[i]); if (P.y[i] < gy + .06) { P.life[i] = 0; if (Math.random() < .13) decal(P.x[i], P.z[i], rnd(.35, 1), bloodOf(i)); } }
    const k = clamp(P.life[i] / P.max[i], 0, 1), fade = pBase[i * 4 + 3] ? Math.min(1, k * 3) : k;
    pPos[i * 3] = P.x[i]; pPos[i * 3 + 1] = P.y[i]; pPos[i * 3 + 2] = P.z[i]; pSize[i] = P.life[i] > 0 ? P.size[i] : 0;
    for (let j = 0; j < 4; j++) pCol[i * 4 + j] = pBase[i * 4 + j] * fade;
  }
  pg.attributes.position.needsUpdate = pg.attributes.col.needsUpdate = pg.attributes.size.needsUpdate = true;
  for (const d of growing) { d.t = Math.min(1, d.t + dt * (1.3 - d.t) * 1.3); placeDecal(d); if (d.t >= 1) growing.delete(d); }
  for (const k of gibKinds) {
    let dirty = false;
    for (let i = 0; i < GN; i++) {
      const g = k.list[i]; if (!g) continue; g.t += dt;
      if (g.t > 26) { k.list[i] = null; k.m.setMatrixAt(i, _m.makeScale(0, 0, 0)); dirty = true; continue; }
      if (g.rest && g.t < 24) continue;
      if (!g.rest) {
        g.vy -= 24 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.rx += g.wx * dt; g.ry += g.wy * dt;
        const gy = groundY(g.x, g.z) + .09;
        if (g.y < gy) { g.y = gy; if (g.vy < -4) { g.vy *= -.32; g.vx *= .5; g.vz *= .5; g.wx *= .5; if (Math.random() < .5) decal(g.x, g.z, rnd(.5, 1.3), g.col); } else g.rest = 1; }
      }
      const s = g.s * (g.t > 24 ? (26 - g.t) / 2 : 1);
      k.m.setMatrixAt(i, _m.compose(_p.set(g.x, g.y, g.z), _q.setFromEuler(_e.set(g.rx, g.ry, 0)), _s.set(s, s, s))); dirty = true;
    }
    if (dirty) k.m.instanceMatrix.needsUpdate = true;
  }
  for (let i = limbs.length - 1; i >= 0; i--) {
    const l = limbs[i], m = l.m; l.t += dt;
    if (l.t > l.hold) { m.position.y -= dt * .5; if (l.t > l.hold + 2) dropLimb(i); continue; }
    if (l.t < 2.4 && (l.drip -= dt) < 0) { l.drip = .05; part(m.position.x, m.position.y + .1, m.position.z, rnd(-1, 1), rnd(1, 3.4), rnd(-1, 1), .7, rnd(.15, .32), l.col, { solid: 1, g: 18, blood: 1 }); }
    if (l.rest) continue;
    l.vy -= 24 * dt; m.position.x += l.vx * dt; m.position.y += l.vy * dt; m.position.z += l.vz * dt; m.rotation.x += l.wx * dt; m.rotation.z += l.wz * dt;
    const gy = groundY(m.position.x, m.position.z) + l.h;
    if (m.position.y < gy) { m.position.y = gy; if (l.vy < -4) { l.vy *= -.28; l.vx *= .5; l.vz *= .5; l.wx *= .4; l.wz *= .4; decal(m.position.x, m.position.z, rnd(1, 2.2), l.col); } else { l.rest = 1; decal(m.position.x, m.position.z, rnd(1.6, 2.8), l.col, 1); } }
  }
  for (const t of teles) if (t.m.visible) { t.t += dt; const p = t.t / t.d; if (p >= 1) { t.m.visible = false; continue; } t.m.material.uniforms.p.value = p; if (t.k === 2) { const s = .25 + .75 * (1 - (1 - p) ** 3); t.m.scale.set(t.sx * s, 1, t.sz * s); } }
  wM.color.copy(sky.color); wM.size = sky.size;
  for (let i = 0; i < WN; i++) { const j = i * 3, k = .6 + (i % 7) * .12; wPos[j] += sky.wx * k * dt; wPos[j + 1] += sky.wy * k * dt; wPos[j + 2] += (sky.wz + Math.sin(i + wPos[j + 1])) * k * dt; for (let q = 0; q < 3; q++) { const L = q === 1 ? 18 : 40; wPos[j + q] = ((wPos[j + q] - (q === 0 ? cx : q === 2 ? cz : 0)) % L + L) % L + (q === 0 ? cx : q === 2 ? cz : 0); } }
  weather.position.set(-20, -1, -20); wG.attributes.position.needsUpdate = true;
}
const _bc = new THREE.Color();
const bloodOf = i => { _bc.setRGB(pBase[i * 4] * .75, pBase[i * 4 + 1] * .75, pBase[i * 4 + 2] * .75); return _bc.getHex(); };

export function camUpdate(dt, x, y, z, snap) {
  view.zoom = lerp(view.zoom, view.zoomTo || 1, 1 - Math.exp(-dt * 6));
  const d = view.dist * view.zoom, pitch = .9, k = snap ? 1 : 1 - Math.exp(-dt * 9);
  view.x = snap ? x : lerp(view.x, x, k); view.y = snap ? y : lerp(view.y, y, k); view.z = snap ? z : lerp(view.z, z, k);
  view.shake = Math.max(0, view.shake - dt * 2.4 * (view.shake + .3)); const s = view.shake * .8, sx = rnd(-s, s), sy = rnd(-s, s);
  camera.position.set(view.x + Math.sin(YAW) * Math.cos(pitch) * d + sx, view.y + Math.sin(pitch) * d + sy, view.z + Math.cos(YAW) * Math.cos(pitch) * d - sx);
  camera.lookAt(view.x + sx * .5, view.y + .8, view.z);
  // snap the shadow camera to texels so shadows do not crawl
  const q = 38 / 2048 * 8, lx = Math.round(view.x / q) * q, lz = Math.round(view.z / q) * q;
  sun.target.position.set(lx, 0, lz); sun.position.set(lx - 18, 38, lz + 6);
  back.target.position.set(lx, 0, lz); back.position.set(lx + 4, 12, lz - 30);
  lamp.position.set(x + 1.5, y + 6.5, z + 1.5);
}
const _pv = new THREE.Vector3();
export function project(x, y, z) { _pv.set(x, y, z).project(camera); return [(_pv.x * .5 + .5) * view.w, (-_pv.y * .5 + .5) * view.h, _pv.z]; }

/* ---------- synthesized audio ---------- */
export const audio = { ctx: null, on: true, last: {} };
let master, noiseBuf, drone;
export function audioInit() {
  if (audio.ctx) { if (audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {}); return; }
  try {
    const A = audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = A.createGain(); master.gain.value = audio.on ? .5 : 0; const cp = A.createDynamicsCompressor(); master.connect(cp); cp.connect(A.destination);
    noiseBuf = A.createBuffer(1, A.sampleRate, A.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    drone = [55, 77.8, 111.6].map((f, i) => { const o = A.createOscillator(), g = A.createGain(), l = A.createBiquadFilter(), v = A.createOscillator(), vg = A.createGain(); o.type = 'sawtooth'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 240; g.gain.value = .045; v.frequency.value = .05 + i * .03; vg.gain.value = 110; v.connect(vg); vg.connect(l.frequency); o.connect(l); l.connect(g); g.connect(master); o.start(); v.start(); return o; });
    A.resume().catch(() => {});
  } catch { audio.ctx = null; }
}
export function setSound(on) { audio.on = on; if (master) master.gain.value = on ? .5 : 0; }
export function setDrone(root) { if (drone) drone.forEach((o, i) => o.frequency.setTargetAtTime(root * [1, 1.414, 2.03][i], audio.ctx.currentTime, 2)); }
function tone(type, f0, f1, dur, vol, delay = 0) { const A = audio.ctx, t = A.currentTime + delay, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur); }
function noise(type, f0, f1, dur, vol, q = 1, delay = 0) { const A = audio.ctx, t = A.currentTime + delay, s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b); b.connect(g); g.connect(master); s.start(t, rnd(.5)); s.stop(t + dur); }
const SFX = {
  heart: () => { tone('sine', 62, 38, .16, 1.1); tone('sine', 54, 32, .2, .9, .2); }, static: () => { noise('highpass', 2600, 4200, .7, .1); noise('bandpass', 900, 1400, .5, .12, 6, .1); tone('square', 310, 290, .08, .05, .05); }, sting: () => { for (const f of [1244, 1318, 1396, 1864]) tone('sawtooth', f, f * .97, .9, .045); noise('highpass', 5200, 2400, .5, .16); tone('sine', 58, 26, .9, .9); },
  skitter: () => { for (let i = 0; i < 9; i++) noise('bandpass', 3600 + rnd(1800), 2400, .025, .3, 6, i * .045 + rnd(.02)); }, whisper: () => { for (let i = 0; i < 6; i++) noise('bandpass', 1500 + rnd(2600), 1200 + rnd(1800), .13 + rnd(.14), .11, 4, i * .17 + rnd(.05)); }, scream: () => { const f = rnd(560, 760); tone('sawtooth', f, f * 1.5, .35, .028); tone('sawtooth', f * 1.5, f * .7, 1.3, .03, .33); tone('triangle', f * 1.52, f * .72, 1.3, .035, .33); noise('bandpass', f * 2.4, f * 1.3, 1.5, .05, 5, .1); },
  groan: () => { tone('sawtooth', 88, 61, 1.6, .1); tone('triangle', 132, 83, 1.5, .14, .1); noise('bandpass', 320, 170, 1.5, .16, 4); }, drill: () => { tone('sawtooth', 340, 1150, .5, .03); tone('sawtooth', 1150, 760, 1, .035, .5); noise('bandpass', 3200, 2100, .9, .08, 9, .55); noise('bandpass', 700, 260, .5, .16, 5, 1); }, power: () => { tone('sawtooth', 190, 22, 1.3, .22); tone('square', 96, 24, 1, .12); noise('lowpass', 900, 60, .9, .4); },
  swing: () => noise('bandpass', 700, 2600, .14, .28, 1.4), saw: () => { tone('sawtooth', 118, 88, .2, .16); tone('sawtooth', 236, 170, .18, .07); noise('bandpass', 2600, 1500, .18, .2, 2); }, shot: () => { tone('square', 900, 160, .1, .1); noise('highpass', 3000, 900, .06, .14); }, zap: () => { tone('sawtooth', 1500, 240, .15, .1); tone('sine', 420, 900, .1, .08); },
  hit: () => { noise('lowpass', 1500, 200, .1, .5); tone('sine', 170, 60, .1, .3); }, squelch: () => { noise('bandpass', 900, 180, .22, .8, 5); noise('lowpass', 500, 90, .28, .5, 2, .03); }, rip: () => { noise('bandpass', 2400, 260, .3, .8, 3); tone('sawtooth', 130, 38, .24, .24); noise('bandpass', 700, 200, .3, .7, 7, .1); },
  boom: () => { noise('lowpass', 1500, 50, .6, 1); tone('sine', 120, 28, .5, .7); }, slam: () => { tone('sine', 100, 26, .4, .9); noise('lowpass', 700, 70, .3, .6); }, dash: () => noise('bandpass', 400, 1900, .2, .3, 1), hurt: () => { tone('sawtooth', 210, 80, .16, .2); noise('lowpass', 900, 200, .12, .4); },
  loot: () => { tone('triangle', 660, 660, .1, .16); tone('triangle', 990, 990, .18, .16, .08); }, legend: () => [220, 330, 440, 660, 880].forEach((f, i) => tone('triangle', f, f, .6, .2, i * .08)), level: () => [330, 440, 554, 660, 880].forEach((f, i) => { tone('sawtooth', f, f, .35, .07, i * .09); tone('sine', f, f, .5, .16, i * .09); }),
  ui: () => tone('triangle', 520, 420, .05, .12), gold: () => tone('sine', 1400, 1900, .06, .06), pot: () => tone('sine', 300, 900, .3, .25), roar: () => { tone('sawtooth', 95, 38, 1.1, .5); noise('bandpass', 420, 130, 1.1, .8, 2); }, no: () => tone('square', 140, 110, .09, .08), portal: () => { tone('sine', 200, 900, .7, .2); tone('sine', 300, 1350, .7, .12); },
};
export function sfx(n) { const A = audio.ctx; if (!A || !audio.on || A.state !== 'running') return; const t = A.currentTime; if (t - (audio.last[n] || -1) < .05) return; audio.last[n] = t; try { SFX[n](); } catch { } }
