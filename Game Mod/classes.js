// Classes: pick one at the start of a story (or later), get gear and attributes that go with it, and a skill tree whose skills
// do real things in a fight. The tree sits in the game's own Character window next to the ones the AI made for you.
(() => {
  // ---- The classes (no game needed, so the test can try them) ----
  // A: a skill you use. do: what it does, n: how much at rank 0 to 3, secs: until you can use it again. P: one that always works.
  // In the text, # is how much, by rank.
  const A = (name, say, act, ...kids) => ({ name, say, act, kids }), P = (name, say, mod, n, ...kids) => ({ name, say, mod, n: [n[0] * .7, ...n], kids });
  // Names by the kind of world: long ago or magical, today, far ahead.
  const CLASSES = {
    fighter: { icon: '🛡️', names: ['Fighter', 'Brawler', 'Trooper'], text: 'Stands in front, takes the blows and gives them back.', gives: { strength: 2, perception: 1 }, skill: ['Swordplay', 'Street Fighting', 'Close Combat'],
      gear: [[['Iron Longsword', 'wieldable', 18], ['Chainmail Shirt', 'torso', 22], ['Round Wooden Shield', 'wieldable', 9]], [['Steel Baseball Bat', 'wieldable', 18], ['Riot Vest', 'torso', 24], ['Work Gloves', 'gloves', 6]], [['Shock Baton', 'wieldable', 20], ['Armored Vest', 'torso', 24], ['Riot Shield', 'wieldable', 12]]],
      tree: A('Heavy Blow', 'One mighty blow for #% damage.', { do: 'hit', n: [1.5, 1.9, 2.3, 2.8], secs: 9, fx: 'slash' },
        P('Thick Skin', '+# armor.', 'armor', [6, 12, 18], A('Hold the Line', 'A shield that takes damage worth #% of your health for 12 seconds.', { do: 'shield', n: [.2, .25, .4, .55], secs: 30 }, P('Spikes', 'Whoever hits you up close takes #% of it back.', 'thorns', [.15, .25, .35]))),
        A('Wide Swing', 'Hits every enemy around you for #% damage.', { do: 'area', n: [.8, 1, 1.3, 1.6], area: 2.2, secs: 14, fx: 'slash' }, P('Fury', '+#% damage while you have less than half your health.', 'rage', [.15, .25, .4], A('Earthshaker', '#% damage to every enemy close to you, and they stand dazed for 3 seconds.', { do: 'area', n: [1, 1.2, 1.6, 2], area: 3.5, stun: 3, secs: 40, fx: 'shockwave' }))),
        P('Tough', '+#% health.', 'health', [.08, .16, .25], P('Blood for Blood', 'You heal by #% of the damage you deal.', 'leech', [.04, .07, .1]))) },
    rogue: { icon: '🗡️', names: ['Rogue', 'Street Runner', 'Infiltrator'], text: 'Quick, sharp and gone before anyone hits back.', gives: { dexterity: 2, perception: 1 }, skill: ['Knife Fighting', 'Knife Fighting', 'Close Combat'],
      gear: [[['Balanced Dagger', 'wieldable', 16], ['Soft Leather Boots', 'boots', 10], ['Dark Leather Jerkin', 'torso', 16]], [['Folding Knife', 'wieldable', 14], ['Running Shoes', 'boots', 14], ['Leather Jacket', 'torso', 22]], [['Ceramic Knife', 'wieldable', 18], ['Grip Boots', 'boots', 14], ['Light Stealth Suit', 'torso', 24]]],
      tree: A('Quick Cuts', 'Three fast hits for #% damage each.', { do: 'hit', hits: 3, n: [.5, .6, .75, .95], secs: 9, fx: 'slash' },
        P('Light Feet', 'Enemies miss you more often: +# dodge.', 'dodge', [5, 10, 15], A('Smoke', 'A cloud of smoke: enemies around you see nothing for # seconds.', { do: 'stun', n: [1.5, 2, 3, 4], area: 4, secs: 30, fx: 'smoke_puff' }, P('Deep Pockets', '+#% coins from enemies.', 'coins', [.25, .5, .8]))),
        P('Sharp Eye', '+#% critical hits.', 'crit', [5, 10, 15], A('Weak Spot', 'Always lands, always critical, #% damage.', { do: 'hit', sure: true, n: [.9, 1.1, 1.4, 1.8], secs: 18, fx: 'slash' }, P('Finish It', '+#% damage against anyone with less than half their health.', 'hunter', [.15, .25, .4]))),
        A('Poison', 'A cut that keeps hurting: #% damage over 8 seconds.', { do: 'dot', n: [1.2, 1.6, 2.1, 2.7], secs: 16, fx: 'acid' }, P('Lucky Find', '+#% chance that an enemy carries something better.', 'luck', [8, 14, 20]))) },
    ranger: { icon: '🏹', names: ['Ranger', 'Marksman', 'Sharpshooter'], text: 'Hits from far away and never loses a trail.', gives: { perception: 2, dexterity: 1 }, skill: ['Archery', 'Marksmanship', 'Marksmanship'],
      gear: [[['Yew Longbow', 'wieldable', 20], ['Traveling Cloak', 'torso', 12], ['Healing Salve', 'consumable', 8, 2]], [['Hunting Rifle', 'wieldable', 30], ['Field Jacket', 'torso', 14], ['Bandages', 'consumable', 8, 2]], [['Pulse Rifle', 'wieldable', 30], ['Scout Jacket', 'torso', 14], ['Medical Stims', 'consumable', 8, 2]]],
      tree: A('Aimed Shot', 'Takes its time and always lands: #% damage, from far away.', { do: 'hit', sure: true, far: true, n: [1, 1.2, 1.5, 1.9], secs: 11 },
        A('Volley', 'Hits everyone near your enemy for #% damage.', { do: 'area', far: true, at: 'foe', n: [.7, .9, 1.1, 1.4], area: 2.5, secs: 16 }, P('Quick Hands', '+#% damage.', 'dmg', [.06, .12, .18])),
        P('Steady Hand', '+#% to hit.', 'sharp', [5, 10, 15], P('Eagle Eye', '+#% critical hits.', 'crit', [4, 8, 12], A('Pinning Shot', 'Your enemy cannot move or strike for # seconds.', { do: 'stun', far: true, at: 'foe', times: .8, n: [2.5, 3, 4, 5], secs: 22, fx: 'roots' }))),
        P('Hunter', '+#% damage against anyone with less than half their health.', 'hunter', [.1, .2, .3], P('Field Care', 'Things that heal give #% more.', 'potions', [.2, .4, .6]))) },
    mage: { icon: '🔮', names: ['Mage', 'Psychic', 'Tech Adept'], text: 'Weak arms, terrible fireballs.', gives: { intellect: 3 }, skill: ['Spellcasting', 'Mind Magic', 'Energy Manipulation'],
      gear: [[['Ash Wood Staff', 'wieldable', 20], ['Wool Robe', 'torso', 12], ['Healing Potion', 'consumable', 10, 1]], [['Old Focus Crystal', 'wieldable', 20], ['Long Coat', 'torso', 14], ['Bandages', 'consumable', 8, 1]], [['Energy Focus Crystal', 'wieldable', 22], ['Insulated Coat', 'torso', 14], ['Medical Stims', 'consumable', 8, 1]]],
      tree: A('Bolt', 'A bolt of pure power for #% damage, from far away.', { do: 'hit', magic: true, far: true, n: [1.4, 1.7, 2.1, 2.6], secs: 7, fx: 'arcane_orb' },
        A('Fire Burst', 'Burns everyone near your enemy for #% damage.', { do: 'area', magic: true, far: true, at: 'foe', n: [.9, 1.1, 1.4, 1.8], area: 2.5, secs: 16, fx: 'explosion' }, P('Deep Well', '+#% damage with magic.', 'magic', [.08, .16, .25], A('Falling Star', '#% damage where your enemy stands, and everyone near is dazed for 2 seconds.', { do: 'area', magic: true, far: true, at: 'foe', n: [1.6, 2, 2.6, 3.4], area: 3, stun: 2, secs: 45, fx: 'meteor' }))),
        A('Freeze', 'Your enemy stands frozen for # seconds.', { do: 'stun', magic: true, far: true, at: 'foe', times: .6, n: [2.5, 3, 4, 5], secs: 18, fx: 'ice' }, P('Ward', '+# armor.', 'armor', [6, 12, 18])),
        A('Barrier', 'Takes damage worth #% of your health for 12 seconds.', { do: 'shield', n: [.22, .3, .45, .6], secs: 26 }, P('Life Drain', 'You heal by #% of the damage you deal.', 'leech', [.04, .07, .1]))) },
    healer: { icon: '✨', names: ['Healer', 'Medic', 'Field Medic'], text: 'Keeps everyone standing, and is no pushover either.', gives: { intellect: 1, perception: 1, charisma: 1 }, skill: ['First Aid', 'First Aid', 'First Aid'],
      gear: [[['Oak Staff', 'wieldable', 18], ['Pilgrim Robe', 'torso', 12], ['Healing Potion', 'consumable', 10, 3]], [['Police Baton', 'wieldable', 16], ['Paramedic Jacket', 'torso', 14], ['First Aid Kit', 'consumable', 12, 3]], [['Shock Baton', 'wieldable', 18], ['Medic Vest', 'torso', 16], ['Medical Stims', 'consumable', 10, 3]]],
      tree: A('Mend', 'Heals you by #% of your health.', { do: 'heal', n: [.2, .28, .38, .5], secs: 18 },
        P('Kind Hands', 'Things that heal give #% more.', 'potions', [.25, .5, .8], A('Everyone Up', 'Heals you and everyone who travels with you by #%.', { do: 'heal', all: true, n: [.2, .25, .35, .5], secs: 40 }, P('Long Life', '+#% health.', 'health', [.08, .16, .25]))),
        A('Bright Light', 'A beam of light for #% damage, from far away.', { do: 'hit', magic: true, far: true, n: [1.1, 1.3, 1.6, 2], secs: 9, fx: 'smite' }, P('Quiet Strength', '+#% damage with magic and staffs.', 'magic', [.08, .15, .22])),
        A('Shelter', 'Takes damage worth #% of your health for 12 seconds.', { do: 'shield', n: [.2, .28, .4, .55], secs: 28 }, P('Calm', 'Wounds close #% faster when it is quiet.', 'regen', [.5, 1, 2], P('Iron Will', '+# armor.', 'armor', [5, 10, 15])))) },
    leader: { icon: '🎭', names: ['Bard', 'Charmer', 'Envoy'], text: 'Talks well, trades well, and makes friends braver.', gives: { charisma: 3 }, skill: ['Persuasion', 'Persuasion', 'Persuasion'],
      gear: [[['Slim Rapier', 'wieldable', 20], ['Fine Doublet', 'torso', 20], ['Lute', 'misc', 15]], [['Heavy Cane', 'wieldable', 12], ['Tailored Jacket', 'torso', 24], ['Acoustic Guitar', 'misc', 20]], [['Slim Blaster', 'wieldable', 26], ['Diplomat Coat', 'torso', 22], ['Pocket Translator', 'misc', 15]]],
      tree: A('Rally', 'You and your friends deal #% more damage for 10 seconds.', { do: 'buff', all: true, n: [.15, .2, .3, .4], secs: 24, fx: 'buff' },
        P('Good Company', 'Your friends deal #% more damage.', 'friends', [.15, .3, .5], A('Brave Words', 'Heals you and everyone who travels with you by #%.', { do: 'heal', all: true, n: [.15, .2, .28, .4], secs: 36 })),
        A('Mocking Words', 'Enemies close to you stop, too angry or puzzled to strike, for # seconds.', { do: 'stun', n: [1.5, 2, 3, 4], area: 5, secs: 28, fx: 'music_notes' }, A('Showstopper', '#% damage to one enemy who never saw it coming.', { do: 'hit', sure: true, n: [1, 1.2, 1.5, 1.9], secs: 20, fx: 'slash' })),
        P('Silver Tongue', 'Prices are #% better.', 'prices', [.03, .06, .1], P('Haggler', '+#% when you haggle.', 'haggle', [8, 14, 20], P('Well Traveled', '+#% experience.', 'learn', [.05, .1, .15])))) },
  };
  const PART = new Set(['dmg', 'magic', 'health', 'leech', 'thorns', 'regen', 'learn', 'coins', 'friends', 'hunter', 'rage', 'potions', 'prices']); // these are shares: .1 is 10%
  const KIND = [/\b(?:starships?|spaceships?|space stations?|galax\w+|androids?|cyber\w*|cybernetic\w*|interstellar|orbital|terraform\w*|holo\w+|sci-?fi|neon|megacit\w+|mechs?|warp|colony ship|plasma)\b/gi, /\b(?:smartphones?|internet|cars?|highways?|apartments?|police|high ?school|university|suburb\w*|downtown|television|coffee shop|subway|skyscrapers?|email|laptops?|zombies?|modern|taxi|hospital|19[2-9]\d|20[0-4]\d)\b/gi, /\b(?:magic\w*|kingdom|castle|swords?|knights?|wizards?|dragons?|elves|elven|dwarves|medieval|guilds?|village|realm|spell\w*|rune\w*|tavern|alchem\w+|emperor|temple)\b/gi];
  /** Is this world long ago or magical (0), today (1) or far ahead (2)? */
  function kindOf(text) {
    const [next, now, old] = KIND.map(r => new Set((String(text).match(r) ?? []).map(m => m.toLowerCase())).size);
    return next >= 2 && next >= old ? 2 : now >= 2 && now > old ? 1 : 0;
  }
  const number = (node, r) => { const n = (node.act?.n ?? node.n)[r]; return node.act ? node.act.do === 'stun' ? n : Math.round(n * 100) : Math.round(n * (PART.has(node.mod) ? 100 : 1)); };
  const say = (node, root) => node.say.replace('#', (root ? [0, 1, 2, 3] : [1, 2, 3]).map(r => number(node, r)).join('/')) + (node.act ? ` Ready again after ${node.act.secs} seconds.` : ' Always works.');
  /** The tree as the game keeps it. Ids say which skill it is, so a rename or a saved game changes nothing. */
  function treeOf(id, name) {
    const make = (n, path) => ({ id: `sb-${id}-${path}`, name: n.name, description: say(n, !path.includes('.')), type: n.act ? 'active' : 'passive', physicalDescription: `a symbol of ${n.name.toLowerCase()}, a skill of a ${CLASSES[id].names[0].toLowerCase()}`, children: n.kids.map((k, i) => make(k, `${path}.${i}`)), ...!path.includes('.') && { learned: true, storyGranted: true, rank: 0 } });
    return { name, root: make(CLASSES[id].tree, '0') };
  }
  /** Which of our skills has this id. */
  function skillOf(id) {
    const [, c, path] = /^sb-(\w+)-([\d.]+)$/.exec(id ?? '') ?? [];
    return CLASSES[c] ? path.split('.').slice(1).reduce((n, i) => n?.kids[i], CLASSES[c].tree) : undefined;
  }
  // Skills the AI made up get something that fits their words.
  const ACTS = [
    [/\b(?:heal\w*|mend\w*|restor\w*|cure\w*|bandag\w*|soothe\w*)\b/i, { do: 'heal', n: [.2, .25, .35, .45] }], [/\b(?:shield\w*|barrier|ward\w*|protect\w*|brace\w*|absorb\w*|deflect\w*|parry)\b/i, { do: 'shield', n: [.2, .25, .35, .5] }],
    [/\b(?:stun\w*|freez\w*|frozen|paraly\w+|bind\w*|root\w*|entangl\w+|sleep\w*|blind\w*|daz\w+|slow\w*|immobil\w+|snare\w*|disorient\w*|confus\w*)\b/i, { do: 'stun', at: 'foe', far: true, times: .5, n: [2, 2.5, 3.5, 4.5], fx: 'stun' }],
    [/\b(?:explo\w+|blast\w*|nova|storm|shockwave|wave|all (?:nearby )?enemies|multiple|surrounding|area|cone|burst|gust\w*|quake)\b/i, { do: 'area', at: 'foe', far: true, n: [.8, 1, 1.3, 1.6], area: 2.5, fx: 'explosion' }],
    [/\b(?:rage|berserk|empower\w*|adrenaline|inspir\w*|rally\w*|bolster\w*|embolden\w*)\b/i, { do: 'buff', n: [.15, .2, .3, .4], fx: 'buff' }], [/\b(?:hast\w+|swift\w*|speed\w*|quicken\w*)\b/i, { do: 'quick', n: [.2, .3, .4, .5], fx: 'haste' }],
    [/\b(?:bolt|arrow|shot|shoot\w*|hurl\w*|throw\w*|ray|beam|projectile|missile|lance of)\b/i, { do: 'hit', far: true, n: [1.2, 1.5, 1.9, 2.4] }], [/\b(?:strike\w*|slash\w*|stab\w*|punch\w*|kick\w*|smash\w*|attack\w*|blow|cut\w*|thrust\w*|lunge\w*|cleave\w*|damage\w*|crush\w*|bash\w*)\b/i, { do: 'hit', n: [1.4, 1.7, 2.1, 2.6] }],
  ];
  const guess = node => { const act = node?.type === 'active' && ACTS.find(([r]) => r.test(`${node.name} ${node.description}`))?.[1]; return act ? { name: node.name, act: { ...act, magic: /magic|spell|arcane|mana|rune|aether|elemental|psychic|energy/i.test(node.description), secs: null } } : undefined; };
  const PASSIVE = [[/\b(?:dodg\w*|evad\w*|evasi\w*|nimble|agil\w*|reflex\w*)\b/i, 'dodge', 3], [/\b(?:crit\w*|precis\w*|weak ?(?:spot|point)s?|lethal)\b/i, 'crit', 3], [/\b(?:barter\w*|haggl\w*|merchants?|prices?|bargain\w*)\b/i, 'prices', .02], [/\b(?:tough\w*|armou?r|resist\w*|endur\w*|iron skin)\b/i, 'armor', 3], [/\b(?:health|vital\w*|hardy|stamina)\b/i, 'health', .04], [/\b(?:regenerat\w*|recover\w*)\b/i, 'regen', .4], [/\b(?:damage|weapons?|blades?|strikes?)\b/i, 'dmg', .04], [/\b(?:luck\w*|fortune|treasure|salvage)\b/i, 'luck', 4], [/\b(?:aim\w*|accura\w*|marksman\w*)\b/i, 'sharp', 3]];
  // What the best finds can do on top of their numbers.
  const GIFTS = { 'Thirsty Edge': ['You heal by 5% of the damage you deal.', { leech: .05 }], 'Killer Instinct': ['+8% critical hits.', { crit: 8 }], 'Guardian': ['+8 armor.', { armor: 8 }], "Finder's Luck": ['+10% chance that an enemy carries something better.', { luck: 10 }], 'Wind at Your Back': ['+7 dodge.', { dodge: 7 }], 'Giant Strength': ['+10% damage.', { dmg: .1 }], 'Bite Back': ['Whoever hits you up close takes 20% of it back.', { thorns: .2 }], 'Big Heart': ['+10% health.', { health: .1 }] };
  const gift = (rand = Math.random) => { const all = Object.keys(GIFTS), name = all[Math.floor(rand() * all.length)]; return { name, description: `${GIFTS[name][0]} Works while you wear it.`, type: 'passive', physicalDescription: `a glowing symbol of ${name.toLowerCase()}` }; };
  /** Everything that always works for you, added up: { dmg: .12, crit: 5, ... } */
  function sum(progress, equipment, guessing) {
    const out = {}, add = (k, n) => { out[k] = (out[k] ?? 0) + n; };
    const walk = n => { if (n.learned && n.type === 'passive') { const s = skillOf(n.id); if (s) add(s.mod, s.n[Math.min(3, n.rank ?? 0)]); else if (guessing && progress.equippedPassives?.includes(n.id)) { const g = PASSIVE.find(([r]) => r.test(`${n.name} ${n.description}`)); if (g) add(g[1], g[2] * Math.max(1, n.rank ?? 1)); } } n.children.forEach(walk); };
    for (const t of progress.perkTrees) walk(t.root);
    for (const i of Object.values(equipment ?? {})) for (const p of i?.template.perks ?? []) for (const [k, n] of Object.entries(GIFTS[p.name]?.[1] ?? {})) add(k, n);
    return out;
  }
  window.__classRules = { CLASSES, kindOf, treeOf, skillOf, guess, gift, sum, GIFTS };
  if (!window.__modMenu?.sheet) return; // the test only needs what's above

  // ---- In the game ----
  const S = window.__sceneImages, { el, check, options, tab, sheet, toggle } = window.__modMenu, { toast, guard } = S;
  const opt = options({ classes: true, classAsk: true, skillsGuess: true, aiClass: false }), world = () => window.__play?.world?.player && document.querySelector('.game-root') ? window.__play.world : null;
  const F = () => window.__fight, R = () => window.__rpg, cap = s => s[0].toUpperCase() + s.slice(1);
  const of = w => w.sb?.cls && CLASSES[w.sb.cls.id] ? w.sb.cls : null;
  let kept = null;
  const mods = w => { const now = w.activeRealSecs; if (!opt.classes) return {}; if (kept?.w !== w || now - kept.at > .5 || now < kept.at) kept = { w, at: now, all: sum(w.progress, w.player.equipment, opt.skillsGuess) }; return kept.all; };
  const nodes = w => { const out = [], walk = n => { out.push(n); n.children.forEach(walk); }; w.progress.perkTrees.forEach(t => walk(t.root)); for (const i of Object.values(w.player.equipment ?? {})) out.push(...i?.template.perks ?? []); return out; };

  /** Become this class. A change gives back what the last one gave you, and its skill points. */
  function become(w, id, name) {
    const c = CLASSES[id], old = of(w), p = w.progress, k = kindOf(w.worldBackground);
    if (old) {
      for (const [a, n] of Object.entries(old.gave)) p.attributes[a] = Math.max(1, p.attributes[a] - n);
      p.perkTrees = p.perkTrees.filter(t => !t.root.id.startsWith('sb-'));
      p.equippedPassives = p.equippedPassives.filter(i => !i.startsWith('sb-'));
      w.hotbar = w.hotbar.map(h => h?.perkId?.startsWith('sb-') ? null : h);
      const s = p.skills.find(s => s.name === old.skill);
      if (s) { s.level = Math.max(0, s.level - old.taught); if (old.added && !s.level && !s.xp) p.skills = p.skills.filter(x => x !== s); }
    }
    if (!R().tree(w, treeOf(id, name))) return toast('You already have ten skill trees, and the game has no room for more'), false;
    for (const [a, n] of Object.entries(c.gives)) p.attributes[a] += n;
    const skill = p.skills.find(s => s.name.toLowerCase() === c.skill[k].toLowerCase()), add = 2;
    if (skill) skill.level += add; else p.skills.push({ name: c.skill[k], level: add, xp: 0 });
    w.sb ??= {};
    w.sb.cls = { id, name, gave: c.gives, skill: skill?.name ?? c.skill[k], taught: add, added: !skill };
    if (!w.sb.geared) {
      w.sb.geared = true;
      for (const [n, type, value, count = 1] of c.gear[k]) {
        const t = R().item(w, { name: n, type, quality: 'common', value });
        R().give(w.player, t, count);
        const slot = window.__bagRules?.slotsOf(t).find(s => !w.player.equipment?.[s]), mine = w.player.inventory.find(i => i.template === t); // only where nothing is worn yet
        if (slot && mine) R().equip(w, w.player, mine.id, slot);
      }
    }
    const free = w.hotbar.findIndex(h => !h);
    if (free >= 0) w.hotbar[free] = { type: 'perk', perkId: `sb-${id}-0` };
    kept = null;
    R().effect(w, { kind: 'burst', effect: 'levelup', target: w.player.id });
    R().say(w, 'story', `${old ? 'From now on you are' : 'You are'} a ${name}.`);
    R().tell(w, 'action', `${w.player.name} is a ${name.toLowerCase()} by trade: ${c.text}`, { always: true, actors: [w.player.name] });
    window.__play.onWorldChanged?.();
    if (opt.aiClass) fitting(w, id, name);
    return true;
  }
  /** Extra AI: names for the class's skills that fit this world. What they do stays the same. */
  async function fitting(w, id, name) {
    try {
      const mine = w.progress.perkTrees.find(t => t.root.id === `sb-${id}-0`), all = [], walk = n => { all.push(n); n.children.forEach(walk); };
      walk(mine.root);
      const a = await F().story(`You name skills in a story game. World: ${String(w.worldBackground).slice(0, 900)}\nThe player is a ${name}. Give each skill a short name (at most 4 words) that fits this world and still says what it does.\n${all.map((n, i) => `${i + 1}. ${n.name}: ${n.description}`).join('\n')}\nReturn ONLY JSON: {"names":["...", one for each skill in order]}`);
      if (a?.names?.length !== all.length) throw new Error('not one name for each skill');
      all.forEach((n, i) => { const s = String(a.names[i]).trim().slice(0, 40); if (s) n.name = s; });
      window.__play.onWorldChanged?.();
      toast('Your skills got names that fit this world');
    } catch (e) { console.warn('[class]', e.message); toast("The AI didn't answer, so your skills keep their usual names"); }
  }

  /** The window where you pick one. */
  function choose() {
    const w = world();
    if (!w || !R() || document.querySelector('.fk-sheet')) return;
    const k = kindOf(w.worldBackground), old = of(w), grid = el('div', { className: 'fk-grid' }), foot = el('div', { className: 'fk-foot' });
    const page = sheet(old ? 'Change your class' : 'What are you good at?', 'fk-sheet', el('p', { textContent: old ? `You are a ${old.name} now. Changing gives back that class's skill points and attributes. Starting gear comes only once.` : 'Your class gives you gear, better attributes and its own skill tree. It never stops you from doing anything else, and you can change it later in F7 > Adventure.' }), grid, foot);
    let sure = false;
    const show = id => {
      const c = CLASSES[id], name = el('input', { type: 'text', value: c.names[k], maxLength: 30, ariaLabel: 'What your class is called' });
      for (const b of grid.children) b.classList.toggle('on', b.dataset.id === id);
      foot.replaceChildren(el('div', {}, el('b', { textContent: 'You start with ' }), c.gear[k].map(g => g[3] > 1 ? `${g[3]} ${g[0]}` : g[0]).join(', ')), el('div', {}, el('b', { textContent: 'First skill ' }), `${c.tree.name}: ${say(c.tree, true)}`), el('div', {}, el('b', { textContent: 'Later ' }), c.tree.kids.map(n => n.name).join(', '), ' and more'),
        el('div', { className: 'mm-row' }, el('label', {}, 'Called ', name), el('button', { className: 'primary', textContent: old ? `Become a ${c.names[k]}` : `I'm a ${c.names[k]}`, onclick: () => { if (become(w, id, name.value.trim() || c.names[k])) { page.close(); toast('Your skills are in the Character window (P)'); } } })));
    };
    grid.append(...Object.entries(CLASSES).filter(([id]) => id !== old?.id).map(([id, c]) => { const b = el('button', { className: 'fk-card', onclick: () => show(id) }, el('span', { textContent: c.icon }), el('b', { textContent: c.names[k] }), el('small', { textContent: c.text }), el('i', { textContent: Object.entries(c.gives).map(([a, n]) => `+${n} ${cap(a)}`).join('  ') })); b.dataset.id = id; return b; }));
    if (!old) foot.replaceChildren(el('div', { className: 'mm-row' }, el('button', { textContent: 'No class, thanks', onclick: () => { sure = true; (w.sb ??= {}).noClass = true; page.close(); } })));
    page.box.addEventListener('close', () => { if (!old && !sure && !of(w)) (w.sb ??= {}).noClass = true; });
  }

  // ---- Using a skill ----
  const damageOf = (w, act) => { // magic doesn't need a staff, but a good one helps
    if (!act.magic) return {};
    const x = F().stats(w, w.player), a = R().attributes(w), m = mods(w);
    return x.arm.w.kind === 'magic' ? {} : { hit: 12 * (1 + .06 * (a.intellect - 4)) * (1 + .04 * (w.progress.level - 1)) * (1 + (m.dmg ?? 0) + (m.magic ?? 0)) };
  };
  function stun(w, foe, secs, fx) { F().soul(foe).stun = w.activeRealSecs + secs; foe.walk = undefined; F().mark(w, foe, 'Cannot act', '💫', secs, ['ice', 'roots', 'sleep'].includes(fx) ? fx : 'stun', [{ type: 'rooted' }]); }
  /** Does the skill with this id. True if it was handled here, false if it's one for the AI. */
  function use(w, id, target) {
    const node = nodes(w).find(n => n.id === id);
    if (!node?.learned || !opt.classes || !F()?.on(w)) return false;
    const mine = skillOf(id), foes = F().near(w).filter(f => F().sees(w, f)), skill = mine ?? (opt.skillsGuess && foes.length ? guess(node) : null);
    if (!skill?.act || target && target !== w.player && !F().isFoe(target)) return false;
    if (F().halted(w)) return true;
    if (target === w.player) target = undefined; // a blow is never for yourself
    const { act } = skill, me = w.player, now = w.activeRealSecs, r = Math.min(3, node.rank ?? (mine ? 0 : 1)), n = act.n[r], self = ['heal', 'shield', 'buff', 'quick'].includes(act.do), reach = act.far ? 9 : F().stats(w, me).reach;
    if ((w.progress.perkCooldowns[id] ?? 0) > now) return toast(`${node.name} is ready again in ${Math.ceil(w.progress.perkCooldowns[id] - now)} seconds`), true;
    const foe = self ? null : target ?? (F().aim?.foe && !F().aim.foe.dead ? F().aim.foe : null) ?? foes[0] ?? F().near(w, 9)[0];
    if (!self && !(act.area && act.at !== 'foe')) {
      if (!foe) return toast('No enemy close to you'), true;
      if (!R().inRange(w, me, foe, reach)) return F().attack(foe), toast(`Too far away for ${node.name}. Moving closer.`), true;
    }
    const all = act.area ? F().near(w, act.area + 9).filter(f => F().away(f, act.at === 'foe' ? foe : me) <= act.area + .5) : foe ? [foe] : [];
    if (act.area && !all.length) return toast('No enemy close enough'), true;
    const stats = damageOf(w, act), kind = act.magic ? 'magic' : undefined;
    w.progress.perkCooldowns[id] = now + (act.secs ?? 20);
    F().begin(w, foe ?? all[0]);
    if (self) window.__moves?.play(me, 'cast');
    if (act.do === 'hit') for (let i = 0; i < (act.hits ?? 1) && !foe.dead; i++) F().swing(w, me, foe, { times: n, sure: act.sure, fx: act.fx, kind, stats });
    if (act.do === 'area') { if (act.fx) R().effect(w, { kind: 'burst', effect: act.fx, target: (act.at === 'foe' ? foe : me).id }); for (const f of all) { F().swing(w, me, f, { times: n, kind, stats, fx: 'hit' }); if (act.stun && !f.dead) stun(w, f, act.stun, act.fx); } }
    if (act.do === 'stun') { if (['smoke_puff', 'music_notes'].includes(act.fx)) R().effect(w, { kind: 'burst', effect: act.fx, target: me.id }); for (const f of all) { if (act.times) F().swing(w, me, f, { times: act.times, kind, stats, sure: false }); if (!f.dead) stun(w, f, n, act.fx); } }
    if (act.do === 'dot') { const hit = F().swing(w, me, foe, { times: .5, fx: act.fx === 'acid' ? 'slash' : act.fx }); if (!foe.dead && !hit.miss) { F().soul(foe).dot = { each: Math.max(1, Math.round(F().stats(w, me).hit * n / 8)), left: 8, next: now + 1 }; F().mark(w, foe, 'Poisoned', '🧪', 8, 'acid'); } }
    if (act.do === 'heal') for (const e of [me, ...act.all ? (w.followers ?? []).filter(f => !f.dead) : []]) F().mend(w, e, e.maxHp * n);
    if (act.do === 'shield') { Object.assign(F().soul(me), { shield: me.maxHp * n, shieldTo: now + 12 }); F().mark(w, me, 'Shielded', '🛡️', 12, 'shield', [], () => F().soul(me).shield > 0); }
    if (act.do === 'buff' || act.do === 'quick') for (const e of [me, ...act.all ? (w.followers ?? []).filter(f => !f.dead) : []]) { Object.assign(F().soul(e), act.do === 'buff' ? { strong: now + 10, more: n } : { quick: now + 10, fast: n }); F().mark(w, e, act.do === 'buff' ? 'Stronger' : 'Faster', '💪', 10, act.do === 'buff' ? 'holy_glow' : 'haste'); }
    if (foe && !foe.dead && F().isFoe(foe)) F().attack(foe);
    R().say(w, 'mechanic', `✦ ${node.name}`);
    return true;
  }
  /** What keeps going by itself, like poison. fight.js calls this. */
  function step(w, now) {
    for (const f of F().near(w, 20)) {
      const d = F().soul(f).dot;
      if (!d || now < d.next) continue;
      d.next = now + 1;
      if (--d.left < 0) F().soul(f).dot = null; else F().hurt(w, w.player, f, d.each, 'poison');
    }
  }
  /** The skills for the bar in a fight: the ones of your class, then others that do something in one. */
  const ready = w => !opt.classes ? [] : nodes(w).filter(n => n.type === 'active' && n.learned && (skillOf(n.id) || opt.skillsGuess && guess(n))).sort((a, b) => !!skillOf(b.id) - !!skillOf(a.id)).slice(0, 5)
    .map(n => ({ id: n.id, name: n.name, text: n.description, wait: Math.max(0, (w.progress.perkCooldowns[n.id] ?? 0) - w.activeRealSecs) }));
  window.__cooldown = c => { const act = skillOf(c?.node?.id)?.act; return act && opt.classes ? act.secs : undefined; };

  window.__class = { mods, of, choose, use, step, ready, gift: () => opt.classes ? gift() : null, extra: () => [check(opt, 'aiClass', 'Skill names that fit your world (one AI turn when you pick a class)')] };

  // A new story asks once.
  setInterval(guard(() => {
    const w = world();
    if (!w || !opt.classes || !opt.classAsk || !R() || !F()?.on(w) || of(w) || w.sb?.noClass || w.progress.level > 1 || w.activeRealSecs < 3 || w.activeRealSecs > 90 || w.player.dead || F().now || document.querySelector('.modal,dialog[open],.tutorial,.fx-full')) return;
    choose();
  }), 1500);

  tab('Class', () => {
    const w = world(), c = w && of(w);
    if (!R()) return [el('p', { textContent: 'This game version moved some things, so classes wait for an update.' })];
    return [
      c ? el('div', { className: 'fk-now' }, el('span', { textContent: CLASSES[c.id].icon }), el('div', {}, el('b', { textContent: c.name }), el('small', { textContent: CLASSES[c.id].text }))) : el('p', { textContent: 'A class gives you gear, attributes and a skill tree whose skills really do what they say. You can still do anything else.' }),
      el('div', { className: 'mm-row' }, el('button', { className: 'primary', textContent: c ? '🎓 Change class' : '🎓 Pick a class', disabled: !w, onclick: () => { toggle(); choose(); } }), c ? el('button', { textContent: 'My skills', onclick: () => { toggle(); R().store().getState().setPlayerPanel('character'); } }) : null),
      ...w ? [el('h3', { textContent: 'What always works for you' }), ...(l => l.length ? l : [el('p', { className: 'mm-dim', textContent: 'Nothing yet. Skills that always work and special gear show up here.' })])(Object.entries(mods(w)).map(([k, n]) => el('div', { className: 'ff-num' }, el('span', { textContent: LABEL[k] ?? k }), el('b', { textContent: PART.has(k) ? `+${Math.round(n * 100)}%` : `+${Math.round(n)}` }))))] : [],
      check(opt, 'classes', 'Classes and skills that do real things'), check(opt, 'classAsk', 'Ask at the start of a new story'), check(opt, 'skillsGuess', "Skills the AI made up also work right away in a fight (off: they're told by the AI)"),
    ];
  });
  const LABEL = { dmg: 'Damage', magic: 'Magic damage', sharp: 'To hit', crit: 'Critical hits', dodge: 'Dodge', armor: 'Armor', health: 'Health', leech: 'Healing from your blows', thorns: 'Hits back', regen: 'Healing over time', learn: 'Experience', coins: 'Coins from enemies', luck: 'Better finds', friends: "Your friends' damage", hunter: 'Damage to the wounded', rage: 'Damage when hurt', potions: 'Healing things', prices: 'Better prices', haggle: 'Haggling' };
  document.head.append(el('style', { textContent: `
.mm-sheet.fk-sheet{height:max-content;max-height:92vh}.fk-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.fk-card{display:grid;gap:4px;justify-items:start;text-align:left;padding:12px 14px;border-radius:12px;white-space:normal;line-height:1.35}.fk-card span{font-size:28px}.fk-card b{font-size:18px;color:var(--accent)}.fk-card small{opacity:.85;font-size:14px}.fk-card i{font-size:13px;opacity:.75}
.fk-card.on{outline:2px solid var(--accent);background:color-mix(in srgb,var(--accent) 16%,transparent)}.fk-foot{display:grid;gap:6px;margin-top:14px;font-size:15px}.fk-foot input{width:180px}.fk-foot .mm-row{align-items:center;justify-content:flex-end}
.fk-now{display:flex;gap:12px;align-items:center;font-size:15px}.fk-now>span{font-size:34px}.fk-now>div{display:grid}.fk-now b{font-size:18px;color:var(--accent)}` }));
})();
