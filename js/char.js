// Asset loading, physically based materials, and skinned characters that can lose any body region.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';

const BASE = new URL('../m/', import.meta.url).href, texC = {}, modC = {};
export const load = { done: 0, total: 0, cb() { } };
const track = p => { load.total++; return p.finally(() => { load.done++; load.cb(); }); };
export function tex(name, srgb, repeat = true) {
  if (texC[name]) return texC[name]; const t = texC[name] = new THREE.Texture(); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  track(new Promise(r => { const i = new Image(); i.onload = () => { t.image = i; t.needsUpdate = true; r(); }; i.onerror = () => { t.image = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }); t.needsUpdate = true; r(); }; i.src = BASE + name + '.jpg'; })); return t;
}
const GLOW = new Set(['dretch', 'mantis', 'level2_body', 'level3', 'level4h', 'overmind', 'hive', 'acid_tube', 'spiker', 'trapper', 'booster', 'bbody', 'helmet']);

/* ---------- materials ---------- */
export const fleshNoise = `float hs(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
function patchChar(sh) {
  const u = this.userData.u; for (const k in u) sh.uniforms[k] = u[k]; const R = this.defines?.REGIONS !== undefined;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;${R ? 'attribute float rg;uniform float uHide;varying float vHid;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvP=position;${R ? 'vHid=mod(floor(uHide/exp2(rg)),2.);' : ''}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${fleshNoise}\nvarying vec3 vP;uniform float uBlood;uniform vec3 uGore,uFlash,uTint,uRim;${R ? 'varying float vHid;' : ''}`)
    .replace('#include <map_fragment>', `${R ? 'if(vHid>.001)discard;' : ''}
      #include <map_fragment>
      diffuseColor.rgb*=uTint*1.95; float bn=ns(vP*7.)*.55+ns(vP*19.)*.3+ns(vP*47.)*.15; float bl=smoothstep(1.-uBlood*1.02,1.09-uBlood,bn+.12)*step(.01,uBlood);
      diffuseColor.rgb=mix(diffuseColor.rgb,uGore*(.55+.6*bn),bl*.94);
      bool inner=!gl_FrontFacing; if(inner){float m=ns(vP*26.);diffuseColor.rgb=mix(uGore*1.1,vec3(.26,.045,.035),smoothstep(.5,.85,m));bl=1.;}`)
    .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness;
      #ifdef USE_NORMALMAP
      roughnessFactor*=texture2D(normalMap,vNormalMapUv).b;
      #endif
      roughnessFactor=mix(roughnessFactor,.16+.2*bn,bl*.9);`)
    .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
      vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;mapN.xy*=normalScale*(1.-bl*.45);mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));normal=normalize(tbn*mapN);
      #endif`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if(inner)totalEmissiveRadiance=vec3(0.);totalEmissiveRadiance*=1.-bl*.7;totalEmissiveRadiance+=uFlash+uRim*.28*pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);`);
}
export function charMat(name, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex(name, true), normalMap: tex(name + '_n', false), roughness: 1, metalness: /bsuit|armor|helmet|rifle/.test(name) ? .35 : 0, side: THREE.DoubleSide, shadowSide: THREE.FrontSide });
  m.normalScale.set(1.15, -1.15); m.envMapIntensity = 2.3; if (GLOW.has(name)) { m.emissiveMap = tex(name + '_e', true); m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 2.2; }
  if (o.regions) m.defines = { ...m.defines, REGIONS: 1 }; m.userData = { u: o.u || uniforms() }; m.onBeforeCompile = patchChar; m.customProgramCacheKey = () => 'char' + (o.regions ? 1 : 0); return m;
}
export const uniforms = () => ({ uBlood: { value: 0 }, uHide: { value: 0 }, uGore: { value: new THREE.Color(0x4a0305) }, uFlash: { value: new THREE.Color(0) }, uTint: { value: new THREE.Color(1, 1, 1) }, uRim: { value: new THREE.Color(0) } });

/* ---------- binary models ---------- */
let packP; const pack = () => packP ||= Promise.all(['models-a', 'models-b'].map(n => fetch(BASE + n + '.json').then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); }))).then(l => l.flat());
export function model(name) { return modC[name] ||= track(pack().then(l => parse(name, Uint8Array.from(atob(l.find(e => e.n === name).b), c => c.charCodeAt(0)).buffer))).then(m => modC[name].m = m); }
export const got = name => modC[name]?.m;
function parse(name, b) {
  const hl = new Uint32Array(b, 4, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, hl))), o = 8 + hl, A = (T, k) => h[k] && new T(b, o + h[k][0], h[k][1]); const M = { name, h, groups: h.groups, height: h.h };
  const g = M.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.pos = A(Float32Array, 'pos'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(M.nor = A(Int8Array, 'nor'), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(M.uv = A(Float32Array, 'uv'), 2)); g.setIndex(new THREE.BufferAttribute(M.idx = A(Uint16Array, 'idx'), 1));
  h.groups.forEach((q, i) => g.addGroup(q.start, q.count, i)); g.computeBoundingSphere(); if (!h.ji) return M;
  M.ji = A(Uint8Array, 'ji'); M.jw = A(Uint8Array, 'jw'); M.rg = A(Uint8Array, 'rg'); g.setAttribute('skinIndex', new THREE.BufferAttribute(M.ji, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(M.jw, 4, true)); g.setAttribute('rg', new THREE.BufferAttribute(new Float32Array(M.rg), 1));
  const J = M.J = h.joints.length; M.par = h.par; M.names = h.joints; M.bt = A(Float32Array, 'bt'); M.bq = A(Float32Array, 'bq'); M.inv = new Float32Array(J * 16); const W = new Float32Array(J * 16), t = new THREE.Matrix4(); fk(M, M.bt, M.bq, W); for (let i = 0; i < J; i++) t.fromArray(W, i * 16).invert().toArray(M.inv, i * 16);
  M.an = {}; for (const k in h.an) { const q = A(Int16Array, 'q_' + k), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] / 32767; M.an[k] = { n: h.an[k].f, d: Math.max(.05, h.an[k].d), t: A(Float32Array, 't_' + k), q: f }; }
  M.regs = [...new Set(M.rg)].sort((a, b) => a - b); const c = M.cen = {}; for (const r of M.regs) c[r] = [0, 0, 0, 0]; for (let i = 0; i < M.rg.length; i++) { const e = c[M.rg[i]]; e[0] += M.pos[i * 3]; e[1] += M.pos[i * 3 + 1]; e[2] += M.pos[i * 3 + 2]; e[3]++; } for (const r of M.regs) for (let k = 0; k < 3; k++) c[r][k] /= c[r][3]; return M;
}
// forward kinematics: local pose arrays → model-space matrices, with optional model-space twists per joint
const _q = new THREE.Quaternion(), _a = new THREE.Vector3();
export function fk(M, T, Q, W, ov) {
  for (let i = 0; i < M.J; i++) {
    let x = Q[i * 4], y = Q[i * 4 + 1], z = Q[i * 4 + 2], w = Q[i * 4 + 3]; const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1); x *= l; y *= l; z *= l; w *= l;
    const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y + z * w), c = 2 * (x * z - y * w), d = 2 * (x * y - z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z + x * w), g = 2 * (x * z + y * w), h = 2 * (y * z - x * w), k = 1 - 2 * (x * x + y * y), tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2], o = i * 16, p = M.par[i];
    if (p < 0) { W[o] = a; W[o + 1] = b; W[o + 2] = c; W[o + 4] = d; W[o + 5] = e; W[o + 6] = f; W[o + 8] = g; W[o + 9] = h; W[o + 10] = k; W[o + 12] = tx; W[o + 13] = ty; W[o + 14] = tz; }
    else { const q = p * 16; for (let r = 0; r < 3; r++) { const m0 = W[q + r], m1 = W[q + 4 + r], m2 = W[q + 8 + r]; W[o + r] = m0 * a + m1 * b + m2 * c; W[o + 4 + r] = m0 * d + m1 * e + m2 * f; W[o + 8 + r] = m0 * g + m1 * h + m2 * k; W[o + 12 + r] = m0 * tx + m1 * ty + m2 * tz + W[q + 12 + r]; } }
    W[o + 15] = 1; const v = ov && ov[i]; if (v) { _q.setFromAxisAngle(_a.set(v[0], v[1], v[2]), v[3]); for (const s of [0, 4, 8]) { _a.set(W[o + s], W[o + s + 1], W[o + s + 2]).applyQuaternion(_q); W[o + s] = _a.x; W[o + s + 1] = _a.y; W[o + s + 2] = _a.z; } }
  }
}
export const matFor = {}; // shared static materials
export const staticMat = n => matFor[n] ||= charMat(n);
export function staticMesh(name, blood = 0) { const M = got(name), m = new THREE.Mesh(M.geo, M.groups.map(g => blood ? bloodyMat(g.mat, blood) : staticMat(g.mat))); m.castShadow = m.receiveShadow = true; return m; }
export const bloodyMat = (n, b, tint) => { const k = n + '~' + b + (tint || ''); if (!matFor[k]) { const u = uniforms(); u.uBlood.value = b; if (tint) u.uTint.value.set(tint); matFor[k] = charMat(n, { u }); } return matFor[k]; };

/* ---------- skinned instance ---------- */
export class Skin {
  constructor(name) {
    const M = this.M = got(name); this.u = uniforms(); this.mats = M.groups.map(g => charMat(g.mat, { regions: 1, u: this.u })); const J = M.J; this.T = new Float32Array(M.bt); this.Q = new Float32Array(M.bq); this.W = new Float32Array(J * 16); this.ov = new Array(J).fill(null);
    const mesh = this.mesh = new THREE.SkinnedMesh(M.geo, this.mats); mesh.bindMode = 'detached'; const sk = new THREE.Skeleton(Array.from({ length: J }, () => new THREE.Bone())); sk.update = () => { }; mesh.bind(sk, new THREE.Matrix4()); this.sk = sk; if (sk.boneTexture === null) sk.computeBoneTexture(); mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, M.height * .5, 0), M.height * 2.2); mesh.castShadow = mesh.receiveShadow = true;
    this.cl = null; this.t = 0;
  }
  // sample a clip into the working pose, easing from whatever pose came before
  play(name, time, k, loop = true, add) {
    const M = this.M, c = M.an[name]; if (!c) return; let f = loop ? ((time / c.d) % 1 + 1) % 1 * (c.n) : Math.min(Math.max(time, 0) / c.d, 1) * (c.n - 1); const i0 = Math.floor(f) % c.n, i1 = loop ? (i0 + 1) % c.n : Math.min(i0 + 1, c.n - 1), a = f - Math.floor(f), T = this.T, Q = this.Q, J = M.J, a0 = i0 * J, a1 = i1 * J;
    for (let j = 0; j < J; j++) { const m = add && add(j); if (add && !m) continue; const kk = add ? k * m : k; for (let r = 0; r < 3; r++) { const v = c.t[(a0 + j) * 3 + r] * (1 - a) + c.t[(a1 + j) * 3 + r] * a, q = j * 3 + r; T[q] += (v - T[q]) * kk; } let dot = 0; const o = j * 4; const v = [0, 0, 0, 0]; for (let r = 0; r < 4; r++) { v[r] = c.q[(a0 + j) * 4 + r] * (1 - a) + c.q[(a1 + j) * 4 + r] * a; dot += v[r] * Q[o + r]; } const s = dot < 0 ? -1 : 1; let l = 0; for (let r = 0; r < 4; r++) { Q[o + r] += (v[r] * s - Q[o + r]) * kk; l += Q[o + r] ** 2; } l = 1 / Math.sqrt(l); for (let r = 0; r < 4; r++) Q[o + r] *= l; }
  }
  finish() { const M = this.M, B = this.sk.boneMatrices, W = this.W, I = M.inv; fk(M, this.T, this.Q, W, this.ov); for (let i = 0; i < M.J * 16; i += 16) for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) B[i + c * 4 + r] = W[i + r] * I[i + c * 4] + W[i + 4 + r] * I[i + c * 4 + 1] + W[i + 8 + r] * I[i + c * 4 + 2] + W[i + 12 + r] * I[i + c * 4 + 3]; this.sk.boneTexture.needsUpdate = true; }
  joint(re) { this.jc ||= {}; return this.jc[re] ??= this.M.names.findIndex(n => new RegExp(re).test(n)); }
  // freeze one region in its current pose as loose geometry, centred on itself
  bake(region) {
    const M = this.M, B = this.sk.boneMatrices, map = new Map(), P = [], N = [], U = [], idx = [], groups = []; let cx = 0, cy = 0, cz = 0;
    const vert = v => { let k = map.get(v); if (k !== undefined) return k; let x = 0, y = 0, z = 0, a = 0, b = 0, c = 0; const px = M.pos[v * 3], py = M.pos[v * 3 + 1], pz = M.pos[v * 3 + 2], nx = M.nor[v * 4], ny = M.nor[v * 4 + 1], nz = M.nor[v * 4 + 2]; for (let q = 0; q < 4; q++) { const w = M.jw[v * 4 + q] / 255; if (!w) continue; const o = M.ji[v * 4 + q] * 16; x += w * (B[o] * px + B[o + 4] * py + B[o + 8] * pz + B[o + 12]); y += w * (B[o + 1] * px + B[o + 5] * py + B[o + 9] * pz + B[o + 13]); z += w * (B[o + 2] * px + B[o + 6] * py + B[o + 10] * pz + B[o + 14]); a += w * (B[o] * nx + B[o + 4] * ny + B[o + 8] * nz); b += w * (B[o + 1] * nx + B[o + 5] * ny + B[o + 9] * nz); c += w * (B[o + 2] * nx + B[o + 6] * ny + B[o + 10] * nz); } k = map.size; map.set(v, k); P.push(x, y, z); N.push(a / 127, b / 127, c / 127); U.push(M.uv[v * 2], M.uv[v * 2 + 1]); cx += x; cy += y; cz += z; return k; };
    M.groups.forEach((g, gi) => { const s = idx.length; for (let i = g.start; i < g.start + g.count; i += 3) { const a = M.idx[i], b = M.idx[i + 1], c = M.idx[i + 2]; if (region === 0 ? M.rg[a] === 0 && M.rg[b] === 0 && M.rg[c] === 0 : M.rg[a] === region || M.rg[b] === region || M.rg[c] === region) idx.push(vert(a), vert(b), vert(c)); } if (idx.length > s) groups.push([s, idx.length - s, g.mat]); });
    const n = map.size || 1; cx /= n; cy /= n; cz /= n; for (let i = 0; i < P.length; i += 3) { P[i] -= cx; P[i + 1] -= cy; P[i + 2] -= cz; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(idx); groups.forEach((q, i) => g.addGroup(q[0], q[1], i)); g.computeBoundingSphere(); return { geo: g, mats: groups.map(q => q[2]), c: [cx, cy, cz] };
  }
}
