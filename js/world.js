// The open world (streamed chunks), Haven, points of interest and generated vaults.
import { THREE, scene, Geo, propMat, rng, clamp, lerp, TAU, setGround, sun, hemi, back, lamp, sky, setDrone, setEnv, grade, decal, irnd, rnd } from './engine.js';
import { fpAtmosphere } from './fps.js';
import { tex, got, staticMat, bloodyMat, fleshNoise } from './char.js';
import { S, ZONES } from './data.js';
import { tank, slab, shelf, hangers, site, placeFluid } from './horror.js';

const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + 1337 | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y) { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(hash(X, Y), hash(X + 1, Y), u), lerp(hash(X, Y + 1), hash(X + 1, Y + 1), u), v); }

export const WORLD_R = 560, HAVEN_R = 34;
const pol = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
// Zones 1–4 fill the four quadrants around the Rust Flats.
export function zoneAt(x, z) {
  const r = Math.hypot(x, z) + (noise(x * .02, z * .02) - .5) * 60; if (r < 185) return 0;
  let a = Math.atan2(z, x) + (noise(x * .025 + 9, z * .025) - .5) * .35; a = (a + TAU) % TAU; return [2, 3, 4, 1][Math.floor(a / (Math.PI / 2)) % 4];
}
const ZA = [0, -.785, .785, 2.356, -2.356];

/* fixed points of interest */
export const POIS = [];
const roads = [];
(() => {
  const add = (id, type, x, z, zone, o = {}) => POIS.push({ id, type, x, z, zone, ...o });
  add('b0', 'beacon', 0, 0, 0, { idx: 0, name: 'Haven' });
  const [vx, vz] = pol(120, -1.6); add('v0', 'vault', vx, vz, 0, { name: 'Scrap Vault' }); roads.push([0, 0, vx, vz]);
  const vn = ['', 'Widow’s Larder', 'The Birthing Pit', 'Frozen Choir', 'Throne of Meat'], bn = ['', 'Shatterpoint', 'Rotgarden', 'Hollow Array', 'Black Stair'];
  for (let k = 1; k < 5; k++) {
    const [ax, az] = pol(238, ZA[k]), [bx, bz] = pol(410, ZA[k] + .24), [cx, cz] = pol(440, ZA[k] - .3);
    add('b' + k, 'beacon', ax, az, k, { idx: k, name: bn[k] }); add('b' + (k + 4), 'beacon', bx, bz, k, { idx: k + 4, name: bn[k] + ' Deep' }); add('v' + k, 'vault', cx, cz, k, { name: vn[k] });
    roads.push([0, 0, ax, az], [ax, az, bx, bz], [ax, az, cx, cz]);
  }
  const R = rng(4242); let n = 0;
  const free = (x, z) => Math.hypot(x, z) > 55 && POIS.every(p => Math.hypot(p.x - x, p.z - z) > 24);
  const scatter = (type, count, pre) => { for (let i = 0, g = 0; i < count && g < 4000; g++) { const [x, z] = pol(Math.sqrt(R()) * 520, R() * TAU); if (free(x, z)) { add(pre + i, type, x, z, zoneAt(x, z)); i++; } } };
  scatter('chest', 70, 'c'); scatter('shrine', 44, 's'); scatter('camp', 60, 'k');
})();
const majors = POIS.filter(p => p.type === 'vault' || p.type === 'beacon');

export function roadDist(x, z) {
  let m = 1e9; const w = (noise(x * .05, z * .05) - .5) * 9;
  for (const [ax, az, bx, bz] of roads) { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); const L = Math.hypot(dx, dz); m = Math.min(m, Math.hypot(x - ax - dx * t + w * dz / L, z - az - dz * t - w * dx / L)); }
  return m;
}
export function height(x, z) {
  if (x > 2000) return 0;
  let f = clamp((Math.hypot(x, z) - 32) / 22, 0, 1);
  for (const p of majors) { const d = Math.abs(p.x - x) + Math.abs(p.z - z); if (d < 34) f = Math.min(f, clamp((Math.hypot(p.x - x, p.z - z) - 9) / 14, 0, 1)); }
  return f === 0 ? 0 : ((noise(x * .035, z * .035) - .5) * 4.4 + (noise(x * .11, z * .11) - .5) * .9) * f;
}
setGround(height);

/* ---------- ground: four scanned surfaces blended by height, with wet hollows ---------- */
const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true });
export const wetness = { value: .5 };
groundMat.onBeforeCompile = sh => {
  const T = { a: 'sand', b: 'dirt', c: 'snow', d: 'rock' }; for (const k in T) { sh.uniforms['t' + k] = { value: tex('t_' + T[k], true) }; sh.uniforms['n' + k] = { value: tex('t_' + T[k] + '_n') }; } sh.uniforms.uWet = wetness;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 wt;varying vec4 vWt;varying vec3 vWp,vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWt=wt;vWp=(modelMatrix*vec4(position,1.)).xyz;vNw=normal;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${fleshNoise}\nuniform sampler2D ta,tb,tc,td,na,nb,nc,nd;uniform float uWet;varying vec4 vWt;varying vec3 vWp,vNw;`)
    .replace('#include <color_fragment>', `vec2 g=vWp.xz*.19,gr=mat2(.8,.6,-.6,.8)*vWp.xz*.071; vec3 A=mix(texture2D(ta,g).rgb,texture2D(ta,gr).rgb,.4),B=mix(texture2D(tb,g*1.1).rgb,texture2D(tb,gr*1.3).rgb,.35),C=mix(texture2D(tc,g).rgb,texture2D(tc,gr).rgb,.4),D=mix(texture2D(td,g*.8).rgb,texture2D(td,gr).rgb,.3);
      vec4 lm=vec4(dot(A,vec3(.4)),dot(B,vec3(.33)),.5,dot(D,vec3(.55)));vec4 w=vWt+.0001;w*=.35+lm*1.6+vec4(ns(vWp*1.3)*.6);w=pow(w,vec4(3.));w/=w.x+w.y+w.z+w.w;
      vec3 N1=texture2D(na,g).rgb*w.x+texture2D(nb,g*1.1).rgb*w.y+texture2D(nc,g).rgb*w.z+texture2D(nd,g*.8).rgb*w.w;
      float big=ns(vWp*.16)*.6+ns(vWp*.5)*.4;diffuseColor.rgb=(A*w.x*1.25+B*w.y*.9+C*w.z*.82+D*w.w*1.5)*vColor.rgb*(.62+.75*big);
      float pud=smoothstep(.6,.72,ns(vWp*.31+7.)*.7+ns(vWp*1.1)*.3+(uWet-.5)*.35)*smoothstep(.93,.99,vNw.y);float damp=smoothstep(.4,.8,ns(vWp*.31+7.)*.7+ns(vWp*1.1)*.3+(uWet-.5)*.35);diffuseColor.rgb*=mix(1.,.62,damp);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.45,pud);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(N1.b,N1.b*.62,damp),.05,pud);')
    .replace('#include <normal_fragment_maps>', 'vec2 gn=(N1.xy*2.-1.)*mix(1.5,.06,pud);normal=normalize((viewMatrix*vec4(normalize(vNw+vec3(gn.x,0.,-gn.y)),0.)).xyz);');
};
// per zone: tint A, tint B, road tint, and how much sand / dirt / snow / rock
const SURF = [[[1.05, .98, .9], [.88, .82, .76], [.62, .56, .52], [1, .35, 0, .3]], [[1.75, 1.72, 1.45], [1.5, 1.42, 1.2], [1.1, .95, .78], [1, .12, 0, .22]], [[.62, .64, .48], [.56, .47, .48], [.5, .46, .38], [.35, 1, 0, .45]], [[.92, .97, 1.06], [.72, .82, .98], [.62, .68, .76], [0, .1, 1, .45]], [[.52, .48, .49], [.66, .5, .47], [.5, .3, .27], [.1, .45, 0, 1]]];

/* ---------- props ---------- */
const meat = 0x5a0a0c, bone = 0xb5a583, bones = { t: 2 }, metal = { t: 1 };
export function corpse(g, R, x, y, z, s = 1) { g.place(R() < .55 ? 'corpse' : 'corpse2', x, y + .02, z, R() * TAU, s, .4 + R() * .45); }
function pike(g, R, x, y, z) { const h = 2.6 + R() * 1.4; g.cyl(.055, h, x, y + h / 2, z, 0x4a4440, { t: 1, seg: 8 }); g.cone(.075, .5, x, y + h + .2, z, 0x6a6460, { t: 1 }); g.place('corpse', x, y + h - .75, z, R() * TAU, .95, .75, (R() - .5) * .7); }
function prop(zone, g, R, x, y, z) {
  g.t = 0; const r = R(), ry = R() * TAU, s = .8 + R() * .9, T = { r: [(R() - .5) * .5, ry, (R() - .5) * .5] };
  if (r < .07) { corpse(g, R, x, y, z); return -1; }
  if (r < .1) { pike(g, R, x, y, z); return .3; }
  const rock = (k, c, c2) => { g.ico(1.5 * s * k, 1.25 * s * k, 1.3 * s * k, x, y + .25 * s, z, c, T); g.ico(.75 * s * k, .6 * s * k, .7 * s * k, x + 1.35 * s * k, y + .1, z + .5, c2 || c, { r: [R(), R() * 6, R()] }); g.ico(.42 * s, .34 * s, .4 * s, x - 1.2 * s * k, y + .05, z + .9 * s, c, { r: [R(), R() * 6, R()] }); return 1.95 * s * k; };
  const nest = (n, k, q) => { g.place(n, x, y - .05, z, ry, k * (.8 + R() * .5), R() < .4 ? .3 : 0); return q; };
  const wreck = () => { g.t = 1; const c = 0x6b5a4c; g.cyl(.95 * s, 3.4 * s, x, y + .55 * s, z, 0x4d4743, { r: [1.57, 0, ry], seg: 16 }); g.cyl(1.02 * s, .22, x + Math.sin(-ry) * .9 * s, y + .55 * s, z + Math.cos(ry) * .9 * s, 0x8a4a26, { r: [1.57, 0, ry], seg: 16 }); for (let i = 0; i < 6; i++) g.box(.1, 1.1 + R() * 1.6, .8 + R() * .7, x + (R() - .5) * 3 * s, y + .4 + R() * .5, z + (R() - .5) * 2.4 * s, i % 2 ? 0x7d4a2a : c, { r: [R() * 1.4 - .7, R() * 6, R() * 1.6 - .8] }); for (let i = 0; i < 5; i++) g.cyl(.06, 1.6 + R() * 1.4, x + (R() - .5) * 2.6, y + .5, z + (R() - .5) * 2.4, 0x3a3532, { r: [R() * 2, R(), R() * 2 - 1], seg: 8 }); return 2.5 * s; };
  const ribs = k => { g.t = 2; for (let i = 0; i < 6; i++) for (const q of [-1, 1]) for (let j = 0; j < 9; j++) { const a = j / 8 * 1.75, rr = (1.7 - Math.abs(i - 2.5) * .22) * k; g.cyl((.13 - j * .008) * k, rr * .27, x + (i - 2.5) * .75 * k, y + Math.sin(a + .1) * rr + .1, z + q * Math.cos(a + .1) * rr, bone, { r: [-q * (a + .1), 0, 0], top: .92, seg: 8 }); } for (let i = 0; i < 13; i++) { const X = x + (i - 6) * .37 * k; g.cyl(.15 * k, .3 * k, X, y + 1.72 * k, z, bone, { r: [0, 0, 1.57], top: .8 }); g.cone(.07 * k, .5 * k, X, y + 1.98 * k, z, bone, { r: [0, 0, .5] }); } return 1.5 * k; };
  if (zone === 0) {
    if (r < .42) return rock(1.05, 0xb08a70, 0x9a7660);
    if (r < .6) return wreck();
    if (r < .72) { g.t = 1; const h = 6 + R() * 3; g.cyl(.3, h, x, y + h / 2, z, 0x5b4a40, { top: .55, r: [.05, 0, .07], seg: 12 }); for (let i = 0; i < 3; i++) g.box(3.2 - i * .7, .14, .14, x, y + h * (.72 + i * .1), z, 0x4a3f39, { r: [0, ry, .07] }); for (const q of [-1, 1]) g.cyl(.1, .5, x + q * Math.cos(ry) * 1.4, y + h * .72 + .35, z - q * Math.sin(ry) * 1.4, 0x8d8a84, { seg: 10 }); g.sph(.13, .13, .13, x, y + h + .1, z, 0xff3a1a, { glow: 3 }); return .45; }
    if (r < .8) return ribs(1 + R() * .5);
    if (r < .88) return nest('booster', 1.1, 1.3);
    g.t = 1; for (let i = 0; i < 4; i++) { const X = x + (R() - .5) * 2.6, Z = z + (R() - .5) * 2.6, up = R() < .6; g.cyl(.45, 1.15, X, y + (up ? .55 : .42), Z, [0x8a4a22, 0x55606a, 0x6d6a4a][i % 3], { seg: 18, r: up ? [0, 0, 0] : [1.57, 0, R() * 6] }); if (up) { g.cyl(.47, .05, X, y + .4, Z, 0x3c3735, { seg: 18 }); g.cyl(.47, .05, X, y + .8, Z, 0x3c3735, { seg: 18 }); } } return 1.5;
  }
  if (zone === 1) {
    if (r < .38) { g.ico(1.2 * s, .5 * s, 1.1 * s, x, y, z, 0xcbb088, T); const n = 6 + (R() * 6 | 0); for (let i = 0; i < n; i++) { const h = (.7 + R() * R() * 3.6) * s; g.oct(.17 * s + h * .07, h, .17 * s + h * .07, x + (R() - .5) * 1.8 * s, y + h * .35, z + (R() - .5) * 1.8 * s, i % 3 ? 0x5fb6c8 : 0xa6e2ea, { r: [(R() - .5) * 1.1, ry + i, (R() - .5) * 1.1] }); } return 1.2 * s; }
    if (r < .74) return rock(1.1, 0xd8bd92, 0xc2a57a);
    if (r < .86) { const h = 3.4 + R() * 3; for (let i = 0; i < 4; i++) g.box((1.5 - i * .16) * s, h / 4 * .96, (1.35 - i * .14) * s, x + (R() - .5) * .12, y + h * (i + .5) / 4 - .2, z, 0xcdb48a, { r: [0, ry + (R() - .5) * .12, (R() - .5) * .06] }); g.ico(.8 * s, .5, .7 * s, x + 1.3 * s, y + .1, z + .4, 0xcdb48a, T); return 1.05 * s; }
    return ribs(1.2 + R() * .7);
  }
  if (zone === 2) {
    if (r < .24) return nest('acidtube', 1.1, 1.3); if (r < .38) return nest('hive', 1.3, 1.6); if (r < .5) return nest('trapper', 1, 1.2); if (r < .6) return nest('spiker', 1, 1.5); if (r < .7) return nest('barricade', .9, 2);
    if (r < .86) { g.t = 2; const h = (2.6 + R() * 3.4) * s, w = (1 + R() * .9) * s, c = R() < .5 ? 0x6a3048 : 0x4a5a3a, bx = (R() - .5) * .8, bz = (R() - .5) * .8; for (let i = 0; i < 6; i++) { const t = i / 5; g.cyl((.36 - t * .14) * s, h / 5.2, x + bx * t * t, y + h * (i + .5) / 6, z + bz * t * t, 0x8a7c6a, { top: .92, seg: 12 }); } for (let i = 0; i < 3; i++) g.sph(w * (1 - i * .24), w * (.24 + i * .1), w * (1 - i * .24), x + bx, y + h + i * .1 * w, z + bz, c); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; g.cone(.05, .5 + R() * .5, x + bx + Math.cos(a) * w * .74, y + h - .32, z + bz + Math.sin(a) * w * .74, 0x9a5ac0, { r: [3.14, 0, 0], glow: .5 }); } return .5 * s; }
    return rock(.95, 0x7d8a66, 0x5f6a4c);
  }
  if (zone === 3) {
    if (r < .36) { const n = 5 + (R() * 5 | 0); g.ico(1.3 * s, .6 * s, 1.2 * s, x, y, z, 0xd4e2ea, T); for (let i = 0; i < n; i++) { const h = (1 + R() * 3.4) * s; g.cone((.2 + h * .09) * s, h, x + (R() - .5) * 2 * s, y + h * .42, z + (R() - .5) * 2 * s, i % 2 ? 0x8fc4e4 : 0xcfe8f6, { t: 3, seg: 9, r: [(R() - .5) * .6, ry, (R() - .5) * .6] }); } return 1.2 * s; }
    if (r < .7) { const q = rock(1.1, 0x8a98a6, 0x7a8896); g.ico(1.45 * s, .5 * s, 1.25 * s, x, y + 1.2 * s, z, 0xffffff, { r: [0, ry, 0] }); return q; }
    if (r < .8) return wreck(); if (r < .88) return ribs(1.2);
    g.box(1.3, 2.5, 1, x, y + 1.15, z, 0x9fd0ea, { t: 3, r: [0, ry, .06] }); g.place('corpse2', x, y + .3, z, ry, 1, .6, -1.45); return .9;
  }
  if (r < .4) { const n = 3 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const h = (2.6 + R() * 4.6) * s; g.ico(.75 * s, h * .62, .7 * s, x + (R() - .5) * 2.4 * s, y + h * .25, z + (R() - .5) * 2.4 * s, i % 2 ? 0x4a4048 : 0x5d4a50, { r: [(R() - .5) * .35, R() * 6, (R() - .5) * .35] }); } return 1.6 * s; }
  if (r < .55) { g.sph(1.5 * s, .1, 1.35 * s, x, y + .03, z, 0xff3808, { glow: 2.2 }); for (let i = 0; i < 9; i++) { const a = i * .7; g.ico(.62, .5, .62, x + Math.cos(a) * 1.6 * s, y + .05, z + Math.sin(a) * 1.5 * s, 0x3a3034, { r: [R(), R() * 6, R()] }); } return 1.6 * s; }
  if (r < .66) return ribs(1.3 + R()); if (r < .76) return nest('spiker', 1.2, 1.7); if (r < .85) return nest('barricade', 1, 2.2);
  for (let i = 0; i < 4; i++) corpse(g, R, x + (R() - .5) * 1.7, y + i * .16, z + (R() - .5) * 1.7); return .9;
}

/* repeated sculpted scenery, one draw per model per area */
export function placeInst(list, grp) {
  const by = {}; for (const i of list) (by[i.n + (i.blood ? '*' : '')] ||= []).push(i); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const k in by) { const l = by[k], m = got(l[0].n); if (!m) continue; const im = new THREE.InstancedMesh(m.geo, m.groups.map(g => l[0].blood ? bloodyMat(g.mat, .55) : staticMat(g.mat)), l.length); l.forEach((i, n) => im.setMatrixAt(n, M.compose(new THREE.Vector3(i.x, i.y, i.z), q.setFromEuler(e.set(i.rx, i.ry, 0, 'YXZ')), new THREE.Vector3(i.s, i.s, i.s)))); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.computeBoundingSphere(); im.frustumCulled = true; grp.add(im); }
}

/* ---------- chunk streaming ---------- */
const CS = 40, SEG = 20, chunks = new Map(), overworld = new THREE.Group(); scene.add(overworld);
const _c = new THREE.Color();
function makeChunk(cx, cz) {
  const n = SEG + 1, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), wt = new Float32Array(n * n * 4), st = CS / SEG, x0 = cx * CS, z0 = cz * CS;
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) {
    const x = x0 + k * st, z = z0 + j * st, y = height(x, z), e = .7; pos.set([x, y, z], i * 3);
    let nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e); const l = Math.hypot(nx, 1.4, nz); nor.set([nx / l, 1.4 / l, nz / l], i * 3);
    const p = SURF[zoneAt(x + (hash(i, cx) - .5) * 5, z + (hash(cz, i) - .5) * 5)], m = noise(x * .08 + 40, z * .08), q = noise(x * .13 + 9, z * .13 + 70), rd = roadDist(x, z), hv = Math.hypot(x, z), rk = Math.max(clamp((4 - rd) / 1.6, 0, .9), clamp((34 - hv) / 5, 0, .75));
    for (let c = 0; c < 3; c++) col[i * 3 + c] = lerp(lerp(p[0][c], p[1][c], m), p[2][c], rk); const W = p[3]; wt[i * 4] = W[0] * (1 - rk * .5); wt[i * 4 + 1] = W[1] * (.5 + q) + rk * .75; wt[i * 4 + 2] = W[2] * (1 - rk * .6); wt[i * 4 + 3] = W[3] * (.25 + 1.6 * m * m) * (1 - rk * .7) + clamp((1 - 1.4 / l) * 3, 0, .6);
  }
  const idx = []; for (let j = 0; j < SEG; j++) for (let k = 0; k < SEG; k++) { const a = j * n + k; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('wt', new THREE.BufferAttribute(wt, 4)); g.setIndex(idx);
  const ground = new THREE.Mesh(g, groundMat); ground.receiveShadow = true;
  const geo = new Geo(), R = rng(Math.imul(cx + 500, 7919) ^ Math.imul(cz + 500, 104729)), cols = [];
  for (let i = 0; i < 36; i++) {
    const x = x0 + R() * CS, z = z0 + R() * CS; if (Math.hypot(x, z) < 42 || roadDist(x, z) < 3.6 || POIS.some(p => Math.abs(p.x - x) + Math.abs(p.z - z) < (p.type === 'vault' ? 17 : 10)) || cols.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 3)) continue;
    const r = prop(zoneAt(x, z), geo, R, x, height(x, z), z); if (r > 0) cols.push({ x, z, r });
  }
  if (R() < .42) for (let q = 0; q < 8; q++) { // a harvest site, off the road
    const x = x0 + 6 + R() * (CS - 12), z = z0 + 6 + R() * (CS - 12); if (Math.hypot(x, z) < 62 || roadDist(x, z) < 6 || POIS.some(p => Math.hypot(p.x - x, p.z - z) < 15) || cols.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 3.2)) continue; const y = height(x, z); cols.push({ x, z, r: site(geo, R, x, y, z, zoneAt(x, z)) }); break;
  }
  geo.t = 0; for (let i = 0; i < 46; i++) { const x = x0 + R() * CS, z = z0 + R() * CS; if (Math.hypot(x, z) < 34) continue; const s = .07 + R() * R() * .34, zn = zoneAt(x, z); geo.ico(s, s * .75, s, x, height(x, z) + s * .15, z, [0xa88468, 0xcdb288, 0x76805e, 0x9aa8b4, 0x54484c][zn], { r: [R() * 3, R() * 6, 0] }); }
  const grp = new THREE.Group(); grp.add(ground); placeInst(geo.inst, grp); placeFluid(geo.fluid, grp); if (geo.p.length) { const m = new THREE.Mesh(geo.settle(height).build(), propMat); m.castShadow = m.receiveShadow = true; grp.add(m); }
  overworld.add(grp); return { grp, cols, cx, cz, glows: geo.glows };
}
let streamT = 0;
export function stream(x, z, all) {
  if (S.dungeon) return; const cx = Math.floor(x / CS), cz = Math.floor(z / CS); let made = 0; const want = [];
  const R = S.fp ? 2 : 1; if (S.fp && !all && (streamT = (streamT + 1) % 5)) return; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) want.push([cx + i, cz + j]);
  want.sort((a, b) => Math.hypot((a[0] + .5) * CS - x, (a[1] + .5) * CS - z) - Math.hypot((b[0] + .5) * CS - x, (b[1] + .5) * CS - z));
  for (const [i, j] of want) { const k = i + ',' + j; if (!chunks.has(k)) { if (made && !all) break; chunks.set(k, makeChunk(i, j)); made++; } }
  for (const [k, c] of chunks) if (Math.abs(c.cx - cx) > R + 1 || Math.abs(c.cz - cz) > R + 1) { overworld.remove(c.grp); c.grp.children.forEach(m => m.isInstancedMesh ? m.dispose() : m.geometry.dispose()); chunks.delete(k); }
}

/* ---------- Haven ---------- */
const havenCols = [];
export function buildHaven() {
  const g = new Geo(), R = rng(12); g.t = 1; const col = (x, z, r) => havenCols.push({ x, z, r });
  g.cyl(6.4, .16, 0, .06, 0, 0x3d3532, { seg: 16 }); g.cyl(5.6, .2, 0, .08, 0, 0x554a44, { seg: 16 }); g.cyl(2.4, .26, 0, .1, 0, 0x8a2016, { seg: 12, glow: .3 });
  for (let i = 0; i < 40; i++) { // perimeter wall with four gates
    const a = i / 40 * TAU; if (roads.some(([, , x, z]) => Math.abs(Math.atan2(Math.sin(a - Math.atan2(z, x)), Math.cos(a - Math.atan2(z, x)))) < .16)) continue;
    const x = Math.cos(a) * 31, z = Math.sin(a) * 31, h = 2.6 + (i % 3) * .5; g.box(5, h, .7, x, h / 2, z, i % 2 ? 0x4a3d37 : 0x5b4034, { r: [0, -a + Math.PI / 2, 0] }); g.box(5.1, .3, 1, x, h, z, 0x2b2422, { r: [0, -a + Math.PI / 2, 0] }); g.cone(.2, 1.6, x, h + .7, z, 0x2b2422); if (i % 4 === 0) g.box(.5, .25, .8, x, h * .7, z, 0xff5a28, { r: [0, -a + Math.PI / 2, 0], glow: 2 });
    col(x + Math.sin(a) * 1.3, z - Math.cos(a) * 1.3, 1.3); col(x - Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, 1.3);
  }
  // crashed dropship
  g.box(5, 2.6, 13, -17, 1.6, -13, 0x6b625c, { r: [.05, .7, .12] }); g.box(3.6, 1.6, 5, -20.6, 2.6, -17, 0x4c4541, { r: [.05, .7, .12] }); g.box(11, .5, 3.4, -16, 2.4, -12, 0x7b3a26, { r: [.05, .7, -.22] }); g.cyl(1.2, 3.4, -11.500, 1.3, -11, 0x2c2826, { seg: 9, r: [1.57, 0, -.7] }); g.cyl(.95, 3.5, -11.5, 1.3, -11, 0xff6a2a, { seg: 9, r: [1.57, 0, -.7], glow: 1.4 }); g.box(1.8, .5, .3, -13.4, 2.4, -7.4, 0xffc870, { r: [0, .7, 0], glow: 1.8 });
  for (const [x, z] of [[-17, -13], [-20, -17], [-14, -9], [-12, -13], [-22, -20], [-16.500, -9]]) col(x, z, 3);
  const tent = (x, z, c, a) => { g.cone(3.6, 3.4, x, 2.7, z, c, { seg: 4, r: [0, a, 0] }); for (let i = 0; i < 4; i++) g.cyl(.12, 2, x + Math.cos(a + i * 1.57) * 2.9, 1, z + Math.sin(a + i * 1.57) * 2.9, 0x2b2422, { seg: 5 }); g.box(3, 1, 1, x, .5, z, 0x5b4a3e, { r: [0, a + .78, 0] }); col(x, z, 1.6); };
  tent(13, -9, 0x7a2018, .4); tent(15, 8, 0x47545a, .9); tent(-13, 13, 0x6d5334, .2);
  g.box(2, 1.1, 1.2, 10.4, .55, -4.6, 0x33302f, { r: [0, .5, 0] }); g.box(1.4, .3, .8, 10.4, 1.2, -4.6, 0xff7a30, { r: [0, .5, 0], glow: 1.6 }); col(10.4, -4.6, 1.1);
  for (const [x, z] of [[7.500, 7.5], [-7.5, 7.5], [7.5, -7.5], [-7.5, -7.5], [22, 3], [-4, 23], [3, -22]]) { g.cyl(.14, 4, x, 2, z, 0x2b2422, { seg: 5 }); g.oct(.3, .45, .3, x, 4.2, z, 0xffa050, { glow: 2.4 }); col(x, z, .4); }
  for (let i = 0; i < 16; i++) { const a = R() * TAU, d = 12 + R() * 14, x = Math.cos(a) * d, z = Math.sin(a) * d; if (roadDist(x, z) < 4 || havenCols.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 1.5)) continue; const s = .7 + R() * .6; g.box(s, s, s, x, s / 2, z, R() < .5 ? 0x5f4a36 : 0x44504f, { r: [0, R() * 3, 0] }); col(x, z, s * .7); }
  for (let i = 0; i < 5; i++) pike(g, R, 33.500 + (R() - .5) * 2, 0, -25 + i * 4);
  placeInst(g.inst, overworld); const m = new THREE.Mesh(g.settle(() => 0).build(), propMat); m.castShadow = m.receiveShadow = true; overworld.add(m);
}

/* ---------- interactive landmark meshes ---------- */
const cache = {};
const G = (k, f, t = 1) => cache[k] ||= (() => { const g = new Geo(); g.t = t; return f(g).build(); })();
export const POI_GEO = {
  beacon: on => G('beacon' + on, g => { g.cyl(1.7, .5, 0, .25, 0, 0x3a3331, { seg: 8 }).cyl(.5, 3.4, 0, 2, 0, 0x5b504a, { seg: 6, top: .6 }); for (let i = 0; i < 3; i++) g.box(.24, 2.8, .5, Math.cos(i * 2.09) * .9, 1.7, Math.sin(i * 2.09) * .9, 0x2b2422, { r: [0, -i * 2.09, .22] }); return g.oct(.55, .95, .55, 0, 4.6, 0, on ? 0xff5a30 : 0x40302c, { glow: on ? 2.6 : 0 }).cyl(.56, .16, 0, 2.6, 0, on ? 0xff7a40 : 0x40302c, { seg: 6, glow: on ? 2 : 0 }); }),
  vault: () => G('vault', g => { g.cyl(5, .4, 0, .2, 0, 0x2a2322, { seg: 10 }); for (const q of [-1, 1]) { g.box(1.7, 6.5, 2, q * 3, 3.2, 0, 0x3c322f, { r: [0, 0, q * -.08] }); g.cone(.7, 2.6, q * 3.1, 7.4, 0, bone, { r: [0, 0, q * -.3] }); g.box(.24, 4.4, 2.1, q * 2.2, 3, 0, 0xff2a18, { glow: 1.8 }); g.box(.8, .9, .8, q * 3, 4.6, 1.1, 0x9a6a58); g.box(.7, .5, .7, q * 3, 4, 1.1, meat); } g.box(7.4, 1.4, 2.2, 0, 6.4, 0, 0x2f2725).ico(1, 1.1, .8, 0, 6.8, 1, bone).ico(.2, .24, .2, -.36, 6.9, 1.72, 0xff2010, { glow: 3 }).ico(.2, .24, .2, .36, 6.9, 1.72, 0xff2010, { glow: 3 }); return g.box(4, 5.200, .3, 0, 2.8, -.4, 0x50040a, { glow: .9 }); }),
  chest: open => G('chest' + open, g => { g.box(1.7, .9, 1.1, 0, .45, 0, 0x54443a).box(1.8, .16, 1.2, 0, .2, 0, 0x2a2422).box(1.8, .16, 1.2, 0, .8, 0, 0x2a2422); return open ? g.box(1.7, .5, 1, 0, 1.3, -.7, 0x54443a, { r: [-1.2, 0, 0] }) : g.box(1.7, .4, 1.1, 0, 1.08, 0, 0x6d5748).box(.3, .4, .1, 0, .85, .6, 0xffc040, { glow: 2.2 }); }),
  shrine: on => G('shrine' + on, g => { g.cyl(1.300, .4, 0, .2, 0, 0x332a2a, { seg: 6 }); for (let i = 0; i < 5; i++) g.box(.2, 1.7, .2, Math.cos(i * 1.257) * .95, 1.2, Math.sin(i * 1.257) * .95, bone, { r: [Math.sin(i * 1.257) * -.4, 0, Math.cos(i * 1.257) * .4] }); return g.ico(.42, .52, .42, 0, 1.6, 0, on ? 0xd01020 : 0x3a2222, { glow: on ? 1.8 : 0 }); }, 2),
  camp: () => G('camp', g => { g.cyl(.16, 5.4, 0, 2.7, 0, 0x4a4038, { seg: 10 }).box(1.7, 2.2, .06, .9, 4, 0, 0x5a0e10, { t: 2, r: [0, .2, .05] }).cone(.2, .8, 0, 5.7, 0, 0x8a8078); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.cone(.12, 1.7, Math.cos(a) * 3.4, .7, Math.sin(a) * 3.4, bone, { t: 2, r: [Math.sin(a) * .5, 0, -Math.cos(a) * .5] }); } return g; }),
  totem: () => G('totem', g => { for (let i = 0; i < 4; i++) g.ico(1.2 - i * .22, .7, 1.2 - i * .22, 0, .5 + i * 1, 0, i % 2 ? meat : 0x8a1a20, { r: [0, i, 0], glow: .15 }); return g.oct(.5, .9, .5, 0, 4.7, 0, 0xff1830, { glow: 3 }); }, 2),
  portal: () => G('portal', g => { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.box(.5, .8, .5, Math.cos(a) * 1.6, 2 + Math.sin(a) * 1.9, 0, 0x2f2725, { r: [0, 0, a] }); } return g.cyl(1.5, .1, 0, 2, 0, 0x3060ff, { seg: 24, r: [1.57, 0, 0], glow: .55 }); }),
  turret: () => G('turret', g => { for (let i = 0; i < 3; i++) g.box(.12, 1, .12, Math.cos(i * 2.09) * .4, .45, Math.sin(i * 2.09) * .4, 0x2b2826, { r: [Math.sin(i * 2.09) * -.5, 0, Math.cos(i * 2.09) * .5] }); return g.box(.6, .5, .8, 0, 1.15, 0, 0x7d6a4a).box(.16, .16, .9, -.16, 1.2, .7, 0x2b2826).box(.16, .16, .9, .16, 1.2, .7, 0x2b2826).box(.2, .16, .1, 0, 1.45, .3, 0xffb030, { glow: 3 }); }),
  bike: () => G('bike', g => g.box(.7, .4, 2.6, 0, .75, 0, 0x5b1a14).box(.5, .3, 1, 0, 1.02, -.3, 0x231e1d).cone(.38, 1.2, 0, .8, 1.7, 0x3a3331, { seg: 5, r: [1.57, 0, 0] }).box(1.4, .1, .1, 0, 1.4, .8, 0x2b2826).cyl(.34, .3, .42, .5, -1, 0x40d0ff, { seg: 8, glow: 2 }).cyl(.34, .3, -.42, .5, -1, 0x40d0ff, { seg: 8, glow: 2 }).cyl(.34, .3, 0, .5, 1, 0x40d0ff, { seg: 8, glow: 2 }).box(.4, .2, .1, 0, .95, 1.6, 0xffe0a0, { glow: 3 })),
};

/* ---------- vaults (generated dungeons) ---------- */
const ROOF = 7.6; export const DX = 3000, CELL = 3, GN = 54;
let dGroup = null;
// flat surfaces textured by world position, with bloodstains that creep up from the floor
function archMat(name, sc, metal = 0) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex(name, true), normalMap: tex(name + '_n'), metalness: metal }); m.normalScale.set(1.2, -1.2); m.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;varying float vGlow;varying vec3 vWp;').replace('#include <uv_vertex>', `vGlow=glow;vec4 wp1=vec4(position,1.);vec3 wn1=normal;\n#ifdef USE_INSTANCING\nwp1=instanceMatrix*wp1;wn1=mat3(instanceMatrix)*wn1;\n#endif\nvWp=wp1.xyz;vec3 an=abs(wn1);vec2 wu=an.y>.6?wp1.xz:an.x>an.z?vec2(wp1.z,-wp1.y):vec2(wp1.x,-wp1.y);vMapUv=wu*${sc.toFixed(3)};vNormalMapUv=vMapUv;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${fleshNoise}\nvarying float vGlow;varying vec3 vWp;`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=1.5*(.65+.6*ns(vWp*.6));float st=smoothstep(.56,.7,ns(vWp*vec3(.8,.35,.8)+3.)*.65+ns(vWp*3.1)*.35)*smoothstep(3.2,.4,vWp.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.008,.01),st*.85);if(vGlow>0.)diffuseColor.rgb=vec3(.02);')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(max(.42,texture2D(normalMap,vNormalMapUv).b),.24,st*.85);').replace('#include <normal_fragment_maps>', 'vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;mapN.xy*=normalScale*(1.-st*.5);mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));normal=normalize(tbn*mapN);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vGlow*2.2;'); }; m.customProgramCacheKey = () => 'arch' + sc; return m; }
const ARCH = [['t_f0', .33, .3, 't_w0', .33, .45], ['t_f1', .33, 0, 't_w1', .25, 0], ['t_dirt', .3, 0, 't_rock', .3, 0], ['t_f3', .25, .1, 't_w3', .25, .3], ['t_f4', .33, .4, 't_w4', .33, .4]], archC = {};
const arch = (z, w) => archC[z + w] ||= archMat(ARCH[z][w ? 3 : 0], ARCH[z][w ? 4 : 1], ARCH[z][w ? 5 : 2]);
export function makeDungeon(zone, seed) {
  clearDungeon(); const R = rng(seed), map = new Uint8Array(GN * GN), rooms = [], at = (i, j) => i < 0 || j < 0 || i >= GN || j >= GN ? 0 : map[j * GN + i], ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const carve = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i > 1 && j > 1 && i < GN - 2 && j < GN - 2) map[j * GN + i] = 1; };
  const add = (cx, cy, w, h) => { const r = { x: cx - (w >> 1), y: cy - (h >> 1), w, h, cx, cy }; if (r.x < 2 || r.y < 2 || r.x + w > GN - 3 || r.y + h > GN - 3 || rooms.some(q => r.x < q.x + q.w + 2 && q.x < r.x + w + 2 && r.y < q.y + q.h + 2 && q.y < r.y + h + 2)) return null; carve(r.x, r.y, w, h); rooms.push(r); return r; };
  const link = (a, b) => { let x = a.cx, y = a.cy; const h = R() < .5; const goX = () => { while (x !== b.cx) { carve(x, y, 2, 2); x += Math.sign(b.cx - x); } }, goY = () => { while (y !== b.cy) { carve(x, y, 2, 2); y += Math.sign(b.cy - y); } }; h ? (goX(), goY()) : (goY(), goX()); carve(x, y, 2, 2); };
  let cur = add(ri(8, GN - 9), ri(8, GN - 9), 5, 5);
  for (let g = 0; g < 1200 && rooms.length < 9; g++) { const boss = rooms.length === 8, s = boss ? 9 : ri(4, 7), t = boss ? 9 : ri(4, 7), a = ri(0, 3), d = ri(7, 13), from = !boss && R() < .3 ? rooms[ri(0, rooms.length - 1)] : cur, n = add(from.cx + [d, -d, 0, 0][a] + ri(-3, 3), from.cy + [0, 0, d, -d][a] + ri(-3, 3), s, t); if (n) { link(from, n); cur = n; } else if (g % 60 === 59) cur = rooms[ri(0, rooms.length - 1)]; }
  const Z = ZONES[zone], grp = dGroup = new THREE.Group(), fl = [], hi = [], lo = [], cx = i => DX + i * CELL, cz = j => j * CELL;
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { if (at(i, j)) { fl.push([i, j]); continue; } let near = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near |= at(i + a, j + b); if (near) (at(i - 1, j) || at(i, j - 1) || at(i - 1, j - 1) || at(i - 2, j) || at(i, j - 2) ? lo : hi).push([i, j]); }
  const wallCol = [0xb8a69a, 0xd8c8a8, 0x8a6a70, 0xb8cad8, 0x9a7a7a][zone], trim = [0x6e5a50, 0x9a8768, 0x5a3a44, 0x7a8c9a, 0x5a3a3c][zone], floorCol = [0xc8bcb2, 0xcdbf9f, 0x8f8078, 0xc6d8e6, 0xa88a88][zone], acc = Z.rim, inst = (geo, m, list, y) => { const im = new THREE.InstancedMesh(geo, m, Math.max(1, list.length)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(); im.count = list.length; list.forEach(([i, j], k) => { q.setFromAxisAngle(up, Math.floor(hash(i, j) * 4) * Math.PI / 2); im.setMatrixAt(k, M.compose(new THREE.Vector3(cx(i), y, cz(j)), q, new THREE.Vector3(1, 1, 1))); im.setColorAt(k, c.setScalar(.72 + hash(i * 3, j) * .5)); }); im.receiveShadow = true; im.frustumCulled = false; grp.add(im); return im; };
  const F = new Geo().box(CELL, .4, CELL, 0, -.2, 0, floorCol).build(), wallM = arch(zone, 1), floorM = arch(zone, 0);
  const W = (h, d) => { const g = new Geo(); g.box(CELL, h, CELL, 0, h / 2, 0, wallCol).box(CELL + .22, .34, CELL + .22, 0, h - .1, 0, trim).box(CELL + .16, .4, CELL + .16, 0, .2, 0, trim); if (d) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a), P = (r, t) => [c * r - s * t, s * r + c * t], [x1, z1] = P(1.5, 1.25), [x2, z2] = P(1.5, -1.25); g.box(.34, h, .4, x1, h / 2, z1, trim, { r: [0, -a, 0] }).box(.34, h, .4, x2, h / 2, z2, trim, { r: [0, -a, 0] }); const [x3, z3] = P(1.62, .5), [x4, z4] = P(1.62, .72); g.cyl(.09, h, x3, h / 2, z3, trim).cyl(.06, h, x4, h / 2, z4, trim); if (k === 0) { const [x5, z5] = P(1.56, -.35); g.box(.12, .22, 1, x5, 2.6, z5, trim, { r: [0, -a, 0] }).box(.05, .1, .8, x5 + c * .07, 2.6, z5, acc, { r: [0, -a, 0], glow: 3 }); } } return g.build(); };
  inst(F, floorM, fl, 0); const hw = inst(W(4.4, 1), wallM, hi, 0); hw.castShadow = true; const lw = inst(W(.7, 0), wallM, lo, 0), tall = inst(W(ROOF, 1), wallM, hi.concat(lo), 0), roof = inst(new Geo().box(CELL, .4, CELL, 0, 0, 0, trim).box(CELL, .5, .4, 0, -.35, 0, trim).build(), floorM, fl, ROOF + .1); const swap = S.swapView = () => { hw.visible = lw.visible = !S.fp; tall.visible = roof.visible = S.fp; }; swap();
  const deco = new Geo(); deco.t = 1; const last = rooms[rooms.length - 1];
  rooms.forEach((r, k) => { for (let n = 0; n < (r.w * r.h) / 7; n++) { const x = cx(r.x) + R() * (r.w - 1) * CELL, z = cz(r.y) + R() * (r.h - 1) * CELL; corpse(deco, R, x, 0, z, .9 + R() * .3); decal(x, z, 2 + R() * 3, 0x5a0206, 0, .85); if (R() < .3) for (let q = 0; q < 6; q++) deco.cyl(.035, .4, x + R() * 1.6 - .8, .05, z + R() * 1.6 - .8, bone, { t: 2, r: [1.57, 0, R() * 6] }); }
    for (const [a, b] of [[r.x, r.y], [r.x + r.w - 1, r.y], [r.x, r.y + r.h - 1]]) { const x = cx(a) - (a === r.x ? .9 : -.9), z = cz(b) - (b === r.y ? .9 : -.9); deco.cyl(.36, .8, x, .4, z, 0x2a2322, { seg: 6, top: 1.3 }); deco.cone(.3, .9, x, 1.1, z, acc, { glow: 2.2 }); }
    if (k && k % 2 === 0 && r !== last) { const x = cx(r.cx), z = cz(r.y) + .2; for (let q = -1; q <= 1; q++) { deco.cyl(.03, 4.6, x + q * 1.6, 5.2, z, 0x4a4543, { seg: 6 }); deco.place('corpse2', x + q * 1.6, 1.4, z, R() * 6, .95, .8, 1.5); decal(x + q * 1.6, z + .5, 2.6, 0x5a0206); } } });
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; deco.cone(.4, 3 + (i % 3), cx(last.cx) + Math.cos(a) * 12, 1.4, cz(last.cy) + Math.sin(a) * 12, bone, { t: 2, r: [Math.sin(a) * .3, 0, -Math.cos(a) * .3] }); }
  decal(cx(last.cx), cz(last.cy), 11, 0x5a0206); decal(cx(last.cx) + 3, cz(last.cy) - 2, 8, 0x6a0206);
  // the laboratory: shelves and tanks against solid walls, an operating slab in every other room
  const dcols = [], spots = r => { const o = []; for (let i = r.x + 1; i < r.x + r.w - 1; i++) { if (!at(i - 1, r.y - 1) && !at(i, r.y - 1) && !at(i + 1, r.y - 1)) o.push([cx(i), cz(r.y), 0]); const j = r.y + r.h - 1; if (!at(i - 1, j + 1) && !at(i, j + 1) && !at(i + 1, j + 1)) o.push([cx(i), cz(j), Math.PI]); } for (let j = r.y + 1; j < r.y + r.h - 1; j++) { if (!at(r.x - 1, j - 1) && !at(r.x - 1, j) && !at(r.x - 1, j + 1)) o.push([cx(r.x), cz(j), Math.PI / 2]); const i = r.x + r.w - 1; if (!at(i + 1, j - 1) && !at(i + 1, j) && !at(i + 1, j + 1)) o.push([cx(i), cz(j), -Math.PI / 2]); } for (let i = o.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); [o[i], o[k]] = [o[k], o[i]]; } return o; };
  rooms.forEach((r, k) => {
    const used = [], want = r === last ? 7 : k ? 3 + (r.w * r.h > 30 ? 2 : 0) : 1;
    for (const [x, z, ry] of spots(r)) { if (used.length >= want) break; if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < 3.4)) continue; used.push([x, z]); const s = Math.sin(ry), c = Math.cos(ry), t = r === last || R() < .5; if (t) { dcols.push({ x: x - s * .35, z: z - c * .35, r: tank(deco, R, x - s * .35, 0, z - c * .35, zone, ry, 1) - .05 }); } else { shelf(deco, R, x - s * 1.02, 0, z - c * 1.02, ry, zone); for (const q of [-1, 0, 1]) dcols.push({ x: x - s * 1.1 + c * q, z: z - c * 1.1 - s * q, r: .55 }); } }
    if (k && r !== last && k % 2) { const x = cx(r.x) + (r.w - 1) * CELL / 2, z = cz(r.y) + (r.h - 1) * CELL / 2, ry = R() * TAU; slab(deco, R, x, 0, z, ry); for (const q of [-.8, .8]) dcols.push({ x: x + Math.cos(ry) * q, z: z - Math.sin(ry) * q, r: .75 }); decal(x, z, 5, 0x5a0206); }
  });
  const nests = [['booster'], ['trapper'], ['hive', 'acidtube', 'trapper', 'spiker'], ['spiker'], ['barricade', 'spiker']][zone]; rooms.forEach((r, k) => { if (k) for (let n = 0; n < (zone === 2 ? 3 : 1); n++) if (R() < .7) deco.place(nests[Math.floor(R() * nests.length)], cx(r.x) + (R() < .5 ? .2 : (r.w - 1) * CELL - .2), 0, cz(r.y) + R() * (r.h - 1) * CELL, R() * 6, .8, 0); });
  placeInst(deco.inst, grp); placeFluid(deco.fluid, grp); const dm = new THREE.Mesh(deco.settle(() => 0, .7).build(), propMat); dm.castShadow = dm.receiveShadow = true; grp.add(dm); scene.add(grp); overworld.visible = false;
  return { zone, map, rooms: rooms.map(r => ({ ...r, x0: cx(r.x), z0: cz(r.y), wx: cx(r.cx), wz: cz(r.cy), W: (r.w - 1) * CELL, H: (r.h - 1) * CELL })), last: rooms.length - 1, cells: fl, cols: dcols, glows: deco.glows };
}
export function clearDungeon() { S.swapView = null; if (dGroup) { scene.remove(dGroup); dGroup.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry?.attributes.glow) o.geometry.dispose(); }); dGroup = null; } overworld.visible = true; }
const solid = (x, z) => { const i = Math.round((x - DX) / CELL), j = Math.round(z / CELL); return i < 0 || j < 0 || i >= GN || j >= GN || !S.dungeon.map[j * GN + i]; };
export const blocked = (x, z) => S.dungeon ? solid(x, z) : false;
export const fits = (x, z, q = .46) => !S.dungeon || !solid(x - q, z - q) && !solid(x + q, z - q) && !solid(x - q, z + q) && !solid(x + q, z + q); // room for the player to stand
export function sight(ax, az, bx, bz) { if (!S.dungeon) return true; const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2); for (let i = 1; i < n; i++) if (solid(lerp(ax, bx, i / n), lerp(az, bz, i / n))) return false; return true; }
export function move(o, dx, dz, r = o.r || .5) {
  if (S.dungeon) { const q = r * .85, ok = (x, z) => !solid(x - q, z - q) && !solid(x + q, z - q) && !solid(x - q, z + q) && !solid(x + q, z + q); if (ok(o.x + dx, o.z)) o.x += dx; if (ok(o.x, o.z + dz)) o.z += dz; for (const c of S.dungeon.cols) { const X = o.x - c.x, Z = o.z - c.z, d = Math.hypot(X, Z), m = c.r + Math.min(r, .6); if (d < m && d > .001) { const nx = c.x + X / d * m, nz = c.z + Z / d * m; if (ok(nx, o.z)) o.x = nx; if (ok(o.x, nz)) o.z = nz; } } return; }
  o.x += dx; o.z += dz; const cx = Math.floor(o.x / CS), cz = Math.floor(o.z / CS);
  const push = c => { const X = o.x - c.x, Z = o.z - c.z, d = Math.hypot(X, Z), m = c.r + r; if (d < m) { if (d < .001) { o.x += m; return; } o.x = c.x + X / d * m; o.z = c.z + Z / d * m; } };
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) chunks.get((cx + i) + ',' + (cz + j))?.cols.forEach(push);
  if (Math.hypot(o.x, o.z) < 50) havenCols.forEach(push);
  const d = Math.hypot(o.x, o.z); if (d > WORLD_R) { o.x *= WORLD_R / d; o.z *= WORLD_R / d; }
}

/* ---------- atmosphere ---------- */
const tgt = { fog: new THREE.Color(), sun: new THREE.Color(), hemi: new THREE.Color(), rim: new THREE.Color(), w: new THREE.Color(), t: new THREE.Color() };
export function atmosphere(dt, zone, inside, snap) {
  const Z = ZONES[zone], k = snap ? 1 : 1 - Math.exp(-dt * 1.4); tgt.fog.set(Z.fog); tgt.sun.set(Z.sun); tgt.hemi.set(Z.hemi); tgt.rim.set(Z.rim); if (inside) tgt.fog.multiplyScalar(.3);
  scene.fog.color.lerp(tgt.fog, k); scene.background.copy(scene.fog.color); sun.color.lerp(tgt.sun, k); hemi.color.lerp(tgt.hemi, k); hemi.groundColor.set(0x3a2424); back.color.lerp(tgt.rim, k);
  sun.intensity = lerp(sun.intensity, inside ? .5 : Z.sunI * (S.fp ? .5 : 1), k); hemi.intensity = lerp(hemi.intensity, inside ? (S.fp ? .2 : .1) : S.fp ? .6 : .22, k); back.intensity = lerp(back.intensity, inside ? .5 : .55, k); lamp.intensity = lerp(lamp.intensity, inside ? 90 : 5, k);
  setEnv(zone + (inside ? 'i' : ''), Z.sky, Z.sun, Z.gnd, inside ? .3 : 1); scene.environmentIntensity = lerp(scene.environmentIntensity, inside ? (S.fp ? .85 : 1.25) : Z.env * (S.fp ? .72 : 1.15), k); wetness.value = lerp(wetness.value, Z.wet, k); grade.tint.value.lerp(tgt.t.set(Z.grade), k); grade.exp.value = lerp(grade.exp.value, (inside ? 1.15 : Z.exp) * (S.fp ? 1.22 : 1), k);
  sky.wx = inside ? .3 : Z.wx; sky.wy = inside ? .3 : Z.wy; sky.color.lerp(tgt.w.set(Z.wcol), k); sky.size = (zone === 3 && !inside ? .1 : .055) * (S.fp ? .6 : 1); fpAtmosphere(dt, zone, inside, snap);
}
const chunkGlows = () => { const o = []; for (const c of chunks.values()) o.push(...c.glows); return o; }; let cg = [], cgN = -1;
export const dreadEnv = { glows: () => S.dungeon ? S.dungeon.glows : (chunks.size !== cgN || Math.random() < .1 ? (cgN = chunks.size, cg = chunkGlows()) : cg), free: (x, z) => S.dungeon ? fits(x, z, .7) : Math.hypot(x, z) > 45, sight, height };
export function newZone(z) { setDrone(ZONES[z].root); }

/* ---------- world map image ---------- */
export function worldMap(size = 300) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size), cc = ZONES.map(z => new THREE.Color(z.map).convertLinearToSRGB());
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const x = (i / size * 2 - 1) * WORLD_R * 1.04, z = (j / size * 2 - 1) * WORLD_R * 1.04, r = Math.hypot(x, z), k = (j * size + i) * 4; if (r > WORLD_R - noise(x * .05, z * .05) * 14) continue; const p = cc[zoneAt(x, z)], h = .62 + noise(x * .035, z * .035) * .5 + (noise(x * .2, z * .2) - .5) * .24, rd = roadDist(x, z) < 4.5 ? 1.5 : 1; im.data[k] = p.r * 255 * h * rd; im.data[k + 1] = p.g * 255 * h * rd; im.data[k + 2] = p.b * 255 * h * rd; im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0); return c;
}
export { irnd, rnd };
