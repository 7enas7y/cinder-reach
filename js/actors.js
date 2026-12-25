// Combat: player, skills, enemies, bosses, loot, dismemberment and executions.
import { THREE, scene, rnd, irnd, pick, clamp, lerp, TAU, angDiff, part, burst, bolt, decal, inBlood, gib, limb, spray, goreBlast, teleCircle, teleLine, ring, flash, drawShots, view, sfx, groundY, project, clearGore } from './engine.js';
import { S, ZONES, CLASSES, EN, MIX, ELITE, BOSSES, QUESTS, RAR, after, stats, rollItem, enemyLevel, xpNeed } from './data.js';
import { Rig } from './models.js';
import { POIS, POI_GEO, HAVEN_R, height, zoneAt, move, sight, blocked, fits, makeDungeon, clearDungeon, newZone, atmosphere, stream, DX } from './world.js';
import { propMat } from './engine.js';
import { look, EYE, muzzleAt } from './fps.js';

export const hooks = { toast() { }, save() { }, panel() { }, banner() { }, hud() { }, dead() { } };
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export let A = null; // runtime player
const selfText = (y, s, c, big) => { if (!S.fp) return text(A.x, A.y + y, A.z, s, c, big); if (s[0] === '-') return; const d = 3.4; text(A.x + Math.sin(A.face) * d, A.y + 1.75, A.z + Math.cos(A.face) * d, s, c, big); };
const cls = () => CLASSES[S.p.cls];
export const text = (x, y, z, s, c, big) => { if (S.texts.length > 46) S.texts.shift(); S.texts.push({ x: x + rnd(-.4, .4), y, z, s, c, t: 0, big, vx: rnd(-.8, .8) }); };

/* ---------- player lifecycle ---------- */
export function refresh() { const old = A.st?.H; A.st = stats(S.p); if (old && A.st.H !== old) A.hp = Math.min(A.st.H, A.hp * A.st.H / old); A.hp = Math.min(A.hp, A.st.H); }
export function spawnPlayer() {
  A?.rig.release(); const p = S.p; A = S.a = { x: p.x, z: p.z, r: S.fp ? .75 : .5, face: 0, vx: 0, vz: 0, spd: 0, res: 50, cds: [0, 0, 0, 0], dodge: 0, dodgeCd: 0, inv: 1, pots: 4, potK: 0, buff: 0, buffT: 0, wardCd: 0, ooc: 9, coat: 0, steps: 0, tread: 0, flip: 0, spin: 0, hurtT: 0, bike: false, lock: 0 };
  A.rig = Rig.get(p.cls, 0, 0, 1); A.st = null; refresh(); A.hp = A.st.H; A.y = height(A.x, A.z);
}
export function clearFoes() { for (const e of S.enemies) e.rig.release(); S.enemies.length = 0; S.shots.length = 0; S.fields.length = 0; S.timers.length = 0; for (const d of S.drops) scene.remove(d.m); S.drops.length = 0; for (const t of S.turrets) scene.remove(t.m); S.turrets.length = 0; S.exec = null; S.boss = null; clearGore(); }
export function die() { if (A.dead) return; A.dead = true; A.rig.root.visible = true; A.spin = 0; A.bike = false; goreBlast(A.x, A.z, A.y + 1, 1.4, 0xa8060c); tear(A.rig, 0, 0, 7); A.rig.root.visible = false; view.shake = 1; S.slow = .3; S.slowT = 1.2; sfx('rip'); sfx('boom'); hooks.dead(); }
export function respawn() {
  const p = S.p; p.scrap = Math.floor(p.scrap * .92); let b = POIS.find(q => q.id === 'b0');
  if (S.dungeon) { const r = S.dungeon.rooms[0]; p.x = r.wx; p.z = r.wz; const boss = S.enemies.find(e => e.boss); if (boss) { boss.hp = boss.max; boss.aggro = false; boss.stag = 0; boss.stagged = false; boss.x = boss.hx; boss.z = boss.hz; S.boss = null; } }
  else { for (const q of POIS) if (q.type === 'beacon' && p.beacons.includes(q.idx) && d2(q, A) < d2(b, A)) b = q; p.x = b.x + 3; p.z = b.z + 3; clearFoes(); }
  spawnPlayer(); A.inv = 3; stream(p.x, p.z, true); hooks.save();
}
export function travel(x, z) { leaveDungeon(true); clearFoes(); A.x = S.p.x = x; A.z = S.p.z = z; A.bike = false; A.inv = 1.5; stream(x, z, true); A.y = height(x, z); view.x = undefined; S.zone = zoneAt(x, z); atmosphere(0, S.zone, false, true); newZone(S.zone); sfx('portal'); burst(x, A.y + 1, z, 40, 0xff6030, 7, .8, .8); hooks.save(); }

/* ---------- damage ---------- */
const R5 = i => (S.p.tal['s' + i] || 0) >= 5; export const cdOf = i => cls().skills[i].cd * (i ? (1 - A.st.cdr / 100) * (R5(i) ? .75 : 1) : 1 / (1 + (A.st.aspd + (A.buff === 'fury' ? 30 : 0)) / 100));
const area = i => (1 + A.st.area / 100) * (i && R5(i) ? 1.4 : 1);
export function hurt(e, m, o = {}) {
  if (e.dead || e.spawnT > 0) return; const st = A.st, rank = o.sk !== undefined ? S.p.tal['s' + o.sk] || 0 : 0;
  const crit = Math.random() * 100 < st.crit + (A.buff === 'keen' ? 25 : 0); let dmg = st.D * m * (1 + rank * .18) * rnd(.88, 1.12) * (A.buff === 'might' ? 1.4 : 1); if (crit) dmg *= 1 + st.cdmg / 100; if (e.frozen > 0) dmg *= 1.4; if (e.affix === 'jugger') dmg *= .65; if (e.stag > 0) dmg *= .35;
  S.hitT = .16; S.hitC = crit; const before = e.hp; e.hp -= dmg; e.aggro = true; e.rig.fl = 1; e.rig.rec = 1;
  const a = o.from ? Math.atan2(e.x - o.from.x, e.z - o.from.z) : rnd(TAU), dx = Math.sin(a), dz = Math.cos(a), y = e.y + e.h * .55;
  text(e.x, e.y + (S.fp ? Math.min(e.h * .8, 2.7) : e.h + .2), e.z, Math.round(dmg).toLocaleString(), crit ? '#ffcf3a' : '#fff1e2', crit);
  if (!o.dot || Math.random() < .3) { spray(e.x, y, e.z, dx, dz, crit ? 13 : 6, e.blood, crit ? 9 : 6); if (crit) gib(e.x, y, e.z, dx * 5 + rnd(-2, 2), rnd(3, 7), dz * 5 + rnd(-2, 2), undefined, .8, e.blood); if (Math.random() < .4) decal(e.x + dx * rnd(.5, 2), e.z + dz * rnd(.5, 2), rnd(.8, 1.8), e.blood); }
  if (!e.boss) { const k = (o.kb ?? 2) / (e.mass || 1); e.kx = (e.kx || 0) + dx * k; e.kz = (e.kz || 0) + dz * k; } if (o.stun && !e.boss) e.stun = Math.max(e.stun, o.stun); if (o.freeze) { if (e.boss) e.slow = 2; else e.frozen = Math.max(e.frozen, o.freeze); } if (st.pow.chill) e.slow = Math.max(e.slow, 1.5);
  if (st.leech) A.hp = Math.min(st.H, A.hp + dmg * st.leech / 100);
  if (d2(e, A) < 3.2) { A.coat = Math.min(.8, A.coat + .012); if (Math.random() < (crit ? .45 : S.fp && o.from === A ? .14 : 0)) splash(); }
  if (crit) { sfx('squelch'); if (st.pow.chain && !o.chained) near(e, 7, 2, e).forEach(q => { bolt(e.x, y, e.z, q.x, q.y + 1, q.z, 0x80c0ff); hurt(q, .6, { from: e, chained: 1 }); }); } else sfx('hit');
  // limbs come off living enemies on heavy hits
  if (!e.boss && e.hp > 0 && (crit || dmg > e.max * .3) && Math.random() < .42) { const c = e.rig.parts().filter(n => n !== 'torso' && n !== 'head'); if (c.length > (e.rig.hum ? 0 : 3)) sever(e, pick(c), dx, dz); }
  if ((e.elite || e.boss) && !e.stagged && e.hp < e.max * .14) { e.hp = Math.max(e.hp, e.max * .09); e.stagged = true; e.stag = 5.5; e.wind = 0; e.act = null; text(e.x, e.y + e.h + .8, e.z, 'EXECUTE', '#ff3040', 1); sfx('roar'); }
  if (e.hp <= 0) kill(e, dx, dz, crit || o.heavy || e.frozen > 0 || before > e.max * .5 && dmg > e.max * .5);
}
export const near = (o, r, n = 99, not) => S.enemies.filter(e => e !== not && !e.dead && !(e.spawnT > 0) && d2(e, o) < r + e.r).sort((a, b) => d2(a, o) - d2(b, o)).slice(0, n);
const hitArea = (x, z, r, m, o) => near({ x, z }, r).forEach(e => hurt(e, m, { from: { x, z }, ...o }));
export function splash(big) { S.splats.push({ x: Math.random() < .5 ? rnd(-.05, .28) : rnd(.72, 1.05), y: rnd(-.05, 1.05), s: rnd(.25, .55) * (big ? 1.7 : 1), q: irnd(0, 3), a: rnd(TAU), t: 0 }); if (S.splats.length > 12) S.splats.shift(); }

function sever(e, n, dx, dz) {
  const m = e.rig.m[n]; if (!m?.visible) return; limb(e.rig.take(n), dx * 5 + rnd(-3, 3), rnd(5, 9), dz * 5 + rnd(-3, 3), e.blood, e.rig.scale);
  S.p.limbs++; sfx('rip'); const y = e.y + e.h * .7; spray(e.x, y, e.z, dx, dz, 24, e.blood, 9); decal(e.x + dx, e.z + dz, 2.6, e.blood, 1); (e.bleed ||= []).push({ y: m.position.y * e.rig.scale, x: m.position.x * e.rig.scale, t: 3 });
}
function tear(rig, dx, dz, pow, col = 0xa8060c, skip) {
  for (const n of rig.parts()) { if (n === skip) continue; const a = rnd(TAU), s = rnd(.3, 1) * pow, t = n === 'torso' ? .4 : 1; limb(rig.take(n), (Math.cos(a) * s * .7 + dx * pow * .8) * t, rnd(3, 6 + pow * .6) * (n === 'head' ? 1.4 : t), (Math.sin(a) * s * .7 + dz * pow * .8) * t, col, rig.scale); }
}
export function kill(e, dx = 0, dz = 0, heavy) {
  if (e.dead) return; e.dead = true; const p = S.p, y = e.y + e.h * .5, size = e.boss ? 3.4 : e.r * 1.3 * (e.elite ? 1.4 : 1);
  if (heavy || e.boss || e.elite) { tear(e.rig, dx, dz, 8, e.blood, 'torso'); goreBlast(e.x, e.z, y, size, e.blood, dx, dz); sfx('boom'); sfx('rip'); view.shake = Math.max(view.shake, e.boss ? 1.1 : .28); if (d2(e, A) < 6) { splash(e.boss); if (e.boss || e.elite) { splash(1); splash(1); } } }
  else { tear(e.rig, dx, dz, 4.5, e.blood); spray(e.x, y, e.z, dx, dz, 20, e.blood, 8); for (let i = 0; i < 4; i++) gib(e.x, y, e.z, dx * 4 + rnd(-3, 3), rnd(3, 7), dz * 4 + rnd(-3, 3), undefined, 1, e.blood); decal(e.x, e.z, rnd(2.6, 4), e.blood, 1); sfx('squelch'); }
  if (e.frozen > 0) burst(e.x, y, e.z, 20, 0x90d8ff, 8, .5, .6); e.rig.release(); p.kills++; S.streak = (S.streak || 0) + 1; S.streakT = 3; if (S.streak % 10 === 0) hooks.toast(`${S.streak} kill massacre`, '#ff5040');
  gainXp((8 + e.lv * 3) * EN_XP(e) * (1 + p.tier * .25)); if (++A.potK >= 10) { A.potK = 0; A.pots = Math.min(4, A.pots + 1); }
  const st = A.st; if (st.pow.vamp) A.hp = Math.min(st.H, A.hp + st.H * .03);
  if (st.pow.burst && Math.random() < .3 && !e.boss) { const x = e.x, z = e.z, c = e.blood; after(.12, () => { goreBlast(x, z, 1 + groundY(x, z), 1.1, c); flash(x, z, 4, .35, 0xff3010); hitArea(x, z, 3.6, 1.6, { heavy: 1 }); sfx('boom'); }); }
  if (e.affix === 'volatile') { const x = e.x, z = e.z; teleCircle(x, z, 3.4, .9, 0xff6010); after(.9, () => { flash(x, z, 5, .4, 0xff5010); burst(x, groundY(x, z) + .6, z, 30, 0xff6020, 9, .9, .5); sfx('boom'); if (Math.hypot(A.x - x, A.z - z) < 3.4) hitPlayer(e.dmg * 1.4); }); }
  // loot
  const lv = Math.max(1, e.lv), drop = o => dropItem(e.x, e.z, rollItem(lv, p.cls, { luck: p.tier * .5, ...o }));
  if (Math.random() < .8 || e.elite) dropOrb(e.x, e.z, 'scrap', Math.round((3 + lv * 1.6) * (e.elite ? 5 : e.boss ? 20 : 1) * rnd(.7, 1.3) * (1 + st.find / 100)));
  if (Math.random() < (e.elite || e.boss ? 1 : .09)) dropOrb(e.x, e.z, 'heart', 1);
  if (e.boss) { for (let i = 0; i < 4; i++) drop({ min: 1, luck: 3 }); drop({ min: 2, luck: 6 }); drop({ min: 3 }); bossDown(e); } else if (e.elite) { drop({ min: 1, luck: 2.5 }); if (Math.random() < .6) drop({ luck: 2 }); } else if (Math.random() < .13) drop({});
  const q = QUESTS[p.quest]; if (q?.t === 'kill' && (S.dungeon ? S.dungeon.zone : zoneAt(e.x, e.z)) === q.z) { p.qn += e.elite ? 3 : 1; if (p.qn >= q.n) questDone(); }
  if (S.event && e.ev) S.event.left--;
}
const EN_XP = e => e.boss ? 40 : EN[e.type].xp * (e.elite ? 4 : 1);
export function gainXp(n) { const p = S.p; if (p.lv >= 60) return; p.xp += Math.round(n); while (p.lv < 60 && p.xp >= xpNeed(p.lv)) { p.xp -= xpNeed(p.lv); p.lv++; p.pts++; refresh(); A.hp = A.st.H; A.pots = 4; sfx('level'); ring(A.x, A.z, 7, .8, 0xffc060); burst(A.x, A.y + 1, A.z, 50, 0xffb040, 8, .7, 1); const sk = cls().skills.find(s => s.lv === p.lv && p.lv > 1); hooks.banner('Level ' + p.lv, sk ? `${sk.name} unlocked` : '1 talent point to spend'); hooks.save(); } }
export function questDone() {
  const p = S.p, q = QUESTS[p.quest]; if (!q) return; p.quest++; p.qn = 0; const lv = p.lv; if (q.t !== 'talk') { gainXp(xpNeed(lv) * (q.t === 'vault' ? .7 : .4)); const s = 60 + lv * 30; p.scrap += s; }
  const n = QUESTS[p.quest]; hooks.toast(n ? 'New objective: ' + n.text : 'The Sovereign is dead. World Tiers unlocked.', '#ffcf7a'); hooks.save();
  if (n?.t === 'beacon' && [n.z, n.z + 4].some(i => p.beacons.includes(i))) questDone(); if (n?.t === 'vault' && p.vaults.includes(n.z)) questDone();
}
function bossDown(e) {
  const p = S.p, z = S.dungeon?.zone ?? 0; S.slow = .25; S.slowT = 1.1; S.boss = null; if (!p.vaults.includes(z)) p.vaults.push(z); if (z === 4) { p.maxTier = Math.max(p.maxTier, p.tier + 1); }
  hooks.banner(BOSSES[z].name + ' is meat', 'Vault cleared'); if (S.dungeon) { const r = S.dungeon.rooms[S.dungeon.last]; S.dungeon.cleared = true; addProp('portal', r.wx, r.wz - 4, { id: 'exit', type: 'exit', name: 'Leave the vault' }); }
  const q = QUESTS[p.quest]; if (q?.t === 'vault' && q.z === z) questDone(); hooks.save();
}
export function hitPlayer(dmg, src) {
  if (A.dead || A.inv > 0 || A.dodge > 0 || A.leap || S.exec) return; const st = A.st, red = st.A / (st.A + 60 + S.p.lv * 22); dmg *= 1 - red; if (A.buff === 'stone') dmg *= .5; if (A.spin > 0) dmg *= .75;
  A.hp -= dmg; if (src) S.hurtDir = { x: src.x, z: src.z, t: 1 }; A.hurtT = 1; A.ooc = 0; A.bike = false; A.rig.fl = 1; A.rig.rec = .6; view.shake = Math.max(view.shake, clamp(dmg / st.H * 3, .12, .7)); sfx('hurt'); selfText(2.2, '-' + Math.round(dmg), '#ff5a4a'); const a = src ? Math.atan2(A.x - src.x, A.z - src.z) : rnd(TAU); if (!S.fp) spray(A.x, A.y + 1.2, A.z, Math.sin(a), Math.cos(a), 8, 0xa8060c, 6); if (dmg > st.H * .1) splash();
  if (st.pow.ward && A.hp < st.H * .35 && A.wardCd <= 0) { A.wardCd = 45; A.inv = 3; A.hp = Math.max(A.hp, 1); ring(A.x, A.z, 5, .6, 0xffd070); hooks.toast('Last Rites', '#ffd070'); }
  if (A.hp <= 0) { A.hp = 0; die(); }
}

/* ---------- loot ---------- */
const beamG = new THREE.CylinderGeometry(.07, .3, 5.5, 8, 1, true).translate(0, 2.75, 0), lootG = new THREE.IcosahedronGeometry(.3, 0), orbG = new THREE.OctahedronGeometry(.2, 0), mats = {};
const glowM = (c, o = 1) => mats[c + '_' + o] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(o < 1 ? 1.6 : 3.5), transparent: o < 1, opacity: o, depthWrite: o === 1, blending: o < 1 ? THREE.AdditiveBlending : THREE.NormalBlending });
export function dropItem(x, z, it) { const a = rnd(TAU), r = rnd(.8, 2.4); let tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r; if (blocked(tx, tz)) { tx = x; tz = z; } const m = new THREE.Group(), c = RAR[it.rar].hex; m.add(new THREE.Mesh(lootG, glowM(c))); if (it.rar > 0) { const b = new THREE.Mesh(beamG, glowM(c, it.rar > 2 ? .6 : .3)); b.scale.set(it.rar > 2 ? 1.8 : 1, it.rar > 2 ? 1.7 : .8, it.rar > 2 ? 1.8 : 1); m.add(b); } scene.add(m); S.drops.push({ kind: 'item', it, x, z, tx, tz, t: 0, m }); if (it.rar >= 3) after(.35, () => { sfx('legend'); ring(tx, tz, 4, .7, c); }); }
export function dropOrb(x, z, kind, n) { const a = rnd(TAU), r = rnd(.4, 1.8), m = new THREE.Mesh(orbG, glowM(kind === 'heart' ? 0xff1a30 : 0xffc860)); m.scale.setScalar((kind === 'heart' ? 1.7 : 1) * (S.fp ? .55 : 1)); scene.add(m); S.drops.push({ kind, n, x, z, tx: x + Math.cos(a) * r, tz: z + Math.sin(a) * r, t: 0, m }); }
function updateDrops(dt) {
  for (let i = S.drops.length - 1; i >= 0; i--) {
    const d = S.drops[i]; d.t += dt; const k = Math.min(1, d.t / .45), dist = d2(d, A); let y = groundY(d.x, d.z) + (S.fp && d.kind !== 'item' ? .22 : .4) + Math.sin(k * Math.PI) * 1.6;
    if (k < 1) { d.x = lerp(d.x, d.tx, dt * 7); d.z = lerp(d.z, d.tz, dt * 7); } else if (d.kind !== 'item' && dist < 5 && !(d.kind === 'heart' && A.hp >= A.st.H)) { const s = 13 * dt / Math.max(dist, .1); d.x += (A.x - d.x) * s; d.z += (A.z - d.z) * s; }
    d.m.position.set(d.x, y, d.z); d.m.children[0]?.rotateY(dt * 2); if (d.kind !== 'item') d.m.rotation.y += dt * 4; let got = false;
    if (k >= 1 && dist < (d.kind === 'item' ? 1.5 : .9) && !A.dead) { if (d.kind === 'scrap') { S.p.scrap += d.n; text(d.x, y + 1, d.z, '+' + d.n, '#ffcf7a'); sfx('gold'); got = true; } else if (d.kind === 'heart') { if (A.hp < A.st.H) { A.hp = Math.min(A.st.H, A.hp + A.st.H * .16); burst(d.x, y, d.z, 10, 0xff2040, 4, .5, .4); sfx('squelch'); got = true; } } else if (S.p.bag.length < 40) { S.p.bag.push(d.it); hooks.toast(d.it.name, RAR[d.it.rar].css); sfx('loot'); hooks.hud(); got = true; } else if (!S.full || S.time - S.full > 6) { S.full = S.time; hooks.toast('Bag full. Salvage something.', '#ff8070'); } }
    if (got || d.t > 150) { scene.remove(d.m); S.drops.splice(i, 1); }
  }
}

/* ---------- player skills ---------- */
function target(range) { let best = null, bs = 1e9; if (S.fp) { const mel = range < 5; for (const e of S.enemies) { if (e.dead || e.spawnT > 0) continue; const d = d2(e, A), r = d - e.r; if (r > (mel ? 6 : 27) || !sight(A.x, A.z, e.x, e.z)) continue; const off = Math.abs(angDiff(look.yaw, Math.atan2(e.x - A.x, e.z - A.z))), py = Math.atan2(e.y + e.h * .55 - A.y - EYE, d), po = Math.max(0, Math.abs(py - look.pitch) - e.h * .4 / d), cone = (mel ? .75 : .13) + e.r / Math.max(1, d) + (look.touch ? .1 : 0); if (off > cone || po > (mel ? 1 : .22)) continue; const s = off * 9 + r * .05 - (e.stag > 0 ? 2 : 0); if (s < bs) { bs = s; best = e; } } return best; } for (const e of S.enemies) { if (e.dead || e.spawnT > 0) continue; const d = d2(e, A) - e.r; if (d > range || !sight(A.x, A.z, e.x, e.z)) continue; const s = d + Math.abs(angDiff(A.face, Math.atan2(e.x - A.x, e.z - A.z))) * (A.spd > 1 ? 2 : .8) - (e.stag > 0 ? 6 : 0); if (s < bs) { bs = s; best = e; } } return best; }
const shoot = (o) => S.shots.push({ y: 1.2, size: .28, color: cls().color, life: 1.2, friendly: true, r: .35, ...o });
function fan(n, sp, speed, o, a0 = A.face) { if (S.fp) { const M = muzzleAt(A), t = A.tgt, c = Math.cos(look.pitch) * 30, P = t ? [t.x, t.y + t.h * .55, t.z] : [A.x + Math.sin(look.yaw) * c, A.y + EYE + Math.sin(look.pitch) * 30, A.z + Math.cos(look.yaw) * c], b = Math.atan2(P[0] - M.x, P[2] - M.z), D = Math.hypot(P[0] - M.x, P[2] - M.z); for (let i = 0; i < n; i++) { const a = b + (i - (n - 1) / 2) * sp * .8; shoot({ x: M.x, z: M.z, y: M.y, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, vy: (P[1] - M.y) / Math.max(D, 1) * speed + (n > 2 ? rnd(-1.6, 1.6) : 0), ...o, life: o.life * 1.7 }); } look.kick += n > 5 ? .22 : .05; return; } for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * sp; shoot({ x: A.x + Math.sin(a) * .9, z: A.z + Math.cos(a) * .9, y: A.y + 1.25, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, ...o }); } }
export function staggered() { return S.enemies.find(e => e.stag > 0 && !e.dead && d2(e, A) < 5 + e.r); }
// automatic basic attack: only when an enemy is under the crosshair and in reach, and never on one that is ready to be executed
export function autoTarget() { if (A.dead || A.cds[0] > 0 || A.lock > 0 || A.leap || A.spin > 0 || S.exec || staggered()) return null; const t = target(cls().range); return t && (S.p.cls !== 'vanguard' || d2(t, A) - t.r < 3.6) ? t : null; }
export function useSkill(i) {
  if (A.dead || A.lock > 0 || S.exec || A.leap) return false; const sk = cls().skills[i], p = S.p; if (p.lv < sk.lv) { hooks.toast(`Unlocks at level ${sk.lv}`, '#c8b8a8'); return false; } if (A.cds[i] > 0) return false; if (sk.cost > A.res) { if (!A.noRes || S.time - A.noRes > 1.5) { A.noRes = S.time; selfText(2.4, 'Need ' + cls().res, '#b9a8ff'); sfx('no'); } return false; }
  A.bike = false; A.ooc = 0; A.cds[i] = cdOf(i); A.cdm = A.cdm || []; A.cdm[i] = A.cds[i]; A.res = Math.min(100, A.res - sk.cost); if (i && A.st.pow.free && Math.random() < .25) { A.cds[i] = .3; selfText(2.6, 'Loop', '#ffcf3a'); }
  const t = target(i === 0 ? cls().range : 14); A.tgt = t; const FD = S.fp ? clamp(EYE / Math.tan(Math.max(.13, -look.pitch)), 3, 13) : 0; if (t) A.face = Math.atan2(t.x - A.x, t.z - A.z); A.faceT = .35; if (i) A.va = { id: sk.id === 'shock' ? 'slam' : 'cast', t: 0, d: sk.id === 'shock' ? .55 : .4 }; const m = sk.m, k = area(i), D = { sk: i }; A.rig.atk = 1; A.flip ^= 1; const C = cls().color;
  const multi = A.st.pow.multi ? 1 : 0;
  switch (sk.id) {
    case 'cleave': { const go = (dl) => after(dl, () => { if (A.dead) return; sfx('saw'); const r = (S.fp ? 3.7 : 3.1) * k; let n = 0; for (const e of near(A, r)) if (Math.abs(angDiff(A.face, Math.atan2(e.x - A.x, e.z - A.z))) < 1.35 || d2(e, A) < 1.3) { hurt(e, m, { from: A, kb: 4, ...D }); n++; } A.res = Math.min(100, A.res + 5 + n * 2); for (let j = 0; j < 16; j++) { const a = A.face + (j / 15 - .5) * 2.6 * (A.flip ? 1 : -1); part(A.x + Math.sin(a) * r * .85, A.y + (S.fp ? 1.5 : 1.1), A.z + Math.cos(a) * r * .85, Math.sin(a) * 2, S.fp ? rnd(-1, 3) : 0, Math.cos(a) * 2, .14 + j * .012, S.fp ? .14 : 1.1, S.fp ? 0xffa050 : C); } if (n) view.shake = Math.max(view.shake, .1); }); if (t && d2(t, A) > 2) { A.lx = Math.sin(A.face) * 9; A.lz = Math.cos(A.face) * 9; A.lt = .12; } go(.09); if (multi) go(.24); break; }
    case 'shock': A.lock = .28; after(.2, () => { const r = 4.6 * k; sfx('slam'); view.shake = .55; ring(A.x, A.z, r, .45, 0xff7040); flash(A.x, A.z, r, .3, 0xff4010); for (let j = 0; j < 26; j++) { const a = j / 26 * TAU; part(A.x + Math.cos(a) * 1.5, A.y + .3, A.z + Math.sin(a) * 1.5, Math.cos(a) * 11, rnd(1, 4), Math.sin(a) * 11, .5, 1.3, 0x5b4034, { solid: 1, d: 3, a: .7 }); } hitArea(A.x, A.z, r, m, { stun: 1.5, kb: 9, heavy: 1, ...D }); }); break;
    case 'cyclone': A.spin = 3; A.spinT = 0; A.spinR = 3.2 * k; break;
    case 'leap': { const d = t ? Math.min(d2(t, A), 13) : FD || 7, x = A.x + Math.sin(A.face) * d, z = A.z + Math.cos(A.face) * d; let tx = A.x, tz = A.z; for (let j = 1; j <= 12; j++) { const X = lerp(A.x, x, j / 12), Z = lerp(A.z, z, j / 12); if (!fits(X, Z)) break; tx = X; tz = Z; } A.leap = { t: 0, x0: A.x, z0: A.z, x1: tx, z1: tz, r: 4.4 * k, m }; teleCircle(tx, tz, 4.4 * k, .55, 0xffa040); sfx('dash'); break; }
    case 'rifle': A.res = Math.min(100, A.res + 4); fan(1 + multi, .1, 34, { m, D, size: .26, long: 3.4, life: .5, r: .4 }, A.face + rnd(-.03, .03)); sfx('shot'); muzzle(C); break;
    case 'scatter': fan(9, .085 * k, 28, { m, D: { ...D, kb: 7, heavy: 1 }, size: .3, long: 2.4, life: .3 * k, pierce: 9, r: .5 }); sfx('boom'); sfx('shot'); muzzle(0xffd080, 16); view.shake = .35; A.lx = -Math.sin(A.face) * 7; A.lz = -Math.cos(A.face) * 7; A.lt = .12; break;
    case 'grenade': { const d = t ? Math.min(d2(t, A), 16) : FD || 8, x = A.x + Math.sin(A.face) * d, z = A.z + Math.cos(A.face) * d; lob(A.x, A.y + 1.4, A.z, x, z, .5, 0xffb030, () => { blast(x, z, 3.4 * k, m, D); for (let j = 0; j < 5; j++) { const a = j / 5 * TAU + rnd(1), X = x + Math.cos(a) * 3.2, Z = z + Math.sin(a) * 3.2; lob(x, groundY(x, z) + .5, z, X, Z, .4 + j * .07, 0xff8030, () => blast(X, Z, 2.2 * k, m * .55, D)); } }); break; }
    case 'sentry': { const m3 = new THREE.Mesh(POI_GEO.turret(), propMat); m3.castShadow = true; const x = A.x + Math.sin(A.face) * 1.5, z = A.z + Math.cos(A.face) * 1.5; m3.position.set(x, groundY(x, z), z); scene.add(m3); S.turrets.push({ x, z, t: 10, cd: 0, m: m3, dm: m, D, k }); ring(x, z, 2, .4, C); break; }
    case 'arc': A.res = Math.min(100, A.res + 6); fan(1 + multi, .3, 19, { m, D, size: .34, life: .9, home: 7, chain: 2, trail: 0x9a6cff, r: .45 }); sfx('zap'); break;
    case 'well': { const x = t ? t.x : A.x + Math.sin(A.face) * (FD || 6), z = t ? t.z : A.z + Math.cos(A.face) * (FD || 6), r = 5.4 * k; ring(x, z, r, .5, 0x9a5cff); sfx('portal'); S.fields.push({ x, z, r, t: 3, tick: 0, fn(f, dt) { for (let q = 0; q < 3; q++) { const a = rnd(TAU), R = r * rnd(.6, 1); part(x + Math.cos(a) * R, groundY(x, z) + rnd(.2, 2), z + Math.sin(a) * R, -Math.cos(a) * R * 2.2 - Math.sin(a) * 4, 0, -Math.sin(a) * R * 2.2 + Math.cos(a) * 4, .42, .7, 0x9a5cff); } for (const e of near(f, r)) if (!e.boss) { const d = Math.max(.6, d2(e, f)), s = 7 / (e.mass || 1) * dt / d; move(e, (x - e.x) * s, (z - e.z) * s); } if ((f.tick -= dt) < 0) { f.tick = .3; hitArea(x, z, r, m, { dot: 1, kb: 0, ...D }); } }, end() { blast(x, z, r * .8, m * 3, D, 0xa060ff); } }); break; }
    case 'nova': iceNova(A.x, A.z, 5.6 * k, m, D); break;
    case 'star': { const x = t ? t.x : A.x + Math.sin(A.face) * (FD || 6), z = t ? t.z : A.z + Math.cos(A.face) * (FD || 6); for (let j = 0; j < 10; j++) after(j * .19, () => { const e = pick(near({ x, z }, 6 * k)), X = e && Math.random() < .6 ? e.x : x + rnd(-4.5, 4.5) * k, Z = e && Math.random() < .6 ? e.z : z + rnd(-4.5, 4.5) * k; teleCircle(X, Z, 2.5 * k, .42, 0xff9050); const Y = groundY(X, Z); for (let q = 0; q < 9; q++) after(q * .045, () => part(X + 5 * (1 - q / 9), Y + 14 * (1 - q / 9), Z + 3 * (1 - q / 9), 0, 0, 0, .3, 2.1, q % 2 ? 0xffb060 : 0xff5020)); after(.42, () => blast(X, Z, 2.7 * k, m, D, 0xff7030)); }); break; }
  }
  return true;
}
const muzzle = (c, n = 6) => { if (S.fp) { const M = muzzleAt(A); for (let i = 0; i < n; i++) part(M.x + Math.sin(A.face) * .5, M.y, M.z + Math.cos(A.face) * .5, Math.sin(A.face + rnd(-.5, .5)) * 9, rnd(-2, 3), Math.cos(A.face + rnd(-.5, .5)) * 9, .08, .3, c); return; } const x = A.x + Math.sin(A.face) * 1.8 + Math.cos(A.face) * .4, z = A.z + Math.cos(A.face) * 1.8 - Math.sin(A.face) * .4; for (let i = 0; i < n; i++) part(x, A.y + 1.15, z, Math.sin(A.face + rnd(-.4, .4)) * 8, rnd(-1, 2), Math.cos(A.face + rnd(-.4, .4)) * 8, .12, .8, c); };
function iceNova(x, z, r, m, D) { ring(x, z, r, .5, 0x80d8ff); flash(x, z, r, .5, 0x50b0ff); sfx('zap'); sfx('slam'); const y = groundY(x, z); for (let j = 0; j < 44; j++) { const a = rnd(TAU); part(x, y + .5, z, Math.cos(a) * r * 2.4, rnd(0, 3), Math.sin(a) * r * 2.4, .5, .7, 0xa0e4ff, { d: 2 }); } hitArea(x, z, r, m, { freeze: 2.1, kb: 1, ...D }); }
function blast(x, z, r, m, D, c = 0xff7a20) { const y = groundY(x, z); flash(x, z, r * 1.25, .35, c); ring(x, z, r, .35, c); burst(x, y + .5, z, 18, c, r * 3.4, 1, .45); burst(x, y + .4, z, 8, 0x2a2020, r * 1.5, 1.8, .9, { solid: 1, a: .5 }); sfx('boom'); if (d2({ x, z }, A) < 16) view.shake = Math.max(view.shake, .25); hitArea(x, z, r, m, { kb: 6, heavy: 1, ...D }); }
function lob(x0, y0, z0, x1, z1, dur, color, end) { const s = { t: 0, x: x0, y: y0, z: z0, vx: (x1 - x0) / dur, vz: (z1 - z0) / dur, size: .3, long: 1.2, color, life: dur, ghost: 1, trail: color, up(dt) { s.t += dt; const k = s.t / dur; s.y = lerp(y0, groundY(x1, z1) + .2, k) + Math.sin(k * Math.PI) * 3; }, end }; S.shots.push(s); }
export function dodge(mx, mz) { if (A.dead || A.dodgeCd > 0 || S.exec || A.leap) return; const l = Math.hypot(mx, mz); A.dd = l > .1 ? Math.atan2(mx, mz) : A.face; if (!S.fp) A.face = A.dd; A.dodge = .26; A.dodgeCd = 1.5; A.spin = 0; A.lock = 0; A.bike = false; sfx('dash'); if (A.st.pow.nova) iceNova(A.x, A.z, 4, .8, {}); }
export function potion() { if (A.dead || A.pots < 1 || A.hp >= A.st.H) return; A.pots--; A.hp = Math.min(A.st.H, A.hp + A.st.H * .5); sfx('pot'); burst(A.x, A.y + 1, A.z, 20, 0xff3050, 5, .6, .6); if (A.st.pow.pot) blast(A.x, A.z, 5, 4, {}, 0xff3050); }

/* executions */
export function execute(e) {
  if (S.exec || A.leap) return; const a = Math.atan2(e.x - A.x, e.z - A.z); for (let R = e.r + (S.fp ? 1.75 : 1.3); R > .5; R -= .25) { const x = e.x - Math.sin(a) * R, z = e.z - Math.cos(a) * R; if (fits(x, z)) { A.x = x; A.z = z; break; } } A.face = a; A.spin = 0; A.bike = false; S.exec = { e, t: 0, n: 0 }; view.zoomTo = e.boss ? .72 : .55; sfx('swing'); hooks.hud(true);
}
function updateExec(rdt) {
  const X = S.exec; if (!X) return; const { e } = X; X.t += rdt; S.slow = .32; S.slowT = .1; const names = e.rig.parts().filter(n => n !== 'torso' && n !== 'head'), steps = [.18, .4, .62, .84];
  if (X.n < 4 && X.t > steps[X.n]) { X.n++; A.rig.atk = 1; A.flip ^= 1; const n = names.length ? pick(names) : null; if (n) sever(e, n, Math.sin(A.face + rnd(-1, 1)), Math.cos(A.face + rnd(-1, 1))); e.rig.fl = 1; view.shake = .3; splash(); sfx('squelch'); sfx(S.p.cls === 'vanguard' ? 'saw' : S.p.cls === 'psion' ? 'zap' : 'shot'); }
  if (X.n === 4 && X.t > 1.1) { X.n = 5; A.rig.atk = 1; if (e.rig.m.head?.visible) sever(e, 'head', 0, 0); splash(1); splash(1); view.shake = .5; }
  if (X.n === 5) { const h = e.y + e.h * .8; for (let i = 0; i < 4; i++) part(e.x, h, e.z, rnd(-1.4, 1.4), rnd(7, 13), rnd(-1.4, 1.4), 1, rnd(.25, .55), e.blood, { solid: 1, g: 20, blood: 1 }); }
  if (X.t > 1.75) { S.exec = null; view.zoomTo = 1; A.inv = 1; A.hp = Math.min(A.st.H, A.hp + A.st.H * .3); A.res = 100; A.coat = .8; selfText(3, 'BUTCHERED', '#ff3040', 1); e.hp = 0; kill(e, Math.sin(A.face), Math.cos(A.face), true); }
}

/* ---------- player frame ---------- */
export function updatePlayer(dt, rdt, inp) {
  updateExec(rdt); const p = S.p; if (A.dead) return;
  for (let i = 0; i < 4; i++) A.cds[i] = Math.max(0, A.cds[i] - dt); for (const k of ['dodgeCd', 'inv', 'lock', 'wardCd', 'hurtT', 'faceT', 'buffT']) A[k] = Math.max(0, (A[k] || 0) - dt); if (!A.buffT) A.buff = 0; A.ooc += dt; A.res = Math.min(100, A.res + dt * 5); A.hp = Math.min(A.st.H, A.hp + A.st.H * dt * (A.ooc > 5 ? .04 : .003)); A.coat = Math.max(0, A.coat - dt * .008);
  if ((S.streakT = (S.streakT || 0) - dt) < 0) S.streak = 0;
  if (S.dungeon) { if (!fits(A.x, A.z)) { if (A.safe && fits(...A.safe)) [A.x, A.z] = A.safe; } else A.safe = [A.x, A.z]; }
  if (S.fp && !S.exec) A.face = look.yaw; let mx = inp.x, mz = inp.z, l = Math.hypot(mx, mz), spd = 6.6 * (1 + A.st.move / 100) * (A.buff === 'swift' ? 1.35 : 1) * (A.bike ? 2.35 : 1) * (S.time < A.slowT ? .6 : 1); if (S.exec) l = 0;
  if (A.leap) { const L = A.leap; L.t += dt / .55; const k = Math.min(1, L.t); A.x = lerp(L.x0, L.x1, k); A.z = lerp(L.z0, L.z1, k); A.air = Math.sin(k * Math.PI) * 4.2; if (k >= 1) { A.leap = null; A.air = 0; blast(A.x, A.z, L.r, L.m, { sk: 3, stun: 1 }, 0xff6020); view.shake = .75; sfx('slam'); decal(A.x, A.z, 4, 0x1a1010); } A.spd = 0; }
  else if (A.dodge > 0) { A.dodge -= dt; move(A, Math.sin(A.dd) * 24 * dt, Math.cos(A.dd) * 24 * dt); if (!S.fp) part(A.x, A.y + 1, A.z, 0, 0, 0, .3, 2.4, cls().color, { a: .5 }); A.spd = 9; }
  else if (l > .12 && A.lock <= 0) { const s = spd * Math.min(1, l * 1.15); move(A, mx / l * s * dt, mz / l * s * dt); if (!S.fp && !(A.faceT > 0)) A.face += angDiff(A.face, Math.atan2(mx, mz)) * Math.min(1, dt * 14); A.spd = s; } else A.spd = 0;
  if (A.lt > 0) { A.lt -= dt; move(A, A.lx * dt, A.lz * dt); }
  if (A.spin > 0) { A.spin -= dt; if ((A.spinT -= dt) <= 0) { A.spinT = .19 / (1 + A.st.aspd / 100); sfx('swing'); const n = near(A, A.spinR); n.forEach(e => hurt(e, cls().skills[2].m, { from: A, kb: 1, sk: 2 })); if (n.length) view.shake = Math.max(view.shake, .12); } for (let i = 0; i < 4; i++) { const a = rnd(TAU); part(A.x + Math.sin(a) * A.spinR * .85, A.y + rnd(.7, 1.3), A.z + Math.cos(a) * A.spinR * .85, Math.cos(a) * 8, 0, -Math.sin(a) * 8, .2, 1, i ? 0xff4a28 : 0xc00a10); } }
  A.y = lerp(A.y, height(A.x, A.z), Math.min(1, dt * 16)); p.x = A.x; p.z = A.z;
  // bloody footprints
  if (A.spd > 1 && !A.bike && !A.leap && (A.tread += A.spd * dt) > .95) { A.tread = 0; if (inBlood(A.x, A.z)) A.steps = 12; if (A.steps > 0) { A.steps--; const q = A.steps % 2 ? .24 : -.24; decal(A.x + Math.cos(A.face) * q, A.z - Math.sin(A.face) * q, .55, 0x7a0208, 0, .3 + A.steps * .05); } }
  if (A.st.pow.orbit) { A.orb = (A.orb || 0) + dt * 4.2; if ((A.orbT = (A.orbT || 0) - dt) < 0) { A.orbT = .3; for (const q of [0, Math.PI]) hitArea(A.x + Math.cos(A.orb + q) * 2.4, A.z + Math.sin(A.orb + q) * 2.4, .9, .35, { dot: 1, kb: 1 }); } for (const q of [0, Math.PI]) part(A.x + Math.cos(A.orb + q) * 2.4, A.y + 1, A.z + Math.sin(A.orb + q) * 2.4, 0, 0, 0, .22, 1.2, 0xffd0a0); }
  const c = p.cls, r = A.rig; r.blood(A.coat); r.root.visible = !S.fp; r.pose(dt, A.x, A.y + (A.air || 0) + (A.bike ? .35 : 0), A.z, A.face, A.bike ? 0 : A.spd, A.poseO = { aim: c === 'gunner' && !A.bike, staff: c === 'psion', blade: c === 'vanguard', flip: A.flip, spin: A.spin > 0, rate: c === 'gunner' ? 7 : 4.2, lean: A.dodge > 0 ? .5 : A.leap ? .3 : 0, ride: A.bike, wind: 0 });
  if (!A.bikeM) { A.bikeM = new THREE.Mesh(POI_GEO.bike(), propMat); A.bikeM.castShadow = true; scene.add(A.bikeM); } A.bikeM.visible = A.bike; if (A.bike) { A.bikeM.position.set(A.x, A.y + Math.sin(S.time * 5) * .06, A.z); A.bikeM.rotation.set(0, A.face, clamp(angDiff(A.face, Math.atan2(mx, mz)) * .4, -.4, .4)); if (A.spd > 2) part(A.x - Math.sin(A.face) * 1.4, A.y + .5, A.z - Math.cos(A.face) * 1.4, rnd(-1, 1), .5, rnd(-1, 1), .4, 1.2, 0x40c0ff); }
}

/* ---------- enemies ---------- */
export function spawn(type, x, z, o = {}) {
  const T = EN[type], zone = o.zone ?? (S.dungeon ? S.dungeon.zone : zoneAt(x, z)), lv = o.lv || enemyLevel(zone), tier = S.p.tier, elite = o.elite, affix = elite ? pick(Object.keys(ELITE)) : null, sc = (elite ? 1.38 : rnd(.92, 1.1)) * (type === 'brute' ? .95 : 1), rig = Rig.get(type, ZONES[zone].tint, elite ? ELITE[affix][1] : 0, sc);
  const hp = 24 * 1.155 ** (lv - 1) * T.hp * (elite ? 4.5 : 1) * 1.6 ** tier, e = { type, x, z, hx: x, hz: z, y: height(x, z), hp, max: hp, lv, dmg: 10.5 * 1.098 ** (lv - 1) * T.dmg * (elite ? 1.35 : 1) * 1.28 ** tier, spd: T.spd * (affix === 'swift' ? 1.45 : 1), r: T.r * sc, h: rig.spec.h * sc, mass: T.r * T.r * 3 * (elite ? 2 : 1), blood: T.blood, rig, face: rnd(TAU), elite, affix, cd: rnd(.3, 1.4), stun: 0, frozen: 0, slow: 0, stag: 0, wind: 0, aggro: !!o.aggro, ev: o.ev, spawnT: o.rise ? .7 : 0, name: elite ? `${ELITE[affix][0]} ${T.name}` : T.name };
  if (o.rise) { decal(x, z, 2.4, 0x5a0206, 1); burst(x, e.y + .3, z, 10, 0x6a1010, 4, 1, .6, { solid: 1, a: .7 }); } S.enemies.push(e); return e;
}
export function spawnBoss(zone, x, z) {
  const B = BOSSES[zone], lv = Math.max(enemyLevel(zone), ZONES[zone].lv[0] + 1), sc = [2, 2.5, 1, 1.75, 2.1][zone], rig = Rig.get(B.form === 'colossus' ? 'colossus' + zone : B.form, 0, ZONES[zone].rim, sc), hp = 24 * 1.155 ** (lv - 1) * B.hp * 1.6 ** S.p.tier;
  const e = { type: 'brute', boss: true, form: B.form, B, x, z, hx: x, hz: z, y: height(x, z), hp, max: hp, lv, dmg: 10.5 * 1.098 ** (lv - 1) * 1.5 * 1.28 ** S.p.tier, spd: B.form === 'maw' ? 1.2 : 3.6, r: B.form === 'colossus' ? 1.7 : 2, h: rig.spec.h * sc, mass: 99, blood: B.blood, rig, face: 0, cd: 1.5, stun: 0, frozen: 0, slow: 0, stag: 0, wind: 0, aggro: false, mi: 0, spawnT: 0, name: B.name }; S.enemies.push(e); return e;
}
const eshot = (e, a, sp, o = {}) => S.shots.push({ x: e.x + Math.sin(a) * e.r, z: e.z + Math.cos(a) * e.r, y: e.y + 1.2, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, size: .34, color: 0xff3a1c, life: 3, r: .4, dmg: e.dmg * .8, ...o });
const boom = (e, x, z, r, t, c, m = 1, f) => { teleCircle(x, z, r, t, c); after(t, () => { if (e.dead) return; flash(x, z, r * 1.2, .35, c); ring(x, z, r, .3, c); burst(x, groundY(x, z) + .4, z, 16, c, r * 3, .9, .4); sfx('slam'); if (d2({ x, z }, A) < 14) view.shake = Math.max(view.shake, .3); if (Math.hypot(A.x - x, A.z - z) < r + .2) hitPlayer(e.dmg * m, { x, z }); f?.(); }); };
function charge(e, a, len, w, wind, sp) { teleLine(e.x, e.z, a, len, w, wind); e.act = { t: 0, wind, a, len, sp, w, hit: 0 }; e.cd = 9; }
function boss(e, dt, d, a) {
  if (e.act || e.stag > 0) return; const rage = e.hp < e.max * .5, B = e.B; if ((e.cd -= dt * (rage ? 1.35 : 1)) > 0) { if (e.cd < .3) e.wind = 1 - e.cd / .3; return; } const mv = B.moves[e.mi++ % B.moves.length], C = ZONES[S.dungeon?.zone ?? 0].rim; e.rig.atk = 1; e.wind = 0; e.cd = 2.5;
  if (mv === 'slam') { for (let i = 0; i < (rage ? 4 : 3); i++) after(i * .55, () => { if (!e.dead && !(e.stag > 0)) { e.rig.atk = 1; boom(e, i ? A.x + A.spd * Math.sin(A.face) * .4 : e.x + Math.sin(a) * 3, i ? A.z + A.spd * Math.cos(A.face) * .4 : e.z + Math.cos(a) * 3, 3.7, .85, 0xff3010, 1.3); } }); e.cd = 3.6; }
  if (mv === 'charge') charge(e, a, 17, e.r * 2, .8, 27);
  if (mv === 'radial') { for (let w = 0; w < (rage ? 4 : 3); w++) after(w * .5, () => { if (e.dead || e.stag > 0) return; sfx('zap'); for (let i = 0; i < 16; i++) eshot(e, i / 16 * TAU + w * .2, 8, { color: C }); }); e.cd = 3.2; }
  if (mv === 'spiral') { for (let w = 0; w < 34; w++) after(w * .085, () => { if (e.dead || e.stag > 0) return; for (let i = 0; i < (rage ? 4 : 3); i++) eshot(e, i / (rage ? 4 : 3) * TAU + w * .24, 7.5, { color: C, size: .3 }); if (w % 3 === 0) sfx('zap'); }); e.cd = 4.6; }
  if (mv === 'lines') { const n = rage ? 9 : 7; for (let i = 0; i < n; i++) { const q = a + (i - (n - 1) / 2) * .42; teleLine(e.x, e.z, q, 18, 1.5, 1.05); after(1.05, () => { if (e.dead || e.stag > 0) return; for (let k = 1; k < 13; k++) burst(e.x + Math.sin(q) * k * 1.4, e.y + .5, e.z + Math.cos(q) * k * 1.4, 2, C, 3, 1.300, .35); const dx = A.x - e.x, dz = A.z - e.z, f = dx * Math.sin(q) + dz * Math.cos(q); if (f > 0 && f < 18 && Math.abs(dx * Math.cos(q) - dz * Math.sin(q)) < 1.05) hitPlayer(e.dmg * 1.3, e); if (!i) { sfx('boom'); view.shake = .4; } }); } e.cd = 3; }
  if (mv === 'rain') { for (let i = 0; i < (rage ? 15 : 10); i++) after(i * .22, () => { if (!e.dead && !(e.stag > 0)) boom(e, A.x + rnd(-4, 4) * (i % 3 ? 1 : .1), A.z + rnd(-4, 4) * (i % 3 ? 1 : .1), 2.2, .9, e.B.form === 'maw' ? 0xb0ff30 : 0xff3010, .9); }); e.cd = 4.4; }
  if (mv === 'adds') { sfx('roar'); view.shake = .4; const n = S.enemies.filter(q => !q.dead).length < 9 ? 4 : 0; for (let i = 0; i < n; i++) { const q = i / n * TAU, x = e.x + Math.cos(q) * 4, z = e.z + Math.sin(q) * 4; if (!blocked(x, z)) spawn(i % 2 ? 'husk' : 'scrapjaw', x, z, { aggro: 1, rise: 1 }); } e.cd = 2; }
}
export function updateEnemies(dt) {
  const L = S.enemies;
  for (let i = L.length - 1; i >= 0; i--) {
    const e = L[i]; if (e.dead) { L.splice(i, 1); continue; } const T = EN[e.type], dx = A.x - e.x, dz = A.z - e.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
    if (!S.dungeon && d > (S.fp ? 88 : 58) && !e.ev) { e.rig.release(); L.splice(i, 1); continue; } if (S.dungeon && d > (S.fp ? 56 : 40) && !e.aggro) { e.rig.root.visible = false; continue; } e.rig.root.visible = true;
    if (e.spawnT > 0) { e.spawnT -= dt; e.rig.pose(dt, e.x, e.y - e.spawnT * e.h * 1.3, e.z, e.face, 0, { zombie: 1 }); continue; }
    for (const k of ['stun', 'frozen', 'slow']) e[k] = Math.max(0, e[k] - dt); const off = e.stun > 0 || e.frozen > 0;
    if (e.stag > 0) { e.stag -= dt; if (!S.exec && Math.random() < dt * 14) spray(e.x, e.y + e.h * .6, e.z, rnd(-1, 1), rnd(-1, 1), 3, e.blood, 5); if (e.stag <= 0) e.hp = Math.max(e.hp, e.max * .14); }
    if (e.kx || e.kz) { move(e, e.kx * dt * 5, e.kz * dt * 5); const f = Math.max(0, 1 - dt * 9); e.kx *= f; e.kz *= f; if (Math.abs(e.kx) + Math.abs(e.kz) < .05) e.kx = e.kz = 0; }
    if (e.bleed) for (const b of e.bleed) if ((b.t -= dt) > 0 && Math.random() < dt * 26) { const c = Math.cos(e.face), s = Math.sin(e.face); part(e.x + c * b.x, e.y + b.y, e.z - s * b.x, c * b.x * 6 + rnd(-1, 1), rnd(1, 4), -s * b.x * 6 + rnd(-1, 1), .8, rnd(.16, .34), e.blood, { solid: 1, g: 18, blood: 1 }); }
    if (!e.aggro && !A.dead && d < (e.boss ? (S.fp ? 17 : 14) : S.fp ? 19 : 12) && sight(e.x, e.z, A.x, A.z)) { e.aggro = true; if (e.boss) { S.boss = e; sfx('roar'); view.shake = .7; hooks.banner(e.B.name, e.B.title); } else for (const q of L) if (d2(q, e) < 7) q.aggro = true; } if (e.boss && e.aggro) S.boss = e;
    let sp = 0; const ms = e.spd * (e.slow > 0 ? .55 : 1), legless = e.rig.hum && !e.rig.m.legL.visible && !e.boss, noArms = e.rig.hum && !e.rig.m.armR.visible;
    if (e.act) { const c = e.act; c.t += dt; if (e.stag > 0 || off) e.act = null; else if (c.t < c.wind) { e.face = c.a; e.wind = c.t / c.wind; } else { e.wind = 0; const go = c.sp * dt; const ox = e.x, oz = e.z; move(e, Math.sin(c.a) * go, Math.cos(c.a) * go); c.len -= go; sp = 9; part(e.x, e.y + .4, e.z, rnd(-2, 2), 1, rnd(-2, 2), .5, 1.6, 0x4a3830, { solid: 1, a: .5 }); if (!c.hit && d < c.w * .5 + .9) { c.hit = 1; hitPlayer(e.dmg * 1.25, e); } if (c.len <= 0 || Math.hypot(e.x - ox, e.z - oz) < go * .3) { e.act = null; e.cd = e.boss ? 1.6 : T.cd; if (e.boss && c.len > 1) { view.shake = .7; sfx('slam'); } } } }
    else if (!off && !(e.stag > 0) && e.aggro && !A.dead && !S.exec) {
      if (!e.wind || e.boss) e.face += angDiff(e.face, a) * Math.min(1, dt * 7); let go = 0; const los = sight(e.x, e.z, A.x, A.z);
      if (e.boss) { boss(e, dt, d, a); go = d > 4.5 ? 1 : 0; if (d < e.r + 1.5 && (e.mt = (e.mt || 0) - dt) < 0) { e.mt = 1.6; e.rig.atk = 1; boom(e, A.x, A.z, 1.8, .45, 0xff3010, .9); } }
      else {
        e.cd -= dt; const reach = T.reach * (e.rig.scale) + (S.fp ? .5 : 0), ai = noArms && T.ai !== 'lob' ? 'melee' : T.ai;
        if (e.wind > 0) { e.wind += dt / e.wt; if (e.wind >= 1) { e.wind = 0; e.rig.atk = 1; e.cd = T.cd * rnd(.8, 1.2); e.go?.(); } }
        else if (ai === 'melee') { go = d > reach * .8 ? 1 : 0; if (d < reach + .3 && e.cd <= 0) { e.wind = .01; e.wt = .32; e.go = () => { sfx('swing'); if (d2(e, A) < reach + .9) hitPlayer(e.dmg, e); }; } }
        else if (ai === 'ranged') { go = d > T.reach || !los ? 1 : d < 5 ? -.7 : 0; if (d < T.reach + 2 && los && e.cd <= 0) { e.wind = .01; e.wt = .45; e.go = () => { sfx('shot'); for (let k = 0; k < 3; k++) after(k * .11, () => !e.dead && eshot(e, Math.atan2(A.x - e.x, A.z - e.z) + rnd(-.07, .07), 12)); }; } }
        else if (ai === 'lob') { go = d > T.reach || !los ? 1 : d < 5 ? -.6 : 0; if (d < T.reach + 1 && los && e.cd <= 0) { e.wind = .01; e.wt = .5; e.go = () => { const x = A.x + Math.sin(A.face) * A.spd * .5, z = A.z + Math.cos(A.face) * A.spd * .5; sfx('squelch'); lob(e.x, e.y + 1.8, e.z, x, z, 1, 0xb0ff30, () => { }); boom(e, x, z, 2.2, 1, 0xa0f020, 1, () => { decal(x, z, 4.4, 0x6a8a10); S.fields.push({ x, z, r: 2, t: 3.5, tick: 0, fn(f, dt) { if (Math.random() < .3) part(x + rnd(-1.6, 1.6), groundY(x, z) + .2, z + rnd(-1.6, 1.6), 0, 1.5, 0, .5, .6, 0xb0ff30); if ((f.tick -= dt) < 0 && d2(f, A) < 2) { f.tick = .5; hitPlayer(e.dmg * .25); } } }); }); }; } }
        else if (ai === 'brute') { go = d > reach * .7 ? 1 : 0; if (d < reach + .8 && e.cd <= 0) { e.wind = .01; e.wt = .8; const x = e.x + Math.sin(a) * 2, z = e.z + Math.cos(a) * 2; teleCircle(x, z, 3.1, .8); e.go = () => { sfx('slam'); view.shake = Math.max(view.shake, .4); ring(x, z, 3.1, .35, 0xff6030); burst(x, groundY(x, z) + .3, z, 14, 0x4a3830, 8, 1.4, .6, { solid: 1, a: .7 }); if (Math.hypot(A.x - x, A.z - z) < 3.2) hitPlayer(e.dmg, e); }; } }
        else if (ai === 'charge') { go = d > 3 ? 1 : 0; if (d < T.reach && los && e.cd <= 0) { charge(e, a, Math.min(9, d + 2.5), 1.3, .5, 22); } else if (d < 1.9 && e.cd > .5) { e.mt = (e.mt || 0) - dt; if (e.mt < 0) { e.mt = 1.1; e.rig.atk = 1; hitPlayer(e.dmg * .5, e); } } }
        if (e.affix === 'arcing' && (e.ac = (e.ac ?? 3) - dt) < 0) { e.ac = 4; for (let k = 0; k < 10; k++) eshot(e, k / 10 * TAU, 7, { color: 0x60b0ff, dmg: e.dmg * .6 }); sfx('zap'); }
      }
      if (go) { sp = ms * go * (legless ? .35 : 1); let ga = a; if (S.dungeon && !los) { e.side ||= pick([-1, 1]); if (Math.random() < dt * .5) e.side *= -1; ga += e.side * .6; } const ox = e.x, oz = e.z; move(e, Math.sin(ga) * sp * dt, Math.cos(ga) * sp * dt); if (Math.hypot(e.x - ox, e.z - oz) < Math.abs(sp) * dt * .4) move(e, Math.cos(a) * (e.side || 1) * Math.abs(sp) * dt, -Math.sin(a) * (e.side || 1) * Math.abs(sp) * dt); sp = Math.abs(sp); }
    } else if (!e.aggro && !e.boss) { if ((e.idle = (e.idle ?? rnd(3)) - dt) < 0) { e.idle = rnd(2, 5); e.wa = rnd(TAU); } if (e.idle > 2.5) { e.face += angDiff(e.face, e.wa || 0) * dt * 4; sp = 1.1; move(e, Math.sin(e.face) * dt, Math.cos(e.face) * dt); } }
    for (let j = 0; j < i; j++) { const q = L[j]; if (q.dead) continue; const X = e.x - q.x, Z = e.z - q.z, m = (e.r + q.r) * .85; if (Math.abs(X) > m || Math.abs(Z) > m) continue; const D = Math.hypot(X, Z) || .01; if (D < m) { const k = (m - D) / D * .5; if (!e.boss) move(e, X * k, Z * k); if (!q.boss) move(q, -X * k, -Z * k); } }
    const gap = S.fp ? e.r * 1.3 + (e.boss ? 1.7 : 1.05) : e.r + .4; if (d < gap && !A.leap && !(A.dodge > 0) && !S.exec) { const k = (gap - d) / (d || 1); move(A, dx * k * .6, dz * k * .6); }
    if (!S.dungeon) { const h = Math.hypot(e.x, e.z); if (h < HAVEN_R + 4) { e.x *= (HAVEN_R + 4) / h; e.z *= (HAVEN_R + 4) / h; } }
    if (S.dungeon || Math.hypot(e.x, e.z) > 0) e.y = lerp(e.y, height(e.x, e.z), Math.min(1, dt * 12)); e.rig.blood((1 - e.hp / e.max) * .95); e.rig.pose(dt, e.x, e.y, e.z, e.face, off ? 0 : sp, { wind: e.wind, zombie: e.type === 'husk', frozen: e.frozen > 0, stag: e.stag > 0, lean: e.stag > 0 ? .45 : 0, rate: 3.4 });
  }
}

/* ---------- projectiles, turrets, timed effects ---------- */
export function updateShots(dt) {
  for (let i = S.timers.length - 1; i >= 0; i--) if ((S.timers[i].t -= dt) <= 0) { const [t] = S.timers.splice(i, 1); t.fn(); }
  for (let i = S.fields.length - 1; i >= 0; i--) { const f = S.fields[i]; f.t -= dt; f.fn(f, dt); if (f.t <= 0) { S.fields.splice(i, 1); f.end?.(); } }
  for (let i = S.turrets.length - 1; i >= 0; i--) { const t = S.turrets[i]; t.t -= dt; const e = near(t, 13, 1)[0]; if (e) { const a = Math.atan2(e.x - t.x, e.z - t.z); t.m.rotation.y = a; if ((t.cd -= dt) < 0) { t.cd = .17; shoot({ x: t.x + Math.sin(a), z: t.z + Math.cos(a), y: groundY(t.x, t.z) + 1.2, vx: Math.sin(a) * 32, vz: Math.cos(a) * 32, m: t.dm, D: t.D, long: 3, size: .22, life: .5, r: .45 }); sfx('shot'); } } if (t.t <= 0) { scene.remove(t.m); S.turrets.splice(i, 1); burst(t.x, groundY(t.x, t.z) + 1, t.z, 14, 0xff8030, 6, .8, .5); } }
  for (let i = S.shots.length - 1; i >= 0; i--) {
    const s = S.shots[i]; s.life -= dt; let gone = s.life <= 0;
    if (s.home) { let b = null, bd = s.home; for (const e of S.enemies) { if (e.dead || e.spawnT > 0 || s.hit?.has(e)) continue; const d = d2(e, s); if (d < bd) { bd = d; b = e; } } if (b) { const sp = Math.hypot(s.vx, s.vz), a = Math.atan2(s.vx, s.vz), n = a + clamp(angDiff(a, Math.atan2(b.x - s.x, b.z - s.z)), -dt * 9, dt * 9); s.vx = Math.sin(n) * sp; s.vz = Math.cos(n) * sp; } }
    s.x += s.vx * dt; s.z += s.vz * dt; if (s.up) s.up(dt); else if (s.vy !== undefined) { s.y += s.vy * dt; if (s.home) { const e = near(s, s.home, 1)[0]; if (e) s.vy = lerp(s.vy, (e.y + e.h * .5 - s.y) * 7, Math.min(1, dt * 9)); } if (s.y < groundY(s.x, s.z) + .05) { gone = true; burst(s.x, s.y + .1, s.z, 4, s.color, 4, .3, .2); burst(s.x, s.y + .1, s.z, 3, 0x6a5a4c, 2, 1, .5, { solid: 1, a: .5 }); } } else { const gy = groundY(s.x, s.z) + (S.fp ? 1.55 : 1.1); s.y = lerp(s.y, gy, Math.min(1, dt * 6)); } if (s.trail) part(s.x, s.y, s.z, 0, 0, 0, .3, .8, s.trail);
    if (!s.ghost && !gone) {
      if (blocked(s.x, s.z)) { gone = true; burst(s.x, s.y, s.z, 5, s.color, 4, .4, .25); }
      else if (s.friendly) for (const e of S.enemies) { if (e.dead || e.spawnT > 0 || s.hit?.has(e) || d2(e, s) > e.r + s.r || (s.vy !== undefined && s.y > e.y + e.h * 1.15 + .3)) continue; hurt(e, s.m, { from: { x: s.x - s.vx * .1, z: s.z - s.vz * .1 }, kb: 2.5, ...s.D }); (s.hit ||= new Set()).add(e); burst(s.x, s.y, s.z, 4, s.color, 4, .5, .2); if (s.chain) { let o = e; const seen = new Set([e]); for (let k = 0; k < s.chain; k++) { const q = near(o, 6).find(q => !seen.has(q)); if (!q) break; seen.add(q); bolt(o.x, o.y + 1, o.z, q.x, q.y + 1, q.z, 0xb090ff); hurt(q, s.m * .6, { from: o, ...s.D }); o = q; } } if (!s.pierce || s.hit.size > s.pierce) { gone = true; break; } }
      else if (!A.dead && d2(s, A) < s.r + .45 && !(A.dodge > 0) && !A.leap) { hitPlayer(s.dmg, s); gone = true; }
    }
    if (gone) { S.shots.splice(i, 1); s.end?.(); }
  }
  drawShots(S.shots); updateDrops(dt);
}

/* ---------- landmarks and interaction ---------- */
const live = new Map();
export function addProp(kind, x, z, o) { const m = new THREE.Mesh(POI_GEO[kind](), propMat); m.castShadow = true; m.position.set(x, height(x, z), z); m.rotation.y = kind === 'camp' || kind === 'totem' ? 0 : Math.PI / 4; scene.add(m); live.set(o.id, { ...o, x, z, m }); }
const done = p => p.type === 'chest' ? S.p.chests.includes(p.id) : p.type === 'beacon' ? S.p.beacons.includes(p.idx) : p.type === 'shrine' ? S.time < (S.used?.[p.id] || 0) : false;
export function updatePois() {
  if (!S.dungeon) for (const p of POIS) { const d = d2(p, A), l = live.get(p.id); if (d < (S.fp ? 88 : 46) && !l) { const m = new THREE.Mesh(POI_GEO[p.type](p.type === 'chest' ? done(p) : p.type === 'shrine' ? !done(p) : p.type === 'beacon' ? done(p) : 0), propMat); m.castShadow = m.receiveShadow = true; m.position.set(p.x, height(p.x, p.z), p.z); m.rotation.y = Math.PI / 4; scene.add(m); live.set(p.id, { ...p, m }); if (p.type === 'camp' && S.time > (S.used?.[p.id] || 0)) { (S.used ||= {})[p.id] = S.time + 600; const n = 5 + irnd(0, 3); for (let i = 0; i < n; i++) spawn(pick(MIX[p.zone]), p.x + Math.cos(i * 6.28 / n) * 4.5, p.z + Math.sin(i * 6.28 / n) * 4.5, { elite: i < 1 }); } } else if (d > (S.fp ? 100 : 60) && l) { scene.remove(l.m); live.delete(p.id); } }
  let best = null, bd = 4.2; for (const l of live.values()) { if (l.type === 'camp' || l.type === 'totem' || (l.type === 'beacon' && done(l) && l.idx) || (l.type === 'chest' && done(l)) || (l.type === 'shrine' && done(l))) continue; const d = d2(l, A) - (l.type === 'vault' ? 1.5 : 0); if (d < bd) { bd = d; best = l; } }
  if (!S.dungeon) for (const n of S.npcs) { const d = d2(n, A); if (d < 3.4 && d < bd + 1) { bd = d - 1; best = n; } n.rig.pose(1 / 60, n.x, height(n.x, n.z), n.z, d < 7 ? Math.atan2(A.x - n.x, A.z - n.z) : n.f, 0); }
  S.near = best && best.id === 'b0' ? null : best;
}
function regeo(l, arg) { l.m.geometry = POI_GEO[l.type](arg); }
export function clearLive() { for (const l of live.values()) scene.remove(l.m); live.clear(); }
const BUFFS = { fury: 'Frenzy: +30% attack speed', might: 'Carnage: +40% damage', keen: 'Precision: +25% critical chance', stone: 'Iron Flesh: half damage taken', swift: 'Fleet: +35% movement' };
export function interact() {
  const n = S.near; if (!n || A.dead) return; const p = S.p;
  if (n.npc) return hooks.panel(n.npc);
  if (n.type === 'vault') return enterDungeon(n.zone);
  if (n.type === 'exit') { return leaveDungeon(); }
  if (n.type === 'beacon') { p.beacons.push(n.idx); regeo(n, true); sfx('level'); ring(n.x, n.z, 9, .9, 0xff7040); burst(n.x, height(n.x, n.z) + 4, n.z, 50, 0xff6030, 9, 1, 1); hooks.banner(n.name, 'Beacon lit. You can travel here from the map.'); const q = QUESTS[p.quest]; if (q?.t === 'beacon' && q.z === n.zone) questDone(); hooks.save(); }
  if (n.type === 'chest') { p.chests.push(n.id); regeo(n, true); openChest(n.x, n.z, 1); hooks.save(); }
  if (n.type === 'dchest') { n.m.geometry = POI_GEO.chest(true); live.delete(n.id); S.dungeon.junk.push(n.m); openChest(n.x, n.z, 2); }
  if (n.type === 'shrine') { (S.used ||= {})[n.id] = S.time + 240; regeo(n, false); const b = pick(Object.keys(BUFFS)); A.buff = b; A.buffT = 45; A.hp = Math.min(A.st.H, A.hp + A.st.H * .3); sfx('level'); hooks.toast(BUFFS[b], '#ff6a70'); spray(n.x, height(n.x, n.z) + 1.6, n.z, 0, 0, 30, 0xb0060c, 6); ring(A.x, A.z, 4, .6, 0xff2040); }
}
function openChest(x, z, luck) { sfx('boom'); burst(x, height(x, z) + 1, z, 30, 0xffc040, 7, .8, .7); const lv = Math.max(1, S.dungeon ? enemyLevel(S.dungeon.zone) : enemyLevel(zoneAt(x, z))); for (let i = 0; i < 3; i++) dropItem(x, z, rollItem(lv, S.p.cls, { luck: luck * 1.5 + S.p.tier * .5, min: i ? 0 : 1 })); dropOrb(x, z, 'scrap', 25 + lv * 9); if (Math.random() < .22) { hooks.toast('Ambush!', '#ff5040'); for (let i = 0; i < 6; i++) { const a = i * 1.05, X = x + Math.cos(a) * 6, Z = z + Math.sin(a) * 6; if (!blocked(X, Z)) spawn(pick(MIX[S.dungeon?.zone ?? zoneAt(x, z)]), X, Z, { aggro: 1, rise: 1 }); } } }
export function enterDungeon(zone) {
  if (S.event) endEvent(); const p = S.p, back = { x: A.x, z: A.z + 3 }; clearFoes(); clearLive(); S.dungeon = { zone, map: null }; const D = makeDungeon(zone, irnd(1, 1e9)); S.dungeon = Object.assign(D, { back, junk: [] }); const r0 = D.rooms[0]; A.x = r0.wx; A.z = r0.wz; A.y = 0; A.safe = null; A.bike = false; A.inv = 1.5; look.yaw = Math.atan2(D.rooms[1].wx - r0.wx, D.rooms[1].wz - r0.wz); look.pitch = -.03; view.x = undefined; S.zone = zone; atmosphere(0, zone, true, true); sfx('portal');
  addProp('portal', r0.wx - Math.sin(look.yaw) * 4.5, r0.wz - Math.cos(look.yaw) * 4.5, { id: 'exit0', type: 'exit', name: 'Leave the vault' });
  D.rooms.forEach((r, i) => { if (!i) return; if (i === D.last) { spawnBoss(zone, r.wx, r.wz); return; } const n = clamp(Math.round(r.w * r.h / 6), 3, 8), el = Math.random() < .42; for (let k = 0; k < n; k++) spawn(pick(MIX[zone]), r.x0 + rnd(.5, r.W - .5), r.z0 + rnd(.5, r.H - .5), { elite: el && !k }); if (i % 3 === 1) addProp('chest', r.wx, r.wz, { id: 'dc' + i, type: 'dchest', name: 'Open' }); });
  const P = POIS.find(q => q.id === 'v' + zone); hooks.banner(P.name, `Level ${enemyLevel(zone)} vault`); hooks.save();
}
export function leaveDungeon(silent) { if (!S.dungeon) return; const b = S.dungeon.back; clearFoes(); clearLive(); S.dungeon.junk.forEach(m => scene.remove(m)); clearDungeon(); S.dungeon = null; if (silent) return; A.x = b.x; A.z = b.z; stream(A.x, A.z, true); A.y = height(A.x, A.z); view.x = undefined; S.zone = zoneAt(A.x, A.z); atmosphere(0, S.zone, false, true); sfx('portal'); A.inv = 1.5; hooks.save(); }

/* ---------- world director: packs and blood rites ---------- */
let dirT = 1;
export function endEvent() { const l = live.get('event'); if (l) { scene.remove(l.m); live.delete('event'); } S.event = null; S.nextEv = S.time + rnd(80, 130); }
export function director(dt) {
  if (S.dungeon || A.dead) return; const h = Math.hypot(A.x, A.z), zone = zoneAt(A.x, A.z);
  if (zone !== S.zone) { S.zone = zone; newZone(zone); hooks.banner(ZONES[zone].name, `Level ${ZONES[zone].lv[0]}–${zone === 4 ? '60' : ZONES[zone].lv[1]}`); }
  if ((dirT -= dt) < 0) { dirT = 1.1; const n = S.enemies.filter(e => !e.ev && !e.dead).length; if (h > HAVEN_R + 8 && n < (S.fp ? 20 : A.bike ? 9 : 15)) { const a = (A.spd > 1 && Math.random() < .75 ? A.face : rnd(TAU)) + rnd(-.8, .8), r = S.fp ? rnd(50, 62) : rnd(25, 32), x = A.x + Math.sin(a) * r, z = A.z + Math.cos(a) * r, H = Math.hypot(x, z); if (H > HAVEN_R + 18 && H < 540) { const zn = zoneAt(x, z), k = irnd(3, 6), el = Math.random() < .11, main = pick(MIX[zn]); for (let i = 0; i < k; i++) { const t = Math.random() < .55 ? main : pick(MIX[zn]); if (t === 'brute' && i > 1) continue; spawn(t, x + rnd(-3.5, 3.5), z + rnd(-3.5, 3.5), { elite: el && !i }); } } } }
  S.nextEv ??= S.time + 70; const E = S.event;
  if (!E && S.time > S.nextEv && h > 70) { const a = rnd(TAU), x = A.x + Math.cos(a) * 34, z = A.z + Math.sin(a) * 34; if (Math.hypot(x, z) > 60 && Math.hypot(x, z) < 530 && POIS.every(q => d2(q, { x, z }) > 14)) { S.event = { x, z, wave: 0, left: 0, t: 90 }; addProp('totem', x, z, { id: 'event', type: 'totem' }); hooks.toast('A Blood Rite has begun nearby', '#ff4050'); sfx('roar'); } else S.nextEv = S.time + 5; }
  if (E) { const d = d2(E, A); if (!E.on) { E.t -= dt; if (d < 11) { E.on = true; hooks.banner('Blood Rite', 'Survive three waves'); } else if (E.t < 0 || d > 80) endEvent(); }
    else if (d > 45) { hooks.toast('The rite went cold', '#c8a8a0'); for (const e of S.enemies) e.ev = 0; endEvent(); }
    else if (E.left <= 0) { if (E.wave >= 3) { goreBlast(E.x, E.z, height(E.x, E.z) + 2, 2.6, 0xb0060c); view.shake = .8; sfx('boom'); const lv = enemyLevel(zone); for (let i = 0; i < 4; i++) dropItem(E.x, E.z, rollItem(lv, S.p.cls, { min: i ? 1 : 2, luck: 3 + S.p.tier })); dropOrb(E.x, E.z, 'scrap', 40 + lv * 14); gainXp(xpNeed(S.p.lv) * .15); hooks.banner('Rite broken', 'Take what spills out'); endEvent(); } else { E.wave++; const n = 5 + E.wave * 2; for (let i = 0; i < n; i++) { const a = i / n * TAU; spawn(pick(MIX[zone]), E.x + Math.cos(a) * 7, E.z + Math.sin(a) * 7, { aggro: 1, rise: 1, ev: 1, elite: E.wave === 3 && i < 2 }); } E.left = n; hooks.toast(`Wave ${E.wave} of 3`, '#ff6a50'); sfx('roar'); } } }
}
export function initNpcs() { S.npcs = [{ npc: 'ila', name: 'Commander Ila', role: 'Orders', x: -4.5, z: -6.5, f: .8, c: 0x7a2018 }, { npc: 'forge', name: 'Dross', role: 'Forge', x: 9, z: -6.4, f: -.4, c: 0x5b4a3a }, { npc: 'shop', name: 'Vex', role: 'Trader', x: 11.500, z: 5.500, f: -1.6, c: 0x3f5a5c }].map(n => ({ ...n, rig: Rig.get('npc', n.c, 0) })); }
/* where the current objective is, for the compass arrow */
export function objective() {
  const p = S.p, q = QUESTS[p.quest]; if (S.dungeon) { const b = S.enemies.find(e => e.boss); return b ? { x: b.hx, z: b.hz } : S.dungeon.cleared ? { x: S.dungeon.rooms[S.dungeon.last].wx, z: S.dungeon.rooms[S.dungeon.last].wz - 4 } : null; } if (!q) return null;
  if (q.t === 'talk') return S.npcs[0]; if (q.t === 'beacon') return POIS.find(o => o.id === 'b' + q.z); if (q.t === 'vault') return POIS.find(o => o.id === 'v' + q.z); if (S.zone === q.z && Math.hypot(A.x, A.z) > 50) return null; return q.z === 0 ? { x: 30, z: -70 } : POIS.find(o => o.id === 'b' + q.z);
}
export { DX, project };
