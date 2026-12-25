// Boot, saves, input and the main loop.
import { renderer, scene, camera, view, resize, renderFrame, grade, camUpdate, fxUpdate, clamp, YAW, TAU, audioInit, audio, setSound, sfx, decal, goreBlast } from './engine.js';
import { S, CLASSES, ICON, STORY, ENDING, newPlayer } from './data.js';
import { dread, setRig, resetDread } from './horror.js';
import { dreadEnv, stream, atmosphere, zoneAt, newZone, height, buildHaven } from './world.js';
import { load, model, tex } from './char.js';
import { Rig, KIND } from './models.js';
import { look, turn, camYaw, fpCam, setView, setHands, assist } from './fps.js';
import { A, hooks, spawnPlayer, clearFoes, clearLive, leaveDungeon, updatePlayer, updateEnemies, updateShots, updatePois, director, useSkill, dodge, potion, interact, staggered, execute, respawn, initNpcs, spawn } from './actors.js';
import { $, ui, uiInit, uiStart, resizeOv, hud, openPanel, closePanel } from './ui.js';

/* ---------- saves: this browser first, plus the player's private cloud copy when signed in ---------- */
const KEY = 'cinder-reach-v1'; let store = { saves: {}, sound: true };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.saves) store = s; } catch { }
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { } };
const cloud = { db: null, base: '', busy: false, dirty: new Set(), t: 0 };
function save() { if (!S.p || S.mode !== 'play') return; const c = S.p.cls, p = { ...S.p }; if (S.dungeon?.back) { p.x = S.dungeon.back.x; p.z = S.dungeon.back.z; } store.saves[c] = { at: Date.now(), p: JSON.parse(JSON.stringify(p)) }; store.sound = audio.on; store.fp = S.fp; store.sens = look.sens; write(); cloud.dirty.add(c); }
async function push() { if (!cloud.db || cloud.busy || !cloud.dirty.size) return; cloud.busy = true; const [c] = cloud.dirty; cloud.dirty.delete(c); const s = store.saves[c]; try { await cloud.db.doc(cloud.base + c).set({ at: s ? s.at : Date.now(), json: s ? JSON.stringify(s.p) : '' }); } catch { } cloud.busy = false; }
async function pull() {
  try {
    const db = await window.claude?.use('db'), user = db && await window.claude.use('user'), id = user && await user.id(); if (!id) return; const base = `data/users/${id}/`;
    for (const c of Object.keys(CLASSES)) { const s = await db.doc(base + c).get(); if (!s.exists) { if (store.saves[c]) cloud.dirty.add(c); continue; } const d = s.data(), l = store.saves[c]; if (d.json && d.at > (l?.at || 0) && !(S.mode === 'play' && S.p?.cls === c)) { store.saves[c] = { at: d.at, p: JSON.parse(d.json) }; write(); } else if (l && l.at > d.at) cloud.dirty.add(c); }
    cloud.db = db; cloud.base = base; if (S.mode === 'title') classCards();
  } catch { }
}
hooks.save = save;

/* ---------- title ---------- */
function classCards() {
  $('#tag').textContent = 'Choose who does the killing'; const C = $('#classes'); C.innerHTML = '';
  for (const [k, c] of Object.entries(CLASSES)) { const s = store.saves[k], b = document.createElement('button'); b.className = 'cls'; b.style.setProperty('--c', c.css); b.innerHTML = `<span class="ic">${ICON[c.skills[0].icon]}</span><b>${c.name}</b><u>${s ? 'Continue, level ' + Number(s.p.lv) : 'New'}</u><small>${c.blurb}</small>`; b.onclick = () => start(k); C.append(b); }
}
function toTitle() { save(); leaveDungeon(true); S.mode = 'title'; $('#hud').hidden = true; $('#title').hidden = false; clearFoes(); clearLive(); if (A) { A.rig.root.visible = false; if (A.bikeM) A.bikeM.visible = false; } scene_title(); classCards(); }
function scene_title() { view.fp = false; setView(false); stream(0, 0, true); atmosphere(0, 0, false, true); view.x = undefined; for (const [x, z, s] of [[3, 9, 6], [-4, 6, 4], [6, 2, 5]]) decal(x, z, s); }
function start(k) {
  audioInit(); setSound(store.sound !== false); if (A) { leaveDungeon(true); clearFoes(); clearLive(); }
  const s = store.saves[k]; S.p = s ? { ...newPlayer(k), ...JSON.parse(JSON.stringify(s.p)) } : newPlayer(k); S.event = null; S.used = {}; S.nextEv = S.time + 70; view.fp = store.fp !== false; look.sens = store.sens || 1; setView(view.fp); setHands(k); look.yaw = S.p.quest ? Math.atan2(-S.p.x, -S.p.z) : -2.5; look.pitch = -.06; S.texts.length = S.splats.length = 0; stream(S.p.x, S.p.z, true); spawnPlayer(); view.x = undefined; S.zone = zoneAt(A.x, A.z); atmosphere(0, S.zone, false, true); newZone(S.zone);
  S.mode = 'play'; $('#title').hidden = true; $('#dead').hidden = true; uiStart(); sfx('portal'); resetDread(); if (!store.story) hooks.story(); if (!s) hooks.toast('Commander Ila wants you. Follow the arrow.', '#ffcf7a'); save();
}
let page = 0, pages = STORY;
const showPage = () => { const [a, b] = pages[page], el = $('#story'); el.hidden = false; el.innerHTML = ''; const h = document.createElement('h2'), p = document.createElement('p'), n = document.createElement('button'), s = document.createElement('button'); h.textContent = a; p.textContent = b; n.className = 'big'; n.textContent = page < pages.length - 1 ? 'Go on' : pages === STORY ? 'Pick up the saw' : 'Get up'; n.onclick = () => { sfx('heart'); ++page < pages.length ? showPage() : endStory(); }; s.className = 'skip'; s.textContent = 'Skip'; s.onclick = endStory; el.append(h, p, n, ...(page < pages.length - 1 ? [s] : [])); };
const endStory = () => { $('#story').hidden = true; if (ui.open === 'story') ui.open = null; store.story = 1; write(); last = performance.now(); };
hooks.story = end => { if (S.mode !== 'play') return; document.exitPointerLock?.(); held.fill(0); pages = end ? ENDING : STORY; page = 0; ui.open = 'story'; showPage(); }; ui.onStory = () => hooks.story();
ui.onTitle = toTitle; ui.onSound = () => { store.sound = audio.on; store.fp = S.fp; store.sens = look.sens; write(); };
ui.onReset = () => { const c = S.p.cls; S.mode = 'gone'; delete store.saves[c]; write(); cloud.dirty.add(c); push(); toTitle(); };
hooks.dead = () => { save(); setTimeout(() => { if (A.dead) $('#dead').hidden = false; }, 1700); };
$('#again').onclick = () => { $('#dead').hidden = true; respawn(); view.x = undefined; };

/* ---------- input ---------- */
const inp = { x: 0, z: 0 }, keys = {}, held = [0, 0, 0, 0], stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, St = $('#stick'), Kn = St.firstElementChild;
const glc = $('#gl'); let looker = null; const dragLook = e => { if (!S.fp || ui.open || S.mode !== 'play') return; if (document.pointerLockElement === glc) { if (e.pointerType === 'mouse') turn(e.movementX * .42, e.movementY * .42); return; } if (looker?.id !== e.pointerId) return; turn(e.clientX - looker.x, e.clientY - looker.y); looker.x = e.clientX; looker.y = e.clientY; };
glc.addEventListener('pointermove', dragLook); addEventListener('pointerup', e => { if (looker?.id === e.pointerId) looker = null; if (e.pointerType === 'mouse' && e.target === glc) held[0] = held[1] = 0; });
glc.addEventListener('pointerdown', e => { audioInit(); if (S.mode !== 'play') return; look.touch = e.pointerType !== 'mouse'; if (S.fp && e.pointerType === 'mouse') { if (document.pointerLockElement !== glc) glc.requestPointerLock?.()?.catch?.(() => { }); if (e.button === 0) { if (!attack()) held[0] = 1; } else held[1] = 1; looker = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; } if (S.fp && (stick.id !== null || e.clientX > innerWidth * .46)) { looker = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { glc.setPointerCapture(e.pointerId); } catch { } return; } if (stick.id !== null || e.clientX > innerWidth * .6) return; stick.id = e.pointerId; try { glc.setPointerCapture(e.pointerId); } catch { } stick.ox = clamp(e.clientX, 64, innerWidth); stick.oy = clamp(e.clientY, 64, innerHeight - 40); stick.x = stick.y = 0; Object.assign(St.style, { left: stick.ox - 62 + 'px', top: stick.oy - 62 + 'px', bottom: 'auto' }); });
glc.addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; let x = e.clientX - stick.ox, y = e.clientY - stick.oy; const l = Math.hypot(x, y), m = 52; if (l > m) { x *= m / l; y *= m / l; } stick.x = x / m; stick.y = y / m; Kn.style.transform = `translate(${x}px,${y}px)`; });
const drop = e => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; Kn.style.transform = ''; St.removeAttribute('style'); };
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) glc.addEventListener(t, drop);
const attack = () => { const e = staggered(); if (e) { execute(e); return true; } return false; };
const press = (el, down, up) => { el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); audioInit(); try { el.setPointerCapture(e.pointerId); } catch { } el.classList.add('held'); look.touch = e.pointerType !== 'mouse'; looker = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (S.mode === 'play' && !ui.open) down(); }); el.addEventListener('pointermove', dragLook); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, () => { el.classList.remove('held'); up?.(); }); };
document.querySelectorAll('[data-sk]').forEach((b, i) => press(b, () => { if (i === 0 && attack()) return; held[i] = 1; if (i) useSkill(i); }, () => { held[i] = 0; }));
const doDodge = () => { dodge(inp.x, inp.z); }; const doBike = () => { if (S.dungeon || A.dead) return; A.bike = !A.bike; sfx(A.bike ? 'portal' : 'dash'); };
press($('#dodge'), doDodge); press($('#pot'), potion); press($('#bike'), doBike); press($('#act'), interact);
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) return; const k = e.key.toLowerCase(); if (S.mode !== 'play') return; if (ui.open === 'story') { if (k === 'escape') endStory(); return; } if (k === 'escape') { ui.open ? closePanel() : openPanel('menu'); return; } if (ui.open) { if (k === 'i' || k === 'm') closePanel(); return; } if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault(); if (e.repeat) return; keys[k] = 1; if (k === 'j' && !attack()) held[0] = 1; if ('123'.includes(k)) held[+k] = 1; if (k === ' ') doDodge(); if (k === 'q') potion(); if (k === 'e') interact(); if (k === 'f') doBike(); if (k === 'i') openPanel('gear'); if (k === 'k') openPanel('skills'); if (k === 'm') openPanel('map'); });
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = 0; if (k === 'j') held[0] = 0; if ('123'.includes(k)) held[+k] = 0; });
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; held.fill(0); });
for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (!e.target.closest?.('.body,#title')) e.preventDefault(); }, { passive: false });

function readInput() {
  let x = stick.x + (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), y = stick.y + (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (l < .14) x = y = 0;
  const c = Math.cos(camYaw()), s = Math.sin(camYaw()); inp.x = x * c + y * s; inp.z = -x * s + y * c;
}

/* ---------- loop ---------- */
export function step(rdt) {
  readInput(); if (S.slowT > 0) { S.slowT -= rdt; if (S.slowT <= 0) S.slow = 1; } const dt = rdt * (S.slowT > 0 ? S.slow : 1); S.time += dt; S.p.played += rdt;
  if (!A.dead) for (let i = 3; i >= 0; i--) if (held[i]) useSkill(i);
  updatePlayer(dt, rdt, inp); updateEnemies(dt); updateShots(dt); updatePois(); director(dt); stream(A.x, A.z); atmosphere(dt, S.zone, !!S.dungeon);
  if (S.fp) { if (held[0] && A.tgt && !A.tgt.dead && !S.exec) assist(rdt, A.tgt, A); fpCam(rdt, A, view.x === undefined); } else camUpdate(rdt, A.x + (S.dungeon ? 0 : Math.sin(A.face) * Math.min(1.4, A.spd * .12)), A.y, A.z + (S.dungeon ? 0 : Math.cos(A.face) * Math.min(1.4, A.spd * .12)), view.x === undefined); fxUpdate(dt, A.x, A.z);
  if (S.fp) dread(dt, A, dreadEnv);
}
let last = 0, slowN = 0, fastN = 0, saveT = 0, tt = 0;
function frame(now) {
  requestAnimationFrame(frame); if (!ready) return; const raw = (now - last) / 1000, rdt = clamp(raw || .016, 0, .05); last = now; if (document.hidden) return;
  if (S.mode === 'play' && !ui.open) {
    step(rdt); hud(rdt); if (!S.exec && !(view.zoomTo === 1)) view.zoomTo = 1;
    if ((saveT += rdt) > 12) { saveT = 0; save(); if ((cloud.t += 12) > 40) { cloud.t = 0; push(); } }
    // drop resolution if the phone cannot keep up
    if (raw < .2) { if (raw > .024) slowN++; else slowN = Math.max(0, slowN - .5); if (slowN > 40 && view.pr > .8) { if (view.pr <= 1.25) view.lite = true; view.pr = Math.max(.8, view.pr - .25); slowN = 0; resize(); } }
  } else if (S.mode === 'title') { tt += rdt; S.time += rdt; for (const n of S.npcs) n.rig.pose(rdt, n.x, height(n.x, n.z), n.z, n.f, 0); camUpdate(rdt, Math.cos(tt * .06) * 7, 1, Math.sin(tt * .06) * 7, view.x === undefined); fxUpdate(rdt, view.x, view.z); } else return;
  if (A) grade.hurt.value = S.mode === 'play' ? A.hurtT * A.hurtT : 0; renderFrame(rdt);
}
const onSize = () => { resize(); resizeOv(); }; addEventListener('resize', onSize); addEventListener('orientationchange', () => setTimeout(onSize, 250));
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); push(); audio.ctx?.suspend().catch(() => { }); } else { last = performance.now(); if (audio.ctx && S.mode === 'play') audio.ctx.resume().catch(() => { }); } }); addEventListener('pagehide', save);
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); save(); hooks.toast('Graphics reset. Reload to continue.', '#ff8070'); });

onSize(); uiInit(); load.cb = () => { if (S.mode === 'title' && !ready) $('#tag').textContent = `Loading the wasteland… ${Math.round(load.done / load.total * 100)}%`; };
let ready = false; const names = [...new Set(Object.values(KIND).map(k => k.m)), 'rifle', 'corpse', 'corpse2', 'hive', 'acidtube', 'spiker', 'trapper', 'booster', 'barricade', 'v_saw', 'v_rifle', 'v_arms'];
try { await Promise.all(names.map(model)); } catch (e) { $('#tag').textContent = 'Some game files did not download. Check your connection and reload.'; throw e; }
for (const t of ['sand', 'dirt', 'snow', 'rock', 'f0', 'f1', 'f3', 'f4', 'w0', 'w1', 'w3', 'w4']) { tex('t_' + t, true); tex('t_' + t + '_n'); }
buildHaven(); initNpcs(); scene_title(); for (const k of Object.keys(KIND)) Rig.get(k, 0, 0).release(); ['vanguard', 'gunner', 'psion'].forEach(setHands); // starts every texture download
while (load.done < load.total) await new Promise(r => setTimeout(r, 60));
ready = true; setRig(Rig); classCards(); pull();
const boot = d => { if (d?.cls && store.saves[d.cls]) start(d.cls); };
const hot = window.claude?.hot; hot?.snapshot?.(() => { save(); return { cls: S.mode === 'play' ? S.p.cls : null }; }); hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.game = { endStory, renderFrame, look, turn, setView, S, step, hud, start, held, stick, renderer, scene, camera, spawn, goreBlast, ui, openPanel, TAU, get A() { return A; } };
requestAnimationFrame(frame);
