// Maps game characters onto the sculpted models: animation choice, weapons, tints, and dismemberment.
import { THREE, scene, Geo, propMat, clamp, TAU } from './engine.js';
import { Skin, got, staticMesh, bloodyMat } from './char.js';

const SIX = ['torso', 'head', 'leg0', 'leg1', 'leg2', 'leg3', 'leg4', 'leg5'], STD = ['torso', 'head', 'armL', 'armR', 'legL', 'legR', 'legL2', 'legR2', 'legL3', 'legR3'], TENT = ['torso', 'head', 'tent0', 'tent1', 'tent2', 'tent3', 'tent4', 'tent5', 'tent6', 'tent7'];
const GREEN = 0x5a6a08;
export const KIND = {
  vanguard: { m: 'bsuit', hold: 'saw', blade: 1, run: 3.3, walk: 1.7 }, gunner: { m: 'human', hold: 'rifle', gun: 1, run: 3.6, walk: 1.7 }, psion: { m: 'human', orb: 1, tint: 0xa98cff, run: 3.6, walk: 1.7 }, npc: { m: 'human', run: 3.4, walk: 1.7 },
  husk: { m: 'flayed', zombie: 1, blood: .42, tint: 0xd8b8a8, run: 3.2, walk: 1.5 }, gunhusk: { m: 'human', hold: 'rifle', gun: 1, blood: .3, tint: 0x9a8078, run: 3.4, walk: 1.6 }, scrapjaw: { m: 'dretch', run: 1.5, walk: .9 }, spitter: { m: 'granger', gore: GREEN, run: 1.6, walk: 1.2 }, brute: { m: 'tyrant', run: 4, walk: 2.4 }, stalker: { m: 'marauder', run: 3, walk: 1.8 }, ripper: { m: 'mantis', run: 3, walk: 1.7 },
  colossus0: { m: 'bsuit', hold: 'saw', blade: 1, tint: 0xc88a5a, blood: .3, run: 3.3, walk: 1.7 }, widow: { m: 'mantis', tint: 0x9ad8e8, run: 3, walk: 1.7, rim: 0x2080a0 }, maw: { m: 'overmind', gore: GREEN, run: 1, walk: 1 }, colossus3: { m: 'dragoon', tint: 0xb8dcff, rim: 0x3070b0, run: 4, walk: 2.4 }, sovereign: { m: 'tyrant', tint: 0xff4a3a, rim: 0xa01008, run: 4, walk: 2.4 },
};
let bladeG; const bladeGeo = () => bladeG ||= (() => { const g = new Geo(); g.t = 1; const st = 0x8a8683, dk = 0x3a3636; g.cyl(.045, .62, 0, 0, -.12, dk, { r: [1.57, 0, 0] }).box(.5, .1, .14, 0, 0, .22, 0x5a4a40).box(.07, .26, 1.55, 0, 0, 1.02, st).box(.1, .1, 1.3, 0, .1, .95, dk); g.cone(.15, .5, 0, 0, 2.03, st, { seg: 4, r: [1.57, 0, 0] }); for (let i = 0; i < 9; i++) g.box(.05, .13, .1, 0, -.15, .42 + i * .15, st, { r: [.5, 0, 0] }); g.box(.035, .05, 1.5, 0, -.115, 1.04, 0xff3a14, { glow: 6 }).box(.11, .05, .4, 0, .02, .5, 0xff5a24, { glow: 4 }); return g.build(); })();
const orbG = new THREE.IcosahedronGeometry(.13, 2), orbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.4, 9) });
const ARMS = /shoulder|arm|hand|finger|thumb|palm|tag_weapon/, pool = {}, _v = new THREE.Vector3(), _d = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

export class Rig {
  static get(kind, tint, rim, scale = 1) { const r = pool[kind]?.pop() || new Rig(kind); r.reset(kind, tint, rim, scale); scene.add(r.root); return r; }
  constructor(kind) {
    const K = this.K = KIND[kind]; this.key = kind; const s = this.skin = new Skin(K.m), M = s.M; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.body.add(s.mesh); this.names = K.m === 'dretch' ? SIX : K.m === 'overmind' ? TENT : STD; this.spec = { h: M.height * 1.2, tent: K.m === 'overmind', quad: !['human', 'bsuit', 'flayed'].includes(K.m) }; this.hum = !this.spec.quad && !this.spec.tent;
    const self = this; this.m = {}; for (const r of M.regs) { const n = this.names[r], c = M.cen[r]; this.m[n] = { r, position: new THREE.Vector3(c[0] * .75, c[1], c[2] * .75), get visible() { return !(self.mask >> r & 1); }, set visible(v) { self.mask = v ? self.mask & ~(1 << r) : self.mask | 1 << r; s.u.uHide.value = self.mask; } }; } this.mask = 0;
    if (K.gun) { this.gun = staticMesh('rifle'); this.gun.matrixAutoUpdate = false; this.body.add(this.gun); } if (K.blade) { this.blade = new THREE.Mesh(bladeGeo(), propMat); this.blade.castShadow = true; this.body.add(this.blade); } if (K.orb) { this.orb = new THREE.Mesh(orbG, orbM); this.body.add(this.orb); }
    if (this.hum) { this.arm = M.names.map(n => ARMS.test(n) ? 1 : 0); this.js = { spine: s.joint('^spine$'), ribs: s.joint('^ribs$'), neck: s.joint('^neck$'), ar: s.joint('^upper_arm.R'), al: s.joint('^upper_arm.L'), fr: s.joint('^forearm.R'), fl: s.joint('^forearm.L'), hr: s.joint('tag_weapon') >= 0 ? s.joint('tag_weapon') : s.joint('^hand.R'), tl: s.joint('^thigh.L'), tr: s.joint('^thigh.R'), sl: s.joint('^shin.L'), sr: s.joint('^shin.R') }; }
  }
  reset(kind, tint, rim, scale) { const K = this.K, u = this.skin.u; this.ph = Math.random(); this.t = Math.random() * 9; this.atk = this.rec = this.fl = 0; this.scale = scale *= 1.2; this.mask = 0; u.uHide.value = 0; this.root.visible = true; this.root.scale.setScalar(scale); this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0); u.uRim.value.set(K.rim || rim || 0); if (!K.rim && !rim) u.uRim.value.set(0); u.uTint.value.set(K.tint || 0xffffff); if (tint) u.uTint.value.lerp(_c.set(tint).multiplyScalar(2.2), .45); u.uGore.value.set(K.gore || 0x4a0305); this.base = K.blood || 0; this.blood(0); u.uFlash.value.setScalar(0); this.skin.ov.fill(null); this.skin.play('idle', this.t, 1); this.first = 1; }
  release() { scene.remove(this.root); (pool[this.key] ||= []).push(this); }
  blood(v) { this.skin.u.uBlood.value = clamp(this.base + v, 0, .92); }
  parts() { return Object.keys(this.m).filter(n => this.m[n].visible); }
  // tear a region off: returns loose geometry with matching bloodied materials and its place in the world
  take(n) { const e = this.m[n]; if (!e?.visible) return null; const b = this.skin.bake(e.r); e.visible = false; if (!b.geo.index.count) return null; this.root.updateMatrixWorld(true); const t = this.skin.u.uTint.value.getHex(); return { geo: b.geo, mats: b.mats.map(m => bloodyMat(m, this.K.gore ? .35 : .5, t === 0xffffff ? 0 : t)), mat4: new THREE.Matrix4().multiplyMatrices(this.body.matrixWorld, _m.makeTranslation(b.c[0], b.c[1], b.c[2])) }; }
  pose(dt, x, y, z, face, speed, o = {}) {
    const K = this.K, S = this.skin, B = this.body, u = S.u, ov = S.ov; this.root.position.set(x, y, z); this.root.rotation.y = face; if (!o.frozen) this.t += dt; const t = this.t;
    this.atk = Math.max(0, this.atk - dt * (o.rate || 4.5) * (this.spec.quad ? .62 : 1)); this.rec = Math.max(0, this.rec - dt * 5); this.fl = Math.max(0, this.fl - dt * 8); const a = this.atk, wi = o.wind || 0, sp = speed / this.scale;
    u.uFlash.value.setRGB(this.fl * .28 + wi * .1, this.fl * .1, this.fl * .07); if (o.frozen) u.uFlash.value.setRGB(.04, .22, .42);
    const k = this.first ? 1 : 1 - Math.exp(-dt * 13); this.first = 0; if (!o.frozen) { if (sp > 2.4 && !o.ride) { this.ph += dt * sp / K.run; S.play('run', this.ph * S.M.an.run?.d || 0, k); if (!S.M.an.run) S.play('idle', t, k); } else if (sp > .15 && S.M.an.walk) { this.ph += dt * sp / K.walk; S.play('walk', this.ph * S.M.an.walk.d, k); } else S.play('idle', t, k); }
    B.rotation.set((o.lean || 0) * (this.hum ? 1 : .35) - this.rec * .16, 0, o.stag ? Math.sin(t * 5) * .1 : 0); B.position.set(0, 0, 0); if (wi > 0 && this.spec.quad) B.position.z = -wi * .25; if (a > 0 && this.spec.quad) B.position.z = Math.sin((1 - a) * Math.PI) * .45;
    const lost = (this.hum ? ['legL', 'legR'] : []).filter(n => !this.m[n].visible).length; if (lost) { B.position.y = lost > 1 ? -.75 : -.3; B.rotation.x += lost > 1 ? .5 : .25; }
    if (this.spec.quad || this.spec.tent) { const A = S.M.an, c = this.alt && A.atk2 ? 'atk2' : 'atk'; if (a > 0 || wi > 0) S.play(c, (a > 0 ? .3 + (1 - a) * .7 : wi * .3) * A[c].d, .55, false); else if (this.rec > .5 && A.pain) S.play('pain', (1 - this.rec) * A.pain.d, .4, false); if (a === 0 && wi === 0) this.alt = Math.random() < .5; if (this.spec.tent) { B.position.y = Math.sin(t * 2) * .06; } }
    else {
      const J = this.js, set = (j, x, y, z, w) => { if (j >= 0) ov[j] = Math.abs(w) > .002 ? [x, y, z, w] : null; }; if (K.hold) S.play(K.hold, 0, this.first ? 1 : .5, false, j => this.arm[j]); let tw = 0;
      if (K.blade) { const p = 1 - a, e = p * p * (3 - 2 * p), s = o.flip ? -1 : 1; if (a > 0) tw = (1.15 - 2.3 * e) * s; else if (wi > 0) tw = wi * 1.2; set(J.spine, 0, 1, 0, tw * .55); set(J.ribs, 0, 1, 0, tw * .45); set(J.neck, 0, 1, 0, -tw * .7); set(J.ar, 1, 0, 0, a > 0 || o.spin ? -.55 : 0); set(J.al, 1, 0, 0, a > 0 || o.spin ? -.55 : 0); }
      else if (K.gun) { set(J.ribs, 1, 0, 0, a > 0 ? -Math.max(0, a - .6) * .22 : .04); if (wi > 0) set(J.spine, 1, 0, 0, -wi * .12); }
      else if (K.orb) { const c = Math.sin(clamp(a * 1.1, 0, 1) * Math.PI * .5); set(J.ar, 1, 0, 0, -.5 - c * 1.15); set(J.fr, 1, 0, 0, -.5 + c * .4); set(J.al, 1, 0, 0, -c * .5); set(J.ribs, 0, 1, 0, c * .3); }
      else if (o.zombie || K.zombie) { const c = a > 0 ? Math.sin((1 - a) * Math.PI) : 0, f = -.85 - wi * 1.1 + c * .9, l = Math.sin(t * 2.3) * .16; set(J.ar, 1, 0, 0, f + l); set(J.al, 1, 0, 0, f * .75 - l); set(J.fr, 1, 0, 0, -.35); set(J.fl, 1, 0, 0, -.5); set(J.spine, 1, 0, 0, .24 + c * .3); set(J.neck, 0, 0, 1, Math.sin(t * 1.1) * .3); }
      if (o.ride) { set(J.tl, 1, 0, 0, -1.15); set(J.tr, 1, 0, 0, -1.15); set(J.sl, 1, 0, 0, .5); set(J.sr, 1, 0, 0, .5); B.position.y -= .32; } else { ov[J.tl] = ov[J.tr] = ov[J.sl] = ov[J.sr] = null; }
      if (o.spin) B.rotation.y = -performance.now() / 1000 * 19 % TAU;
      S.finish(); const h = J.hr * 16, W = S.W; const hand = this.m.armR.visible; if (this.gun) { this.gun.visible = hand; this.gun.matrix.fromArray(W, h); this.gun.matrixWorldNeedsUpdate = true; } if (this.orb) { this.orb.visible = hand; this.orb.position.set(W[h + 12], W[h + 13], W[h + 14] + .16); this.orb.scale.setScalar(1 + Math.sin(t * 9) * .12 + a * .9); }
      if (this.blade) { this.blade.visible = hand; this.blade.position.set(W[h + 12], W[h + 13], W[h + 14]); const yaw = a > 0 ? tw * 1.55 : o.spin ? 0 : -.35 + wi * 1.6; _d.set(Math.sin(yaw), a > 0 ? -.05 : o.spin ? 0 : -.42, Math.cos(yaw)).normalize(); this.blade.quaternion.setFromUnitVectors(Z, _d); _q.setFromAxisAngle(Z, a > 0 || o.spin ? 1.57 * (o.flip ? 1 : -1) : 0); this.blade.quaternion.multiply(_q); } return;
    }
    S.finish();
  }
}
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
