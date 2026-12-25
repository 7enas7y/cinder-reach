// First-person view: look control, camera feel, the hands-and-weapon model, and the sky.
import { THREE, scene, camera, view, clamp, lerp, TAU, YAW, angDiff, sun, back, lamp, rnd, resize, noise3, airU, grade } from './engine.js';
import { S, ZONES } from './data.js';
import { Skin } from './char.js';
import { blocked } from './world.js';

export const look = { yaw: Math.PI, pitch: -.08, sens: 1, bob: 0, sway: 0, swayY: 0, kick: 0, roll: 0, dead: 0, touch: false };
export const EYE = 2.08; // characters stand about 2.4 units tall
export function turn(dx, dy) { if (S.exec || look.dead) return; const k = .0052 * look.sens; look.yaw -= dx * k; look.pitch = clamp(look.pitch - dy * k * .85, -1.25, 1.2); look.sway = clamp(look.sway + dx * .0011, -.09, .09); look.swayY = clamp(look.swayY + dy * .0009, -.06, .06); }
export const camYaw = () => S.fp ? look.yaw + Math.PI : YAW; // the angle that menus, minimap and movement treat as "camera behind"

/* torch for the vaults, carried at the shoulder */
export const torch = new THREE.SpotLight(0xffe2c0, 0, 50, .66, .8, .85); torch.position.set(.35, -.25, 0); torch.target.position.set(0, -.6, -10); torch.layers.enable(1); camera.add(torch, torch.target); scene.add(camera);
torch.castShadow = true; torch.shadow.mapSize.set(1024, 1024); torch.shadow.camera.near = .4; torch.shadow.camera.far = 40; torch.shadow.bias = -.0012; torch.shadow.normalBias = .03; torch.shadow.radius = 2; torch.position.set(.6, -.42, .1);

/* hands and weapon, drawn over the scene */
const VM = { // model, turn so it points ahead, model centre, size, resting place (right, up, ahead), tilt
  vanguard: { m: 'v_saw', rot: 0, c: [.05, -.04, .19], s: .4, at: [.16, -.2, -.44], tilt: [.07, .16, -.12] },
  gunner: { m: 'v_rifle', rot: Math.PI / 2, c: [-.32, -.28, -.13], s: .95, at: [.12, -.17, -.4], tilt: [.03, .06, 0] },
  psion: { m: 'v_arms', rot: 0, c: [-.07, -.18, .19], s: .85, at: [0, -.2, -.36], tilt: [.16, 0, 0], tint: 0xb8a4ff },
};
const vm = new THREE.Group(), cache = {}; camera.add(vm); let hands = null, cls = '';
const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(.02, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.7, 7) })), arcs = new THREE.Mesh(new THREE.IcosahedronGeometry(.036, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, .7, 3), wireframe: true, transparent: true, opacity: .5 })); orb.add(arcs);
export function setHands(c) {
  if (hands) vm.remove(hands.g); const V = VM[cls = c]; hands = cache[c] ||= (() => { const k = new Skin(V.m), g = new THREE.Group(), i = new THREE.Group(); k.u.uTint.value.set(V.tint || 0xffffff).multiplyScalar(c === 'vanguard' ? .62 : .5); for (const m of k.mats) m.envMapIntensity = 1.1; k.mesh.position.set(-V.c[0], -V.c[1], -V.c[2]); i.add(k.mesh); i.rotation.y = Math.PI + V.rot; i.scale.setScalar(V.s); g.add(i); if (c === 'psion') { orb.position.set(0, .075, -.12); g.add(orb); } g.traverse(o => { o.castShadow = false; o.frustumCulled = false; o.layers.set(1); }); return { k, g, V }; })(); vm.add(hands.g); hands.k.play('idle', 0, 1); hands.k.finish(); look.stow = 1;
}
function poseHands(dt, A, b) {
  const { k, V } = hands, atk = A.rig.atk, p = 1 - atk, t = S.time, sw = atk > 0 ? Math.sin(p * Math.PI) : 0, q = clamp((camera.aspect - .46) / 1.2, 0, 1), port = 1 - q; look.stow = lerp(look.stow || 0, A.bike || A.dead ? 1 : 0, Math.min(1, dt * 9)); hands.g.visible = view.hands = look.stow < .95; if (!view.hands) return;
  let x = V.at[0] * lerp(.55, 1.25, q) + look.sway * .8 + Math.cos(look.bob) * .009 * b, y = V.at[1] + port * .035 + look.swayY * .7 - Math.abs(Math.sin(look.bob)) * .012 * b + Math.sin(t * 1.7) * .003 - look.stow * .5, z = V.at[2] - port * .05, rx = V.tilt[0] + look.swayY, ry = V.tilt[1] - look.sway * 1.6, rz = V.tilt[2] + look.sway * .8; const va = A.va; if (va && (va.t += dt / va.d) >= 1) A.va = null;
  if (cls === 'vanguard') {
    const f = A.flip ? 1 : -1, on = atk > 0 || A.spin > 0 || S.exec; k.play(on ? 'atk' : 'idle', t * 1.4, on ? 1 : .2); x += Math.sin(t * 91) * (on ? .0024 : .0006); y += Math.cos(t * 77) * (on ? .002 : .0005);
    if (A.spin > 0) { const w = t * 12; x += Math.sin(w) * .25; y += .07; z -= .1; ry -= Math.sin(w) * 1; rz += Math.cos(w) * .75; }
    else if (atk > 0) { const e = p * p * (3 - 2 * p); x += (.5 - e) * .42 * f; y += sw * .085; z -= sw * .2; ry += (.5 - e) * -1.1 * f; rz += f * .6 * sw; rx += .1 * sw; }
  } else if (cls === 'gunner') { k.play(atk > 0 ? 'atk' : 'idle', atk > 0 ? p * k.M.an.atk.d : 0, .7, false); z += atk * atk * .055 + look.kick * .25; rx += atk * atk * .05 + look.kick * .5; }
  else { k.play(atk > 0 ? 'atk' : 'idle', atk > 0 ? p * k.M.an.atk.d : t, atk > 0 ? .5 : .2, atk <= 0); z -= sw * .13; y += sw * .06; rx += sw * .25; orb.scale.setScalar((.8 + Math.sin(t * 11) * .1 + sw * .45) * (.6 + A.res / 170)); arcs.rotation.set(t * 5, t * 7, 0); }
  if (va) { const s = Math.sin(va.t * Math.PI); if (va.id === 'slam') { const u = va.t < .4 ? va.t / .4 : -(1 - (va.t - .4) / .6); y += u > 0 ? .13 * u : .16 * u; rx += u * .75; } else { y += s * .06; z -= s * .09; rx += s * .28; } } if (A.leap) { y += .1; rx += .7 - A.leap.t * 1.4; }
  vm.position.set(x, y, z); vm.rotation.set(rx, ry, rz, 'YXZ'); const u = k.u; u.uBlood.value = clamp(A.coat * 1.1, 0, .82); u.uFlash.value.setRGB(A.inv > 1.2 ? .12 : 0, A.inv > 1.2 ? .08 : 0, 0); k.finish();
}
export const muzzleAt = (A, o = {}) => { const fx = Math.sin(look.yaw), fz = Math.cos(look.yaw), side = cls === 'gunner' ? .16 : .02, y = A.y + EYE - .3; return { x: A.x - fz * side + fx * .95, y: y + Math.sin(look.pitch) * .9, z: A.z + fx * side + fz * .95 }; };

/* sky: haze, drifting cloud, two mountain ridges and a shattered moon, tinted per zone */
const SKY = [
  { top: 0x161a24, hor: 0x6a4232, sun: 0xffa870, mt: 0x20130f, near: 8, far: 80 }, { top: 0x142636, hor: 0x6c6250, sun: 0xffe2b0, mt: 0x30261e, near: 12, far: 86 }, { top: 0x081210, hor: 0x284434, sun: 0xa8e0a0, mt: 0x0a120e, near: 4, far: 62 }, { top: 0x223242, hor: 0x6c8294, sun: 0xd8ecff, mt: 0x2c3a46, near: 7, far: 74 }, { top: 0x0c0305, hor: 0x451410, sun: 0xd05a38, mt: 0x0a0405, near: 8, far: 80 },
];
const U = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, mt: { value: new THREE.Color() }, sd: { value: new THREE.Vector3(-.68, .46, .3).normalize() }, t: { value: 0 } };
const dome = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,mt,sd;uniform float t;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
    float ridge(float a,float k,float s){float v=0.,w=.5;vec2 p=vec2(cos(a),sin(a))*k+s;for(int i=0;i<5;i++){v+=w*(1.-abs(n(p)*2.-1.));p=p*2.1+3.;w*=.5;}return v;}
    void main(){vec3 v=normalize(d);float y=v.y;vec3 c=mix(hor*1.15,top,pow(clamp(y*1.25,0.,1.),.55));float s=max(0.,dot(v,sd));
      vec3 md=normalize(vec3(.62,.42,-.6));float m=dot(v,md);if(m>.986){vec3 q=v-md*m;vec3 r=normalize(cross(md,vec3(0.,1.,0.)));vec2 uv=vec2(dot(q,r),dot(q,cross(r,md)))/.1667;float z=sqrt(max(0.,1.-dot(uv,uv)));float l=max(0.,dot(vec3(uv,z),normalize(vec3(-.75,.35,.45))));float cr=smoothstep(.02,.0,abs(uv.x*.8+uv.y*.5-.15+.12*(n(uv*6.)-.5)));vec3 mc=mix(hor,vec3(.95,.62,.52),.7)*(l+.12)*(.55+.7*fb(uv*4.+9.));float vn=smoothstep(.06,.0,abs(fb(uv*3.+2.)-.5))*smoothstep(.35,.95,length(uv));mc=mix(mc,vec3(.5,.02,.02),vn*.8);vec2 gz=vec2(sin(t*.23)*.16,sin(t*.17)*.1),iu=uv-gz;float ir=length(iu);float bl=smoothstep(.985,1.,sin(t*.61));mc=mix(mc,vec3(.75,.2,.03)*(.35+.9*n(vec2(atan(iu.y,iu.x)*9.,ir*4.)))*(l*.6+.45),smoothstep(.47,.42,ir));mc*=1.-smoothstep(.02,.0,abs(ir-.45))*.7;mc*=1.-smoothstep(.02,-.02,abs(iu.x)*2.9+iu.y*iu.y*1.2-.17*(1.+.15*sin(t*.9)));mc*=1.-bl*.92;c=mix(c,c*.55+mc,smoothstep(1.,.94,length(uv))*.8);}
      if(y>0.){vec2 p=v.xz/(y+.12);float cl=fb(p*1.1+t*.012);float a=smoothstep(.42,.78,cl)*smoothstep(0.,.16,y);float li=.55+.9*pow(s,3.)+.35*(fb(p*1.1+.18+t*.012)-cl)*4.;c=mix(c,mix(hor,sunC,.35)*li*.85,a*.75);}
      c+=sunC*(pow(s,900.)*14.+pow(s,60.)*.55+pow(s,7.)*.22);
      float a=atan(v.z,v.x);float r1=.015+.17*ridge(a,1.6,3.)-.05,r2=.0+.12*ridge(a,3.4,11.)-.045;c=mix(c,mix(mt,hor,.72),smoothstep(-.002,.002,r1-y));c=mix(c,mix(mt,hor,.45+.35*smoothstep(.05,-.02,y)),smoothstep(-.002,.002,r2-y));
      c=mix(c,hor,smoothstep(.035,-.03,y));gl_FragColor=vec4(c,1.);}` }));
dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
const _t = new THREE.Color(), dark = new THREE.Color(0x070405);
// ease the torch off when a wall is right in front, so it never washes out
function wallDim() { let d = 1; while (d < 9 && !blocked(camera.position.x + Math.sin(look.yaw) * d, camera.position.z + Math.cos(look.yaw) * d)) d += .5; let k = clamp(d * d / 60, .05, 1); for (const e of S.enemies) { if (e.dead) continue; const x = e.x - camera.position.x, z = e.z - camera.position.z, r = Math.hypot(x, z); if (r < 6 && Math.abs(angDiff(look.yaw, Math.atan2(x, z))) < .7) k = Math.min(k, Math.max(.13, r * r / 40)); } return k; }
let torchK; const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export function fpAtmosphere(dt, zone, inside, snap) {
  if (torchK !== undefined) torch.intensity = torchK; dome.visible = S.fp && !inside; if (!S.fp) { scene.fog.near = 34; scene.fog.far = 80; torch.intensity = 0; return; }
  const K = SKY[zone], k = snap ? 1 : 1 - Math.exp(-dt * 1.2); U.t.value += dt; for (const [u, c] of [['top', K.top], ['hor', K.hor], ['sunC', K.sun], ['mt', K.mt]]) U[u].value.lerp(_t.set(c), k);
  scene.fog.color.copy(inside ? _t.copy(dark).lerp(new THREE.Color(ZONES[zone].rim), .035) : U.hor.value); scene.background.copy(scene.fog.color); scene.fog.near = lerp(scene.fog.near, inside ? 6 : K.near, k); scene.fog.far = lerp(scene.fog.far, inside ? 52 : K.far, k); torch.intensity = lerp(torch.intensity, inside ? 84 * wallDim() : 40, inside ? .2 : k); const f = look.flick ?? 1; torchK = torch.intensity; torch.intensity *= f; torch.shadow.autoUpdate = inside; sun.shadow.autoUpdate = !inside; lamp.intensity = (inside ? 8 : 15) * (.3 + .7 * f) + look.kick * 420; grade.dim.value = .22 + .78 * f;
  airU.mist.value = inside ? 1 : [.9, .55, 1.7, 1.1, 1.2][zone]; airU.fogC.value.copy(U.hor.value).multiplyScalar(inside ? .1 : .62).multiplyScalar(.3 + .7 * f); airU.sunC.value.copy(U.sunC.value); airU.tk.value = torch.intensity * .0065; airU.gy.value = look.gy || 0;
}

/* camera feel */
let px = 0, pz = 0;
export function fpCam(dt, A, snap) {
  const e = S.exec?.e; if (e) { look.yaw += angDiff(look.yaw, Math.atan2(e.x - A.x, e.z - A.z)) * Math.min(1, dt * 9); look.pitch = lerp(look.pitch, Math.atan2(e.y + e.h * .62 - A.y - EYE, Math.hypot(e.x - A.x, e.z - A.z)), Math.min(1, dt * 7)); }
  const moving = A.spd > 1 && !A.leap && !A.bike && !(A.dodge > 0); look.bob += dt * (moving ? A.spd * 1.28 : 0); const am = moving ? Math.min(1, A.spd / 6) : 0; look.am = lerp(look.am || 0, am, Math.min(1, dt * 8));
  look.sway *= Math.exp(-dt * 7); look.swayY *= Math.exp(-dt * 7); look.kick *= Math.exp(-dt * 11); const vx = snap ? 0 : (A.x - px) / Math.max(dt, .001), vz = snap ? 0 : (A.z - pz) / Math.max(dt, .001); px = A.x; pz = A.z; const side = -vx * Math.cos(look.yaw) + vz * Math.sin(look.yaw); look.roll = lerp(look.roll, clamp(-side * .0045, -.05, .05), Math.min(1, dt * 7));
  look.dead = A.dead ? Math.min(1, look.dead + dt * 1.8) : 0; view.shake = Math.max(0, view.shake - dt * 2.4 * (view.shake + .3)); const s = view.shake * .045, b = look.am, fall = look.dead * look.dead;
  view.x = A.x; view.y = A.y; view.z = A.z; const eye = lerp(EYE + (A.air || 0) + (A.bike ? .3 : 0) - (A.dodge > 0 ? .55 : 0) - (A.lock > 0 ? .25 : 0), .32, fall), by = Math.abs(Math.sin(look.bob)) * .075 * b, bx = Math.cos(look.bob) * .045 * b; look.eye = snap ? eye : lerp(look.eye ?? eye, eye, Math.min(1, dt * 14));
  camera.rotation.order = 'YXZ'; camera.position.set(A.x - Math.cos(look.yaw) * bx, A.y + look.eye - by, A.z + Math.sin(look.yaw) * bx); camera.rotation.set(lerp(look.pitch, .12, fall) + look.kick * .5 + rnd(-s, s), look.yaw + Math.PI + rnd(-s, s), look.roll + fall * 1.15 + (A.hurtT > .7 ? (A.hurtT - .7) * .1 : 0) + rnd(-s, s) * .5);
  const f0 = clamp(2 * Math.atan(Math.tan(.5) / camera.aspect) * 180 / Math.PI, 60, 86), f = f0 * (e ? .82 : A.bike && A.spd > 9 ? 1.12 : A.dodge > 0 ? 1.1 : 1); if (Math.abs(camera.fov - f) > .05 || snap) { camera.fov = snap ? f : lerp(camera.fov, f, Math.min(1, dt * 8)); camera.updateProjectionMatrix(); }
  // shadows and fill light follow the area in front of the player
  const q = 68 / 2048 * 8, cx = Math.round((A.x + Math.sin(look.yaw) * 17) / q) * q, cz = Math.round((A.z + Math.cos(look.yaw) * 17) / q) * q; sun.target.position.set(cx, 0, cz); sun.position.set(cx - 34, 27, cz + 15); back.target.position.set(cx, 0, cz); back.position.set(cx + 20, 12, cz - 26); { const f = S.dungeon ? 0 : 2.5; lamp.position.set(A.x + Math.sin(look.yaw) * f, A.y + 5.6, A.z + Math.cos(look.yaw) * f); } dome.position.copy(camera.position); look.gy = lerp(look.gy ?? A.y, A.y, Math.min(1, dt * 3));
  camera.updateMatrixWorld(); torch.getWorldPosition(airU.tp.value); torch.target.getWorldPosition(_v); airU.td.value.copy(_v).sub(airU.tp.value).normalize();
  if (S.dungeon) airU.sun.value.z = 0; else { _w.copy(U.sd.value).multiplyScalar(100).add(camera.position).project(camera); camera.getWorldDirection(_v); airU.sun.value.set(_w.x * .5 + .5, _w.y * .5 + .5, clamp(_v.dot(U.sd.value) * 1.6 - .5, 0, 1)); }
  if (hands) poseHands(dt, A, look.am);
}
/* switch between first person and the overhead view */
export function setView(fp) {
  S.fp = view.fp = fp; vm.visible = fp; if (!fp) { torch.intensity = 0; torchK = undefined; grade.dim.value = 1; sun.shadow.autoUpdate = true; } dome.visible = fp; camera.near = fp ? .05 : 1; camera.far = fp ? 320 : 160; const c = sun.shadow.camera, r = fp ? 34 : 19; Object.assign(c, { left: -r, right: r, top: r, bottom: -r, far: fp ? 120 : 90 }); c.updateProjectionMatrix(); camera.rotation.order = fp ? 'YXZ' : 'XYZ'; if (!fp) { view.hands = false; camera.fov = 40; vm.visible = false; } resize(); look.eye = undefined; view.x = undefined; S.swapView?.();
}
// gentle pull toward the enemy under the crosshair while firing on a touch screen
export function assist(dt, t, A) { if (!t || !look.touch) return; const d = Math.hypot(t.x - A.x, t.z - A.z), dy = angDiff(look.yaw, Math.atan2(t.x - A.x, t.z - A.z)), dp = Math.atan2(t.y + t.h * .55 - A.y - EYE, d) - look.pitch; look.yaw += dy * Math.min(1, dt * 4.5); look.pitch += dp * Math.min(1, dt * 4); }
export { TAU, noise3 };
