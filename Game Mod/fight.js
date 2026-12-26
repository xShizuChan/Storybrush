// Fights: blows, armor, health by level, experience, loot and the level-up window. The game leaves all of that to its AI.
// Here ordinary blows are worked out with dice, at once and without using the AI. What you type still goes to the AI, as before.
// The installer hands over the game's own functions for damage, death, items and so on in __rpg.
(() => {
  // ---- The rules (no game needed, so the test can try them) ----
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n)), cap = s => s[0].toUpperCase() + s.slice(1);
  const RANK = { common: 1, uncommon: 1.2, rare: 1.45, epic: 1.75, legendary: 2.2 }, rank = t => RANK[t?.quality] ?? 1;
  const words = t => t.join('|'), re = (...t) => new RegExp(`\\b(?:${words(t)})\\b`, 'i');
  const GUN = re('guns?', 'handguns?', 'shotguns?', 'rifles?', 'pistols?', 'revolvers?', 'musket', 'carbine', 'smg', 'flintlock'), BEAM = re('blasters?', 'lasers?', 'plasma \\w+', 'phaser', 'railgun', 'ray ?gun');
  const BOW = re('bows?', 'longbow', 'shortbow', 'crossbow', 'arbalest', 'slings?', 'slingshot'), THROWN = re('darts?', 'javelins?', 'throwing \\w+', 'shuriken', 'boomerang');
  const MAGIC = re('staff', 'stave', 'wand', 'scepter', 'sceptre', 'orb', 'grimoire', 'spellbook', 'spell focus', 'focus crystal', 'totem', 'rune ?stone', 'magic \\w+');
  const HEAVY = re('\\w*axes?', '\\w*hammer', 'mace', 'maul', '\\w*club', 'greatsword', 'claymore', 'halberd', 'pike', 'wrench', 'crowbar', 'chainsaw', 'bat', 'flail', 'shovel', 'cudgel');
  const LIGHT = re('daggers?', 'knife', 'knives', 'dirk', 'stiletto', 'rapier', 'shiv', 'razor', 'scalpel', 'claws?', 'fangs?', 'knuckles', 'brass knuckles', 'cleaver');
  const BLADE = re('\\w*swords?', 'sabre', 'saber', 'katana', 'scimitar', 'cutlass', 'machete', 'spears?', 'lance', 'trident', '\\w*blade', 'sickle', 'scythe', 'glaive', 'whip', 'baton', 'quarterstaff', 'nightstick');
  const SHIELD = re('shields?', 'buckler'), WORN_OUT = /\b(?:rust(?:ed|y)|dull(?:ed)?|broken|worn|blunt(?:ed)?|training|practice|cracked|bent|chipped|toy)\b/i;
  const HARD = /\b(?:plates?|mail|steel|iron|bronze|brass|armou?r(?:ed)?|\w*plate|helm(?:et)?|kevlar|ballistic|scale|carapace|exo\w*|riot|tactical|gauntlets?|cuirass)\b/i;
  const SOFT = /\b(?:shirt|blouse|dress|robes?|tunic|gown|apron|hat|cap|scarf|silk|cotton|linen|cloth|skirt|shroud|rags?|hoodie|sweater|goggles|glasses|suit|jeans)\b/i;
  // hit: damage. secs: between two blows. by: the attribute that helps. fx: what it looks like.
  const KINDS = {
    fists: { hit: 6, secs: 1.4, reach: 1, by: ['strength'], fx: 'hit' }, light: { hit: 9, secs: 1.1, reach: 1, by: ['dexterity', 'strength'], fx: 'slash' },
    blade: { hit: 12, secs: 1.5, reach: 1, by: ['strength', 'dexterity'], fx: 'slash' }, heavy: { hit: 17, secs: 2.1, reach: 1, by: ['strength'], fx: 'hit' },
    ranged: { hit: 12, secs: 1.7, reach: 7, by: ['dexterity', 'perception'], fx: 'arrow' }, magic: { hit: 13, secs: 1.8, reach: 6, by: ['intellect'], fx: 'arcane_orb' },
    tool: { hit: 7, secs: 1.5, reach: 1, by: ['strength', 'dexterity'], fx: 'hit' },
  };
  const BOLTS = [[/fire|flame|ember|burn/i, 'fire_bolt'], [/ice|frost|cold/i, 'ice_bolt'], [/lightning|storm|thunder|spark/i, 'lightning_bolt'], [/shadow|dark|death|necro|bone/i, 'shadow_bolt'], [/wind|air|gale/i, 'wind_blade'], [/water|tide/i, 'water_jet']];
  /** What kind of weapon this is: { kind, hit, secs, reach, by, fx }. Nothing in hand: fists. */
  function weapon(t) {
    if (!t) return { kind: 'fists', ...KINDS.fists };
    const n = t.name, is = r => r.test(n);
    let kind = is(GUN) || is(BEAM) || is(BOW) || is(THROWN) ? 'ranged' : is(MAGIC) && !is(BLADE) ? 'magic' : is(BLADE) ? 'blade' : is(LIGHT) ? 'light' : is(HEAVY) ? 'heavy' : 'tool';
    const w = { kind, ...KINDS[kind] };
    if (kind === 'ranged') w.fx = is(GUN) ? 'bullet' : is(BEAM) ? 'plasma_bolt' : is(THROWN) ? 'thrown_blade' : 'arrow';
    if (kind === 'magic') w.fx = BOLTS.find(([r]) => r.test(`${n} ${t.description ?? ''}`))?.[1] ?? w.fx;
    w.hit *= rank(t) * (is(WORN_OUT) && rank(t) === 1 ? .8 : 1);
    return w;
  }
  const PLACE = { torso: 8, innerTorso: 3, head: 4, pants: 4, gloves: 2, boots: 2, face: 1 };
  /** How much armor one thing gives. */
  function armor(t) {
    const base = t?.type === 'wieldable' ? (SHIELD.test(t.name) ? 7 : 0) : PLACE[t?.type] ?? 0;
    return base && Math.round(base * (HARD.test(t.name) || SHIELD.test(t.name) ? 1.4 : SOFT.test(t.name) ? .4 : .8) * rank(t) * 10) / 10;
  }
  const HARDNESS = { casual: .6, medium: 1, insane: 1.5 }, GAP = { casual: 1.8, medium: 1.2, insane: .5 }; // GAP: seconds between two blows at you, however many are around you
  const yourHealth = (level, strength, more = 0) => Math.round((100 + 12 * (level - 1) + 4 * Math.max(0, strength - 4)) * (1 + more));
  const foeHealth = (level, boss) => Math.round((38 + 14 * level) * (boss ? 1.6 : 1));
  const foeHit = (level, boss) => (2.8 + 1.3 * level) * (boss ? 1.25 : 1);
  const foeXp = (level, mine, boss) => Math.max(1, Math.round((5 + 3 * level) * clamp(1 + (level - mine) * .15, .25, 2) * (boss ? 3 : 1)));
  /** One blow. a and d: { level, hit, sharp, crit } and { level, dodge, armor }. rand: 0 to 1, twice. */
  function blow(a, d, rand) {
    const chance = clamp(74 + (a.level - d.level) * 3 + (a.sharp ?? 0) - (d.dodge ?? 0), 20, 96), roll = rand() * 100;
    if (roll >= chance && !a.sure) return { miss: true, chance };
    const guard = 55 + 5 * a.level; // the same armor holds less against someone stronger
    const crit = a.sure || rand() * 100 < (a.crit ?? 5);
    return { chance, crit, amount: Math.max(1, Math.round(a.hit * (.85 + .3 * rand()) * (crit ? 1.8 : 1) * guard / (guard + (d.armor ?? 0)))) };
  }

  // ---- Loot ----
  const FIRST = { strength: ['Mighty', 'Brutal', 'Heavy'], dexterity: ['Swift', 'Nimble', 'Quick'], intellect: ['Clever', 'Cunning', 'Wise'], perception: ['Keen', 'Watchful', 'Sharp'], charisma: ['Noble', 'Gleaming', 'Proud'] };
  const GEAR = new Set(['wieldable', 'head', 'face', 'necklace', 'innerTorso', 'torso', 'gloves', 'pants', 'boots', 'ring']);
  const WORTH = { uncommon: 3, rare: 9, epic: 25, legendary: 70 };
  /** How good a find is: better enemies carry better things. */
  function quality(level, rand, luck = 0) {
    const r = rand() * 100 - luck;
    return level >= 14 && r < 4 ? 'legendary' : level >= 8 && r < 14 ? 'epic' : level >= 4 && r < 38 ? 'rare' : 'uncommon';
  }
  /** A better version of something this enemy carries: { name, type, quality, value, attribute, ... } for the game to make. */
  function find(base, q, foe, rand) {
    const pick = l => l[Math.floor(rand() * l.length)], plain = base.name.replace(/\b(?:rust(?:ed|y)|dull(?:ed)?|broken|worn|blunt(?:ed)?|cracked|bent|chipped|tattered|dirty|dusty|old|shattered|rotten|torn|damaged)\b\s*/gi, '').trim() || base.name;
    const name = cap(plain), who = cap(foe.replace(/\s*\d+$/, '').replace(/^the /i, '').split(/\s+/).at(-1));
    const spec = { type: base.type, quality: q, value: Math.max(3, Math.round((base.value || 8) * WORTH[q])), physicalDescription: base.physicalDescription };
    if (!GEAR.has(base.type)) return { ...spec, name: `${{ uncommon: 'Fine', rare: 'Flawless', epic: 'Wondrous', legendary: 'Legendary' }[q]} ${name}`, description: `Far better than what most carry. Taken from a ${who.toLowerCase()}.` };
    const attribute = pick(base.type === 'wieldable' ? KINDS[weapon(base).kind].by : Object.keys(FIRST));
    return { ...spec, attribute, name: q === 'uncommon' ? `${pick(FIRST[attribute])} ${name}` : q === 'rare' ? `${pick(FIRST[attribute])} ${name} of the ${who}` : `The ${who} ${q === 'epic' ? 'Lord' : 'King'}'s ${name}`,
      description: `${q === 'uncommon' ? 'Better made than most.' : q === 'rare' ? 'Few have one like it.' : 'People tell stories about this one.'} Taken from a ${who.toLowerCase()}.` };
  }
  // What the people who travel with you do when there are enemies, and how the AI hears about it. The game itself only tells it that they "may help", so they keep asking.
  const PARTY = {
    'Defend us': 'Party members never ask for permission to fight. When hostiles threaten the party, they defend themselves, each other and the player at once, and they keep fighting until it is over instead of waiting for a word after every blow',
    'Attack first': 'Party members never ask for permission to fight. They go for hostiles on sight, unless the player is sneaking, and they keep fighting until it is over instead of waiting for a word after every blow',
    'Stay back': 'The player told the party to stay out of fights. They keep back from hostiles and do not offer or ask to fight',
  };
  // Little children who travel with you stay out of fights, and nobody aims at them.
  const LITTLE = /\b(?:child(?:like)?|kid|toddler|infant|baby|urchin|little (?:girl|boy)|(?:[1-9]|1[0-2]|five|six|seven|eight|nine|ten|eleven|twelve)[\s-]*(?:years?|yrs?|summers?|winters?)[\s-]*old|aged? (?:[1-9]|1[0-2]|five|six|seven|eight|nine|ten|eleven|twelve))\b/i;
  window.__fightRules = { PARTY, LITTLE, weapon, armor, blow, yourHealth, foeHealth, foeHit, foeXp, quality, find, KINDS };
  if (!window.__modMenu?.sheet) return; // the test only needs what's above

  // ---- In the game ----
  const S = window.__sceneImages, { el, check, pick, options, tab, sheet, keyOf } = window.__modMenu, { toast, guard } = S;
  const opt = options({ fights: true, fightBack: true, fightClick: true, fightRest: true, fightLoot: true, levelWindow: true, fightBar: true, aiFight: false, aiLoot: false, fightTold: false, party: 'Defend us' });
  const world = () => window.__play?.world?.player && document.querySelector('.game-root') ? window.__play.world : null;
  const R = () => window.__rpg, on = w => !!(opt.fights && R() && w?.player && !w.godMode);
  const souls = new WeakMap(), soul = e => { let s = souls.get(e); if (!s) souls.set(e, s = { next: 0, stun: 0, shield: 0, quick: 0, strong: 0 }); return s; };
  const levelOf = (w, e) => e === w.player ? w.progress.level : e.level ?? e.npcTemplate?.level ?? (e.hostile || e.stance === 'hostile' ? 6 : 3);
  const isFoe = e => e.type === 'npc' && e.stance === 'hostile' && !e.dead, boss = e => !e.npcTemplate;
  const away = (a, b) => Math.hypot(a.pos[0] + (a.size?.[0] ?? 1) / 2 - b.pos[0] - (b.size?.[0] ?? 1) / 2, a.pos[1] + (a.size?.[1] ?? 1) / 2 - b.pos[1] - (b.size?.[1] ?? 1) / 2);
  const mods = w => window.__class?.mods(w) ?? {}, has = (e, type) => e.statusEffects?.some(s => s.def.mechanics?.some(m => m.type === type));
  const sees = (w, f) => !has(f, 'unconscious') && !!(f.aggroAt || R().aware(w, f)); // someone knocked out is out of the fight, unless you order it
  const inHand = e => (e.equipment ? [e.equipment.wieldable1, e.equipment.wieldable2] : e.inventory ?? []).filter(i => i?.template.type === 'wieldable').map(i => i.template);
  const armOf = e => inHand(e).map(t => ({ t, w: weapon(t) })).filter(x => !armor(x.t)).sort((a, b) => b.w.hit / b.w.secs - a.w.hit / a.w.secs)[0] ?? { t: null, w: weapon(null) };
  const FIGHTING = { ranged: /archer|marksman|shoot|gun|aim|\bbow|firearm|throw/i, magic: /magic|spell|cast|element|arcane|evoc|mana|sorcer|manipul|channel/i, other: /sword|blade|melee|brawl|fight|combat|martial|fenc|\baxe|weapon|box/i };
  const skillOf = (w, kind) => w.progress.skills.filter(s => (FIGHTING[kind] ?? FIGHTING.other).test(s.name)).sort((a, b) => b.level - a.level)[0];

  /** Your numbers, or a friend's or enemy's. */
  function stats(w, e) {
    const level = levelOf(w, e), s = soul(e), now = w.activeRealSecs, arm = armOf(e);
    if (e === w.player) {
      const m = mods(w), a = R().attributes(w), best = Math.max(...arm.w.by.map(k => a[k] ?? 4)), skill = skillOf(w, arm.w.kind), magic = arm.w.kind === 'magic' ? m.magic ?? 0 : 0;
      return { level, arm, reach: arm.w.reach, secs: arm.w.secs / (1 + (s.quick > now ? s.fast : 0)), hit: arm.w.hit * (1 + .06 * (best - 4)) * (1 + .04 * (level - 1)) * (1 + (skill?.level ?? 0) * .04) * (1 + (m.dmg ?? 0) + magic + (s.strong > now ? s.more : 0)),
        sharp: (a.perception - 4) * 1.5 + (skill?.level ?? 0) * 1.5 + (m.sharp ?? 0), crit: 5 + Math.max(0, a.perception - 4) + (m.crit ?? 0), dodge: (a.dexterity - 4) * 1.5 + (m.dodge ?? 0),
        armor: Object.values(e.equipment ?? {}).reduce((n, i) => n + (i ? armor(i.template) : 0), 0) + (m.armor ?? 0), health: yourHealth(level, a.strength, m.health) };
    }
    const friend = e.stance !== 'hostile', big = !friend && boss(e), ranged = ['ranged', 'magic'].includes(arm.w.kind), quick = /wolf|hound|\brats?\b|\bbat|spider|snake|dog|cat/i.test(e.name);
    const hit = foeHit(level, big) * (quick ? .75 : 1) * (friend ? 1.1 * (1 + (mods(w).friends ?? 0)) : HARDNESS[w.difficulty] ?? 1) * (s.strong > now ? 1 + s.more : 1);
    return { level, arm, reach: ranged ? 6 : 1, secs: quick ? 1.7 : 2.4, hit, sharp: 0, crit: 5, dodge: quick ? 6 : 0, armor: level * 1.5 + (e.inventory ?? []).reduce((n, i) => n + (GEAR.has(i.template.type) ? armor(i.template) : 0), 0), health: friend ? 70 + 13 * level : foeHealth(level, big), beast: S.animal?.(e) };
  }
  /** Gives someone the health that goes with their level. How hurt they are stays the same. */
  function fit(w, e, max) {
    if (!(max > 0) || Math.abs(e.maxHp - max) < 1) return;
    e.sbHp ??= e.maxHp;
    e.hp = Math.max(e.hp > 0 ? 1 : 0, e.hp / e.maxHp * max); e.maxHp = max;
    const v = window.__vivScene?.views?.get(e.id);
    if (v) v.reportedHp = e.hp; // or the game shows it as healing
  }

  let fight = null, aim = null, pendingLevel = null, marks = [];
  /** Shows an effect on someone for this many seconds, or until still() says no. The game makes every effect last at least 20, so this ends it. */
  function mark(w, e, desc, emoji, secs, vfx, mechanics = [], still) {
    const day = w.gameSecsPerRealSec ?? 60, s = R().status(w, e, { desc, emoji, type: 'constant', durationSecs: secs * day, vfx, mechanics }, 'fight');
    if (!s?.def) return;
    s.def = { ...s.def, durationSecs: (secs + 1) * day }; // if the game is saved and loaded in between, it ends by itself
    marks.push({ e, s, until: w.activeRealSecs + secs, still });
  }
  function unmark(now) {
    const gone = marks.filter(m => now >= m.until || m.still && !m.still());
    if (!gone.length) return;
    marks = marks.filter(m => !gone.includes(m));
    for (const m of gone) m.e.statusEffects = m.e.statusEffects.filter(s => s !== m.s);
  }
  const name = e => S.kin?.(e) ?? e.name.replace(/\s*\d+$/, '');
  const middle = e => [e.pos[0] + (e.size?.[0] ?? 1) / 2, e.pos[1] + (e.size?.[1] ?? 1) / 2];
  function show(w, a, d, fx, hit) {
    const far = ['ranged', 'magic'].includes(hit.kind);
    window.__moves?.play(a, far ? hit.kind === 'magic' ? 'cast' : 'shoot' : 'attack', d);
    if (far) R().effect(w, { kind: 'projectile', effect: fx, from: a.id, to: d.id });
    else if (!hit.miss) R().effect(w, { kind: 'burst', effect: fx, target: d.id, pos: middle(d) });
  }
  const float = (e, text, loss) => { (e.floats ??= []).push({ text, loss }); pop(e, text); };
  /** The game's own numbers can't be seen in first person, so they float here too. */
  function pop(e, text) {
    const v = window.__firstPerson;
    if (!v?.on) return;
    const at = e === world()?.player ? [innerWidth / 2, innerHeight * .72] : v.spot(e);
    if (!at) return;
    const s = el('span', { className: `ff-pop${/^-/.test(text) ? ' bad' : ''}`, textContent: text, style: `left:${at[0]}px;top:${at[1]}px` });
    document.body.append(s); setTimeout(() => s.remove(), 1000);
  }
  function begin(w, foe) {
    fight ??= { w, at: w.activeRealSecs, foes: new Map(), dealt: 0, taken: 0, blows: 0, xp: 0, beaten: [], helped: new Set() };
    if (foe && !fight.foes.has(foe)) fight.foes.set(foe, true);
    fight.last = w.activeRealSecs;
    if (!opt.fightTold) { opt.fightTold = true; toast(`Fights run by themselves now. ${keyOf('x')} attacks, and moving away gets you out. Change it in F7 > Adventure.`); }
  }
  /** Takes health off d. A shield goes first. Nobody who travels with you dies from this. */
  function hurt(w, a, d, amount, why) {
    const s = soul(d), now = w.activeRealSecs;
    if (s.shield > 0 && s.shieldTo > now) { const held = Math.min(s.shield, amount); s.shield -= held; amount -= held; if (amount < 1) { float(d, 'Blocked', false); return 0; } }
    const me = d === w.player, friend = !me && d.stance !== 'hostile';
    if (me) d.activity = null; // nobody sleeps through this
    begin(w, a.stance === 'hostile' ? a : d.stance === 'hostile' ? d : null);
    if (a === w.player) fight.dealt += Math.min(amount, d.hp); else if (me) fight.taken += Math.min(amount, d.hp);
    R().setHealth(w, d, friend ? Math.max(1, d.hp - amount) : d.hp - amount, why);
    pop(d, `-${Math.round(amount)}`);
    if (friend && d.hp <= 1 && !(s.down > now)) { s.down = now + 30; mark(w, d, 'Knocked down', '💫', 30, 'stun', [{ type: 'rooted' }]); toast(`${d.name} is down for a moment`); }
    if (d.hp <= 0 && !d.dead) R().die(w, d, why);
    if (d.dead && d.stance === 'hostile') won(w, d);
    return amount;
  }
  function swing(w, a, d, more = {}) {
    const x = { ...stats(w, a), ...more.stats }, y = stats(w, d), unseen = a === w.player && !(d.aggroAt || R().aware(w, d)), wp = x.arm.w;
    const hit = blow({ ...x, hit: x.hit * (more.times ?? 1) * (unseen ? 2 : 1), sure: more.sure || has(d, 'unconscious') }, y, Math.random);
    const fx = more.fx ?? (a === w.player || x.arm.t ? wp.fx : x.beast ? 'claw' : 'hit');
    show(w, a, d, fx, { ...hit, kind: more.kind ?? (x.reach > 1 ? wp.kind : 'blade') });
    const n = fight ? fight.blows++ : 0;
    if (a.stance !== 'hostile' && isFoe(d)) { R().notice(w, d); if (!d.aggroAt) { d.aggroAt = [...d.pos]; d.aggroSpent = undefined; } } // or it would stand still while you shoot from afar
    if (hit.miss) { begin(w, d.stance === 'hostile' ? d : a); float(d, 'Miss', false); return hit; }
    if (hit.crit || unseen) float(d, unseen ? 'Surprise!' : 'Critical!', false);
    const m = a === w.player ? mods(w) : {}, low = m.hunter && d.hp < d.maxHp / 2 ? 1 + m.hunter : 1, angry = m.rage && a.hp < a.maxHp / 2 ? 1 + m.rage : 1;
    hit.done = hurt(w, a, d, Math.round(hit.amount * low * angry), a === w.player ? `${x.arm.t?.name ?? 'bare hands'}` : name(a));
    if (m.leech && hit.done) mend(w, a, hit.done * m.leech, true);
    const back = d === w.player && mods(w).thorns;
    if (back && hit.done && !a.dead && x.reach <= 1) hurt(w, d, a, Math.max(1, Math.round(hit.done * back)), 'thorns');
    return hit;
  }
  function mend(w, e, amount, quiet) {
    if (e.dead || !(amount > 0)) return;
    e.hp = Math.min(e.maxHp, e.hp + amount);
    if (!quiet) R().effect(w, { kind: 'burst', effect: 'heal', target: e.id, pos: middle(e) });
  }

  // ---- Winning ----
  const PAY = (level, rand) => Math.max(1, Math.round((1 + level * 1.4) * (.5 + rand())));
  function won(w, foe) {
    if (foe.sbPaid) return;
    foe.sbPaid = true;
    begin(w, foe);
    const level = levelOf(w, foe), xp = Math.round(foeXp(level, w.progress.level, boss(foe)) * (w.xpMultiplier ?? 1) * (1 + (mods(w).learn ?? 0)));
    fight.beaten.push(foe.name); fight.xp += xp;
    R().xp(w, xp, `beat ${name(foe)}`);
    const skill = skillOf(w, armOf(w.player).w.kind);
    if (skill) R().train(w, skill.name);
    if (opt.fightLoot) loot(w, foe, level);
    window.__jobs?.beaten(w, foe);
    if (aim?.foe === foe) aim = opt.fightBack ? next(w) : null;
  }
  function loot(w, foe, level) {
    const m = mods(w), own = (foe.inventory ?? []).map(i => i.template), pool = own.length ? own : foe.npcTemplate?.lootPool ?? [], person = !S.animal?.(foe) && foe.speaks !== false;
    if (person && !(foe.money > 3)) foe.money = (foe.money ?? 0) + Math.round(PAY(level, Math.random) * (1 + (m.coins ?? 0)));
    const gear = pool.filter(t => GEAR.has(t.type)), good = gear.length ? gear : pool.filter(t => t.type === 'consumable');
    if (!good.length || Math.random() * 100 > (boss(foe) ? 100 : 16 + 2 * level + (m.luck ?? 0))) return;
    const base = good[Math.floor(Math.random() * good.length)];
    if (['uncommon', 'rare', 'epic', 'legendary'].includes(base.quality)) return; // it has something good already
    const spec = find(base, quality(level + (boss(foe) ? 4 : 0), Math.random, m.luck ?? 0), foe.npcTemplate?.name ?? foe.name, Math.random);
    const perk = GEAR.has(spec.type) && ['epic', 'legendary'].includes(spec.quality) && window.__class?.gift();
    if (perk) spec.perks = [perk];
    const give = s => { const t = R().item(w, s); R().give(foe, t, 1); return t; };
    if (opt.aiLoot && spec.quality !== 'uncommon') return story(`You name treasure in a story game. World: ${String(w.worldBackground).slice(0, 700)}\nA player just beat "${name(foe)}" and found a ${spec.quality} ${spec.type === 'wieldable' ? 'weapon' : spec.type} made from "${base.name}". Give it a name that fits this world (at most 5 words, it must say what kind of thing it is) and one sentence about its past.\nReturn ONLY JSON: {"name":"...","description":"..."}`)
      .then(a => give({ ...spec, name: String(a?.name ?? '').trim().slice(0, 60) || spec.name, description: String(a?.description ?? '').trim().slice(0, 300) || spec.description }), () => give(spec));
    give(spec);
  }
  /** Asks the game's own AI for a bit of text. Only used when you turned on "Extra AI". */
  async function story(prompt) {
    const w = world(), { text } = await R().ai().complete({ task: 'item_details', messages: [{ role: 'user', content: prompt }], language: w?.language });
    return JSON.parse(/\{[\s\S]*\}/.exec(text)[0]);
  }
  function over(w) {
    const f = fight;
    fight = null; aim = null;
    if (!f.blows && !f.beaten.length) return;
    const list = [...new Set(f.beaten.map(n => n.replace(/\s*\d+$/, '')))].map(n => { const c = f.beaten.filter(b => b.replace(/\s*\d+$/, '') === n).length; return c > 1 ? `${c} × ${n}` : n; }).join(', ');
    const facts = `${list ? `Beaten: ${list}` : 'Nobody was beaten'}. You dealt ${Math.round(f.dealt)} damage and took ${Math.round(f.taken)}${f.helped.size ? `. Helped by ${[...f.helped].join(' and ')}` : ''}${f.xp ? `. +${f.xp} XP` : ''}`;
    R().say(w, 'mechanic', `⚔ The fight is over. ${facts}.`);
    R().tell(w, 'action', `${w.player.name} was in a fight. ${facts.replace(/You dealt/, `${w.player.name} dealt`)}. The game worked out every blow; it's over now`, { always: true, actors: [w.player.name] });
    if (opt.aiFight) story(`You tell a story game. World: ${String(w.worldBackground).slice(0, 500)}\n${w.player.name} (${String(w.player.physicalDescription ?? '').slice(0, 200)}) just had a fight in ${S.place?.(w)?.name ?? 'the area'}. ${facts} Weapon: ${armOf(w.player).t?.name ?? 'bare hands'}. ${w.player.hp < w.player.maxHp / 3 ? 'It was very close.' : f.taken < 10 ? 'It was easy.' : ''}\nTell how it went in at most two vivid sentences, second person, no gore, no numbers, nothing that isn't in these facts.\nReturn ONLY JSON: {"text":"..."}`)
      .then(a => { if (a?.text && world() === w) R().say(w, 'story', String(a.text).slice(0, 600)); }, e => console.warn('[fight]', e.message));
    if (pendingLevel) levelUp(w);
  }

  // ---- Attacking ----
  const near = (w, far = 14) => w.entities.filter(e => isFoe(e) && e.pos && away(e, w.player) <= far).sort((a, b) => away(a, w.player) - away(b, w.player));
  const next = w => { const foe = near(w, 4).find(e => sees(w, e)); return foe ? { foe } : null; };
  const stop = () => { aim = null; };
  /** Go for this enemy, or for the nearest one. True if there is one. */
  function attack(foe) {
    const w = world();
    if (!on(w) || w.player.dead) return false;
    const up = near(w, 9).filter(e => !has(e, 'unconscious'));
    foe ??= up.find(e => R().inRange(w, w.player, e, 9)) ?? up[0];
    if (!foe || !isFoe(foe)) return false;
    aim = { foe, at: 0, down: has(foe, 'unconscious') };
    w.player.activity = null;
    halted(w);
    return true;
  }
  /** Tells the game you're here, and you when it's paused. */
  function halted(w) {
    window.__play.notifyInput?.();
    if (!w.paused) return false;
    if (window.__play.pausedByPlayer) toast('The game is paused. Space starts it again.');
    return true;
  }
  const moving = () => { const d = window.__play?.moveDir; return !!d && (d[0] !== 0 || d[1] !== 0); };

  // ---- Your party ----
  const little = e => soul(e).little ??= !!S.isYoung?.(e) && LITTLE.test(`${e.name} ${e.description ?? ''} ${e.physicalDescription ?? ''}`);
  const fighters = w => opt.party === 'Stay back' ? [] : (w.followers ?? []).filter(e => !e.dead && e.pos && away(e, w.player) < 17 && !little(e));
  /** One of your party picks an enemy, walks up to it and strikes. They stay around you: nobody runs after an enemy who is far away. */
  function help(w, f, up, foes, now) {
    const z = soul(f), x = stats(w, f), reach = Math.max(1.5, x.reach);
    if (z.down > now || has(f, 'unconscious')) return;
    const first = opt.party === 'Attack first' && !R().sneaking(w), can = foes.filter(e => !e.dead && away(e, w.player) < (first ? 14 : 11) && (up.includes(e) || e === aim?.foe || e === z.foe && !has(e, 'unconscious') || first && !has(e, 'unconscious') && R().inRange(w, f, e, 9)));
    const foe = can.includes(z.foe) ? z.foe : can.sort((a, b) => away(a, f) - away(b, f))[0];
    z.foe = foe;
    if (!foe) { z.next = Math.max(z.next, now + .4); return; }
    f.activity = null;
    if (R().inRange(w, f, foe, reach)) {
      if (f.walk?.owner === 'follow') f.walk = undefined;
      f.wanderNextAt = now + 2; f.repathAfter = now + 1; // or the game walks them back to you
      if (now < z.next) return;
      z.next = now + x.secs;
      swing(w, f, foe);
      fight?.helped.add(f.name);
    } else if (now >= (z.path ?? 0) && !f.actionQueue?.length && !f.attachment && !has(f, 'rooted')) {
      z.path = now + .6; z.next = Math.max(z.next, now + .3);
      const cells = R().path(w, f.pos, foe.pos.map(Math.round), f, { nearest: true });
      if (cells?.length) f.walk = { cells, owner: 'follow', reason: `to fight ${foe.name}`, plannedAt: now };
    }
  }
  function nextParty() {
    const all = Object.keys(PARTY);
    opt.party = all[(all.indexOf(opt.party) + 1) % all.length];
    toast({ 'Defend us': 'Your party fights whoever comes for you', 'Attack first': 'Your party goes for every enemy they see', 'Stay back': 'Your party stays out of fights' }[opt.party]);
    draw();
  }

  // ---- Every tenth of a second of game time ----
  let last = 0, ofWorld = null, rested = 0;
  function step(w) {
    const now = w.activeRealSecs, me = w.player;
    if (w !== ofWorld) { ofWorld = w; fight = aim = null; last = now; rested = w.gameTimeSecs; pendingLevel = null; marks = []; }
    if (now - last < .1 && now >= last) return;
    last = now;
    unmark(now);
    if (!on(w) || me.dead) {
      if (!opt.fights) for (const e of w.entities) if (e.sbHp) { if (!e.dead) fit(w, e, e.sbHp); delete e.sbHp; } // everyone's own health again
      fight = aim = null; rested = w.gameTimeSecs;
      return;
    }
    const mine = stats(w, me);
    fit(w, me, mine.health);
    const foes = near(w), friends = fighters(w), up = foes.filter(f => sees(w, f));
    for (const f of [...foes, ...friends]) fit(w, f, stats(w, f).health);
    if (fight) for (const f of fight.foes.keys()) if (f.dead && !f.sbPaid) won(w, f); // the story may have finished someone off
    if (up.length) begin(w, up[0]);
    else if (fight && now - fight.last > 3) over(w);
    window.__class?.step?.(w, now);

    // You
    const s = soul(me), busy = me.actionQueue?.length || me.activity || w.pendingPlayerAction;
    if (aim && (aim.foe.dead || !w.entities.includes(aim.foe) || aim.foe.stance !== 'hostile' || !aim.down && has(aim.foe, 'unconscious') || moving())) aim = null;
    if (!aim && opt.fightBack && !busy && !me.walk && !moving() && !w.paused) { const f = up.find(f => R().inRange(w, me, f, mine.reach)); if (f) aim = { foe: f }; }
    if (aim && !busy && !has(me, 'unconscious')) {
      if (!R().inRange(w, me, aim.foe, mine.reach)) { if (!has(me, 'rooted') && now >= (aim.at ?? 0)) { aim.at = now + .35; window.__play.steerTo([Math.round(aim.foe.pos[0]), Math.round(aim.foe.pos[1])]); } }
      else {
        if (me.walk) me.walk = undefined;
        if (now >= s.next) { s.next = now + mine.secs; swing(w, me, aim.foe); }
      }
    }
    if (w.pendingPlayerAction) { s.breath = now + .9; return; } // the story is thinking about what you typed, so nobody strikes meanwhile
    // Them
    for (const f of up) {
      const z = soul(f), x = stats(w, f);
      if (f.dead || z.stun > now || f.activity?.asleep) continue;
      const to = [me, ...friends.filter(e => !(soul(e).down > now))].filter(e => R().inRange(w, f, e, x.reach)).sort((a, b) => away(a, f) - away(b, f))[0];
      if (!to) { z.next = Math.max(z.next, now + .9); continue; } // a moment to react when they reach you
      if (now - (z.seen ?? -9) > 3) z.next = Math.max(z.next, now + .9);
      z.seen = now;
      if (now < z.next || to === me && now < (s.breath ?? 0)) continue;
      if (to === me) s.breath = now + (GAP[w.difficulty] ?? 1.2);
      z.next = now + x.secs * (.85 + Math.random() * .3);
      swing(w, f, to);
      if (me.dead) return;
    }
    // Your friends
    for (const f of friends) help(w, f, up, foes, now);
    rest(w, me, up.length);
  }
  /** Wounds close slowly when it's quiet: a night's sleep heals all of it. */
  function rest(w, me, foes) {
    const hours = clamp((w.gameTimeSecs - rested) / 3600, 0, 24);
    rested = w.gameTimeSecs;
    if (!opt.fightRest || foes || fight || !hours || has(me, 'hpTick')) return;
    for (const e of [me, ...(w.followers ?? [])]) if (!e.dead && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * hours / 10 * (e.activity?.asleep ? 2 : 1) * (1 + (mods(w).regen ?? 0)));
  }

  // ---- Something that heals, with one key ----
  const HEALS = /heal|health|bandage|med-?i?kit|medi-?stim|first.?aid|salve|poultice|remedy|\bcure|\bstims?\b|painkiller|medicine|ointment|restorative/i, AMOUNT = { common: .35, uncommon: .45, rare: .6, epic: .8, legendary: 1 };
  const cures = me => (me.inventory ?? []).filter(i => i.template.type === 'consumable' && HEALS.test(`${i.template.name} ${i.template.description ?? ''}`)).sort((a, b) => rank(a.template) - rank(b.template));
  let drank = -99;
  function heal() {
    const w = world(), i = on(w) && cures(w.player)[0];
    if (!w || w.player.dead) return;
    if (halted(w)) return;
    if (!i) return toast('Nothing that heals in your bag');
    if (w.player.hp >= w.player.maxHp - 1) return toast("You aren't hurt");
    if (Math.abs(w.activeRealSecs - drank) < 6) return toast('Give it a moment');
    drank = w.activeRealSecs;
    const n = w.player.maxHp * (AMOUNT[i.template.quality] ?? .35) * (1 + (mods(w).potions ?? 0));
    R().take(w.player.inventory, i, 1);
    mend(w, w.player, n);
    R().say(w, 'mechanic', `You use ${i.template.name} and get ${Math.round(n)} health back.`);
    window.__play.onWorldChanged?.();
    draw();
  }

  // ---- What the AI is told ----
  const before = window.__prompt;
  window.__prompt = (path, text) => {
    let said = before?.(path, text) ?? text;
    if (/\/party\.txt$/.test(path) && world()) said = `${said.trimEnd()}\n- ${PARTY[opt.party] ?? PARTY['Defend us']}`;
    if (!on(world())) return said === text ? undefined : said;
    if (/combat\.txt$/.test(path)) return `${said.trimEnd().replace(/Direct nearby hostiles to accost\/attack unless context implies otherwise/, 'Hostiles close in by themselves')}\n- **The game itself works out every ordinary blow** between the player, their followers and hostiles: hits, damage, death, experience and loot. Never call hp_delta, xp_gain, spawn_item or destroy_entity for an ordinary attack or kill, and don't describe one as if it landed. Use hp_delta only for something special that the player describes in words (a trap, a thrown lamp, a fall). Give hostiles things blows can't say: threats, calls for help, tricks, surrender`;
    if (/header_health\.txt$/.test(path)) return said.replace('HP runs 0-100, so scale to the injury', 'Everyone has their own maximum, shown as HP now/maximum: a light wound is about 10% of it, a grave one half');
    return said === text ? undefined : said;
  };

  // ---- Taking over the simple commands ----
  const PLAIN = /^\s*(?:i )?(?:attack|fight|hit|strike|kill|punch|shoot)(?:\s+(?:the |them|him|her|it|back|nearest )?[\p{L}\d' -]{0,40})?\s*[.!]?\s*$/iu;
  function takes(w, t) {
    if (!on(w) || w.player.dead) return false;
    const target = w.entities.find(e => e.id === t.targetId);
    if (t.viaPerkId) return !t.extraInstructions && !!window.__class?.use(w, t.viaPerkId, target);
    const macro = w.hotbar?.find(h => h?.macro?.name === '⚔️')?.macro.text, text = String(t.text ?? '');
    if (t.extraInstructions || !(text === macro || PLAIN.test(text))) return false;
    const rest = text.replace(/^\s*(?:i )?\w+\s*/i, '').toLowerCase().trim(), foe = target ?? near(w).find(e => rest && (e.name.toLowerCase().includes(rest) || rest.includes(name(e).toLowerCase())));
    if (foe && !isFoe(foe)) return false; // starting trouble with someone peaceful is for the story
    if (!foe && rest && text !== macro && !/^(?:them|him|her|it|back|nearest|the nearest|enemy|the enemy|enemies)$/.test(rest)) return false;
    return attack(foe);
  }
  /** What fights and jobs put in the list of news for the AI waits for its next turn. It never starts a turn by itself. */
  function calm(rpg) {
    if (!rpg || rpg.calm) return;
    for (const k of ['setHealth', 'die', 'xp', 'train', 'give', 'take', 'money', 'loot', 'equip', 'tell', 'questEnd', 'status']) {
      const f = rpg[k];
      rpg[k] = (...a) => { const l = world()?.pendingEvents ?? [], n = l.length, r = f(...a); if (k !== 'die' || a[1] !== world()?.player) for (const e of l.slice(n)) e.sb = 1; return r; };
    }
    rpg.calm = true;
  }
  function hook() {
    calm(R());
    const c = window.__play, P = c && Object.getPrototypeOf(c);
    if (!P || P.__sb) return;
    P.__sb = true;
    const { submit, tickFrame } = P;
    P.submit = function (t) { let mine = false; try { mine = takes(this.world, t); } catch (e) { console.warn('[fight]', e); } if (!mine) return submit.call(this, t); quiet(); return {}; };
    P.tickFrame = function (ms) { const r = tickFrame.call(this, ms); if (!this.world.paused) try { step(this.world); } catch (e) { if (!P.__told) { P.__told = true; console.warn('[fight]', e); } } return r; };
  }

  /** The game says "queued" after every command, but this one is already happening. */
  function quiet() {
    const ui = () => R().store().getState(), had = new Set(ui().toasts?.map(t => t.id));
    queueMicrotask(() => { for (const t of ui().toasts ?? []) if (!had.has(t.id)) ui().dismissToast(t.id); });
  }

  // Click an enemy to attack. A right click still opens the game's own menu for it.
  const typing = e => e.target.matches?.('input,textarea,select,[contenteditable]');
  function under(e) {
    const s = window.__vivScene, w = world(), c = s?.game?.canvas;
    if (!on(w) || !opt.fightClick || e.button !== 0 || e.shiftKey || e.target !== c || window.__firstPerson?.on || s.cb?.isTargeting?.() || document.querySelector('.modal,.targeting-banner')) return null;
    const cam = s.cameras.main, r = c.getBoundingClientRect(), p = cam.getWorldPoint((e.clientX - r.x) * cam.width / r.width, (e.clientY - r.y) * cam.height / r.height), x = p.x / 32, y = w.gridSize[1] - p.y / 32;
    return near(w, 30).find(f => x > f.pos[0] - .15 && x < f.pos[0] + f.size[0] + .15 && y > f.pos[1] - .1 && y < f.pos[1] + f.size[1] + .7) ?? null;
  }
  let mine = false;
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) window.addEventListener(type, e => {
    if (type === 'pointerdown') { const f = R() && under(e); mine = !!f && attack(f); if (!f && aim && e.target === window.__vivScene?.game?.canvas) aim = null; }
    if (mine && e.target === window.__vivScene?.game?.canvas) { e.stopImmediatePropagation(); e.preventDefault(); }
    if (type === 'click') mine = false;
  }, true);
  window.addEventListener('keydown', e => {
    if (e.repeat || typing(e) || e.ctrlKey || e.altKey || e.metaKey || !on(world()) || document.querySelector('.modal,#fc-edit,dialog[open]')) return;
    if (e.key.toLowerCase() === 'x') { if (aim) stop(); else if (!attack()) toast('No enemy close to you'); }
    else if (e.key.toLowerCase() === 'z') heal();
    else return;
    e.preventDefault();
    draw();
  });

  // In a fight, the number keys use a skill or ⚔️ from the hotbar at once, without asking for a target first.
  window.addEventListener('keydown', e => {
    const n = /^Digit([1-9])$/.exec(e.code)?.[1], w = n && world(), h = w?.hotbar?.[n - 1];
    if (!h || e.repeat || typing(e) || e.ctrlKey || e.altKey || e.metaKey || !on(w) || w.player.dead || window.__vivScene?.cb?.isTargeting?.() || document.querySelector('.modal,dialog[open]') || !near(w).some(f => sees(w, f))) return;
    if (h.type === 'perk' ? window.__class?.use(w, h.perkId) : h.macro?.name === '⚔️' && attack()) { e.stopImmediatePropagation(); e.preventDefault(); draw(); }
  }, true);

  // ---- The bar during a fight ----
  const bar = el('div', { id: 'ff-bar', className: 'fx', hidden: true });
  document.body.append(bar);
  /** Everything the fallen enemies close to you carry. */
  const fallen = w => w.entities.filter(e => e.dead && e.sbPaid && e.pos && away(e, w.player) < 4 && (e.inventory?.length || e.money > 0));
  function takeAll() {
    const w = world();
    for (const e of w ? fallen(w) : []) R().loot(w, e, e.inventory.map(item => ({ item, count: item.count })), e.money ?? 0);
    window.__play.onWorldChanged?.();
    draw();
  }
  let drawn = '';
  function draw() {
    const w = world(), foes = on(w) && opt.fightBar && !w.player.dead ? near(w).filter(f => sees(w, f) || f === aim?.foe) : [], gone = on(w) && opt.fightBar && !foes.length && !w.player.dead ? fallen(w) : [];
    bar.hidden = !foes.length && !gone.length || !!document.querySelector('.modal,dialog[open],.fx-full');
    if (bar.hidden) return;
    const foe = aim?.foe ?? foes[0], drink = cures(w.player), count = drink.reduce((n, i) => n + i.count, 0), skills = foes.length ? window.__class?.ready(w) ?? [] : [];
    const key = JSON.stringify([foe?.id, foe && Math.round(foe.hp), !!aim, count, skills.map(s => [s.id, Math.ceil(s.wait)]), gone.length, opt.party, w.followers?.length]);
    if (key === drawn && bar.firstChild) return;
    drawn = key;
    if (!foes.length) return bar.replaceChildren(el('button', { className: 'primary', textContent: `💰 Take what they carried (${gone.reduce((n, e) => n + (e.inventory?.length ?? 0) + (e.money > 0 ? 1 : 0), 0)})`, onclick: takeAll }));
    const gap = levelOf(w, foe) - w.progress.level;
    bar.replaceChildren(el('div', { className: `ff-foe ${gap > 2 ? 'hard' : gap < -1 ? 'easy' : ''}` }, el('b', { textContent: foe.name }), el('small', { textContent: `Level ${levelOf(w, foe)}${boss(foe) ? ' · strong' : ''}` }), el('i', {}, el('u', { style: `width:${clamp(foe.hp / foe.maxHp * 100, 0, 100)}%` }), el('span', { textContent: `${Math.ceil(foe.hp)} / ${foe.maxHp}` }))),
      el('button', { className: aim ? 'ff-on' : 'primary', title: 'Or click an enemy', onclick: () => { aim ? stop() : attack(foe); draw(); } }, aim ? '✋ Stop ' : '⚔ Attack ', el('kbd', { textContent: keyOf('x') })),
      ...skills.map(s => el('button', { className: 'small', title: s.text, disabled: s.wait > 0, onclick: () => { window.__class.use(world(), s.id, aim?.foe); draw(); } }, s.name, s.wait > 0 ? el('small', { textContent: ` ${Math.ceil(s.wait)}s` }) : null)),
      count ? el('button', { className: 'small', title: drink[0].template.name, onclick: heal }, `🧪 ${count} `, el('kbd', { textContent: keyOf('z') })) : '',
      w.followers?.length ? el('button', { className: 'small', title: 'What your party does. Click to change it.', onclick: nextParty }, `👥 ${opt.party}`) : '');
  }

  // ---- The level-up window ----
  const HELP = { strength: 'Harder blows up close, more health', dexterity: 'Better at dodging, and with bows, guns and light blades', intellect: 'Stronger magic', perception: 'You hit more often, and more critically', charisma: 'Better prices and haggling' };
  const points = w => { const ranks = n => (n.rank ?? 0) + n.children.reduce((s, c) => s + ranks(c), 0); return 2 * w.progress.level - w.progress.perkTrees.reduce((s, t) => s + ranks(t.root), 0); };
  const skillsPage = () => R().store().getState().setPlayerPanel('character');
  function levelUp(w) {
    const from = pendingLevel ?? w.progress.level;
    pendingLevel = null;
    if (!opt.levelWindow || !R() || document.querySelector('.mm-sheet')) return;
    const body = el('div'), page = sheet(`Level ${w.progress.level}`, 'small-sheet ff-level', body);
    const make = () => {
      const p = w.progress, a = R().attributes(w), more = yourHealth(p.level, a.strength, mods(w).health) - yourHealth(from, a.strength, mods(w).health);
      body.replaceChildren(el('p', { textContent: `${more > 0 ? `+${more} health. ` : ''}Your blows are ${Math.round(((1 + .04 * (p.level - 1)) / (1 + .04 * (from - 1)) - 1) * 100) || 4}% stronger.` }),
        el('h3', { textContent: p.attributePoints ? `Attributes: ${p.attributePoints} to spend` : 'Attributes' }), ...Object.keys(HELP).map(k => el('div', { className: 'ff-attr' }, el('b', { textContent: cap(k) }), el('span', { textContent: a[k] }), p.attributePoints ? el('button', { className: 'small', textContent: '+', ariaLabel: `More ${k}`, onclick: () => { R().raise(w, k); window.__play.onWorldChanged?.(); make(); } }) : el('i'), el('small', { textContent: HELP[k] }))),
        el('h3', { textContent: `Skills: ${points(w)} to spend` }), el('div', { className: 'mm-row' }, el('button', { className: 'primary', textContent: 'Choose skills', onclick: () => { page.close(); skillsPage(); } }),
          window.__class && !window.__class.of(w) ? el('button', { textContent: '🎓 Pick a class', onclick: () => { page.close(); window.__class.choose(); } }) : null, el('button', { textContent: 'Later', onclick: () => page.close() })));
    };
    make();
  }
  S.on((w, entry) => { if (entry.key === 'sim.level.up') pendingLevel ??= Math.max(1, w.progress.level - 1); });
  setInterval(guard(() => {
    hook();
    const w = world();
    if (w && pendingLevel && !fight && !w.player.dead && !document.querySelector('.modal,dialog[open]')) levelUp(w);
    draw();
  }), 250);

  /** Damage and armor of a thing, for the bag. */
  const worth = t => opt.fights ? t?.type === 'wieldable' && !armor(t) ? { damage: Math.round(weapon(t).hit), secs: weapon(t).secs, far: weapon(t).reach > 1, kind: weapon(t).kind } : armor(t) ? { armor: armor(t) } : null : null;
  window.__fight = { opt, on, click: e => { const w = world(); return !!(on(w) && opt.fightClick && isFoe(e) && attack(e)); }, stats, sees, mark, halted, attack, stop, heal, swing, hurt, mend, soul, near, isFoe, away, name, float, story, worth, levelUp, begin, points, get aim() { return aim; }, get now() { return fight; } };

  tab('Fights', () => {
    const w = world(), x = on(w) && stats(w, w.player), line = (a, b) => el('div', { className: 'ff-num' }, el('span', { textContent: a }), el('b', { textContent: b }));
    if (!R()) return [el('p', { textContent: 'This game version moved some things, so fights are left to the game for now.' })];
    return [
      check(opt, 'fights', 'Real fights'), el('p', { className: 'mm-dim', textContent: 'Weapons, armor and levels count, and everyone rolls dice. Blows cost no AI. Anything you type in your own words still goes to the game master. Off: the AI decides everything, like in the plain game.' }),
      check(opt, 'fightClick', 'Click an enemy to attack it'), check(opt, 'fightBack', 'Hit back by myself when I stand still'), check(opt, 'fightBar', 'Bar with enemy, skills and healing'),
      check(opt, 'fightLoot', 'Beaten enemies carry coins and better gear'), check(opt, 'fightRest', 'Wounds heal slowly when it is quiet (a night heals all)'), check(opt, 'levelWindow', 'Window when I reach a new level'),
      el('h3', { textContent: 'Your party' }), pick(opt, 'party', 'When there are enemies', Object.keys(PARTY), draw), el('p', { className: 'mm-dim', textContent: 'Nobody asks for permission to fight anymore. Defend us: they fight whoever comes for you. Attack first: they go for every enemy they see, unless you sneak. Stay back: they keep out of it, and nobody hits them. Little children always stay back.' }),
      ...x ? [el('h3', { textContent: 'You in a fight' }), line('Health', `${Math.ceil(w.player.hp)} / ${w.player.maxHp}`), line(x.arm.t?.name ?? 'Bare hands', `${Math.round(x.hit)} damage every ${x.secs.toFixed(1)} s`), line('Armor', `${Math.round(x.armor)} (${Math.round(100 - 100 * (55 + 5 * x.level) / (55 + 5 * x.level + x.armor))}% less damage from an equal)`), line('To hit an equal', `${Math.round(clamp(74 + x.sharp, 20, 96))}%`), line('Critical', `${Math.round(x.crit)}%`), line('Dodge', `${x.dodge >= 0 ? '+' : ''}${Math.round(x.dodge)}%`),
        el('div', { className: 'mm-row' }, el('button', { className: 'small', textContent: `Attributes and skills${w.progress.attributePoints || points(w) > 0 ? ' (points to spend)' : ''}`, onclick: () => levelUp(w) }))] : [],
      el('h3', { textContent: 'Extra AI' }), el('p', { className: 'mm-dim', textContent: 'Nicer, but each one uses AI turns, which can cost points. All off unless you want them.' }),
      check(opt, 'aiFight', 'Tell how a fight went (one short AI turn per fight)'), check(opt, 'aiLoot', 'Rare finds get their own name and story (one short AI turn each)'), ...window.__class?.extra?.() ?? [], ...window.__trade?.extra?.() ?? [],
    ];
  });
  document.head.append(el('style', { textContent: `
#ff-bar{position:fixed;left:50%;bottom:118px;translate:-50% 0;z-index:9990;display:flex;flex-wrap:wrap;justify-content:center;gap:8px;align-items:center;max-width:min(900px,92vw);padding:8px 12px;border-radius:14px;background:color-mix(in srgb,var(--panel) 90%,transparent);color:var(--text);border:1px solid #b5434b;font:14px var(--ui-font);pointer-events:auto;box-shadow:0 8px 30px #0008}
#ff-bar[hidden]{display:none}#ff-bar kbd{font:11px var(--ui-font);padding:1px 5px;border-radius:4px;background:#0005;border:1px solid #fff3}#ff-bar button:disabled{opacity:.5}
#ff-bar .ff-foe{display:grid;grid-template-columns:auto auto;gap:3px 10px;align-items:baseline;min-width:190px}#ff-bar .ff-foe small{justify-self:end;color:#f0c674}#ff-bar .ff-foe.hard small{color:#ff7a66}#ff-bar .ff-foe.easy small{color:#8fd67a}
#ff-bar .ff-foe i{grid-column:1/-1;position:relative;height:14px;border-radius:9px;background:#0008;overflow:hidden;font-style:normal}#ff-bar u{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#c8323e,#ff6b6b);transition:width .25s}#ff-bar .ff-foe span{position:absolute;inset:0;text-align:center;font-size:11px;line-height:14px}
.ff-pop{position:fixed;z-index:9980;translate:-50% -100%;font:700 22px var(--ui-font);color:#ffd97a;text-shadow:0 2px 4px #000,0 0 2px #000;pointer-events:none;animation:ff-pop 1s ease-out forwards}.ff-pop.bad{color:#ff7a66}@keyframes ff-pop{to{transform:translateY(-46px);opacity:0}}
.ff-attr{display:grid;grid-template-columns:110px 26px 34px 1fr;gap:8px;align-items:center;padding:4px 0}.ff-attr small{opacity:.75}.ff-num{display:flex;justify-content:space-between;gap:12px;padding:3px 0;border-bottom:1px solid var(--border);font-size:14px}` }));
})();
