// The harvest: specimen tanks, operating slabs, organ shelves, and the things that watch you.
import { THREE, scene, camera, clamp, lerp, TAU, rnd, pick, angDiff, sfx, burst, part, view } from './engine.js';
import { S, LOGS, WHISPERS } from './data.js';
import { look } from './fps.js';

/* ---------- glowing preservation fluid: one instanced draw per area ---------- */
const fluidG = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), clock = { value: 0 };
const fluidM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 } }]),
  vertexShader: `varying vec3 vN,vV,vC;varying vec2 q;varying float sd;\n#include <fog_pars_vertex>\nvoid main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vV=cameraPosition-w.xyz;vC=instanceColor;q=vec2(uv.x*6.,position.y+.5);sd=fract(w.x*.37+w.z*.71);q.x+=sd*9.;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
  fragmentShader: `varying vec3 vN,vV,vC;varying vec2 q;varying float sd;uniform float t;\n#include <fog_pars_fragment>\nfloat h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
  void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float b=0.;for(int i=0;i<2;i++){float k=6.+float(i)*5.;vec2 p=vec2(q.x*k*.35,q.y*k-t*(.5+float(i)*.35));vec2 c=floor(p);float r=h(c+sd*50.);vec2 o=fract(p)-vec2(.3+r*.4,.5);b+=step(.72,r)*smoothstep(.2,.1,length(o))*.5;}
  float fl=.86+.14*sin(t*(3.+sd*4.)+sd*40.)*step(.5,fract(t*.21+sd));float l=(.2+.5*pow(f,2.2)+.35*smoothstep(.35,0.,q.y)+b)*fl;gl_FragColor=vec4(vC*l*1.5,clamp(.2+.55*pow(f,1.6)+b*.4,0.,.85));\n#include <fog_fragment>\n}` });
fluidM.uniforms.t = clock;
export function placeFluid(list, grp) {
  if (!list.length) return; const m = new THREE.InstancedMesh(fluidG, fluidM, list.length), M = new THREE.Matrix4(), c = new THREE.Color();
  list.forEach((o, i) => { m.setMatrixAt(i, M.makeScale(o.r, o.h, o.r).setPosition(o.x, o.y, o.z)); m.setColorAt(i, c.set(o.c)); }); m.computeBoundingSphere(); m.renderOrder = 3; grp.add(m);
}
const FL = [0x9fe06a, 0x58d8c8, 0xa8f050, 0x66b8ff, 0xff5038]; // fluid colour per zone

/* ---------- organs ---------- */
const ORG = [
  (g, x, y, z, k) => { for (const q of [-1, 1]) { g.ico(.17 * k, .16 * k, .24 * k, x + q * .09 * k, y, z, 0xc08a86, { t: 2 }); } g.ico(.1 * k, .1 * k, .1 * k, x, y - .13 * k, z - .15 * k, 0xa06a64, { t: 2 }); g.cyl(.03 * k, .22 * k, x, y - .22 * k, z - .12 * k, 0xb08a78, { t: 2, seg: 6 }); }, // brain and stem
  (g, x, y, z, k) => { g.ico(.17 * k, .22 * k, .16 * k, x, y, z, 0x8a1218, { t: 2, r: [.2, 0, .35] }); g.cyl(.05 * k, .2 * k, x + .04 * k, y + .22 * k, z, 0xa03038, { t: 2, seg: 7, r: [0, 0, -.3] }); g.cyl(.04 * k, .16 * k, x - .08 * k, y + .2 * k, z, 0x5a2a58, { t: 2, seg: 7, r: [0, 0, .5] }); }, // heart
  (g, x, y, z, k) => { for (const q of [-1, 1]) g.ico(.12 * k, .25 * k, .11 * k, x + q * .13 * k, y, z, 0xa8545a, { t: 2, r: [0, 0, q * .15] }); g.cyl(.035 * k, .24 * k, x, y + .22 * k, z, 0xc0a090, { t: 2, seg: 7 }); }, // lungs
  (g, x, y, z, k) => { for (let i = 0; i < 4; i++) { const a = i * 1.7, X = x + Math.cos(a) * .1 * k, Z = z + Math.sin(a) * .1 * k, Y = y - .16 * k + i * .1 * k; g.sph(.075 * k, .075 * k, .075 * k, X, Y, Z, 0xd8cfc0, { t: 2 }); g.sph(.035 * k, .035 * k, .035 * k, X + Math.cos(a) * .052 * k, Y, Z + Math.sin(a) * .052 * k, [0x2a4a6a, 0x3a2a18, 0x2a5a3a][i % 3], { t: 3 }); } }, // eyes
  (g, x, y, z, k) => { for (let i = 0; i < 8; i++) g.ico(.075 * k, .06 * k, .075 * k, x + Math.sin(i * 1.4) * .11 * k, y - .18 * k + i * .045 * k, z + Math.cos(i * 1.4) * .11 * k, 0xa86860, { t: 2 }); }, // gut
  (g, x, y, z, k) => { for (let i = 0; i < 5; i++) g.cyl(.026 * k, .24 * k, x + (i - 2) * .05 * k, y + (i === 0 ? -.06 : .06) * k, z, 0xb08070, { t: 2, seg: 6, r: [0, 0, (2 - i) * .12] }); g.ico(.13 * k, .12 * k, .06 * k, x, y - .1 * k, z, 0xb08070, { t: 2 }); }, // a hand
];
const jar = (g, R, x, y, z, c, k = 1) => { g.fluid.push({ x, y: y + .3 * k, z, r: .21 * k, h: .56 * k, c }); g.cyl(.23 * k, .06 * k, x, y + .03 * k, z, 0x2c2a2a, { t: 1, seg: 10 }); g.cyl(.23 * k, .07 * k, x, y + .61 * k, z, 0x2c2a2a, { t: 1, seg: 10 }); ORG[Math.floor(R() * ORG.length)](g, x, y + .3 * k, z, .8 * k); };

/* ---------- harvest furniture; each returns its collision radius ---------- */
export function tank(g, R, x, y, z, zone, ry, s = 1) {
  const c = FL[zone]; g.t = 1; g.cyl(.98 * s, .45 * s, x, y + .22 * s, z, 0x3a3838, { seg: 18, top: .9 }); g.cyl(.9 * s, .07 * s, x, y + .48 * s, z, c, { seg: 18, glow: 1.1 });
  for (let i = 0; i < 3; i++) { const a = ry + i * 2.09; g.cyl(.05 * s, 3.1 * s, x + Math.cos(a) * .86 * s, y + 2 * s, z + Math.sin(a) * .86 * s, 0x55504c, { seg: 8 }); }
  if (R() < .8) {
    g.cyl(.95 * s, .4 * s, x, y + 3.65 * s, z, 0x3a3838, { seg: 18 }); g.cyl(.3 * s, .7 * s, x, y + 4.1 * s, z, 0x4a4442, { seg: 10 }); g.fluid.push({ x, y: y + 1.98 * s, z, r: .8 * s, h: 2.95 * s, c });
    g.place(R() < .5 ? 'corpse' : 'corpse2', x, y + (.75 + R() * .3) * s, z, ry, .92 * s, .22, -1.45); for (let i = 0; i < 2; i++) g.cyl(.022, 1.3 * s, x + (R() - .5) * .3, y + 3 * s, z + (R() - .5) * .3, 0x6a2a28, { t: 2, seg: 5, r: [(R() - .5) * .3, 0, (R() - .5) * .3] });
  } else { g.place('corpse2', x + Math.cos(ry) * 1.3 * s, y + .05, z + Math.sin(ry) * 1.3 * s, R() * 6, .95 * s, .85); for (let i = 0; i < 8; i++) { const a = R() * TAU; g.oct(.05, .16 + R() * .4, .03, x + Math.cos(a) * .82 * s, y + .65 * s, z + Math.sin(a) * .82 * s, 0x9fc0b8, { r: [0, a, 0] }); } } // something got out
  g.glows?.push({ x: x + Math.cos(ry) * 1.5, y: y + 2, z: z + Math.sin(ry) * 1.5, c }); return 1.1 * s;
}
export function slab(g, R, x, y, z, ry, lit = 0xd8fff0) {
  const C = Math.cos(ry), N = Math.sin(ry), at = (a, b) => [x + C * a + N * b, z - N * a + C * b], O = { r: [0, ry, 0] }; g.t = 1;
  g.box(2.9, .14, 1.25, x, y + .95, z, 0x6a6866, O); g.box(2.9, .1, .08, ...((p) => [p[0], y + 1.05, p[1]])(at(0, .6)), 0x55504e, O); g.box(2.9, .1, .08, ...((p) => [p[0], y + 1.05, p[1]])(at(0, -.6)), 0x55504e, O); g.cyl(.24, .9, x, y + .45, z, 0x3c3a3a, { seg: 12 }); g.cyl(.6, .1, x, y + .05, z, 0x3c3a3a, { seg: 14 });
  g.place(R() < .5 ? 'corpse' : 'corpse2', x, y + 1.05, z, ry + 1.57, .98, .8); for (const a of [-.9, 0, .8]) { const p = at(a, 0); g.box(.12, .05, 1.2, p[0], y + 1.32, p[1], 0x2a2422, O); }
  // the instrument arm hanging over the patient
  const b = at(-1.75, -.5); g.cyl(.13, 3.5, b[0], y + 1.75, b[1], 0x4a4644, { seg: 10 }); const m = at(-.8, -.25); g.cyl(.08, 2.1, m[0], y + 3.4, m[1], 0x5a5654, { seg: 8, r: [0, ry, 1.5] }); const h = at(.15, 0); g.sph(.24, .2, .24, h[0], y + 3.25, h[1], 0x4a4644);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, X = h[0] + Math.cos(a) * .22, Z = h[1] + Math.sin(a) * .22; g.cyl(.028, .8, X + Math.cos(a) * .1, y + 2.8, Z + Math.sin(a) * .1, 0x7a7674, { seg: 6, r: [Math.sin(a) * -.3, 0, Math.cos(a) * .3] }); g.cone(.05, .55, X + Math.cos(a) * .16, y + 2.2, Z + Math.sin(a) * .16, 0xb0b4b4, { r: [3.14, 0, 0] }); }
  g.cyl(.42, .06, h[0], y + 3.5, h[1], lit, { seg: 16, glow: 2.2 }); const o = at(1.9, .5); g.box(.8, .05, .6, o[0], y + 1, o[1], 0x5a5856, O); g.cyl(.05, 1, o[0], y + .5, o[1], 0x3a3838, { seg: 8 }); ORG[Math.floor(R() * ORG.length)](g, o[0] - .15, y + 1.2, o[1], 1.1); ORG[1](g, o[0] + .22, y + 1.16, o[1] + .1, .9);
  for (let i = 0; i < 6; i++) { const p = at(rnd(-1.3, 1.3) * 1, .75 + R() * .5); g.ico(.07 + R() * .08, .05, .08 + R() * .08, p[0], y + .06, p[1], 0x6a0a10, { t: 2 }); } g.glows?.push({ x: h[0], y: y + 3, z: h[1], c: lit, k: 1.5, buzz: 1 }); return 1.5;
}
export function shelf(g, R, x, y, z, ry, zone) {
  const C = Math.cos(ry), N = Math.sin(ry), at = a => [x + C * a, z - N * a], O = { r: [0, ry, 0], t: 1 }; for (const q of [-1.55, 1.55]) { const p = at(q); g.box(.1, 3, .6, p[0], y + 1.5, p[1], 0x3a3634, O); }
  for (let j = 0; j < 3; j++) { g.box(3.2, .07, .62, x, y + .55 + j * .95, z, 0x4a4542, O); for (let i = 0; i < 5; i++) if (R() < .86) { const p = at(-1.2 + i * .6 + (R() - .5) * .1); jar(g, R, p[0], y + .59 + j * .95, p[1], FL[zone], .95 + R() * .25); } } g.glows?.push({ x: x + N * 1.4, y: y + 1.8, z: z + C * 1.4, c: FL[zone] }); return 1.3;
}
export function hangers(g, R, x, y, z, ry, n = 3) {
  const C = Math.cos(ry), N = Math.sin(ry); g.t = 1; for (const q of [-1, 1]) g.cyl(.11, 5.2, x + C * q * n * .85, y + 2.6, z - N * q * n * .85, 0x4a3c34, { seg: 8 }); g.cyl(.09, n * 1.8, x, y + 5.1, z, 0x4a3c34, { seg: 8, r: [0, ry, 1.57] });
  for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 1.5, X = x + C * a, Z = z - N * a; g.cyl(.025, 1.6, X, y + 4.4, Z, 0x2a2624, { seg: 5 }); g.place(R() < .5 ? 'corpse' : 'corpse2', X, y + 1.35, Z, R() * 6, .95, .85, 1.5); if (R() < .6) ORG[4](g, X, y + 1.1, Z, 1.5); g.sph(.5 + R() * .3, .03, .5 + R() * .3, X, y + .05, Z, 0x3a0206, { t: 3 }); } return .6;
}
export function hide(g, R, x, y, z, ry) { // a skin, stretched to dry
  const O = { r: [0, ry, 0] }, C = Math.cos(ry), N = Math.sin(ry); g.t = 1; for (const q of [-1, 1]) g.cyl(.07, 3.6, x + C * q * 1.15, y + 1.8, z - N * q * 1.15, 0x4a3c34, { seg: 7 }); for (const h of [.6, 3.4]) g.cyl(.06, 2.4, x, y + h, z, 0x4a3c34, { seg: 7, r: [0, ry, 1.57] });
  const sk = 0x9a6a52, P = (a, b, w, h, r = 0) => g.box(w, h, .03, x + C * a, y + b, z - N * a, sk, { t: 2, r: [0, ry, r] }); P(0, 1.95, .95, 1.35); P(-.62, 2.45, .75, .34, .35); P(.62, 2.45, .75, .34, -.35); P(-.3, 1.05, .36, .95, -.2); P(.3, 1.05, .36, .95, .2); P(0, 2.85, .42, .5); for (const q of [-.1, .1]) g.box(.08, .06, .05, x + C * q, y + 2.9, z - N * q, 0x100404, { t: 2, ...O }); g.box(.16, .13, .05, x, y + 2.74, z, 0x100404, { t: 2, ...O });
  for (const [a, b, r] of [[-1, 2.8, .9], [1, 2.8, -.9], [-.75, .7, -.8], [.75, .7, .8]]) g.cyl(.015, .7, x + C * a, y + b, z - N * a, 0xb0a080, { seg: 4, r: [0, ry, r] }); return .9;
}
/* one outdoor harvest site */
export function site(g, R, x, y, z, zone) { const q = R(), ry = R() * TAU; if (q < .34) return tank(g, R, x, y, z, zone, ry, 1); if (q < .56) return slab(g, R, x, y, z, ry); if (q < .82) return hangers(g, R, x, y, z, ry, 2 + (R() * 2 | 0)); return hide(g, R, x, y, z, ry); }

/* ---------- coloured light that leaps to whichever tank or slab is nearest ---------- */
export const lab = new THREE.PointLight(0x9fe06a, 0, 13, 1.5); lab.layers.enable(1); scene.add(lab); let spot = null, spotT = 0;
function labLight(dt, A, glows) {
  if ((spotT -= dt) < 0) { spotT = .25; let b = null, bd = 16; const fx = Math.sin(look.yaw), fz = Math.cos(look.yaw); for (const l of glows()) { const dx = l.x - A.x, dz = l.z - A.z, d = Math.hypot(dx, dz), s = d - (dx * fx + dz * fz) / (d + 1) * 4 - (l === spot ? 1.5 : 0); if (s < bd && d < 22) { bd = s; b = l; } } if (b !== spot) { lab.next = b; } }
  const want = lab.next === undefined ? spot : lab.next; if (want !== spot) { lab.intensity = lerp(lab.intensity, 0, Math.min(1, dt * 12)); if (lab.intensity < .6) { spot = want; lab.next = undefined; if (spot) { lab.position.set(spot.x, spot.y, spot.z); lab.color.set(spot.c); } } return; }
  const t = S.time, f = !spot ? 0 : spot.buzz ? (Math.sin(t * 31) * Math.sin(t * 7.3) > .55 ? .25 : 1) : .85 + .15 * Math.sin(t * 2.1); lab.intensity = lerp(lab.intensity, S.fp ? 30 * f * (spot?.k || 1) : 0, Math.min(1, dt * 14));
}

/* ---------- dread ---------- */
let Rig, next = 25, voice = 14, beat = 0, room = -1, dark = 0, watch = null, capT = 0; const said = new Set(), cap = document.getElementById('cap');
export const setRig = r => { Rig = r; };
export function caption(text, who = '', t = 5.5) { if (!cap) return; cap.innerHTML = ''; if (who) { const b = document.createElement('b'); b.textContent = who; cap.append(b); } cap.append(text); cap.classList.add('on'); capT = t; }
const eyes = Array.from({ length: 3 }, () => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.1, .5), fog: false }); for (const q of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), m); e.position.x = q * .13; e.scale.y = .6; g.add(e); } g.visible = false; scene.add(g); return Object.assign(g, { t: 0 }); });
export function resetDread() { room = -1; dark = 0; look.flick = 1; next = 18; voice = 9; if (watch) { watch.rig.release(); watch = null; } for (const e of eyes) e.visible = false; if (cap) cap.classList.remove('on'); }
export function dread(dt, A, env) {
  clock.value += dt; labLight(dt, A, env.glows); if (capT > 0 && (capT -= dt) <= 0) cap?.classList.remove('on');
  const D = S.dungeon, near = S.enemies.reduce((m, e) => e.dead ? m : Math.min(m, Math.hypot(e.x - A.x, e.z - A.z)), 99), low = A.hp / A.st.H; look.flick ??= 1;
  // heartbeat: when you are badly hurt, or something large is close and has not been dealt with
  const boss = S.enemies.some(e => (e.boss || e.elite) && !e.dead && Math.hypot(e.x - A.x, e.z - A.z) < 18), fear = A.dead ? 0 : low < .35 ? 1 : boss ? .5 : dark > 0 ? .8 : 0; if (fear && (beat -= dt) < 0) { beat = lerp(1.15, .62, fear); sfx('heart'); }
  if (A.dead || S.exec || Math.hypot(A.x, A.z) < 40) { look.flick = 1; return; }
  // recordings left running in the labs
  if (D) { const i = D.rooms.findIndex(r => Math.abs(A.x - r.wx) < r.W / 2 + 1 && Math.abs(A.z - r.wz) < r.H / 2 + 1); if (i > 0 && i !== room) { room = i; const k = [2, 4, 6].indexOf(i), id = D.zone + '_' + k; if (k >= 0 && !said.has(id)) { said.add(id); caption(LOGS[D.zone][k], 'Lab recording', 8); sfx('static'); } } }
  // the lights go out
  if (dark > 0) { dark -= dt; look.flick = dark > 2.6 ? (Math.random() < .5 ? 1 : .15) : dark > .3 ? .03 : 1; if (dark <= .3 && dark + dt > .3) sfx('sting'); }
  else look.flick = D && Math.random() < dt * .25 ? .35 : lerp(look.flick, 1, Math.min(1, dt * 9));
  // eyes in the dark; they close when you come near or keep staring
  for (const e of eyes) {
    if (e.visible) { e.t -= dt; const dx = e.position.x - camera.position.x, dz = e.position.z - camera.position.z, d = Math.hypot(dx, dz), on = Math.abs(angDiff(look.yaw, Math.atan2(dx, dz))) < .12; if (on) e.t -= dt * 2.5; e.lookAt(camera.position); e.scale.y = Math.sin(S.time * 1.7 + e.id) > .97 ? .08 : 1; if (e.t < 0 || d < 7) { e.visible = false; if (d < 7) sfx('skitter'); } }
    else if (Math.random() < dt * (D ? .09 : .025)) { const a = look.yaw + rnd(-.7, .7), r = D ? rnd(11, 19) : rnd(22, 34), x = A.x + Math.sin(a) * r, z = A.z + Math.cos(a) * r; if (env.free(x, z) && env.sight(A.x, A.z, x, z)) { e.position.set(x, env.height(x, z) + rnd(.5, 2.6), z); e.visible = true; e.t = rnd(3, 7); } }
  }
  // the one that follows you: it stands still, watches, and is gone when you look too long
  if (watch) { const w = watch, dx = w.x - A.x, dz = w.z - A.z, d = Math.hypot(dx, dz), on = Math.abs(angDiff(look.yaw, Math.atan2(dx, dz))) < .3; w.t += dt; if (on) w.seen += dt; w.rig.pose(dt * .15, w.x, w.y, w.z, Math.atan2(-dx, -dz), 0); if (on && !w.hit) { w.hit = 1; sfx('sting'); } if (d < 11 || w.seen > 1.7 || w.t > 16 || near < 8) { for (let i = 0; i < 26; i++) part(w.x + rnd(-.5, .5), w.y + rnd(0, 3), w.z + rnd(-.5, .5), rnd(-1, 1), rnd(0, 2), rnd(-1, 1), rnd(.5, 1.2), rnd(.5, 1.3), 0x0a0406, { solid: 1, a: .8 }); w.rig.release(); watch = null; look.flick = .1; sfx('whisper'); } }
  if (near > 15 && (voice -= dt) < 0) { voice = rnd(11, 24); const q = Math.random(); if (q < .3) { sfx('whisper'); if (Math.random() < .6) caption(pick(WHISPERS), '', 3.5); } else sfx(q < .55 ? 'scream' : q < .75 ? 'groan' : q < .88 ? 'drill' : 'skitter'); }
  if (near > 13 && !S.event && (next -= dt) < 0) { next = rnd(28, 55); if (D && Math.random() < .55) { dark = 3.4; sfx('power'); } else if (Rig && !watch) { for (let k = 0; k < 12; k++) { const a = look.yaw + rnd(-.45, .45), r = D ? rnd(12, 17) : rnd(20, 27), x = A.x + Math.sin(a) * r, z = A.z + Math.cos(a) * r; if (!env.free(x, z) || !env.sight(A.x, A.z, x, z)) continue; watch = { x, z, y: env.height(x, z), t: 0, seen: 0, rig: Rig.get('stalker', 0x2a2626, 0, 1.55) }; break; } } }
}
