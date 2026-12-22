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
  Object.assign(window.__sceneImages, { online: async () => true, turn: () => true, making: () => null, bridge: async (p, b) => { asked.push(b.kind); return { ok: works, blob: async () => 'pic' }; } });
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
