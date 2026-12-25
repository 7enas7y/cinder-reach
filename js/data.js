// Game data: zones, classes, skills, items, enemies, quests. Shared state lives in S.
import { rnd, irnd, pick, clamp } from './engine.js';

export const S = { p: null, enemies: [], shots: [], drops: [], pois: [], npcs: [], timers: [], turrets: [], fields: [], events: null, mode: 'title', zone: 0, dungeon: null, time: 0, slow: 1, slowT: 0, texts: [], splats: [], kills: 0 };
export const after = (t, fn) => S.timers.push({ t, fn });

export const ZONES = [
  { name: 'Rust Flats', lv: [1, 8], a: 0x94735a, b: 0xb08c6c, c: 0x6a5144, road: 0x5b5048, fog: 0x2a1512, sun: 0xffd9b8, sunI: 3.4, hemi: 0xd8c4b4, hemiI: 1.5, rim: 0xff5a30, wx: 5, wy: -.4, wcol: 0xe0a070, tint: 0, map: '#7a452c', root: 55, rimHex: 0x602010, sky: 0x9a8070, gnd: 0x4a3226, env: .62, wet: .42, grade: 0xffe6d4, exp: 1 },
  { name: 'Glass Dunes', lv: [7, 15], a: 0xa08a66, b: 0xb8a27a, c: 0x6d5a48, road: 0x5b4a3b, fog: 0x3a2b26, sun: 0xffe6b4, sunI: 3.6, hemi: 0xc8c4d8, hemiI: 1.2, rim: 0x50d0ff, wx: 8, wy: -.3, wcol: 0xffe0a0, tint: 0, map: '#b3925e', root: 61.7, rimHex: 0x205060, sky: 0xb8c4d8, gnd: 0x9a8058, env: .6, wet: .2, grade: 0xfff0d8, exp: .82 },
  { name: 'Mycelia Hollow', lv: [14, 22], a: 0x5a6a4a, b: 0x6f5a78, c: 0x3f3a4a, road: 0x4c4636, fog: 0x141a16, sun: 0xe0f0d4, sunI: 2.3, hemi: 0xa0c8b4, hemiI: 1.6, rim: 0xc040ff, wx: .5, wy: .7, wcol: 0xa0ffb0, tint: 0, map: '#4a5638', root: 49, rimHex: 0x502060, sky: 0x708878, gnd: 0x2a3024, env: .75, wet: .85, grade: 0xd8f0d8, exp: 1.4 },
  { name: 'Cryo Shelf', lv: [21, 29], a: 0x9fb4c0, b: 0xc8d6dc, c: 0x607684, road: 0x46525c, fog: 0x22303c, sun: 0xd8ecff, sunI: 3, hemi: 0xb0cce8, hemiI: 1.2, rim: 0x60a0ff, wx: 3, wy: -4, wcol: 0xffffff, tint: 0, map: '#a5bac4', root: 65.4, rimHex: 0x204878, sky: 0xb4cce4, gnd: 0x8fa4b4, env: .62, wet: .38, grade: 0xd8e8ff, exp: .72 },
  { name: 'Obsidian Throne', lv: [28, 60], a: 0x5c5258, b: 0x7a606a, c: 0x3c343a, road: 0x4a1a14, fog: 0x18060a, sun: 0xffccb8, sunI: 2.6, hemi: 0xb08088, hemiI: 1.5, rim: 0xff2020, wx: 1, wy: 2.4, wcol: 0xff6020, tint: 0, map: '#3d1f28', root: 41.2, rimHex: 0x701008, sky: 0x8a5a58, gnd: 0x301412, env: .8, wet: .7, grade: 0xffd0c8, exp: 1.5 },
];

/* icons: 24×24 stroke paths */
const I = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const ICON = {
  cleave: I('<path d="M4 20 16 8M13 5l6 6M19 3l2 2-3 5-4-4z"/><path d="M4 11c2-5 6-7 9-7M13 20c4-1 6-4 7-7"/>'), shock: I('<path d="M12 3v8M8 8l4 4 4-4M3 16c3-3 15-3 18 0M6 20c2-2 10-2 12 0"/>'), cyclone: I('<path d="M12 12a3 3 0 1 1 3-3M12 12c5 0 7-3 7-6M12 12c-5 0-8 3-8 7M12 12c0 5 3 8 8 7M12 12C7 12 4 9 5 4"/>'), leap: I('<path d="M4 20c1-9 6-14 13-14M13 3l5 3-3 5M14 20l3-5 3 5z"/>'),
  rifle: I('<path d="M3 13h12l2-3h4v5h-6l-2 4h-3l1-4H3zM8 13v-3h4"/>'), scatter: I('<path d="M4 12h4M10 9l10-6M10 12h11M10 15l10 6M9 11l8-4M9 13l8 4"/>'), grenade: I('<circle cx="11" cy="14" r="6"/><path d="M11 8V5h4l3 3M8 14h6"/>'), sentry: I('<path d="M7 7h8l5 2-5 2H7zM11 11v4M11 15l-5 6M11 15l5 6M11 15v6"/>'),
  arc: I('<path d="M13 2 6 13h5l-1 9 8-12h-6z"/>'), well: I('<circle cx="12" cy="12" r="2.5"/><path d="M12 4a8 8 0 0 1 8 8M20 12a8 8 0 0 1-8 8M12 20a8 8 0 0 1-8-8M4 12a8 8 0 0 1 8-8M7 7l2 2M17 7l-2 2M17 17l-2-2M7 17l2-2"/>'), nova: I('<path d="M12 2v20M3 7l18 10M21 7 3 17M9 4l3 2 3-2M9 20l3-2 3 2"/>'), star: I('<path d="M14 14 4 4M16 9 9 2M9 16 2 9"/><circle cx="17" cy="17" r="4"/>'),
  dodge: I('<path d="M3 8h9M2 12h7M4 16h8M13 5l7 7-7 7"/>'), potion: I('<path d="M9 3h6M10 3v5l-4 8a3 3 0 0 0 3 5h6a3 3 0 0 0 3-5l-4-8V3M8 14h8"/>'), bike: I('<path d="M2 13l5-4h8l6 3-3 3H5zM9 9l1-3h4M6 18h3M14 18h4"/>'), hand: I('<path d="M8 12V5a1.5 1.5 0 0 1 3 0v5V3.500a1.500 1.500 0 0 1 3 0V10V5a1.500 1.500 0 0 1 3 0v9c0 4-2 7-6 7-3 0-4-1-6-5l-2-3c1-2 3-1 5 1z"/>'), skull: I('<path d="M5 11a7 7 0 0 1 14 0c0 3-2 4-2 6H7c0-2-2-3-2-6zM9 21v-4M12 21v-4M15 21v-4"/><circle cx="9.300" cy="11" r="1.300"/><circle cx="14.700" cy="11" r="1.300"/>'),
  weapon: I('<path d="M5 19 17 7l3-4-4 3L4 18zM4 14l6 6M3 21l2-2"/>'), helm: I('<path d="M5 20v-8a7 7 0 0 1 14 0v8l-4-2v-5H9v5zM12 5v5"/>'), chest: I('<path d="M8 3 4 6l1 6v8h14v-8l1-6-4-3-4 3zM9 12h6M9 16h6"/>'), hands: I('<path d="M7 21v-6l-3-4 2-2 3 3V4h2v6V3h2v7V4h2v7l1-4h2l-1 8-2 6z"/>'), boots: I('<path d="M7 3h6v10l7 4v4H6zM6 17h8"/>'), core: I('<path d="M12 2l8 5v10l-8 5-8-5V7z"/><circle cx="12" cy="12" r="3.500"/>'),
  bag: I('<path d="M5 8h14l1 13H4zM8 8a4 4 0 0 1 8 0M9 13h6"/>'), map: I('<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>'), tree: I('<circle cx="12" cy="5" r="2.500"/><circle cx="5" cy="18" r="2.500"/><circle cx="19" cy="18" r="2.500"/><path d="M12 8v4M12 12l-6 4M12 12l6 4"/>'), menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'), close: I('<path d="M5 5l14 14M19 5 5 19"/>'),
};

export const CLASSES = {
  vanguard: {
    name: 'Vanguard', blurb: 'A roaring ripsaw. Wades in and takes things apart.', color: 0xff3a24, css: '#ff5a3c', hp: 1.3, range: 3.1, res: 'Fury',
    skills: [
      { id: 'cleave', name: 'Rip', icon: 'cleave', lv: 1, cd: .5, cost: 0, desc: 'Drag the saw through everything in front of you. Builds Fury.', m: 1 },
      { id: 'shock', name: 'Ground Breaker', icon: 'shock', lv: 1, cd: 6, cost: 25, desc: 'Slam the ground: heavy damage around you and a 1.5s stun.', m: 2.4 },
      { id: 'cyclone', name: 'Meat Grinder', icon: 'cyclone', lv: 3, cd: 11, cost: 35, desc: 'Rev flat out for 3 seconds, shredding everything around you as you move.', m: .62 },
      { id: 'leap', name: 'Meteor Leap', icon: 'leap', lv: 6, cd: 13, cost: 30, desc: 'Leap to your target and land like a bomb.', m: 4 },
    ],
  },
  gunner: {
    name: 'Reaper', blurb: 'Pulse rifle, shotgun, grenades. Limbs come off at range.', color: 0xffb030, css: '#ffb84a', hp: 1.05, range: 13, res: 'Charge',
    skills: [
      { id: 'rifle', name: 'Pulse Rifle', icon: 'rifle', lv: 1, cd: .3, cost: 0, desc: 'Rapid fire where you look. Builds Charge.', m: .66 },
      { id: 'scatter', name: 'Dismember Shot', icon: 'scatter', lv: 1, cd: 5, cost: 25, desc: 'A piercing cone of nine slugs. Devastating up close.', m: .75 },
      { id: 'grenade', name: 'Frag Cluster', icon: 'grenade', lv: 3, cd: 9, cost: 30, desc: 'Lob a grenade that splits into five more blasts.', m: 2 },
      { id: 'sentry', name: 'Butcher Sentry', icon: 'sentry', lv: 6, cd: 18, cost: 35, desc: 'Deploy a turret that shoots for 10 seconds.', m: .55 },
    ],
  },
  psion: {
    name: 'Psion', blurb: 'Lightning, gravity and falling stars. Powered by stolen cinder.', color: 0x9a5cff, css: '#b288ff', hp: 1, range: 12, res: 'Flux',
    skills: [
      { id: 'arc', name: 'Arc Bolt', icon: 'arc', lv: 1, cd: .46, cost: 0, desc: 'Homing lightning that jumps to two more enemies. Builds Flux.', m: .8 },
      { id: 'well', name: 'Gravity Well', icon: 'well', lv: 1, cd: 10, cost: 30, desc: 'Drags enemies into a crushing singularity for 3 seconds.', m: .5 },
      { id: 'nova', name: 'Cryo Nova', icon: 'nova', lv: 3, cd: 9, cost: 25, desc: 'Freeze everything around you for 2 seconds. Frozen things shatter.', m: 2 },
      { id: 'star', name: 'Starfall', icon: 'star', lv: 6, cd: 16, cost: 45, desc: 'Ten burning stars hammer the area ahead of you.', m: 1.9 },
    ],
  },
};
export const PASSIVES = [
  { id: 'might', name: 'Bloodlust', desc: '+4% damage per rank' }, { id: 'plate', name: 'Subdermal Plating', desc: '+6% health per rank' }, { id: 'keen', name: 'Anatomist', desc: '+2% critical chance per rank' },
  { id: 'haste', name: 'Overclock', desc: '+4% attack speed per rank' }, { id: 'leech', name: 'Siphon', desc: '+0.4% of damage returned as health per rank' },
];

/* ---------- items ---------- */
export const RAR = [
  { name: 'Common', css: '#b9aea4', hex: 0xb0a8a0 }, { name: 'Enhanced', css: '#6ea8ff', hex: 0x4a8cff }, { name: 'Rare', css: '#ffd94a', hex: 0xffd030 }, { name: 'Legendary', css: '#ff8a2a', hex: 0xff7a10 }, { name: 'Mythic', css: '#ff3352', hex: 0xff1838 },
];
export const SLOTS = ['weapon', 'helm', 'chest', 'hands', 'boots', 'core'];
export const SLOTNAME = { weapon: 'Weapon', helm: 'Helm', chest: 'Chest', hands: 'Gauntlets', boots: 'Boots', core: 'Core' };
const NAMES = {
  weapon: { vanguard: ['Ripsaw', 'Bonesaw', 'Meatcutter', 'Reactor Saw'], gunner: ['Pulse Carbine', 'Slugthrower', 'Rail Repeater', 'Nailgun'], psion: ['Flux Staff', 'Neural Prism', 'Singularity Rod', 'Storm Focus'] },
  helm: ['Visor', 'War Mask', 'Cranial Shell', 'Halo Rig'], chest: ['Carapace', 'Exoframe', 'Void Harness', 'Ribcage Plate'], hands: ['Servo Grips', 'Claw Gauntlets', 'Flayer Gloves'], boots: ['Mag Boots', 'Grav Striders', 'Bone Greaves'], core: ['Fusion Core', 'Beating Heart', 'Dark Cell', 'Marrow Reactor'],
};
const PRE = ['Rusted', 'Scavenged', 'Hardened', 'Howling', 'Bloodsoaked', 'Marrowed', 'Voidforged', 'Screaming', 'Flayed', 'Starved', 'Molten', 'Severing'];
const SUF = ['of Ruin', 'of the Pit', 'of Slaughter', 'of Cinders', 'of the Hive', 'of Entrails', 'of the Last Sun', 'of Red Rain'];
export const AFFIX = {
  dmg: ['Damage', 4, 9], hp: ['Health', 5, 10], crit: ['Critical chance', 2, 5], cdmg: ['Critical damage', 10, 24], aspd: ['Attack speed', 3, 8], cdr: ['Cooldown reduction', 2, 6], move: ['Move speed', 2, 6], leech: ['Life leech', .3, .9], arm: ['Armor', 6, 14], area: ['Skill area', 4, 9], find: ['Scrap found', 10, 25],
};
export const POWERS = {
  chain: ['Stormvein', 'Critical hits arc lightning into 2 nearby enemies.'], burst: ['Corpse Engine', 'Enemies you kill have a 30% chance to explode and tear apart those near them.'], nova: ['Phase Reaver', 'Dodging releases a freezing nova where you started.'], orbit: ['Halo of Knives', 'Two blades orbit you and slice whatever they touch.'], multi: ['Echo Chamber', 'Basic attacks fire or strike one extra time.'],
  vamp: ['Red Communion', 'Kills restore 3% of your health.'], ward: ['Last Rites', 'Dropping below 35% health makes you untouchable for 3 seconds. 45s cooldown.'], free: ['Infinite Loop', 'Skills have a 25% chance to come off cooldown at once.'], chill: ['Grave Frost', 'Your hits slow enemies by 40%.'], pot: ['Volatile Serum', 'Drinking a med-gel detonates around you for 400% damage.'],
};
let uid = Date.now() % 1e9;
export function rollItem(lv, cls, o = {}) {
  let r = o.rar; if (r === undefined) { const q = Math.random() / (1 + (o.luck || 0)); r = q < .004 ? 4 : q < .03 ? 3 : q < .16 ? 2 : q < .5 ? 1 : 0; } r = Math.max(r, o.min || 0);
  const weak = S.p && Math.random() < .3 && SLOTS.reduce((a, b) => (S.p.eq[a]?.lv || 0) <= (S.p.eq[b]?.lv || 0) ? a : b); // sometimes favour the slot that has fallen behind
  const slot = o.slot || weak || pick(SLOTS), it = { id: ++uid, slot, rar: r, lv: Math.max(1, lv + irnd(-1, 1)), up: 0, aff: [], isNew: 1 };
  const base = pick(slot === 'weapon' ? NAMES.weapon[cls] : NAMES[slot]); const keys = Object.keys(AFFIX);
  for (let i = 0; i < [0, 1, 3, 4, 5][r]; i++) { const k = keys.splice(irnd(0, keys.length - 1), 1)[0], [, a, b] = AFFIX[k]; it.aff.push([k, +(rnd(a, b) * (1 + r * .12)).toFixed(1)]); }
  if (r >= 3) { it.pow = pick(Object.keys(POWERS)); it.name = `${POWERS[it.pow][0]} ${base}`; } else it.name = r === 0 ? base : r === 1 ? `${pick(PRE)} ${base}` : `${pick(PRE)} ${base} ${pick(SUF)}`;
  it.q = +(rnd(.9, 1.1) * [1, 1.08, 1.2, 1.38, 1.55][r]).toFixed(3); return it;
}
export const itemBase = it => { const g = 1.115 ** (it.lv - 1) * it.q * (1 + it.up * .07); return it.slot === 'weapon' ? 10 * g : it.slot === 'core' ? 14 * 1.09 ** (it.lv - 1) * it.q * (1 + it.up * .07) : (6 + it.lv * 2.2) * it.q * (1 + it.up * .07); };
export const itemScore = it => { let s = it.slot === 'weapon' ? 1.115 ** (it.lv - 1) * it.q * (1 + it.up * .07) * 100 : 1.07 ** (it.lv - 1) * it.q * (1 + it.up * .07) * 40; const a = it.aff.reduce((t, [k, v]) => t + v / AFFIX[k][2], 0); return Math.round(s * (1 + a * .07) * (it.pow ? 1.2 : 1)); };
export const salvageValue = it => Math.round((6 + it.lv * 3) * [1, 2, 4, 12, 30][it.rar] * (1 + it.up * .4));
export const buyCost = it => Math.round(salvageValue(it) * 6 + 40);
export const upCost = it => Math.round((25 + it.lv * 11) * (1 + it.up * .8) * [1, 1.2, 1.6, 2.4, 3.4][it.rar]);

export const xpNeed = l => Math.round(70 * l ** 1.6 - 6);
export function stats(p) {
  const s = { dmg: 0, hp: 0, crit: 6, cdmg: 60, aspd: 0, cdr: 0, move: 0, leech: 0, arm: 0, area: 0, find: 0 }, T = p.tal; let wd = 4, armor = 0, flat = 0; s.pow = {};
  for (const k of SLOTS) { const it = p.eq[k]; if (!it) continue; const b = itemBase(it); if (k === 'weapon') wd = b; else if (k === 'core') flat += b * 1.6; else armor += b; for (const [a, v] of it.aff) s[a] += v; if (it.pow) s.pow[it.pow] = (s.pow[it.pow] || 0) + 1; }
  s.dmg += (T.might || 0) * 4; s.hp += (T.plate || 0) * 6; s.crit += (T.keen || 0) * 2; s.aspd += (T.haste || 0) * 4; s.leech += (T.leech || 0) * .4;
  s.cdr = Math.min(s.cdr, 50); s.crit = Math.min(s.crit, 75);
  s.D = wd * (1 + s.dmg / 100) * (1 + p.lv * .015); s.H = Math.round((120 * 1.068 ** (p.lv - 1) + flat) * (1 + s.hp / 100) * CLASSES[p.cls].hp); s.A = armor * (1 + s.arm / 100);
  s.power = Math.round(s.D * 6 * (1 + s.crit / 100 * s.cdmg / 100) * (1 + s.aspd / 100) + s.H * .5 + s.A * 2); return s;
}

/* ---------- enemies ---------- */
export const EN = {
  scrapjaw: { name: 'Vein Tick', hp: .75, dmg: .7, spd: 6.4, r: .6, ai: 'melee', reach: 1.3, cd: 1, xp: .7, blood: 0x7a0508 }, husk: { name: 'Flayed Subject', hp: 1.25, dmg: 1, spd: 4, r: .6, ai: 'melee', reach: 1.7, cd: 1.35, xp: 1, blood: 0x7a0508 },
  ripper: { name: 'Gutripper', hp: 1.05, dmg: 1.1, spd: 5.6, r: .8, ai: 'charge', reach: 6, cd: 2.6, xp: 1.2, blood: 0x7a0508 },
  gunhusk: { name: 'Grafted Gunner', hp: .95, dmg: .8, spd: 3.6, r: .6, ai: 'ranged', reach: 9, cd: 2.1, xp: 1, blood: 0x7a0508 }, spitter: { name: 'Bile Spitter', hp: 1.05, dmg: 1.2, spd: 3, r: .75, ai: 'lob', reach: 10, cd: 3, xp: 1.2, blood: 0x6a7a08 },
  brute: { name: 'Meat Titan', hp: 4, dmg: 1.9, spd: 2.9, r: 1.15, ai: 'brute', reach: 2.8, cd: 2.6, xp: 3, blood: 0x6a0408 }, stalker: { name: 'Skin Collector', hp: 1.1, dmg: 1.35, spd: 5, r: .6, ai: 'charge', reach: 7.5, cd: 3, xp: 1.4, blood: 0x7a0508 },
};
export const MIX = [['scrapjaw', 'scrapjaw', 'husk', 'gunhusk', 'husk'], ['scrapjaw', 'ripper', 'stalker', 'gunhusk', 'brute', 'husk'], ['spitter', 'spitter', 'scrapjaw', 'husk', 'brute', 'ripper'], ['ripper', 'gunhusk', 'stalker', 'brute', 'scrapjaw'], ['husk', 'stalker', 'brute', 'spitter', 'gunhusk', 'ripper']];
export const ELITE = { swift: ['Swift', 0x40ffb0], volatile: ['Volatile', 0xff7020], arcing: ['Arcing', 0x60b0ff], jugger: ['Juggernaut', 0xffd040] };
export const BOSSES = [
  { name: 'Foreman Ruk', title: 'who hangs the livestock', end: 'You cut like us. Ask your commander whose hands those are.', form: 'colossus', hp: 34, moves: ['slam', 'charge', 'adds'], blood: 0x7a0508 },
  { name: 'The Glass Widow', title: 'taster of a thousand hearts', end: 'I tasted your heart. It was so sweet. I put a better one in.', form: 'widow', hp: 48, moves: ['radial', 'charge', 'lines', 'adds'], blood: 0x70040c },
  { name: 'Mother Spore', title: 'who grows them back to cut again', end: 'My child. You were my finest. You kept waking up.', form: 'maw', hp: 62, moves: ['rain', 'spiral', 'adds', 'radial'], blood: 0x6a7a08 },
  { name: 'The Cryarch', title: 'surgeon of the first cut', end: 'We were dying. You were so many. What would you have done?', form: 'colossus', hp: 72, moves: ['slam', 'lines', 'radial', 'charge'], blood: 0x70040c },
  { name: 'The Red Sovereign', title: 'nine hundred years of stolen organs', end: 'Take my throne, then. Something in you is already hungry.', form: 'sovereign', hp: 85, moves: ['spiral', 'lines', 'rain', 'slam', 'radial', 'adds'], blood: 0x8a0308 },
];

/* ---------- main quest ---------- */
export const QUESTS = [
  { t: 'talk', text: 'Speak to Commander Ila', line: 'You are the only one who has ever walked out of a Varn vault. They took the rest apart while they were awake. Fear sweetens the organs. Go and thin the herd, then we talk about the vault.' },
  { t: 'kill', z: 0, n: 15, text: 'Butcher the harvesters', line: 'These are the gatherers. They drag people in from the wastes and hang them until the surgeons are ready. Kill every one you see.' }, { t: 'vault', z: 0, text: 'Kill Foreman Ruk in the Scrap Vault', line: 'Ruk runs the hanging floor. You will hear the drills before you see him. Do not stop to cut anyone down. There is nothing left in them.' },
  { t: 'beacon', z: 1, text: 'Light the beacon in the Glass Dunes', line: 'I read Ruk’s ledger. Every heart goes into the dunes. The Varn burn organs down to a thing they call cinder. One spoonful bends lightning. One heart buys them ten more years.' }, { t: 'kill', z: 1, n: 40, text: 'Cull the Glass Dunes', line: 'They are testing what we can lose and still scream. There are notes. I stopped reading them. Kill the testers.' }, { t: 'vault', z: 1, text: 'Kill the Glass Widow', line: 'The Widow tastes each organ to grade it. She has been alive since before our first city. Make this her last meal.' },
  { t: 'beacon', z: 2, text: 'Light the beacon in Mycelia Hollow', line: 'The Widow’s records have your name in them. Your real one. I am sure there is an explanation. Get into the Hollow.' }, { t: 'kill', z: 2, n: 55, text: 'Burn out Mycelia Hollow', line: 'They ran out of fresh people, so they started growing the organs back inside the old ones. Some have been cut open four hundred times. Burn it all.' }, { t: 'vault', z: 2, text: 'Kill Mother Spore', line: 'The tanks down there are numbered. Number 0417 is empty and the glass is broken from the inside. That is the tank you came out of.' },
  { t: 'beacon', z: 3, text: 'Light the beacon on the Cryo Shelf', line: 'So now you know why you get back up. They built you out of forty people and cinder. I do not care. You are the only thing they are afraid of.' }, { t: 'kill', z: 3, n: 65, text: 'Purge the Cryo Shelf', line: 'This is the pantry. Ten thousand hearts on ice, all of them still beating. Break everything.' }, { t: 'vault', z: 3, text: 'Kill the Cryarch', line: 'He made the first cut. He found out that pain turns flesh into magic, and he taught the others. Take your time with him.' },
  { t: 'beacon', z: 4, text: 'Light the beacon at the Obsidian Throne', line: 'One left. The Sovereign wears nine hundred years of us. If he dies, the cinder dies with him. You might too. I am sorry.' }, { t: 'kill', z: 4, n: 80, text: 'Break the Sovereign’s guard', line: 'His guard are the ones who begged to be changed. Do not listen to them.' }, { t: 'vault', z: 4, text: 'Kill the Red Sovereign', line: 'Every organ in him belonged to somebody. Take them back.' },
];
export const STORY = [
  ['The Varn do not die.', 'They came from a burned-out star with one discovery: a human organ, cut out while its owner is awake and afraid, can be burned down to cinder. Cinder is magic. Cinder is youth.'],
  ['So they farm us.', 'Under the wastes they keep their vaults. Hearts on shelves. Eyes in jars. People in tanks, opened and closed and opened again, to see how much can be taken before the screaming stops.'],
  ['You woke up on a table.', 'There is a scar from your throat to your hip, and you do not know whose heart is beating behind it. The surgeon’s back was turned. The saw was within reach.'],
];
export const ENDING = [
  ['The Sovereign is dead.', 'Nine hundred years run out of him at once. Across the vaults the hearts go quiet on their shelves, one after another, until only yours is left.'],
  ['It does not stop.', 'It should have. You put your hand on your chest and feel it, slow and patient. Deeper down, something you did not kill has started to breathe in time with it.'],
];
export const LOGS = [ // one recording in the third, fifth and seventh room of each vault
  ['Subject 0212. Left lung removed without sedation. Subject asked for its mother. Yield: excellent.', 'The livestock have learned to count the days. Remove the lights.', 'Note to all hands. Do not hang them within sight of each other. It ruins the liver. Correction: it improves the heart.'],
  ['Tasting forty-one. A soldier. Notes of iron and regret. She would like the brother as well.', 'We removed the eyes and it still knew when we entered the room. Fascinating. Remove something else.', 'I have swallowed two hundred hearts and I feel wonderful. I hear them at night. I feel wonderful.'],
  ['Regrowth trial nine. The kidneys return in six days. The mind does not return at all.', 'Subject 0417 died again this morning. Subject 0417 is sitting up.', 'Who broke the glass? The glass is broken from the inside. Who is on shift? Who is on shift?'],
  ['Ten thousand hearts in storage. At night they fall into rhythm. The staff have asked to be moved.', 'First Surgeon’s journal. It was never the organ that mattered. It is the fear. We could have simply frightened them.', 'He had me hold the lamp while he opened his own son. He is two hundred years younger this evening.'],
  ['The Sovereign’s forty-third heart is failing. Bring another. Bring all of them.', 'Volunteers are to be thanked, and then kept awake.', 'He no longer sleeps. The organs dream for him, and they all dream about the same table.'],
];
export const WHISPERS = ['Put it back.', 'That heart is mine.', 'You left us in the tanks.', 'It is still awake.', 'Do not let them turn you over.', 'We remember your hands.', 'Is it morning yet?', 'Lie still.', 'There is something behind you.', '0417. Return to your table.', 'They kept my eyes. I can see you.', 'You are not finished.'];
export const enemyLevel = z => clamp(S.p.lv, ZONES[z].lv[0], ZONES[z].lv[1]) + S.p.tier * 2;
export const newPlayer = cls => ({ cls, lv: 1, xp: 0, scrap: 60, pts: 0, tal: {}, bag: [], eq: { weapon: { ...rollItem(1, cls, { slot: 'weapon', rar: 0 }), lv: 1, isNew: 0 } }, quest: 0, qn: 0, beacons: [0], vaults: [], chests: [], tier: 0, maxTier: 0, kills: 0, limbs: 0, x: 4, z: 9, played: 0 });
