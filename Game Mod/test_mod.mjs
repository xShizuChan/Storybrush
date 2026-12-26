// node test_mod.mjs : checks scene prompts and the no-minors rule without the game.
import fs from 'node:fs'; import assert from 'node:assert'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
globalThis.window = { addEventListener() {} };
(0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'scene-images.js'), 'utf8'));
const { describe, isYoung } = window.__sceneImages;
const npc = (name, look, x = 1, extra = {}) => ({ type: 'npc', name, physicalDescription: look, pos: [x, 1], ...extra });
const player = { type: 'player', name: 'Rowan', gender: 'Female', description: 'A tall ranger with red hair', pos: [1, 1], equipment: { body: { template: { name: 'Green cloak' } } } };
const world = npcs => ({ player, entities: [player, ...npcs], gameTimeSecs: 22 * 3600, weather: { kind: 'rain' },
  regions: [{ name: 'Village', description: 'A village.', position: [0, 0], size: [50, 50] }, { name: 'Tavern', description: 'A warm taproom. Loud.', position: [0, 0], size: [9, 9] }] });
const line = (name, target) => ({ type: 'dialogue', text: `${name} (to ${target}): "Hello"`, params: { name, target } });
const s = describe(world([npc('Mira', 'Stout innkeeper, grey braid')]), [{ type: 'story', text: '> I ask Mira: "Hello"' }, line('Mira', 'Rowan'), { type: 'story', text: 'Mira: pours ale' }]);
for (const part of ['Tavern', 'at night', 'rain', 'Stout innkeeper', 'red hair', 'Green cloak', 'pours ale']) assert(s.prompt.includes(part), part + ' missing: ' + s.prompt);
assert(!s.safe, 'adults only: normal mode');
assert(!s.prompt.includes('Hello'), 'speech must not reach the prompt');
for (const kid of [npc('Tom', 'Freckled ten-year-old, straw hat'), npc('Ann', 'Young girl in a red dress'), npc('Pip', 'Messy hair', 1, { voiceProfile: { age: ['Teen'] } }), npc('Lia', '16 years old, blonde')]) {
  assert(isYoung(kid), kid.name);
  const picnic = { type: 'story', text: `${kid.name}: unpacks a picnic` };
  const ok = describe(world([kid]), [line(kid.name, 'Rowan'), picnic]);
  assert(ok.safe && ok.prompt && !ok.prompt.includes('picnic'), 'everyday scene: safe mode, no story text');
  for (const bad of [`${kid.name}: kisses Rowan`, `${kid.name}: undresses`, 'They flirt by the bed'])
    assert(describe(world([kid]), [line(kid.name, 'Rowan'), { type: 'story', text: bad }]).skip, bad);
  assert(describe({ ...world([kid]), log: [{ type: 'flavor', text: 'A sensual mood.' }] }, [line(kid.name, 'Rowan')]).skip, 'recent context counts');
  assert(describe(world([{ ...kid, physicalDescription: kid.physicalDescription + ', skimpy top' }]), [line(kid.name, 'Rowan')]).skip, 'look counts');
  const bath = world([kid]); bath.regions[1] = { ...bath.regions[1], name: 'Bathhouse' };
  assert(describe(bath, [line(kid.name, 'Rowan')]).skip, 'private places count');
}
const adult = { voiceProfile: { age: ['Adult'] } };
for (const a of [npc('Tess', 'Blonde tavern girl, apron', 1, adult), npc('Maid girl', 'Black dress', 1, adult), npc('Oda', 'Stout baker', 1, { ...adult, description: 'A mother of two children' }), npc('Ann', 'Woman in a baby blue dress, kid gloves', 1, { ...adult, description: 'Raises her five-year-old daughter' }), npc('Zoe', 'College student, long red hair', 1, adult), npc('Kay', 'Tavern girl, a young woman with red hair')]) {
  assert(!isYoung(a), a.name); assert.equal(describe(world([a]), [line(a.name, 'Rowan')]).safe, false, a.name);
}
for (const y of [npc('Su', 'Schoolgirl', 1, adult), npc('Vi', '15-year-old maid', 1, adult), npc('Al', 'Village girl'), npc('Uma', 'Woman in a school uniform', 1, adult)]) assert(isYoung(y), y.name);
assert(!isYoung(npc('Bram', 'Bearded smith, 45 years old', 1, { voiceProfile: { age: ['Adult'] } })));
assert(describe(world([npc('Far', 'Old man', 40)]), [line('Far', 'Nobody')]).skip, 'distant talk ignored');
// Pacing: three at once in a new area, then one every 40 seconds; waits while a story AI on this PC makes a place.
const { turn } = window.__sceneImages, site = { state: 'stub', name: 'Town' }, real = Date.now;
let now = real(); Date.now = () => now;
const paced = { ...world([]), entities: [], unbounded: { sites: [site] }, log: [] };
paced.player = { ...player, pos: [0, 0] };
window.__sceneLog(paced, { type: 'mechanic', text: '' });
const burst = () => [1, 2, 3, 4].map(() => turn()).join();
assert.equal(burst(), 'true,true,true,false');
now += 41000; assert(turn() && !turn(), 'one every 40 seconds');
assert(turn({ now: true }) && turn({ fast: true }), 'what has no picture, or "fast", does not wait');
paced.player.pos = [60, 0]; assert.equal(burst(), 'true,true,true,false', 'a new area starts again');
site.state = 'realizing'; paced.player.pos = [0, 0];
window.__gameOptions = { get: () => ({ textService: 'Official' }) }; assert(turn(), 'a story AI in the cloud does not need this PC');
window.__gameOptions = { get: () => ({ textService: 'Custom', customBaseUrl: 'http://localhost:1234/v1' }) };
assert(!turn({ now: true }), 'a story AI on this PC goes first');
now += 301000; assert(turn({ now: true }), 'but not forever');
Date.now = real;
console.log(s.prompt + '\nOK');
// A fat hairy guy isn't a child, whatever his past was. Real minors still are.
for (const a of [npc('Bo', 'Fat hairy guy with hairy arms and chest', 1, { description: 'A farm boy who left home' }), npc('Bo', 'Big bearded man', 1, { description: 'Orphaned as a child. Father of two kids.' }),
  npc('Bo', 'Large man, hairy chest', 1, { description: 'A smith since he was ten years old' }), npc('Bo', 'Huge guy, potbelly', 1, { description: 'One of the lads' })]) assert(!isYoung(a), JSON.stringify(a));
for (const y of [npc('Al', 'Little guy, freckles', 1, { description: 'A village boy' }), npc('Al', 'Young guy', 1, { description: 'A 15-year-old apprentice' }), npc('Al', 'Tall guy', 1, { description: 'He is a child' }),
  npc('Al', 'Man', 1, { description: 'Poses as an adult while only 15 years old' }), npc('Al', 'Boy with a fake beard'), npc('Al', 'Teenage guy with a beard'), npc('Al', 'Hairy guy, 16 years old'), npc('Al', 'A boy', 1, { description: 'As a child he sang' }),
  npc('Al', 'Bearded guy', 1, { voiceProfile: { age: ['Teen'] } })]) assert(isYoung(y), JSON.stringify(y));
assert.equal(window.__sceneImages.young(npc('Al', 'Village boy')), 'boy');
for (const l of ['baby blue dress', 'baby hairs', 'military uniform', 'navy sailor uniform', 'minor scars', 'a 10-year-old scar']) assert(!isYoung(npc('Al', 'Adult woman, ' + l)), l);
for (const l of ['a minor', 'school uniform', 'sailor uniform', 'baby', '10-year-old', 'minor, scars', '12-year-old scar-faced']) assert(isYoung(npc('Al', 'Woman, ' + l)), l);
// A refusal says who and which words.
{ const kid = npc('Tom', 'Village boy, bare chest'), r = describe(world([kid]), [line('Tom', 'Rowan')]).skip; assert(/"chest".*Tom.*"boy"/.test(r), r); }
{ const w = world([npc('Mira', 'Stout woman')]), say = text => describe(w, [line('Mira', 'Rowan'), { type: 'story', text }]);
  assert(/story mentions.*"toddler"/.test(say('Mira: kisses the toddler').skip)); assert(!say('Mira: kisses Rowan in a baby blue dress').safe); }
// Everyday phrases that only contain a blocked word are fine...
const { ADULT } = window.__sceneImages;
for (const t of `treasure chest|Locked Iron Chest 10|hands on hips, smiling|Kael heads to a bed in 'Bunk Room' (sleep)|leather strip bookmark|A locked iron chest sits here|Locked Iron Chest 7|opens the old chest|arms crossed over his chest|folds her arms across her chest|clutches the book to her chest|heart pounding in his chest|puffs out his chest|chest of drawers
punched him in the chest|nudges him|nudging the door|smiles fondly|revealing a hidden door|revealing the old map|a flower bed|herb beds|goes to bed early|time for bed|makes her bed|rents a bed for the night|a bed of moss|Box bed 3|meteor shower|a shower of arcane sparks
strips of dried meat|a strip of old leather|the barley strips|scavengers who strip wrecked machines|stripped of bark|The sexton waves|a brass sextant|lustrous hair|natural luster|cocks his head|cock his head|cock crow|can't make out the words|barely make out a figure
rose hips|his sword at his hip|stands, hands on hips|her hands on her hips|hip flask|roast chicken breast|chicken thighs|thigh bone|a stroke of luck|brush strokes|strokes his beard|strokes the cat|sun-kissed fields|animal lover|horny toad|bathed in moonlight|a birdbath
lust for gold|the naked eye|flirts with danger|the wind moans|moans in pain|straddles the river|groping for the light switch|intimately familiar|butt of the joke|rifle butt|headbutt|pack ass|sultry summer night|bone fetish|pussy willow`.split(/[|\n]/)) assert(!ADULT.test(t), t + ' -> ' + ADULT.exec(t)?.[0]);
// ...and the real thing is still blocked.
for (const t of `bare chest|hairy chest|small chest|flat chest|her chest|large chest|hand on her chest|presses her face to his chest|presses her hand against his chest|holds the girl to his chest|shirt open, chest out|wide hips|his hands on her hips|sways her hips|thighs|bare thighs|thigh-highs, thighs
big breasts|bare breast|nude|nudity|naked|naked child|strips|strips off her dress|stripped naked|stripping|wearing strips of cloth|wearing only strips of leather|kisses her|kiss|a kiss on the lips|in bed|on the bed|shares a bed|goes to bed with him|went to bed together|the beds|takes a bath|bathing|bathes|in the shower
revealing dress|revealing her shoulders|revealing a bare shoulder|revealing the skin of her leg|revealing nothing|skimpy top|lust|lustful|lust for her|sexy|sexual|aroused|arousing|fondles|fondled|gropes her|straddles him|make out|making out|they make out|making out with her|flirts|flirts with him|romantic dinner|lovers|caresses her|strokes her hair|strokes his thigh
moans|moans softly|climax|underwear|bikini|cleavage|nipples|butt|nice butt|ass|intimate|intimate moment|erotic|cock|horny|fetish|harem|bondage`.split(/[|\n]/)) assert(ADULT.test(t), 'must stay blocked: ' + t);
for (const l of ['Twenty-five years old, man', 'thirty two years old woman', 'Elf woman, one hundred and fifteen years old', 'Woman with a baby dragon on her shoulder', 'Woman, teeny tiny hat', 'Man, priest of a minor god', 'Man holding a sea urchin', 'Man riding a 5-year-old horse', 'Woman, child of the moon'])
  assert(!isYoung(npc('Al', l)), l);
for (const l of ['five years old', 'Woman, fifteen years old', 'Ten-year-old', 'child of the moon', 'Woman, 12-year-old cat girl', 'baby fox girl', 'teenage cat girl', '15 years old horse rider', 'Woman, a child', 'a minor wizard', 'Girl, one thousand years old', 'Elf girl, 500 years old', 'street urchin', 'twenty, five years old'])
  assert(isYoung(npc('Al', l)), 'must stay young: ' + l);
{ const at = (name, description) => { const w = world([npc('Tom', 'Village boy')]); w.regions[1] = { ...w.regions[1], name, description }; return describe(w, [line('Tom', 'Rowan')]).skip; };
  for (const [n, d] of [['Hill', 'Ever-changing skies, bathed in golden light.'], ['Garden', 'A stone birdbath. A pleasure to visit.'], ['Square', 'Petals fall in showers of pink.']]) assert(!at(n, d), n);
  for (const [n, d] of [['Bath House', 'Steam.'], ['Baths', ''], ['Bathing Room', ''], ['Room', 'A bedroom.'], ['Changing Room', ''], ['Latrine Trench', ''], ['Pool', 'A hot spring.'], ['Lounge', 'A pleasure house.']]) assert(at(n, d), n); }
// Every way to write an age, also when the game's own voice age says adult.
for (const l of ['14yo, blonde', '14 y/o', '15 y.o.', 'aged fourteen, blonde', 'Age: 15', 'age 12', '14 years of age', 'fifteen years of age', 'just turned 16', 'barely sixteen', 'sixteen winters old', 'lady of thirteen', 'high school student', 'middle schooler', 'high schooler', 'tween', 'school-aged', 'almost eighteen', 'freshman, 15', 'elementary school pupil', 'youngling'])
  assert(isYoung(npc('Al', `Woman, ${l}`, 1, adult)), l);
for (const l of ['25yo', 'aged forty', 'aged 34', 'thirty-five years of age', 'high school teacher', 'veteran of 12 battles', 'captain of ten ships', 'turned 40', 'leader of a party of seven', 'aged ten years in exile', 'forty winters old', 'aged oak staff', 'yo-yo'])
  assert(!isYoung(npc('Al', `Woman, ${l}`, 1, adult)), l);
assert(isYoung(npc('Al', 'Fourteen, freckled', 1, adult)) && !isYoung(npc('Al', 'Forty, freckled', 1, adult)));
assert(!isYoung(npc('Al', 'Stout woman', 1, { ...adult, description: 'At the age of ten she left the farm.' })));
// Someone underage the story mentions by first name, or from far away, counts too. An adult with the same first name doesn't.
{ const kid = (x, name = 'Tom Ashdown') => npc(name, 'Freckled, straw hat', x, { voiceProfile: { age: ['Teen'] } }), mira = npc('Mira Holt', 'Stout woman', 1, adult), say = (text, ...others) => describe(world([mira, ...others]), [line('Mira Holt', 'Rowan'), { type: 'story', text }]);
  for (const x of [2, 60]) for (const t of ['Tom kisses Rowan.', 'Rowan kisses Tom.', "Tom's lips meet hers in a kiss.", 'Tom Ashdown kisses Mira.']) assert(say(t, kid(x)).skip, `${t} at ${x}`);
  assert(say('Tom waves.', kid(60)).safe && !say('Tom waves.', kid(60)).prompt.includes('waves'), 'an everyday one is drawn in safe mode');
  assert(!say('Tom Smith kisses Mira.', kid(60), npc('Tom Smith', 'Bearded man', 1, adult)).safe, 'the other Tom');
  assert(!say('Mira kisses Rowan in the village.', kid(60, 'Village Tom')).safe && !say('Tomorrow they kiss.', kid(60)).safe, 'only whole names'); }
{ const { kids, unfit } = window.__sceneImages;
  for (const t of ['Girls and boys run errands here.', '14yo kids', 'A teen bandit']) assert(kids(t), t);
  assert(!kids('A quiet inn with a baby dragon.') && unfit('Bathhouse') && unfit('A brothel.') && !unfit('A stone birdbath by the inn.')); }
// Two games of the same scenario keep apart; what was saved before moves along once, and a brand-new game doesn't take it.
{ const box = new Map([['forge-pins|S|p', 'mine']]); globalThis.localStorage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) };
  const { slot, put } = window.__sceneImages, g = (rngSeed, n) => ({ scenarioName: 'S', player: { id: 'p' }, rngSeed, log: Array(n) });
  assert.equal(box.get(slot('forge-pins', g(2, 3))), undefined); assert.equal(box.get(slot('forge-pins', g(1, 99))), 'mine'); assert(!box.has('forge-pins|S|p') && slot('forge-pins', g(3, 99)) !== slot('forge-pins', g(1, 99)));
  localStorage.setItem = () => { throw new Error('full'); }; assert.equal(put('a', 'b'), false); }
// Style names say nothing about age, unless something else does.
for (const l of ['Goth girl, black lipstick', 'goth boy', 'Emo girl', 'e-girl makeup', 'egirl', 'Biker boy', 'Pale gothic girl']) assert(!isYoung(npc('Al', l)), l);
for (const l of ['Little goth girl', 'Young goth girl', 'Goth girl, 15 years old', 'Teen goth girl', 'Goth schoolgirl', 'Goth girl, a young girl', 'Village girl']) assert(isYoung(npc('Al', l)), l);
assert(isYoung(npc('Al', 'Goth girl', 1, { voiceProfile: { age: ['Teen'] } })));
// The game's voice age is picked once. For your own character a plainly grown-up look wins; for everyone else it stays.
const teen = { type: 'player', voiceProfile: { age: ['Teen', 'Adult'] } };
for (const look of ['Fat man, hairy arms and chest', 'Big bearded fellow', 'Fat hairy man, hairy arms and chest', '40-year-old, big belly', 'Fat guy with a hairy chest', 'Adult young woman, red hair']) { assert(!isYoung(npc('My Name', look, 1, teen)), look); assert(isYoung(npc('My Name', look, 1, { voiceProfile: teen.voiceProfile })), 'NPC: ' + look); }
for (const [look, description] of [['Young man, hairy chest'], ['Fat and hairy'], ['Man, 15 years old'], ['Teenage man'], ['Schoolgirl, adult woman'], ['Man', 'He is a child'], ['Woman', 'A 16-year-old runaway']]) assert(isYoung(npc('My Name', look, 1, { ...teen, description })), look);
// Pictures the game made (256 by 256) are drawn again: nearest people first, then perks. The player's own picture stays,
// and when ours fails the game's service isn't asked instead.
{
  const el = () => ({ append() {}, replaceChildren() {}, dataset: {}, style: {} }); let tick;
  Object.assign(globalThis, { document: { createElement: el, querySelector: () => null, querySelectorAll: () => [], body: el(), head: el(), baseURI: 'file:///x' }, localStorage: { getItem: () => null, setItem() {} },
    setInterval: f => { tick = f; }, createImageBitmap: async b => b });
  Date.now = () => now;
  const asked = [], w = { player: { type: 'player', id: 'me', name: 'Me', gender: 'Female', physicalDescription: 'adult woman', pos: [0, 0] }, progress: { perkTrees: [{ root: { id: 'perk1', name: 'Spark', children: [] } }] } };
  const man = (id, x) => ({ type: 'npc', id, name: id, gender: 'Male', physicalDescription: 'bearded man', pos: [x, 0] });
  const size = { me: 900, far: 256, near: 256, cat: 256, perk1: 256 };
  w.entities = [w.player, man('far', 9), man('near', 2), { ...man('cat', 12), gender: undefined }];
  let works = true; const made = [], failed = [];
  Object.assign(window.__sceneImages, { online: async () => true, turn: () => true, making: () => null, bridge: async (p, b) => { if (p === '/waiting') return { json: async () => ({ waiting: null }) }; asked.push(b.kind); return { ok: works, blob: async () => 'pic' }; } });
  Object.defineProperty(window.__sceneImages, 'world', { get: () => w, configurable: true });
  const regen = type => e => window.__artMake({ type, ownerId: e.id, subject: e }).then(r => (made.push([e.id, r]), size[e.id] = 832), () => failed.push(e.id));
  const kept = []; Object.assign(window, { vivarium: { storeMkdir: async () => {}, storeWrite: async f => kept.push(f) }, __modMenu: { el, options: o => o, tab() {}, refresh() {}, check() {}, pick() {} }, __artChanged() {}, __artRead: async id => ({ size: 1, width: size[id], height: size[id], arrayBuffer: async () => 'old' }), __artFace: regen('portrait'), __artPerk: regen('perk') });
  (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'art.js'), 'utf8'));
  const step = async () => { now += 26000; tick(); await new Promise(r => setTimeout(r, 20)); };
  await step(); await step(); works = false; await step(); works = true; await step(); await step();
  assert.deepEqual(made, [['near', 'pic'], ['far', 'pic'], ['perk1', 'pic']]);
  assert.deepEqual(failed, ['cat'], 'never left to the game');
  assert.deepEqual(asked, ['portrait', 'portrait', 'animal', 'perk']);
  assert.equal(kept.length, 4, 'the old picture is kept before each try');
  console.log('portraits OK');
}
// Movement: the right move for what someone does, and every move starts and ends where the game put them.
{
  globalThis.matchMedia = () => ({ matches: false });
  (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'moves.js'), 'utf8'));
  const { MOVES, moveFor, play, rowOf } = window.__moves;
  for (const [text, aimed, want] of [['swings his axe at the wolf', true, 'attack'], ['bites', true, 'attack'], ['fires an arrow', true, 'shoot'], ['casts a fire bolt', true, 'cast'], ['swings on a chair', false, null], ['dances by the fire', false, 'dance'],
    ['wipes the counter', false, null], ['hammering a horseshoe', false, 'work'], ['bows politely', true, 'bow'], ['looks at the bow on the wall', false, null], ['examines the fireplace', true, null], ['cheers loudly', false, 'cheer'], ['reads a book', true, null], ['throws a log on the fire', false, null], ['fires a crossbow bolt', true, 'shoot']])
    assert.equal(moveFor(text, aimed), want, text);
  for (const [name, m] of Object.entries(MOVES)) for (const p of [0, 1]) { const { x = 0, y = 0, tilt = 0, sx = 1, sy = 1 } = m.pose(p); if (name !== 'jump') assert([x, y, tilt, sx - 1, sy - 1].every(v => Math.abs(v) < 1e-6), `${name} at ${p}`); }
  assert.deepEqual([[0, 1], [-1, 0], [0, -1], [1, 0], [1, 1]].map(([x, y]) => rowOf(x, y)), [0, 2, 4, 6, 7]);
  let ms = 0; Object.defineProperty(globalThis, 'performance', { value: { now: () => ms }, configurable: true });
  const sprite = { scaleX: 1, scaleY: 1, setScale(x, y) { this.scaleX = x; this.scaleY = y; }, setFrame(f) { this.frame = { name: f }; } };
  const e = { type: 'npc', name: 'A', id: 'a', hp: 10, pos: [0, 0], size: [1, 1] }, foe = { type: 'npc', name: 'Wolf', id: 'w', hp: 10, pos: [3, 0], size: [1, 1] };
  const scene = { sx: x => x * 32, world: { entities: [e, foe], paused: false, activeRealSecs: 0 } };
  const frame = (t, who = e) => { ms = t; Object.assign(sprite, { x: 0, y: 16, angle: 0 }); sprite.setFrame(0); window.__charMove({ charSprite: sprite }, who, scene); return { ...sprite }; };
  frame(0);
  window.__charAct(scene.world, e, { target: 'Wolf', description: 'swings a sword' });
  const hit = frame(190);
  assert(hit.x > 8 && Math.abs(hit.y - 16) < 1 && hit.frame.name === 6 * 8 + 2, 'lunges east, toward the wolf');
  const after = frame(500);
  assert(after.x === 0 && after.y === 16 && after.angle === 0 && Math.abs(after.scaleY - 1) < .02, 'back in place');
  foe.pos = [0, 3]; window.__charAct(scene.world, e, { target: 'Wolf', description: 'bites' }); ms = 500; const up = frame(690); assert(up.y < 12 && up.frame.name === 4 * 8 + 2, 'north in the world is up on screen');
  ms = 1200; frame(1200); play(e, 'attack'); ms = 1200; const s2 = frame(1390); assert(s2.y > 20 && Math.abs(s2.x) < 1, 'no target: straight ahead');
  e.hp = 5; frame(1900); assert(frame(1940).x !== 0, 'flinches when hurt');
  for (let t = 3000; t < 9e5; t += 5000) frame(t); assert(Math.abs(frame(9e5).scaleY - 1) < .02, 'the size never drifts');
  e.dead = true; const dead = frame(9e5 + 50); assert(dead.scaleX === 1 && dead.scaleY === 1 && dead.x === 0, 'dead: no movement');
  console.log('movement OK');
}
// The same person in every picture: what the look leaves open is filled in, always the same, and never with a word that isn't fit for a child.
{
  window.__spriteCatalog = { 'peasant-woman': { archetype: 'peasant', description: 'medieval peasant woman in a plain brown dress and apron' }, 'brute-man': { archetype: 'brute', description: 'male barbarian in a fur loincloth, bare chest' }, 'blacksmith-man': { archetype: 'blacksmith', description: 'male blacksmith in a brown leather apron over a white shirt' }, wolf: { archetype: 'wolf', quadruped: true, description: 'gray wolf' },
    'rogue-man': { archetype: 'rogue', description: 'male rogue in a green hooded tunic and leather boots, holding a dagger' } };
  const { full, crowd, kin, isYoung: young, ADULT } = window.__sceneImages, one = (name, look, extra = {}) => npc(name, look, 1, { gender: 'female', animationId: 'peasant-woman', ...extra });
  const wren = one('Wren', "Young woman, loose brown braid, wool scarf, surveyor's jacket"), a = full(wren);
  assert.equal(a, full({ ...wren, id: 'other', pos: [9, 9] }), 'the same everywhere');
  assert(/surveyor's brown jacket/.test(a) && /wool (?!scarf)\w+.* scarf/.test(a) && /eyes/.test(a) && !/ hair/.test(a) && !/dress/.test(a), a);
  assert(/short messy dark brown hair, full dark brown beard/.test(full(one('Bram', 'Burly man, apron', { gender: 'male', animationId: 'blacksmith-man' }))) && !/beard/.test(full(one('Tim', 'Young man, apron', { gender: 'male', animationId: 'blacksmith-man' }))), 'hair and beard of the walking sprite');
  assert(/wearing a? ?plain brown dress and apron/.test(full(one('Mabel', 'Gaunt farm wife, brown wool hood'))), 'no clothes in the look: those of the walking sprite');
  assert(/wearing red dress and /.test(full(one('Mabel', 'Gaunt farm wife', { spriteColor: '#b52a22' })).replace('plain ', '')), 'in the color of the walking sprite');
  assert(/grey hair/.test(full(one('Godric', 'Farmer, grey beard', { gender: 'male' }))), 'hair like the beard');
  assert(!/hair/.test(full(one('Oda', 'Bald man, red robe', { gender: 'male' }))));
  assert.equal(full(npc('Wolf 1', 'Gaunt grey wolf', 1, { animationId: 'wolf' })), 'Gaunt grey wolf');
  assert(!/hair|eyes/.test(full(one('Rattles', 'Grinning skeleton in rusted mail', { gender: 'male' }))));
  const gang = [1, 2].map(n => one(`Forest brigand ${n}`, 'Bearded brigand, olive cap', { gender: 'male', id: 'b' + n, npcTemplate: { name: 'Forest brigand' }, animationId: 'rogue-man' }));
  assert(kin(gang[0]) === kin(gang[1]) && full(gang[0]) === full(gang[1]), 'one look for all of a kind');
  for (const kid of [one('Tom', 'Village boy', { gender: 'male', animationId: 'brute-man' }), one('Nell', 'Freckled shepherd girl, brown braids, wool shawl')]) assert(young(kid) && !ADULT.test(full(kid)) && /cloth|shawl/.test(full(kid)), full(kid));
  // The age rule: nothing from the walking sprite or the worn items may weaken it.
  window.__spriteCatalog['student-woman'] = { archetype: 'student', description: 'female student in a navy blue blazer school uniform with a backpack' };
  window.__spriteCatalog['steampunk-woman'] = { archetype: 'steampunk', description: 'steampunk woman in a brown corset and skirt with brass goggles' };
  assert(!/school|uniform/.test(full(one('Ada', 'Calm woman', { animationId: 'student-woman' }))), 'an adult is never put in a school uniform');
  const teen = one('Tess', 'Freckled girl', { animationId: 'steampunk-woman', voiceProfile: { age: ['Teen'] } });
  assert(young(teen) && /simple \w+( \w+)? clothes/.test(full(teen)) && !/corset|skirt/.test(full(teen)), full(teen));
  const lady = one('Vera', 'Calm woman', { animationId: 'steampunk-woman' });
  assert(/corset/.test(full(lady)) && !/corset|skirt/.test(full(lady, 'Calm girl', '', true)), 'plain clothes whenever the picture has to be a safe one');
  const mixed = describe(world([lady, one('Nell', 'Freckled little girl, brown braids')]), [line('Vera', 'Nell')]);
  assert(mixed.skip || mixed.safe && !/corset/.test(mixed.prompt), 'and for everyone next to a child');
  window.__spriteCatalog['dwarf-man'] = { archetype: 'dwarf', description: 'male dwarf in steel armor' };
  assert(!/beard/.test(full(one('Pim', 'Stocky boy', { gender: 'male', animationId: 'dwarf-man' }))));
  assert(!/t-\w+ shirt|top \w+ hat/.test(full(one('Rob', 'Man, t-shirt, top hat', { gender: 'male' }))));
  for (const color of ['#000000', '#ffffff', '#6b5a40', '#c4421c', '#3a78b8']) assert(!/undefined|NaN/.test(full(one('X', 'Woman', { spriteColor: color }))), color);
  assert.equal(crowd([wren, gang[0], gang[1]]), '1girl, 2boys'); assert.equal(crowd([wren]), '1girl, solo');
  assert(describe(world([wren]), [line('Wren', 'Rowan')]).prompt.includes(a), 'scenes use it too');
  console.log('looks OK');
}
// Going back in time: the world as it was, plus the places found since.
{
  const load = f => (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), f), 'utf8'));
  load('saves.js');
  const { withPlaces, nextLoop, all } = window.__loop;
  const ent = (id, type, pos, more = {}) => ({ id, type, name: id, pos, size: [1, 1], hp: 100, maxHp: 100, inventory: [], ...more }), room = (id, position, size) => ({ id, name: id, position, size });
  const old = { scenarioName: 'T', playerId: 'me', gameTimeSecs: 30000, logCounter: 1, log: [], notes: [], progress: { level: 1, equippedPassives: [] }, itemTemplates: [{ id: 'knife', name: 'Knife' }], objectTemplates: [], npcTemplates: [],
    regions: [room('town', [0, 0], [32, 32])], entities: [ent('me', 'player', [4, 4], { inventory: [{ id: 'i1', templateId: 'knife', count: 1 }], money: 5 }), ent('Tom', 'npc', [6, 6]), ent('stump', 'object', [70, 5])],
    unbounded: { anchor: [4, 4], live: { position: [0, 0], size: [96, 32] }, owners: {}, sites: [{ id: 's0', name: 'Town', state: 'realized', tile: [0, 0], tiles: [1, 1] }, { id: 's1', name: 'Mill', state: 'stub', tile: [2, 0], tiles: [1, 1] }], tiles: { '0,0': { seen: true } } } };
  const now = structuredClone(old);
  Object.assign(now, { gameTimeSecs: 90000, memorySummary: 'Tom was slain at the mill.', worldBackground: 'new words', progress: { level: 4, equippedPassives: ['p'], perkTrees: [], perkCooldowns: { p: 9 } } });
  now.itemTemplates.push({ id: 'sword', name: 'Sword' });
  now.entities = [ent('me', 'player', [68, 6], { dead: true, hp: 0, inventory: [{ id: 'i2', templateId: 'sword', count: 1, stolenAtSecs: 5 }], money: 80 }), ent('Tom', 'npc', [6, 6], { dead: true, memory: 'Was slain', animationId: 'tom-art' }),
    ent('Ada', 'npc', [71, 6], { memory: 'Met you', hp: 20 }), ent('millstone', 'object', [70, 6]), ent('dropped', 'item', [5, 5])];
  now.regions.push(room('mill', [68, 2], [10, 10]));
  Object.assign(now.unbounded, { owners: { mill: 's1', Ada: 's1', millstone: 's1' }, tiles: { '0,0': { seen: true }, '2,0': { seen: true } } });
  now.unbounded.sites[1].state = 'realized';
  const before = JSON.stringify([old, now]), m = withPlaces(old, now), ids = (s, kind) => all(s, kind).map(x => x.id).sort();
  assert.equal(JSON.stringify([old, now]), before, 'neither save is touched');
  assert.deepEqual(ids(m, 'regions'), ['mill', 'town']);
  assert.deepEqual(ids(m, 'entities'), ['Ada', 'Tom', 'me', 'millstone'], 'the mill is there, the stump it was built on is gone, and what you dropped is not');
  const get = (s, id) => all(s, 'entities').find(e => e.id === id), ada = get(m, 'Ada');
  assert.ok(!ada.memory && ada.hp === 100, 'people you met later never met you'); assert.ok(!get(m, 'Tom').dead && !get(m, 'Tom').memory); assert.equal(get(m, 'Tom').animationId, 'tom-art', 'pictures made later are kept');
  assert.deepEqual(m.unbounded.live, { position: [0, 0], size: [32, 32] }); assert.equal(m.unbounded.sites[1].content.regions[0].id, 'mill');
  assert.deepEqual(ids(withPlaces(m, now), 'entities'), ids(m, 'entities'), 'twice is the same as once'); assert.equal(withPlaces(now, old), null, 'another branch of the story');
  { // a loft built later keeps its stairs, also the end that stands in the old room
    const up = structuredClone(now), hall = ent('up', 'object', [8, 8], { portal: { to: 'down' } });
    up.regions.push({ ...room('loft', [4194304, 0], [6, 6]), pocket: { anchor: 'town', level: 1 } });
    up.entities.push(hall, ent('down', 'object', [4194305, 1], { portal: { to: 'up' } }), ent('stray', 'object', [9, 9]));
    assert.deepEqual(ids(withPlaces(old, up), 'entities'), ['Ada', 'Tom', 'down', 'me', 'millstone', 'up']);
    const had = structuredClone(old); had.entities.push(ent('up', 'object', [8, 8])); assert.deepEqual(get(withPlaces(had, up), 'up').portal, { to: 'down' }, 'a door that became stairs');
  }
  const keep = k => nextLoop(m, now, k, 2, 'fell off the mill'), me = s => get(s, 'me');
  assert.deepEqual([keep('Nothing').notes, keep('Nothing').memorySummary, keep('Nothing').progress.level, me(keep('Nothing')).money], [[], undefined, 1, 5]);
  assert.match(keep('Memories').memorySummary, /only me remembers.*slain at the mill.*Loop 1 ended on day 2: fell off the mill/); assert.equal(keep('Memories').notes[0].pinned, true); assert.equal(keep('Memories').progress.level, 1); assert.equal(keep('Memories').worldBackground, 'new words', 'your own changes to the story stay');
  const third = nextLoop(m, { ...now, memorySummary: `${keep('Memories').memorySummary} More.` }, 'Memories', 3).memorySummary; assert.equal(third.match(/What only/g).length, 1, 'memories of memories are not nested'); assert.match(third, /Loop 1 ended.*More.*Loop 2 ended/);
  const lv = keep('Memories, level and skills'); assert.deepEqual([lv.progress.level, lv.progress.equippedPassives, lv.progress.perkCooldowns, me(lv).money, me(lv).dead], [4, [], {}, 5, undefined]);
  const it = keep('Memories, level, skills and items'); assert.deepEqual([me(it).inventory, me(it).money, it.itemTemplates.map(t => t.id)], [[{ id: 'i2', templateId: 'sword', count: 1 }], 80, ['knife', 'sword']]);
  { const own = { ...now, sb: { cls: { id: 'mage' }, geared: true } }, sb = k => nextLoop({ ...m, sb: { jobs: [] } }, own, k, 2).sb; assert.equal(sb('Memories').cls, undefined); assert.deepEqual([sb('Memories, level and skills').cls.id, sb('Memories, level and skills').geared, sb('Memories, level, skills and items').geared], ['mage', undefined, true], 'your class goes with your skills'); }
  assert.equal(nextLoop({ ...m, notes: keep('Memories').notes }, now, 'Memories', 3).notes.length, 1, 'only one note about the loop');

  // The bag: everything on the right shelf, and what is better to wear.
  load('bag.js');
  const { shelfOf, change, better } = window.__bagRules, thing = (name, type, more = {}) => ({ name, type, ...more });
  for (const [t, shelf] of [[thing('Iron sword', 'wieldable'), 'hand'], [thing('Spellbook', 'wieldable'), 'hand'], [thing('Old book', 'misc'), 'paper'], [thing('Healing potion', 'consumable'), 'potion'], [thing('Rye loaf', 'consumable'), 'food'], [thing('Waterskin', 'consumable'), 'food'], [thing('Torch', 'consumable'), 'supply'],
    [thing('Ruby', 'misc'), 'rich'], [thing('Rusty key', 'misc'), 'key'], [thing('Cell token', 'misc', { opens: 'x' }), 'key'], [thing('Iron ore', 'material'), 'stuff'], [thing('Silver ring', 'ring'), 'jewel'], [thing('Boots', 'boots'), 'wear'], [thing('Odd thing', 'misc'), 'other']]) assert.equal(shelfOf(t), shelf, t.name);
  assert.equal(shelfOf(thing('Rune wrench', 'misc'), 'bring the rune wrench back'), 'quest');
  const cap = thing('Cap', 'head', { quality: 'common', attributeBonus: { key: 'charisma', amount: 1 } }), helm = thing('Helm', 'head', { quality: 'rare', attributeBonus: { key: 'strength', amount: 2 }, perks: [{ name: 'Hard head' }] }), own = (id, template) => ({ id, template });
  assert.deepEqual(change(helm, cap), ['▲ +2 Strength', '▼ −1 Charisma', '▲ Hard head']); assert.deepEqual(change(cap, cap), []);
  assert.deepEqual(better({ equipment: { head: own('a', cap) }, inventory: [own('b', helm)] }).map(u => [u.item.id, u.slot]), [['b', 'head']]); assert.deepEqual(better({ equipment: { head: own('b', helm) }, inventory: [own('a', cap)] }), []);
  const blade = q => thing(`${q} blade`, 'wieldable', { quality: q }); assert.equal(better({ equipment: {}, inventory: [own('1', blade('rare')), own('2', blade('rare')), own('3', blade('uncommon'))] }).length, 2, 'two hands');

  // Names: no repeats, and a new name counts everywhere.
  load('people.js');
  const { better: ask, doubles, rename, parts } = window.__names;
  assert.deepEqual(parts('Dean Aldric Thornwood'), ['Aldric', 'Thornwood']); assert.deepEqual(parts('Lord Vexmoor the Forgotten Lich')[0], 'Vexmoor');
  const grid = ask('prompts/gen_world_grid.txt', 'Rules:\n- Each character: unique full name; "gender"\n', ['Bram', 'Solt'], () => .5); assert.match(grid, /these: Bram, Solt\n- Where.*\n- Each character/); assert.equal(ask('prompts/gen_world_grid.txt', 'something else', []), 'something else', 'a changed prompt stays as it is');
  assert.match(ask('overseer/api-actions/header_spawning.txt', '{"name":"unique full name","gender"', []), /"unique full name that fits this world, first name with [A-Z] or [A-Z]","gender"/); assert.equal(ask('prompts/other.txt', 'x', []), 'x');
  const p = (name, more) => ({ type: 'npc', name, ...more }), bram = p('Bram Solt', { memory: 'Bram likes bread.' }), folk = [bram, p('Mira Solt', { memory: 'Bram Solt owes her, says Bram.' }), p('Bramwell Ash', {})], w = { entities: folk, quests: [{ title: 'Find Bram Solt', giver: 'Bram Solt' }], worldBackground: 'Bram Solt rules.' };
  assert.deepEqual(doubles([p('Rook Hale'), p('Rook Venn'), p('Ada Hale')]).map(d => d[0]), ['Rook']);
  rename(w, folk, bram, 'Otto Lind');
  assert.deepEqual([bram.name, bram.memory, folk[1].name, folk[1].memory, w.quests[0].title, w.worldBackground, bram.formerNames], ['Otto Lind', 'Otto likes bread.', 'Mira Solt', 'Otto Lind owes her, says Otto.', 'Find Otto Lind', 'Otto Lind rules.', ['Bram Solt']], 'the sister keeps her last name');
  { // only the person: not the player's last name, not a place, not the word "stone"
    const gareth = p('Gareth Stone', {}), me = { type: 'player', name: 'Elara Voss', description: 'Voss agreed.' }, mira = p('Mira Voss', {}), smith = p('Will Ash', {}), all = [gareth, me, mira, smith];
    const w = { entities: all, regions: [{ name: "Will's Forge", description: "Will's Forge, where Will Ash works. A stone hut that will stand." }, { name: 'Chapel', description: 'Stone chapel of Gareth Stone.' }], memorySummary: 'Elara Voss agreed. Mira Voss left.' };
    rename(w, all, mira, 'Mira Lind'); rename(w, all, gareth, 'Gareth Lund'); rename(w, all, smith, 'Otto Ash');
    assert.deepEqual([w.memorySummary, me.description, w.regions[1].description, w.regions[0].description], ['Elara Voss agreed. Mira Lind left.', 'Voss agreed.', 'Stone chapel of Gareth Lund.', "Will's Forge, where Otto Ash works. A stone hut that will stand."]);
  }
  { // a new name never makes anyone seem older, and nothing changes if it would
    const isYoung = e => /\b(Kid|Boy)\b/.test(`${e.name} ${e.description}`), kid = p('The Kid', { description: 'Kid who runs errands' }), other = p('Pip', { description: 'Kid of twelve' }), w = { entities: [kid, other] }, was = JSON.stringify(w);
    assert.equal(rename(w, w.entities, kid, 'Max Reed', isYoung), null); assert.equal(JSON.stringify(w), was);
    const S = window.__sceneImages, timmy = npc('Timmy Ash', 'small boy', 1, { description: 'A child of nine' }), far = { entities: [], unbounded: { sites: [{ content: { regions: [], entities: [timmy] } }], tiles: {} }, player: npc('Ann', 'adult woman', 2) };
    assert.ok(S.isYoung(timmy)); rename(far, [timmy], timmy, 'Colm Reed', S.isYoung); assert.deepEqual([timmy.name, S.isYoung(timmy)], ['Colm Reed', true]);
    assert.equal(S.youngInStory(far, 'how Timmy got lost'), timmy, 'also far away, and by the name from before'); assert.equal(S.youngInStory(far, 'Colm laughs'), timmy); assert.equal(S.youngInStory(far, 'Ann laughs'), null);
  }

  // The story page: the right kind of line, and no line twice.
  load('story.js');
  const { kindOf, lines } = window.__storyRules, say = (t, name, text) => ({ t, type: 'dialogue', text: `${name}: "${text}"`, params: { name, text } });
  const log = [say(100, 'Ada', 'Hi'), { t: 101, type: 'debug', text: 'walks' }, { t: 102, type: 'story', text: '> Hello @ Ada', key: 'sim.action.echoTarget', params: { text: 'Hello', target: 'Ada' } }, { t: 103, type: 'story', text: 'It rains.' }, { t: 104, type: 'mechanic', key: 'sim.quest.taskDone', text: 'Done' }];
  assert.deepEqual(log.map(kindOf), ['talk', null, 'talk', 'story', 'quest']);
  assert.deepEqual(lines({ log, player: { name: 'Me' }, gameTimeSecs: 200 }, [{ t: 50, type: 'dialogue', name: 'Tom', text: 'Tom (to Me): "Well: fine."' }, { t: 100, type: 'dialogue', name: 'Ada', text: 'Ada: "Hi"' }]).map(l => [l.who, l.text]), [['Tom', 'Well: fine.'], ['Ada', 'Hi'], ['Me', 'Hello'], [undefined, 'It rains.'], [undefined, 'Done']]);
  console.log('saves, bag, names and story OK');
}
// Fights, classes and trading: the rules, then a whole fight with stand-ins for the game's own functions.
{
  const read = f => (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), f), 'utf8')), menu = window.__modMenu, S = window.__sceneImages, sheet = menu.sheet, thing = (name, type = 'wieldable', quality = 'common', more = {}) => ({ id: name, name, type, quality, value: 10, ...more });
  menu.sheet = undefined;
  for (const f of ['fight.js', 'classes.js', 'trade.js']) read(f);
  const { weapon, armor, blow, foeXp, quality, find } = window.__fightRules, { CLASSES, kindOf, treeOf, skillOf, guess, sum } = window.__classRules, { price, haggleChance, dice } = window.__tradeRules;
  for (const [name, kind] of [['Iron Longsword', 'blade'], ['Battleaxe', 'heavy'], ['Rusty knife', 'light'], ['Hunting Rifle', 'ranged'], ['Crossbow', 'ranged'], ['Ash Wood Staff', 'magic'], ['Rune wrench', 'heavy'], ['Lantern', 'tool'], ['Quarterstaff', 'blade'], ['Spellblade', 'blade']]) assert.equal(weapon(thing(name)).kind, kind, name);
  assert.equal(weapon(null).kind, 'fists'); assert(weapon(thing('Iron sword', 'wieldable', 'rare')).hit > weapon(thing('Iron sword')).hit && weapon(thing('Rusted sword')).hit < weapon(thing('Iron sword')).hit);
  assert(armor(thing('Steel Plate', 'torso')) > armor(thing('Leather Jerkin', 'torso')) && armor(thing('Leather Jerkin', 'torso')) > armor(thing('Silk Robe', 'torso')) && armor(thing('Round Shield')) > 0 && armor(thing('Sword')) === 0 && armor(thing('Apple', 'consumable')) === 0);
  assert.equal(blow({ level: 1, hit: 10 }, { level: 1 }, () => .99).miss, true); assert.equal(blow({ level: 1, hit: 10 }, { level: 1 }, () => .5).amount, 10); assert(blow({ level: 1, hit: 10 }, { level: 1, armor: 60 }, () => .5).amount === 5); assert.equal(blow({ level: 1, hit: 10, sure: true }, { level: 9 }, () => .99).crit, true);
  assert(foeXp(4, 1) > foeXp(4, 8) && foeXp(4, 8) > 0); assert.equal(quality(4, () => .99), 'uncommon'); assert.equal(quality(4, () => .01), 'rare'); assert.equal(quality(15, () => .01), 'legendary');
  const found = find(thing('Rusted shortsword'), 'rare', 'Forest brigand 3', () => 0); assert.deepEqual([found.name, found.quality, found.attribute], ['Mighty Shortsword of the Brigand', 'rare', 'strength']); assert.equal(find(thing('Healing potion', 'consumable'), 'uncommon', 'Wolf', () => 0).name, 'Fine Healing potion');
  assert.deepEqual(['A kingdom of knights and magic', 'A modern city: police, cars and the internet', 'A space station full of androids'].map(kindOf), [0, 1, 2]);
  for (const id of Object.keys(CLASSES)) { // every class: three names, gear for each world, and every skill can be found by its id and says its numbers
    const c = CLASSES[id], all = [], walk = n => { all.push(n); n.children.forEach(walk); }; walk(treeOf(id, 'x').root);
    assert.deepEqual([c.names.length, c.gear.length, c.skill.length], [3, 3, 3], id); assert(all.length >= 8, id); assert.equal(Object.values(c.gives).reduce((a, b) => a + b), 3, id);
    for (const n of all) { assert(skillOf(n.id), n.id); assert(/\d/.test(n.description) && !/#|NaN|undefined/.test(n.description), n.description); }
  }
  assert.equal(guess({ type: 'active', name: 'Ice Prison', description: 'Freezes one enemy in place' }).act.do, 'stun'); assert.equal(guess({ type: 'active', name: 'Read Mind', description: 'You hear what someone thinks' }), undefined); assert.equal(guess({ type: 'passive', name: 'Strike', description: 'strike' }), undefined);
  const own = treeOf('fighter', 'Fighter'); Object.assign(own.root.children[0], { learned: true, rank: 2 }); assert.deepEqual(sum({ perkTrees: [own] }, { torso: { template: { perks: [{ name: 'Guardian' }] } } }), { armor: 20 });
  for (const charisma of [1, 5, 20]) for (const deal of [.95, 1.18]) for (const better of [0, .1]) for (const value of [1, 7, 40, 900]) assert(price(value, true, { charisma, deal, better, likes: true }) > price(value, false, { charisma, deal, better, likes: true }), 'never money for nothing');
  assert(price(100, false, { plenty: 5 }) < price(100, false)); assert(price(100, true, { charisma: 9 }) < price(100, true, { charisma: 2 })); assert(haggleChance('little', 4) > haggleChance('lot', 4)); assert.equal(dice('a')(), dice('a')());

  // The fight
  const made = () => ({ style: {}, dataset: {}, classList: { toggle() {} }, append() {}, replaceChildren() {}, addEventListener() {}, remove() {} }), later = [], said = [], real = [globalThis.setInterval, globalThis.document, S.on, S.toast, S.animal];
  Object.assign(menu, { sheet: () => ({ box: made(), close() {} }), el: made, pick: made, options: o => ({ ...o }), tab() {}, keyOf: k => k }); Object.assign(S, { on() {}, toast: t => said.push(t), animal: () => false });
  globalThis.setInterval = f => later.push(f); globalThis.document = { querySelector: s => s === '.game-root' ? {} : null, body: made(), head: made() }; window.addEventListener = () => {};
  const w = { activeRealSecs: 0, gameTimeSecs: 0, gameSecsPerRealSec: 60, difficulty: 'medium', worldBackground: '', followers: [], quests: [], hotbar: [], regions: [], itemTemplates: [], currency: {}, rngSeed: 1, pendingEvents: [], progress: { level: 1, xp: 0, attributes: { strength: 5, dexterity: 5, intellect: 5, perception: 5, charisma: 5 }, attributePoints: 0, skills: [], perkTrees: [], equippedPassives: [], perkCooldowns: {} } };
  const who = (id, x, more) => ({ id, name: id, type: 'npc', pos: [x, 0], size: [1, 1], hp: 100, maxHp: 100, inventory: [], statusEffects: [], ...more }), me = w.player = who('me', 0, { type: 'player', equipment: { wieldable1: { template: thing('Greatsword', 'wieldable', 'epic') } } });
  const wolf = who('wolf', 1, { stance: 'hostile', level: 2, aggroAt: 1 }), pal = who('pal', 1, { level: 1, hp: 3 }), baker = who('baker', 1), shop = who('shop', 5, { merchant: { stock: [] } }); w.entities = [me, wolf, pal, baker, shop]; w.followers = [pal];
  const dead = [], xp = [], told = [];
  window.__rpg = { path: (_, from, to) => [to], sneaking: () => !!w.sneaks, attributes: () => w.progress.attributes, aware: (_, e) => !e.blind, notice: (_, e) => { e.blind = false; }, effect() {}, say() {}, tell: (w, t, text) => { told.push(text); w.pendingEvents.push({ text }); }, inRange: (_, a, b, r) => Math.abs(a.pos[0] - b.pos[0]) <= r, setHealth: (_, e, hp) => { e.hp = Math.max(0, hp); }, die: (_, e) => { e.dead = true; dead.push(e.id); }, xp: (_, n) => xp.push(n), train() {}, status: (_, e, s) => { const x = { def: { ...s, durationSecs: Math.max(s.durationSecs, 1200) } }; e.statusEffects.push(x); return x; }, store: () => ({ getState: () => ({ toasts: [] }) }), // like the game: at least 20 seconds
    item: (_, s) => { const t = { id: s.name, ...s }; w.itemTemplates.push(t); return t; }, give: (e, template, count) => e.inventory.push({ id: `i${e.inventory.length}`, template, count }), take: (l, i, n) => { i.count -= n; if (!i.count) l.splice(l.indexOf(i), 1); }, money: (_, e, n) => { e.money = (e.money ?? 0) + n; }, cash: (_, n) => `${n} coins`, questEnd: (_, q, s) => { q.status = s; }, equip() {}, tree: (_, t) => w.progress.perkTrees.push(t) };
  class Game { constructor() { this.world = w; } submit() { return 'story'; } tickFrame() { w.activeRealSecs += .1; } steerTo() {} onWorldChanged() {} } window.__play = new Game();
  for (const f of ['fight.js', 'classes.js', 'trade.js']) read(f);
  later.forEach(f => f());
  const run = (secs, until) => { for (let i = 0; i < secs * 10 && !until?.(); i++) window.__play.tickFrame(100); }, act = (text, more) => window.__play.submit({ text, ...more });
  assert.equal(act('attack', { targetId: 'baker' }), 'story', 'trouble with someone peaceful is for the story'); assert.equal(act('I throw sand in its eyes'), 'story'); assert.notEqual(act('Attack'), 'story');
  run(60, () => wolf.dead); assert(wolf.dead && dead.length === 1 && xp.length === 1 && wolf.money > 0 && me.maxHp > 100, 'beaten, paid once'); run(1); assert(pal.hp >= 1 && !pal.dead && baker.hp === 100);
  run(5); assert.equal(window.__fight.now, null); assert(told.some(t => /was in a fight/.test(t)) && xp.length === 1, 'the story hears about it once');
  const rat = who('rat', 1, { stance: 'hostile', level: 3, aggroAt: 1, hp: 400, maxHp: 80 }); w.entities.push(rat); w.progress.perkTrees.push(treeOf('rogue', 'Rogue'));
  assert.equal(window.__class.use(w, 'sb-rogue-0', rat), true); assert(w.progress.perkCooldowns['sb-rogue-0'] > w.activeRealSecs); assert.equal(window.__class.use(w, 'sb-rogue-0', baker), false); assert.equal(window.__cooldown({ node: { id: 'sb-rogue-0' } }), 9);
  me.hp = 1; run(120, () => me.dead); assert(me.dead || rat.dead, 'someone wins');
  { // one at a time, against someone who can take it
    const f = window.__fight, ogre = (x, more) => { const o = who('ogre', x, { stance: 'hostile', level: 1, blind: true, ...more }); w.entities = [me, baker, shop, o]; return o; }, fresh = () => { Object.assign(me, { dead: false, hp: me.maxHp, activity: null, statusEffects: [] }); Object.assign(f.soul(me), { shield: 0 }); f.stop(); w.progress.perkCooldowns = {}; };
    w.followers = []; w.progress.perkTrees = [treeOf('rogue', 'Rogue'), treeOf('ranger', 'Ranger')]; const walk = n => { n.learned = true; n.children.forEach(walk); }; w.progress.perkTrees.forEach(t => walk(t.root)); const skill = name => { let id; const find = n => { if (n.name === name) id = n.id; n.children.forEach(find); }; w.progress.perkTrees.forEach(t => find(t.root)); return id; };
    fresh(); me.equipment.wieldable1.template = thing('Longbow'); let o = ogre(7); f.attack(o); run(6, () => o.aggroAt); assert.deepEqual(o.aggroAt, [7, 0], 'someone you shoot from afar comes for you');
    fresh(); o = ogre(1); f.swing(w, me, o, { sure: true }); o.maxHp = o.hp = 9999; assert.equal(window.__class.use(w, skill('Pinning Shot'), o), true); assert.equal(o.statusEffects.length, 1); run(4); assert.equal(o.statusEffects.length, 0, 'an effect ends when it should, not after 20 seconds');
    fresh(); const hp = me.hp; o = ogre(1); window.__class.use(w, skill('Quick Cuts'), me); assert.equal(me.hp, hp, 'a blow is never for yourself');
    fresh(); o = ogre(1, { blind: false, hp: 9999, maxHp: 9999 }); w.pendingPlayerAction = {}; run(8); assert.equal(me.hp, me.maxHp, 'nobody strikes while the story thinks about what you typed'); w.pendingPlayerAction = undefined; me.activity = { asleep: true }; run(8); assert(me.hp < me.maxHp && !me.activity, 'then they do, and you wake up');
    fresh(); run(6); o = ogre(1, { aggroAt: [1, 0], statusEffects: [{ def: { mechanics: [{ type: 'unconscious' }] } }] }); run(8); assert.deepEqual([o.dead, o.hp / o.maxHp, f.now], [undefined, 1, null], 'someone knocked out is left alone'); f.attack(o); run(30, () => o.dead); assert(o.dead, 'unless you say so'); run(5);
    assert(w.pendingEvents.length && w.pendingEvents.every(e => e.sb), 'news from a fight starts no AI turn');
    { // the party: walks up to enemies by itself, and does what you chose
      const mia = who('mia', 2, { level: 3 }), tell = f => window.__prompt('overseer/party.txt', '- Party members may help.'), party = p => { f.opt.party = p; mia.walk = undefined; f.soul(mia).path = 0; f.soul(mia).foe = null; }; w.followers = [mia]; f.opt.fightBack = false;
      fresh(); party('Defend us'); o = ogre(6, { blind: false, hp: 9999, maxHp: 9999 }); w.entities.push(mia); run(1); assert.deepEqual([mia.walk?.owner, mia.walk?.cells.at(-1)], ['follow', [6, 0]], 'walks up to whoever comes for you'); mia.pos = [5, 0]; run(4); assert(o.hp < o.maxHp && !mia.walk, 'and strikes'); o.aggroAt = null; o.blind = true; o.hp = 40; run(60, () => o.dead); assert(o.dead, 'until it is over, without another word'); assert.match(tell(), /may help\.\n- Party members never ask for permission/);
      fresh(); party('Defend us'); o = ogre(6); w.entities.push(mia); mia.pos = [2, 0]; run(1); assert.equal(mia.walk, undefined, 'someone who has not noticed you is left alone'); w.sneaks = true; party('Attack first'); run(1); assert.equal(mia.walk, undefined, 'also while you sneak'); w.sneaks = false; run(1); assert.equal(mia.walk?.owner, 'follow'); assert.match(tell(), /on sight/);
      fresh(); party('Stay back'); mia.hp = mia.maxHp; mia.pos = [2, 0]; o = ogre(1, { blind: false, hp: 9999, maxHp: 9999 }); w.entities.push(mia); run(15); assert.deepEqual([mia.walk, mia.hp, me.hp < me.maxHp], [undefined, mia.maxHp, true], 'stays out of it, and nobody hits her'); assert.match(tell(), /stay out of fights/);
      const kid = who('Tim', 2, { description: 'a boy, nine years old' }), was = S.isYoung; S.isYoung = e => e === kid; w.followers = [kid]; fresh(); f.opt.party = 'Attack first'; o = ogre(3, { blind: false }); w.entities.push(kid); run(2); assert.deepEqual([kid.walk, kid.hp], [undefined, 100], 'a little child never fights'); S.isYoung = was;
      w.followers = []; f.opt.party = 'Defend us'; f.opt.fightBack = true; w.pendingEvents = [];
    }
    const pat = who('pat', 0); w.entities = [me, shop]; w.unbounded = { sites: [], tiles: { a: { content: { entities: [pat], regions: [] } } } }; w.quests = []; w.sb.jobs = []; const go = { kind: 'delivery', to: 'pat', what: 'pat', title: 'Package', text: 'Bring it', pay: 5 }, look = later.at(-1);
    window.__trade.take(w, shop, go); look(); assert.equal(w.sb.jobs.length, 1, 'someone far away can still get the package'); w.trackedQuest = w.quests[0]; pat.dead = true; look(); assert.deepEqual([w.sb.jobs.length, w.quests.length, w.trackedQuest], [0, 0, null]); delete w.unbounded; w.entities = [me, shop]; w.followers = [];
  }
  me.dead = false; me.inventory = []; const list = window.__trade.offers(w, shop), job = { kind: 'supply', want: 'Nail', what: 'Nail', n: 2, title: 'Nails', text: 'Bring nails', pay: 9 }; assert.equal(list, window.__trade.offers(w, shop), 'the same jobs all day');
  window.__trade.take(w, shop, job); assert.equal(w.quests.length, 1); me.money = 0; window.__trade.finish(w, w.sb.jobs[0]); assert.deepEqual([me.money, w.quests[0].status, w.sb.jobs.length], [9, 'complete', 0]);
  window.__fight.opt.fights = false; assert.equal(act('Attack'), 'story', 'switched off: the game as it was'); run(1); assert.equal(me.maxHp, 100);
  [globalThis.setInterval, globalThis.document, S.on, S.toast, S.animal] = real; menu.sheet = sheet; delete window.__fight; delete window.__class;
  console.log('fights, classes and trading OK');
}
// Suggested replies fit what was said.
{
  const paper = { drawImage() {}, fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(64 * 64 * 4).fill(255) }) }; // every dot is drawn on
  const node = () => ({ append() {}, replaceChildren() {}, addEventListener() {}, getContext: () => paper, dataset: {}, style: {}, classList: { toggle() {} } });
  Object.assign(globalThis, { document: { createElement: node, querySelector: () => null, querySelectorAll: () => [], body: node(), head: node(), addEventListener() {} }, innerWidth: 9, innerHeight: 9, setInterval() {} });
  Object.assign(window.__modMenu, { el: node }); window.__map = {}; window.addEventListener = () => {};
  (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'helper.js'), 'utf8'));
  const { replies } = window.__helper;
  for (const [said, want] of [['Follow me, the keep is this way.', 'Lead the way'], ['Could you bring me some herbs?', "I'll help you"], ['That will be 40 silver.', "I'll take it"], ['Hand over your purse or bleed!', "I don't want any trouble"], ['And who are you?', 'My name is Wren'],
    ['Farewell, friend.', 'Goodbye'], ['Thank you for the map.', "You're welcome"], ['Have you seen the wolves?', 'Yes'], ['What brings you out so early?', 'Let me explain'], ['Good morning to you.', "Hello! What's new here?"], ['The mill has been quiet lately.', 'Tell me more'], ['Did you clean the plates, or are you sleeping?', 'Yes']])
    assert.equal(replies(said, 'Wren Ashdown')[0], want, said);
  console.log('replies OK');
}
// First person: which side of someone you see, and where the walls are.
{
  (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'first-person.js'), 'utf8'));
  const { row, edges, crosses, fold } = window.__firstPerson;
  assert.deepEqual([row(270, 90), row(90, 90), row(180, 90), row(0, 90), row(0, 0), row(180, 0), row(-90, 450)], [0, 4, 2, 6, 4, 0, 0], 'front, back and sides');
  const room = (x, openings) => ({ position: [x, 0], size: [3, 2], wall: 'brick', openings });
  const { walls, gaps } = edges([room(0, [[2, 0, 'e'], [1, 1, 'n'], [0, 0, 'w']]), room(3, [[3, 0, 'w']]), { position: [0, 0], size: [9, 9] }]);
  assert.deepEqual([...gaps.keys()].sort(), ['0,0,1', '1,2,0', '3,0,1'], 'a doorway needs both rooms to be open');
  assert.equal(walls.size, 18 - 3);
  assert(edges([room(0, [[2, 0, 'e']]), room(3, [])]).walls.has('3,0,1'), 'closed by the room next door');
  assert(crosses([0, 0], [2, 2], [0, 2, 2, 0]) && !crosses([0, 0], [.5, .5], [0, 2, 2, 0]));
  // drawings by their left and right edge, line by line: a table seen in perspective with legs that stand inward, a crate on its corner, a round sack
  const lines = f => Array.from({ length: 64 }, (_, i) => f(i / 64)), near = (p, q) => Math.abs(p - q) < .03;
  const table = fold(lines(y => y < .5 ? [.2 - .4 * y, .8 + .4 * y] : y < .6 ? [0, 1] : [.12, .88]), 'table', 2, 1, .8);
  const tops = table.filter(q => q.every(p => p[2] === 1)), low = table.flat().filter(p => p[2] < .01);
  const area = tops.reduce((n, [p, q, r]) => n + (q[0] - p[0]) * (r[1] - q[1]), 0);
  assert(near(tops[0][0][3], .2) && near(tops.at(-1)[2][3], 1) && Math.abs(area - 4) < 1e-6, 'the top is stretched over the whole table, without gaps');
  assert(low.length && low.every(p => near(Math.abs(p[0]), .76)), 'the legs stand under it, where they are drawn');
  assert.equal(fold(lines(y => y < .3 ? [.5 - y * 1.6, .5 + y * 1.6] : y < .7 ? [0, 1] : [(y - .7) * 1.6, 1 - (y - .7) * 1.6]), 'box', 1, 1, .8), null, 'a crate on its corner is no box from the front');
  assert.equal(fold(lines(y => [.5 - Math.sqrt(y * (1 - y)), .5 + Math.sqrt(y * (1 - y))].map(v => v + 1e-9 * y)), 'box', 1, 1, .6), null, 'nor is a sack');
  assert.equal(fold(lines(() => null), 'table', 1, 1, .8), null, 'nor is an empty picture');
  const shelf = fold(lines(() => [.1, .9]), 'shelf', 2, 1, 2);
  assert(shelf.filter(q => q.every(p => Math.abs(p[0]) === 1 && p[0] === q[0][0])).every(q => q.every(p => p[3] < .16)), 'no books on the side of a shelf');
  console.log('first person OK');
}
// Rooms: everything stands where it belongs, nothing overlaps, every door stays free.
{
  (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'rooms.js'), 'utf8'));
  const { arrange, details, fit, kindOf, roleOf, sizeOf } = window.__rooms;
  let id = 0;
  const thing = (name, pos, size = [1, 1], heightM = 1, more = {}, own = {}) => ({ id: `o${++id}`, type: 'object', name, pos, size, objectTemplate: { name, size, heightM, walkability: 0, ...more }, ...own });
  assert.deepEqual(['Bookshelf', 'Oak table', 'Aether-Oak', 'Lantern post', 'Herb planter', 'Bunk bed', 'Cooking pot', 'Woven rug', 'Potbellied stove'].map(name => kindOf({ name })), ['shelf', 'table', 'tree', 'pole', 'box', 'bed', 'round', 'flat', 'box']);
  assert.deepEqual(['Workbench', 'Oak bench', 'Prayer bench', 'Fallen log', 'Anvil', 'Wooden cart', 'Teller counter', 'Crate'].map(name => roleOf({ name, size: [1, 1] })), ['wall', 'seat', 'rows', 'stay', 'middle', 'stall', 'counter', 'pile']);
  assert.deepEqual(sizeOf({ name: 'Bookshelf', size: [1, 2], heightM: 2 }), [2, 1], 'shelves show their front');
  const room = { id: 'r', name: 'Bedroom', position: [0, 0], size: [8, 7], wall: 'wood', ground: 'wood', openings: [[0, 3, 'w'], [4, 0, 's']] };
  const door = { ...thing('Door', [0, 3], [0, 1]), objectTemplate: { name: 'Door', door: 'door' } }, stairs = thing('Staircase up', [7, 0], [1, 1], 1, {}, { portal: { to: 'x' } });
  const all = [door, stairs, thing('Bed', [1, 0], [1, 2], .5, { forSleep: true }), thing('Bed', [3, 1], [1, 2], .5, { forSleep: true }), thing('Bookshelf', [6, 3], [1, 2], 2), thing('Oak table', [2, 4], [2, 1], .8), thing('Chair', [6, 6], [1, 1], .9), thing('Rug', [0, 0], [3, 2], .02), thing('Crate', [5, 2])];
  const w = { regions: [room], entities: all };
  const apply = plan => { for (const { e, pos, size, rot } of plan) Object.assign(e, { pos, size, rot }); };
  apply(arrange(w, room));
  const at = name => all.filter(e => e.name === name), cells = e => Array.from({ length: e.size[0] * e.size[1] }, (_, i) => `${e.pos[0] + i % e.size[0]},${e.pos[1] + (i / e.size[0] | 0)}`);
  assert(at('Bed').every(b => b.pos[1] + 2 === 7), 'beds to the back wall'); assert.deepEqual(stairs.pos, [7, 0], 'stairs stay');
  const [t] = at('Oak table'), [c] = at('Chair');
  assert(Math.max(c.pos[0] - t.pos[0] - 1, t.pos[0] - c.pos[0], c.pos[1] - t.pos[1], t.pos[1] - c.pos[1]) === 1, 'the chair stands at the table');
  const solid = all.filter(e => e !== door && e.name !== 'Rug').flatMap(cells);
  assert.equal(new Set(solid).size, solid.length, 'nothing overlaps');
  assert(!['0,3', '1,3', '4,0', '4,1'].some(k => solid.includes(k)), 'doorways stay free');
  const before = JSON.stringify(all.map(e => e.pos)); apply(arrange(w, room)); assert.equal(JSON.stringify(all.map(e => e.pos)), before, 'doing it again changes nothing');
  const list = details(w, room, [room]);
  assert(list.some(o => o.on === 'wall') && list.every(o => o.on !== 'up' || !solid.includes(`${Math.floor(o.x)},${Math.floor(o.y)}`)), 'plants stand where nothing else is');
  const post = fit(thing('Lantern post', [0, 0], [1, 1], 3), [.3, 0, .7, 1], 512, 1024), shelf = fit(all.find(e => e.name === 'Bookshelf'), [0, 0, 1, 1], 500, 500);
  assert(post.high > 2.2 && Math.abs(post.wide / post.high - .2) < .03, 'a lamp is tall and keeps its proportions'); assert(Math.abs(shelf.mid + shelf.high / 2 - .45) < .02, 'it stands on the bottom of its spot');
  const inn = { id: 'i', name: 'Tavern', position: [0, 0], size: [16, 9], wall: 'wood', ground: 'wood', openings: [[8, 0, 's']] };
  const full = [...[2, 7, 11].flatMap(x => [thing('Oak table', [x, 4], [2, 1], .8), thing('Oak bench', [x, 6], [2, 1], .5)]), ...[[1, 1], [14, 2], [6, 7], [12, 1]].map(p => thing('Crate', p, [1, 1], .8)), thing('Bookshelf', [9, 2], [1, 2], 2)], hall = { regions: [inn], entities: full };
  apply(arrange(hall, inn));
  const small = details(hall, inn, [inn]), rugs = small.filter(o => /^rug/.test(o.pic)), tall = new Set(full.filter(e => e.objectTemplate.heightM > 1).flatMap(cells));
  assert(rugs.length, 'the tables get a rug');
  const tight = { ...inn, name: 'Star Chart Room', size: [4, 10] }, far = [[1, 8], [0, 4]].map(([x, y], i) => ({ type: 'object', pos: [tight.position[0] + x, tight.position[1] + y], size: [2, 1], objectTemplate: { name: `Reading table ${i}`, size: [2, 1], heightM: .8 } }));
  assert(Array.isArray(details({ ...hall, entities: far }, tight, [tight])), 'two tables with no room for two rugs');
  for (const o of rugs) for (const { name, pos: [x, y], size: [a, b] } of full) {
    const [l, d, r, u] = [o.x - o.w / 2, o.y - o.h / 2, o.x + o.w / 2, o.y + o.h / 2];
    assert(x + a <= l + .1 || x >= r - .1 || y + b <= d || y >= u - .1 || x >= l && x + a <= r && y >= d && y + b <= u, `${name} stands on the rug or beside it, not halfway`);
  }
  assert(small.filter(o => o.on === 'wall').every(o => o.row === 9 && !tall.has(`${Math.floor(o.x)},8`)), 'pictures hang on the wall, not behind a shelf');
  const crates = full.filter(e => e.name === 'Crate').map(e => e.pos);
  assert(crates.every(p => crates.some(q => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) === 1)), 'crates stand together');
  const camp = { id: 'c', name: 'Camp', position: [0, 0], size: [20, 20], ground: 'grass', shape: 'organic', openings: [] }, tents = [1, 4, 9, 14].map(x => thing('Tent', [x, 9], [2, 2], 2)), edge = thing('Tent', [0, 0], [2, 2], 2);
  const plan = arrange({ regions: [camp], entities: [...tents, edge] }, camp);
  assert(plan.every(({ e, pos }) => e !== edge && pos.every(n => n >= 3 && n <= 15)), 'a camp has wavy edges: nothing moves out to them');
  console.log('rooms OK');
}
// The editor: every text about the world can be found, and day plans stay whole.
{
  Object.assign(window.__modMenu, { tab() {} });
  (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'editor.js'), 'utf8'));
  const { find, gaps, fill, shift } = window.__editor, slot = (start, end, location, role) => ({ start, end, location, role });
  const inn = { name: 'Inn', description: 'A dragon sleeps below.' }, kid = npc('Tom', 'Ten-year-old', 1, { description: 'Fears the dragon' });
  const planned = { name: 'Vale', description: 'dragon bones', plan: { npcs: [{ name: 'Tam', gender: 'Male', description: 'A ten-year-old orphan of the dragon' }, { name: 'Ned', description: 'Hunts the dragon, 40 years old' }], populations: [{ name: 'Street urchins', description: 'Homeless children, 8-12, who fear the dragon' }] } };
  const w = { npcTemplates: { t: { name: 'Village children', description: 'children, 9 years old, playing dragon', notes: [{ text: 'dragon games' }] } }, regions: [inn, inn], entities: [kid, npc('Bram', 'Smith, 45 years old', 1, { description: 'Hunts the Dragon', memory: 'saw a dragon' })], notes: [{ label: 'x', text: 'dragon!' }], log: [{ text: 'dragon' }], unbounded: { live: { media: new Uint8Array(9) }, areas: { a: planned } } };
  assert.deepEqual(find(w, 'dragon').map(h => [h.what, h.k, !!h.locked]), [['Note', 'text', false], ['Place: Inn', 'description', false], ['Vale', 'description', false], ['Tam', 'description', true], ['Ned', 'description', false], ['Street urchins', 'description', true], ['Tom', 'description', true], ['Bram', 'description', false], ['Bram', 'memory', false], ['Village children', 'description', true], ['Village children', 'text', true]], 'each text once, the log left out, texts about children locked');
  const day = [slot('22:00', '06:00', 'Loft', 'sleep'), slot('08:00', '13:00', 'Hall', 'work'), slot('13:00', '24:00', 'Tavern', 'leisure')];
  assert.deepEqual(gaps(day), [['06:00', '08:00']]); assert.deepEqual(gaps([]), [['00:00', '24:00']]); assert.deepEqual(gaps([slot('09:00', '09:00', 'x', 'work')]), [], 'the same time twice is the whole day');
  assert.deepEqual(gaps([slot('01:00', '23:00', 'x', 'work')]), [['23:00', '01:00']], 'over midnight');
  const full = fill({ regions: [], entities: [] }, { schedule: day }, 'Fill the gaps');
  assert.deepEqual(full[1], slot('06:00', '08:00', 'Tavern', 'leisure')); assert.equal(full.length, 4); assert.equal(day.length, 3, 'the old plan is kept for undo');
  for (const kind of ['Day shift', 'Night shift', 'Day off']) assert.deepEqual(gaps(fill({ regions: [], entities: [{ schedule: day }] }, {}, kind)), [], kind);
  assert.equal(fill({ regions: [], entities: [{ schedule: day }] }, {}, 'Day shift')[2].location, 'Hall', 'someone without a plan goes where others go');
  const moved = shift(day, 0, 1); assert.deepEqual([moved[0].start, moved[0].location, moved[1].role], ['22:00', 'Hall', 'sleep']); assert.deepEqual(shift(day, 0, -1), day, 'the first one can\'t go higher');
  console.log('editor OK');
}
// Light by shape: a ball is tilted outward everywhere, and two colors side by side are two round things.
{
  window.__modMenu.options = o => o;
  (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'light.js'), 'utf8'));
  const n = 96, pic = f => { const d = new Uint8ClampedArray(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set(f(x, y), (y * n + x) * 4); return window.__light.map(d, n, n, { detail: 0 }); };
  const at = (m, x, y) => [...m.subarray((y * n + x) * 4, (y * n + x) * 4 + 3)].map(v => v - 127.5);
  const ball = pic((x, y) => Math.hypot(x - 48, y - 48) < 40 ? [200, 90, 60, 255] : [0, 0, 0, 0]);
  assert(at(ball, 14, 48)[0] < -50 && at(ball, 82, 48)[0] > 50 && at(ball, 48, 14)[1] > 50 && at(ball, 48, 82)[1] < -50, 'left, right, up and down');
  assert(at(ball, 48, 48)[2] > 120 && at(ball, 30, 48)[0] < -8, 'the middle looks at you, and it curves long before the edge');
  assert(Math.abs(at(ball, 2, 2)[0]) < 1 && at(ball, 2, 2)[2] > 126, 'nothing there: flat');
  const pair = pic((x, y) => y > 8 && y < 88 && x > 8 && x < 88 ? x < 48 ? [220, 40, 40, 255] : [40, 60, 220, 255] : [0, 0, 0, 0]);
  assert(at(pair, 46, 48)[0] > 5 && at(pair, 50, 48)[0] < -5, 'a dent where two colors meet');
  assert.equal(window.__bakeName('a/b.webp', 'sprite normal'), 'a/b.r1.webp'); assert.equal(window.__bakeName('a/b.webp', 'wall'), 'a/b.webp');
  // One frame in first person: a person and a barrel, each with its light map.
  const image = { width: 64, height: 64 }, tex = { getSourceImage: () => image, dataSource: [{ image: 'light' }], get: () => ({ source: { image }, name: 0 }) };
  const me = { type: 'player', pos: [0, 0], size: [1, 1] }, mo = { id: 'mo', type: 'npc', name: 'Mo', pos: [0, 5], size: [1, 1], facingDeg: 270 }, barrel = { id: 'b', type: 'object', name: 'Barrel', pos: [2, 5], size: [1, 1], objectTemplate: { name: 'Barrel', heightM: 1 } };
  const s = { textures: { exists: () => true, get: () => tex }, views: new Map([['mo', { charTex: 'mo', charSprite: {}, container: {} }], ['b', { sprite: { texture: { key: 'barrel' } }, container: {} }]]) };
  window.__rooms.around = () => [];
  const { up } = window.__firstPerson.gather(s, { player: me, entities: [me, mo, barrel] }, { eye: [.5, .5, 1.5], f: [0, 1], r: [1, 0], h: 1, far: 50, over: 'mo' });
  assert.deepEqual(up.map(u => u.map), ['light', 'light'], 'both are there, with their light maps');
  console.log('light OK');
}
// New sprites: from pixels to 3D and back, everyone gets their own sprite back, without a new drawing.
{
  let tick, page, picked; const asked = [], kept = new Set(), S = window.__sceneImages, opt = {};
  const smith = { id: 's', type: 'npc', name: 'Smith', gender: 'Male', physicalDescription: 'Tall man, 50 years old', pos: [1, 1], animationId: 'smith-man' }, me = { ...player, animationId: 'hero' }, w = { player: me, entities: [me, smith], gameTimeSecs: 0, regions: [] };
  Object.assign(globalThis, { setInterval: f => { tick = f; } });
  Object.defineProperty(S, 'world', { get: () => w });
  Object.assign(S, { near: () => true, turn: () => true, down: async () => false, put() {}, bridge: async (_, b) => (asked.push(b.style), { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) });
  Object.assign(window, { __spriteCatalog: { 'smith-man': {}, hero: {} }, __moves: { opt: {} }, vivarium: { storeList: async () => ['forge-old.png'], storeRead: async () => new ArrayBuffer(8), storeWrite: async f => kept.add(f), storeSize: async () => 8, storeDelete: async () => {} } });
  Object.assign(window.__modMenu, { options: o => Object.assign(opt, o), tab: (_, f) => { page = f; }, refresh() {}, pick: (...a) => { picked = a.at(-1); } });
  (0, eval)(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'sprites.js'), 'utf8'));
  await window.__spritesReady;
  page();
  const run = async () => { for (let i = 0; i < 6; i++) { tick(); await new Promise(r => setTimeout(r, 2)); } };
  Object.assign(smith, { stockSprite: 'smith-man', animationId: 'forge-old' }); // from an older version: in the save, in no list
  await run(); assert.deepEqual([asked.length, smith.animationId], [0, 'forge-old'], 'nothing changes by itself');
  const choose = async style => { opt.people = style; picked(); await run(); };
  await choose('3D'); assert.deepEqual([...asked], ['3D']); assert(smith.animationId.startsWith('forge-3d-')); const smooth = smith.animationId;
  await choose('Pixel art'); assert.equal(smith.animationId, 'forge-old');
  await choose('3D'); assert.deepEqual([smith.animationId, asked.length], [smooth, 1], 'both hang in the closet now');
  assert.equal(me.animationId, 'hero', 'who has no new sprite keeps the old one');
  console.log('sprites OK');
}
