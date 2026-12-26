// Talking portraits, arrival paintings, dreams, boss intros, monster book, photos, newspaper, posters,
// achievements, dice and everyday tools. Everything can be switched off in the F7 menu.
(() => {
  const S = window.__sceneImages, { el, check, pick, options, refresh, tab } = window.__modMenu;
  const { isYoung, refusal, look, full: looks, crowd, kin, animal, who, place, clock, toast, ADULT, kids, unfit, picture: scenePic, page } = S;
  const store = window.vivarium;
  const opt = options({ saveScenes: true, saveArt: true, saveFaces: true, shape: 'Automatic', portraits: true, moods: true, arrivals: true, dreams: true, bosses: true, monsters: true, thumb: true, dice: true, achievements: true, pages: true, grave: true, pals: true, lowHealth: true, blurPause: false, talkPause: false });
  const dist = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]);
  const isPerson = e => e.type === 'npc' || e.type === 'player';
  const hostile = e => e.type === 'npc' && !e.dead && (e.hostile || e.stance === 'hostile');
  const first = s => String(s ?? '').split(/(?<=[.!?])\s/)[0];
  const dayAt = t => Math.floor(t / 86400) + 1;
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };
  const seedOf = s => hash(s) % 1e9;
  const person = (e, safe) => (animal(e) ? '' : !isYoung(e) ? `${who(e)}, ` : e.gender ? `${String(e.gender).toLowerCase()}, ` : '') + looks(e, undefined, undefined, safe);

  // ---- What we remember about each playthrough ----
  let key = null, mem = null, saveTimer = null;
  function memory(w) {
    const k = S.slot('forge-mem', w, `|${w.player.name}`);
    if (k !== key) {
      key = k;
      mem = { talk: [], met: {}, places: {}, beasts: {}, album: [], won: {}, quests: [], pals: {}, notes: '', rolls: 0, ...JSON.parse(localStorage.getItem(k) || '{}') };
    }
    return mem;
  }
  function save() {
    const k = key, m = mem; // the player may load another game before the timer fires
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(k, JSON.stringify(m)); } catch { m.talk = m.talk.slice(-200); } // storage is full: keep less talk
    }, 400);
  }

  // ---- Drawing: one at a time, most urgent first, kept in the game's folder ----
  const urls = new Map(), jobs = [];
  let working = false, offlineUntil = 0;
  // Pictures the player doesn't want on their disk stay here until the game closes.
  const live = new Map(); // file -> { url, data }
  const saves = kind => kind === 'portrait' || kind === 'animal' ? opt.saveFaces : opt.saveArt;
  window.__saveScenes = () => opt.saveScenes;
  const onDisk = file => store.storeSize(`forge-art/${file}.webp`).then(n => n > 0, () => true); // not sure? then don't forget it
  const shown = new Map(); // file -> its address, so showing a picture again doesn't take more memory
  async function load(file) {
    if (live.has(file)) return live.get(file).url;
    const data = await store.storeRead(`forge-art/${file}.webp`).catch(() => null);
    if (!data) { shown.delete(file); return null; }
    if (!shown.has(file)) shown.set(file, URL.createObjectURL(new Blob([data], { type: 'image/webp' })));
    return shown.get(file);
  }
  window.__sceneShape = () => opt.shape;
  function art(kind, text, { safe = false, seed = -1, rush = 0, people } = {}) {
    const file = `${kind}-${hash([kind, text, safe, seed].join('|')).toString(36)}`;
    if (!urls.has(file)) {
      const job = (async () => {
        const kept = await load(file);
        if (kept) return kept;
        if (Date.now() < offlineUntil) throw new TypeError('offline');
        const data = await new Promise((ok, no) => { jobs.push({ rush, body: { kind, text, safe, seed, people, shape: opt.shape }, ok, no }); work(); });
        const url = URL.createObjectURL(new Blob([data], { type: 'image/webp' }));
        if (saves(kind)) await store.storeWrite(`forge-art/${file}.webp`, data);
        else live.set(file, { url, data });
        return url;
      })();
      job.catch(() => urls.delete(file));
      urls.set(file, job);
    }
    return urls.get(file).then(url => ({ url, file }));
  }
  async function work() {
    if (working) return;
    working = true;
    while (jobs.length) {
      jobs.sort((a, b) => b.rush - a.rush);
      const { body, ok, no } = jobs.shift();
      try {
        const res = await S.bridge('/art', body);
        if (!res.ok) throw new Error((await res.json()).error);
        ok(await res.arrayBuffer());
      } catch (e) {
        if (e instanceof TypeError) offlineUntil = Date.now() + 60000;
        console.info('[extras]', body.kind, e.message);
        no(e);
      }
    }
    working = false;
  }
  async function snap() { // F2: the game as you see it, without the interface, saved as a picture
    const w = S.world, clean = document.body.classList.contains('mm-clean');
    if (!w?.player || !document.querySelector('.game-root')) return;
    document.body.classList.add('mm-clean', 'fx-snap');
    try {
      await new Promise(ok => setTimeout(ok, 250)); // the screen has to be drawn without the panels first
      const data = await store.captureScreenshot();
      await store.storeMkdir('forge-art/photos');
      await store.storeWrite(`forge-art/photos/day ${dayAt(w.gameTimeSecs)} ${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`, data);
      document.body.classList.remove('fx-snap');
      toast('📸 Photo saved. See them in F7 > Folders > Photos.');
    } catch { toast("Couldn't take the photo"); }
    document.body.classList.remove('fx-snap');
    if (!clean) document.body.classList.remove('mm-clean');
  }
  const sayWhy = e => toast(e instanceof TypeError ? S.OFFLINE : e.message);
  function keep(kind, title, file) {
    if (mem.album.some(a => a.file === file)) return;
    mem.album = [...mem.album, { kind, title, file, day: S.world ? dayAt(S.world.gameTimeSecs) : undefined }].slice(-200);
    save();
    refresh();
  }

  // ---- Overlays ----
  document.head.append(el('style', { textContent: `
.fx{position:fixed;z-index:60;pointer-events:none;font-family:var(--ui-font)}
.fx[hidden]{display:none!important}
#fx-face{right:8px;bottom:52px;height:min(44vh,460px);display:none;filter:drop-shadow(0 6px 14px #000a)}
#fx-face.on{display:block;animation:fx-up .25s ease-out}
#fx-face img{height:100%;display:block;-webkit-mask:linear-gradient(#000 80%,transparent);mask:linear-gradient(#000 80%,transparent)}
#fx-face b{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);white-space:nowrap;background:color-mix(in srgb,var(--panel) 92%,transparent);border:1px solid var(--accent);color:var(--accent);border-radius:4px;padding:3px 14px}
#fx-thumb{left:8px;top:270px;width:190px;pointer-events:auto;cursor:pointer;padding:0;border:1px solid var(--accent);border-radius:6px;overflow:hidden;background:var(--bg);z-index:21}
#fx-thumb img{display:block;width:100%;height:var(--h,130px);object-fit:cover;object-position:50% 18%}
.fx-full{inset:0;z-index:99999;background:#000;display:flex;align-items:center;justify-content:center;pointer-events:auto;cursor:pointer;animation:fx-in .6s;overflow:hidden}
.fx-keep{position:absolute;right:24px;bottom:24px;z-index:2;padding:10px 18px;font:15px var(--ui-font)}
.fx-full.out{opacity:0;transition:opacity .7s}
.fx-full>img{width:100%;height:100%;object-fit:cover;animation:fx-pan 9s ease-out}
.fx-full.whole>img{object-fit:contain;animation:none}
.fx-full h1{position:absolute;left:6vw;bottom:9vh;margin:0;color:#fff;font-size:clamp(34px,5vw,72px);line-height:1.1;text-shadow:0 3px 18px #000,0 0 3px #000;max-width:86vw}
.fx-full p{position:absolute;left:6vw;bottom:4vh;margin:0;color:#f4e6c4;font-size:19px;text-shadow:0 2px 8px #000,0 0 3px #000;max-width:86vw}
.fx-dream>img{-webkit-mask:radial-gradient(#000 45%,transparent 75%);mask:radial-gradient(#000 45%,transparent 75%)}
.fx-full:not(.whole)::after{content:'';position:absolute;inset:55% 0 0;background:linear-gradient(transparent,#000c)}
.fx-full :is(h1,p){z-index:1}
.fx-boss h1{text-transform:uppercase;text-shadow:0 0 22px #ff2a00,0 2px 4px #000}
#fx-dice{left:50%;top:24%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;animation:fx-in .2s}
#fx-dice i{display:grid;place-items:center;width:104px;height:104px;font:bold 38px var(--ui-font);color:#fff;background:linear-gradient(150deg,#7b4bd6,#34175e);clip-path:polygon(50% 0,95% 25%,95% 75%,50% 100%,5% 75%,5% 25%)}
#fx-dice.good i{background:linear-gradient(150deg,#4fb36a,#155229)}
#fx-dice.bad i{background:linear-gradient(150deg,#d6584b,#5e1717)}
#fx-dice span{background:#000b;color:#fff;border-radius:4px;padding:3px 12px}
#fx-hurt{inset:0;box-shadow:inset 0 0 140px #c00000;opacity:0;animation:fx-beat 1.2s infinite}
.fx-won{right:16px;top:16px;z-index:99999;background:var(--panel);border:2px solid var(--accent);border-radius:8px;padding:12px 18px;color:var(--text);animation:fx-up .3s}
.fx-won{display:flex;gap:12px;align-items:center}.fx-won img{height:84px;border-radius:6px;background:var(--bg)}
.fx-won b{display:block;color:var(--accent);font-size:18px}
.fx-full.fx-grave{cursor:default;flex-direction:column;gap:22px;animation-duration:1.6s;z-index:99990}
.fx-grave>img{position:absolute;inset:0;filter:grayscale(.85) brightness(.45);animation:none!important}
.fx-stone{position:relative;z-index:1;width:min(430px,86vw);box-sizing:border-box;padding:56px 44px 40px;text-align:center;color:#23262b;font:17px/1.45 Georgia,serif;border-radius:215px 215px 10px 10px;background:linear-gradient(160deg,#b9bdc4,#7f858e);box-shadow:inset 0 0 40px #0006,0 18px 60px #000;text-shadow:0 1px 0 #ffffff55}
.fx-stone small{letter-spacing:3px;text-transform:uppercase}
.fx-full .fx-stone h1{position:static;margin:4px 0 6px;font-size:34px;color:inherit;text-shadow:inherit;max-width:none}
.fx-full .fx-stone p{position:static;margin:8px 0;font-size:16px;color:inherit;text-shadow:inherit;max-width:none}
.fx-stone p{text-wrap:balance}.fx-stone i{display:block;margin:12px 0;font-size:19px}
.fx-ways{position:relative;z-index:1;display:flex;flex-wrap:wrap;gap:10px;justify-content:center}.fx-ways button{padding:10px 18px;font-size:16px}
.fx-pal{display:grid;grid-template-columns:104px 1fr;gap:12px;margin:0 0 12px;padding:10px;border:1px solid var(--accent);border-radius:12px;background:linear-gradient(150deg,color-mix(in srgb,var(--accent) 16%,var(--panel2,var(--bg))),var(--bg));cursor:pointer}
.fx-pal img{width:104px;height:136px;object-fit:cover;object-position:50% 12%;border-radius:8px;background:#0003}.fx-pal img:not([src]){visibility:hidden}
.fx-pal b{font-size:17px;color:var(--accent)}.fx-pal small{color:var(--text-dim)}.fx-pal p{margin:4px 0;font-size:14px}.fx-pal i{font-size:14px}.fx-pal.gone{filter:grayscale(.7);border-color:var(--border)}
.fx-life{height:7px;margin:5px 0;border-radius:9px;background:#0006;overflow:hidden}.fx-life i{display:block;height:100%;background:#e5545f}
.fx-pal.big{grid-template-columns:1fr;width:min(400px,92vw);margin:auto;padding:16px;border-width:3px;cursor:default;color:var(--text);box-shadow:0 20px 70px #000}.fx-pal.big img{width:100%;height:440px}.fx-pal.big b{font-size:28px}.fx-pal.big :is(p,i,small){font-size:16px}.fx-line{display:block;margin-top:6px}
.fx-paper{inset:0;z-index:99999;background:#000b;display:flex;overflow:auto;pointer-events:auto;padding:4vh 16px;box-sizing:border-box}
.fx-sheet{background:#ecdfc0;color:#2a1f12;font:17px/1.45 Georgia,serif;width:min(820px,100%);padding:34px 40px;box-sizing:border-box;box-shadow:0 10px 50px #000;margin:auto}
.fx-sheet h1{font-size:46px;line-height:1.1;text-align:center;margin:0;border-bottom:4px double #2a1f12;padding-bottom:10px}
.fx-sheet .d{display:flex;justify-content:space-between;border-bottom:1px solid #2a1f12;padding:4px 0;margin-bottom:16px;font-size:14px}
.fx-sheet .c{columns:2;column-gap:28px}
.fx-sheet h2{font-size:21px;line-height:1.2;margin:0 0 4px}
.fx-sheet article{break-inside:avoid;margin-bottom:16px}
.fx-sheet article img{width:100%;filter:sepia(.75) contrast(1.05)}
.fx-sheet article p{margin:0}
.fx-wanted{width:min(440px,100%);text-align:center}
.fx-wanted h1{font-size:64px;letter-spacing:2px}
.fx-wanted img{width:62%;margin:14px auto 0;display:block;background:#d9c69b;border:3px solid #2a1f12;filter:sepia(.8) contrast(1.1)}
.fx-wanted h2{font-size:32px;margin:12px 0 4px}
.fx-wanted strong{font-size:30px;display:block;margin-top:8px}
body.fx-snap .fx,body.fx-snap .lk-vignette,body.mm-clean .game-root>:not(.game-canvas),body.mm-clean .fx:not(.fx-full,.fx-paper,.lk-vignette,#lk-air){visibility:hidden!important}
@keyframes fx-in{from{opacity:0}}
@keyframes fx-up{from{opacity:0;transform:translateY(16px)}}
@keyframes fx-pan{from{transform:scale(1.12)}}
@keyframes fx-beat{50%{opacity:.65}}
@media(prefers-reduced-motion:reduce){.fx,.fx *{animation:none!important}#fx-hurt{opacity:.4}}` }));

  let full = null;
  // file: one from art(), so it can still be saved if it wasn't. keepIt: the same for scene pictures.
  async function saveNow(file) {
    await store.storeWrite(`forge-art/${file}.webp`, live.get(file).data);
    live.delete(file);
    urls.delete(file);
  }
  function show(url, { title = '', sub = '', className = '', secs = 5, file, keepIt = live.has(file) ? () => saveNow(file) : null } = {}) {
    full?.remove();
    const box = full = el('div', { className: `fx fx-full ${className}` }, el('img', { src: url, alt: title }), el('h1', { textContent: title }), el('p', { textContent: sub }));
    const close = () => { box.classList.add('out'); setTimeout(() => box.remove(), 700); };
    box.onclick = close;
    if (keepIt) box.append(el('button', { className: 'fx-keep', textContent: 'Save this picture', onclick: async e => {
      e.stopPropagation();
      const b = e.target;
      b.disabled = true;
      try { await keepIt(); b.textContent = 'Saved'; } catch (err) { b.disabled = false; sayWhy(err); }
    } }));
    document.body.append(box);
    if (secs) setTimeout(close, secs * 1000);
  }
  function paper(sheet) {
    const box = el('div', { className: 'fx fx-paper' }, sheet);
    box.onclick = e => { if (e.target === box) box.remove(); };
    document.body.append(box);
  }
  window.addEventListener('keydown', e => {
    if (e.key === 'F10' && !e.repeat) { e.preventDefault(); document.body.classList.toggle('mm-clean'); }
    if (e.key === 'F2' && !e.repeat) { e.preventDefault(); snap(); }
    const open = e.key === 'Escape' && document.querySelector('.fx-paper,.fx-full');
    if (open) { e.preventDefault(); e.stopImmediatePropagation(); open.remove(); }
  }, true);

  // ---- Talking portraits ----
  const CALM = 'calm neutral expression', SHY = 'blushing, shy smile';
  const MOODS = [
    ['crying, sad expression, tears', /\b(sob\w*|tears?|weep\w*|cr(y|ies|ied|ying)|mourn\w*|griev\w*|grief|sorry|alas|sad\w*|heartbroken)\b/i],
    ['angry expression, glaring', /\b(damn\w*|fool\w*|how dare|get out|enough|silence|curse\w*|glar\w*|snarl\w*|growl\w*|scowl\w*|shout\w*|slam\w*|angr\w*|furious\w*|idiot|liar|thief)\b/i],
    ['scared expression, wide eyes', /\b(afraid|fear\w*|scared|terrif\w*|trembl\w*|run!|help!|mercy|whimper\w*)/i],
    [SHY, /\b(blush\w*|shy\w*|flirt\w*|wink\w*|handsome|beautiful|gorgeous|darling|sweetheart|flatter\w*)\b/i],
    ['surprised expression, open mouth', /\b(gasp\w*|impossible|can't be|by the gods|unbelievable|startl\w*|stunned)\b|\bwhat\?|really\?|\?!|!\?/i],
    ['happy expression, big smile', /\b(laugh\w*|grin\w*|smil\w*|haha|ha!|wonderful|welcome|thank\w*|glad|cheers|delight\w*|chuckl\w*|beam\w*)/i],
  ];
  const moodOf = (text, young) => MOODS.find(([m, re]) => re.test(text) && !(young && m === SHY))?.[0];
  const face = el('div', { id: 'fx-face', className: 'fx' });
  let faceTimer = null, speaking = null;
  function portrait(e, mood, rush) {
    const safe = isYoung(e), text = person(e);
    if (safe && ADULT.test(text)) return Promise.reject(new Error(`Not drawn: ${refusal(e, text)}`));
    return art(animal(e) ? 'animal' : 'portrait', `${text}, ${mood}`, { safe, seed: seedOf(kin(e) + look(e)), rush }); // five forest brigands share one face
  }
  async function talk(w, entry) {
    const e = w.entities.find(x => isPerson(x) && x.name === entry.params.name);
    if (!e || animal(e)) return;
    const turn = speaking = {};
    const put = ({ url }) => {
      if (speaking !== turn) return;
      face.replaceChildren(el('img', { src: url, alt: '' }), el('b', { textContent: e.name }));
      face.classList.add('on');
      clearTimeout(faceTimer);
      faceTimer = setTimeout(() => face.classList.remove('on'), 14000);
    };
    face.classList.remove('on');
    const mood = opt.moods && moodOf(entry.text, isYoung(e));
    try {
      put(await portrait(e, CALM, 9));
      if (mood) put(await portrait(e, mood, 8));
    } catch { /* bridge off or not drawable: the game goes on without a face */ }
  }

  // ---- Arrival paintings ----
  const area = r => r.size[0] * r.size[1];
  const inside = (r, [x, y]) => r.size && x >= r.position[0] && y >= r.position[1] && x < r.position[0] + r.size[0] && y < r.position[1] + r.size[1];
  function landmark(w) { // the building or district, not every single room
    const here = w.regions.filter(r => inside(r, w.player.pos)).sort((a, b) => area(a) - area(b));
    return here.find(r => w.regions.some(q => q !== r && q.size && inside(r, q.position) && area(q) < area(r))) ?? here.at(-1);
  }
  let spot = null;
  function arrive(w) {
    const r = landmark(w);
    if (!r || r.id === spot) return;
    spot = r.id;
    if (mem.places[r.id]) return;
    mem.places[r.id] = { name: r.name, day: dayAt(w.gameTimeSecs) };
    save();
    if (!opt.arrivals) return;
    const m = mem, about = first(r.description) || first(w.worldBackground).slice(0, 200), safe = kids(`${r.name}. ${r.description}. ${about}`);
    if (safe && unfit(r.name)) return;
    art('place', `${r.name}. ${safe && unfit(about) ? '' : about}`, { safe, seed: seedOf(r.id), rush: 5 }).then(({ url, file }) => {
      if (mem !== m) return;
      keep('Place', r.name, file);
      if (spot === r.id && !full?.isConnected && !w.entities.some(e => hostile(e) && dist(e, w.player) < 12)) show(url, { title: r.name, sub: first(r.description) });
    }, () => { delete m.places[r.id]; });
  }

  // ---- Dreams ----
  let asleep = false, dreamt = -1e9;
  function sleepy(w) {
    const now = !!w.player.activity?.asleep;
    if (now && !asleep) dream(w);
    asleep = now;
  }
  function dream(w) {
    if (opt.dreams && Math.abs(w.gameTimeSecs - dreamt) > 12 * 3600) {
      dreamt = w.gameTimeSecs;
      const began = Date.now();
      const recent = (w.log ?? []).filter(l => ['dialogue', 'story', 'flavor'].includes(l.type) && l.text.length < 300).slice(-8);
      let scene = recent.length ? S.describe(w, recent) : { skip: 'quiet day' };
      if (scene.skip) scene = { safe: true, prompt: `A quiet dream about ${place(w)?.name ?? 'far away places'}` };
      const title = `Night of day ${dayAt(Math.max(0, w.gameTimeSecs - 9 * 3600))}`; // in the morning it's already the next day
      art('dream', scene.prompt.slice(0, 900), { safe: scene.safe, rush: 7 }).then(({ url, file }) => {
        keep('Dream', title, file);
        if (Date.now() - began < 150000) show(url, { title: 'You dream...', className: 'fx-dream', secs: 8 });
        else toast('You remember a dream. It is in your album (F7).'); // it took long, you've been up for a while
      }, () => {});
    }
  }

  // ---- Monsters and bosses ----
  const coming = new Set(), faced = new Set();
  function sketch(name, byHand) {
    const b = mem.beasts[name], text = `${name}, ${b.look}`, safe = !!b.young || kids(text);
    if (safe && ADULT.test(text)) return byHand && toast(`Not drawn: ${refusal(null, text, b.young || name)}`);
    if (byHand) toast('Drawing');
    art('monster', text, { safe, seed: seedOf(name), rush: 1 }).then(({ file }) => { b.file = file; save(); refresh(); }, () => {});
  }
  function creatures(w) {
    for (const e of w.entities) {
      if (e.type !== 'npc' || e.dead) continue;
      const d = dist(e, w.player);
      if (d > 30) continue;
      const name = kin(e);
      if (d < 14 && (animal(e) || hostile(e)) && !mem.beasts[name]) {
        mem.beasts[name] = { young: S.young(e) || undefined, look: look(e), about: first(e.description || e.npcTemplate?.description), level: e.level, day: dayAt(w.gameTimeSecs), place: place({ ...w, player: e })?.name };
        save();
        refresh();
        if (opt.monsters) sketch(name);
      }
      if (!opt.bosses || !hostile(e) || (e.level ?? 1) < (w.progress?.level ?? 1) + 2 || isYoung(e)) continue;
      if (/\d$/.test(e.name) || w.entities.some(x => x !== e && x.type === 'npc' && kin(x) === name)) continue; // one of many, like "Forest brigand 3", is no boss
      const draw = () => art('boss', person(e), { seed: seedOf(name), rush: 10 });
      if (!coming.has(e.id)) { coming.add(e.id); draw().catch(() => {}); } // start early so it's ready in time
      if (d < 9 && !faced.has(e.id)) {
        faced.add(e.id);
        draw().then(({ url, file }) => {
          keep('Boss', e.name, file);
          if (hostile(e)) show(url, { title: e.name, sub: `Level ${e.level ?? '?'}`, className: 'fx-boss', secs: 3 });
        }, () => {});
      }
    }
  }

  // ---- Achievements ----
  const count = o => Object.keys(o).length, has = (m, kind) => m.album.some(a => a.kind === kind);
  const GOALS = [
    ['Hello there', 'Talk to someone', m => count(m.met) >= 1],
    ['Social butterfly', 'Talk with 15 people', m => count(m.met) >= 15],
    ['Out and about', 'Visit 5 places', m => count(m.places) >= 5],
    ['Explorer', 'Visit 25 places', m => count(m.places) >= 25],
    ['Naturalist', 'Fill 5 pages of the monster book', m => count(m.beasts) >= 5],
    ['Beast master', 'Fill 20 pages of the monster book', m => count(m.beasts) >= 20],
    ['Risk taker', 'Roll the dice 25 times', m => m.rolls >= 25],
    ['Say cheese', 'Take a photo', m => has(m, 'Photo')],
    ['Dreamer', 'Have a dream', m => has(m, 'Dream')],
    ['Face to face', 'Meet a boss', m => has(m, 'Boss')],
    ['Pocket money', 'Own 500 coins', (m, w) => w.player.money >= 500],
    ['Loaded', 'Own 5,000 coins', (m, w) => w.player.money >= 5000],
    ['Seasoned', 'Reach level 5', (m, w) => w.progress?.level >= 5],
    ['Legend', 'Reach level 15', (m, w) => w.progress?.level >= 15],
    ['One week', 'Survive 7 days', (m, w) => dayAt(w.gameTimeSecs) > 7],
    ['Too close', 'Drop below 10% health and live', (m, w) => !w.player.dead && w.player.hp > 0 && w.player.hp < w.player.maxHp * .1],
    ['Job done', 'Finish a quest', m => m.quests.length >= 1],
    ['Problem solver', 'Finish 10 quests', m => m.quests.length >= 10],
    ['Not alone', 'Have a companion', (m, w) => w.followers?.length > 0],
  ];
  function goals(w) {
    for (const [name, how, done] of GOALS) {
      if (mem.won[name] || !done(mem, w)) continue;
      mem.won[name] = dayAt(w.gameTimeSecs);
      save();
      if (!opt.achievements) continue;
      tell(`🏆 ${name}`, how);
      return; // one card at a time
    }
  }

  // A small card at the top right, with a picture if there is one. The next one waits until this one is gone.
  let telling = Promise.resolve();
  const tell = (title, text, url) => { telling = telling.then(() => new Promise(done => {
    const card = el('div', { className: 'fx fx-won' }, url ? el('img', { src: url, alt: '' }) : null, el('div', {}, el('b', { textContent: title }), text));
    document.body.append(card);
    setTimeout(() => { card.remove(); done(); }, 5000);
  })); };

  // ---- Pages for the storybook: finished quests, and the end ----
  function finished(w, title) {
    if (mem.quests.some(q => q.title === title)) return; // finished before, in a later save
    const q = (w.quests ?? []).find(x => x.title === title), did = (q?.objectives ?? []).map(o => o.storyResult || o.root?.text).filter(Boolean);
    mem.quests = [...mem.quests, { title, day: dayAt(w.gameTimeSecs) }];
    save();
    tell('📜 Quest complete', title);
    if (!opt.pages) return;
    const lines = (w.log ?? []).filter(l => ['dialogue', 'story', 'flavor'].includes(l.type) && l.text.length < 300 && !l.key?.startsWith('sim.quest')).slice(-10);
    let scene = lines.length ? S.describe(w, lines) : { skip: 'nothing said' };
    if (scene.skip) scene = { prompt: 'Still life: a rolled parchment with a red wax seal and a small medal on a wooden table, warm candlelight. No humans, no text.', safe: false, people: 0 };
    page(w, { ...scene, kind: 'quest', title, text: did.join('\n') || title });
  }

  // ---- When you die: your gravestone, and a way back ----
  let grave = null; // { w, box }
  const EPITAPHS = [[m => m.quests.length >= 3, 'Never left a promise half done'], [m => count(m.met) >= 12, 'Known by everyone, missed by most'], [m => count(m.places) >= 15, 'Saw more of the world than most'],
    [m => count(m.beasts) >= 6, 'Afraid of nothing with teeth'], [(m, w) => w.player.money >= 500, "Died rich. It didn't help"], [(m, w) => dayAt(w.gameTimeSecs) === 1, 'It was going so well'], [() => true, 'Gone, but the story goes on']];
  const gameBox = () => [...document.querySelectorAll('.modal')].find(b => b.style.position === 'fixed' && b.querySelectorAll('button').length === 3); // the game's own "you died": keep watching, load, main menu
  const reasonOf = w => (w.log ?? []).findLast(l => l.key?.startsWith('sim.death.youDied'))?.params?.reason ?? '';
  async function farewell(w) {
    const m = mem, name = w.player.name, day = dayAt(w.gameTimeSecs), died = (w.log ?? []).findLast(l => l.key?.startsWith('sim.death.youDied')), why = died?.params?.reason;
    const last = m.talk.findLast(l => l.type === 'dialogue' && l.name === name)?.text.match(/["“](.+)["”]/s)?.[1], n = (k, one, many) => k ? `${k} ${k === 1 ? one : many}` : null;
    const deeds = [n(count(m.places), 'place visited', 'places visited'), n(count(m.met), 'person met', 'people met'), n(m.quests.length, 'quest finished', 'quests finished'), n(count(m.beasts), 'creature faced', 'creatures faced'), n(m.rolls, 'roll of the dice', 'rolls of the dice')].filter(Boolean);
    const words = last && (last.length > 140 ? `${last.slice(0, 139)}…` : last);
    if (opt.pages && died && m.end !== died.t) {
      m.end = died.t;
      save();
      page(w, { kind: 'end', title: name, text: [`${name} died on day ${day}${why ? `: ${why}` : ''}`, deeds.length ? `${deeds.join(', ')}.` : '', words ? `Last words: "${words}"` : ''].filter(Boolean).join('\n'),
        prompt: 'A single old gravestone with fresh flowers on a quiet hill at sunset, soft golden light, a few birds in the sky. No humans, no text.', safe: false, people: 0 });
    }
    if (!opt.grave) return;
    const loop = window.__loop.state();
    const back = el('img', { alt: '' }), press = i => { gameBox()?.querySelectorAll('button')[i]?.click(); };
    const box = el('div', { className: 'fx fx-full fx-grave' }, back, el('div', { className: 'fx-stone' }, el('small', { textContent: 'Here lies' }), el('h1', { textContent: name }),
      el('p', { textContent: `Level ${w.progress?.level ?? 1}, day ${day}${loop ? `, loop ${loop.n}` : ''}` }), why ? el('p', { textContent: why }) : null, el('i', { textContent: EPITAPHS.find(([ok]) => ok(m, w))[1] }),
      deeds.length ? el('p', { textContent: deeds.join(' · ') }) : null, words ? el('p', { textContent: `Last words: “${words}”` }) : null),
      el('div', { className: 'fx-ways' }, loop ? el('button', { className: 'primary', textContent: `⟲ Wake up on day ${loop.day}`, title: 'The time loop: everything goes back, and you keep what you chose', onclick: () => window.__loop.rewind(reasonOf(w)) }) : null, el('button', { className: loop ? '' : 'primary', textContent: '↩ Try again', title: 'Goes back to your newest save of this story', onclick: e => { e.target.disabled = true; again(w).catch(() => { close(); press(1); }).finally(() => { e.target.disabled = false; }); } }),
        el('button', { textContent: 'Pick a save', onclick: () => { close(); press(1); } }), el('button', { textContent: 'Storybook', onclick: openBook }),
        el('button', { textContent: 'Keep watching', onclick: () => { close(); press(0); } })));
    const close = () => box.remove();
    document.body.append(box);
    grave = { w, box };
    const url = await scenePic(w, s => s.kind !== 'end') ?? await (async () => { const a = m.album.at(-1); return a && load(a.file); })();
    if (url) back.src = url; else back.remove();
  }
  async function again(w) { // the newest save of this playthrough, opened with the game's own load window
    const best = (await window.__saves()).filter(s => s.seed === w.rngSeed && !s.dead).sort((a, b) => b.savedAt - a.savedAt)[0];
    if (!best) throw new Error('no save');
    gameBox().querySelectorAll('button')[1].click();
    grave?.box.remove();
    for (let i = 0; i < 40; i++) {
      await new Promise(ok => setTimeout(ok, 150));
      const row = [...document.querySelectorAll('.list-row')].find(r => r.textContent.includes(best.name) && r.textContent.includes(best.when));
      if (row) return row.querySelector('button.primary').click();
    }
  }
  function mourn(w) {
    if (grave && (grave.w !== w || !w.player.dead)) { grave.box.remove(); grave = null; } // another game, or brought back to life
    if (w.player.dead && !grave && window.__loop.state() !== undefined) { grave = { w, box: el('i') }; if (window.__loop.state()?.auto) window.__loop.rewind(reasonOf(w)).then(ok => ok || farewell(w)); else farewell(w); }
  }

  // ---- People who travel with you ----
  let party = null; // the game we know the party of
  function company(w) {
    const now = (w.followers ?? []).filter(e => e?.name), loaded = party !== w;
    party = w;
    if (loaded) for (const [name, p] of Object.entries(mem.pals)) if (p.t > w.gameTimeSecs) { delete mem.pals[name]; save(); } // an older save: that hasn't happened yet
    for (const e of now) {
      const p = mem.pals[e.name], back = p?.left;
      if (p && !back) continue;
      const m = mem, pal = m.pals[e.name] = { day: dayAt(w.gameTimeSecs), t: w.gameTimeSecs, place: place(w)?.name, about: first(e.description || e.npcTemplate?.description || look(e)), ...p, left: undefined, died: undefined };
      save();
      refresh();
      if (opt.pals && !loaded) portrait(e, CALM, 6).then(({ url, file }) => { pal.file = file; if (m === mem) save(); return url; }, () => null).then(url => tell(back ? `${e.name} is back` : `${e.name} joins you`, 'Their card is in F7, Party', url));
    }
    for (const [name, p] of Object.entries(mem.pals)) if (!p.left && !now.some(e => e.name === name)) { p.left = dayAt(w.gameTimeSecs); p.died = !!w.entities.find(e => e.name === name)?.dead; save(); refresh(); }
  }
  function pal(w, name, big) { // small in the menu, big when you click it
    const p = mem.pals[name], e = w.entities.find(x => x.name === name && isPerson(x)), said = mem.talk.filter(l => l.type === 'dialogue' && l.name === name), quote = said.at(-1)?.text.match(/["“](.+)["”]/s)?.[1];
    const img = el('img', { alt: '' });
    (p.file ? load(p.file) : Promise.resolve(null)).then(u => u ?? (e ? portrait(e, CALM, 2).then(({ url, file }) => { p.file = file; save(); return url; }) : null)).then(u => { if (u) img.src = u; }, () => {});
    const here = e && !p.left && !e.dead;
    return el('div', { className: `fx-pal${big ? ' big' : ''}${here ? '' : ' gone'}`, onclick: big ? null : () => paper(pal(w, name, true)) }, img, el('div', {}, el('b', { textContent: name }),
      here ? el('div', { className: 'fx-life', title: 'Health' }, el('i', { style: `width:${Math.max(0, Math.min(100, e.hp / e.maxHp * 100))}%` })) : null,
      el('small', { textContent: [here && `Level ${e.level ?? 1}`, p.died ? `died on day ${p.left}` : p.left ? `with you from day ${p.day} to ${p.left}` : `with you since day ${p.day}`, p.place && `joined at ${p.place}`].filter(Boolean).join(' · ') }),
      p.about ? el('p', { textContent: p.about }) : null, quote ? el('i', { textContent: `“${!big && quote.length > 90 ? quote.slice(0, 89) + '…' : quote}”` }) : null, big ? el('small', { className: 'fx-line', textContent: `Talked ${said.length} ${said.length === 1 ? 'time' : 'times'}` }) : null));
  }

  // ---- Dice ----
  let dice = null;
  function roll(r) {
    mem.rolls++;
    save();
    const end = Number(r.final ?? r.verifiedFinal ?? r.seed), outcome = String(r.outcome ?? '').replace(/_/g, ' ');
    if (!opt.dice || !Number.isFinite(end)) return;
    dice?.remove();
    const num = el('i', { textContent: '?' }), label = el('span', { textContent: r.skill ?? r.attribute ?? 'Roll' });
    const box = dice = el('div', { id: 'fx-dice', className: 'fx' }, num, label);
    document.body.append(box);
    let n = 0;
    const spin = setInterval(() => {
      num.textContent = 1 + Math.floor(Math.random() * 100);
      if (++n < 12) return;
      clearInterval(spin);
      num.textContent = end;
      if (outcome) { label.textContent = outcome; box.classList.add(/fail/i.test(outcome) ? 'bad' : 'good'); }
      setTimeout(() => box.remove(), 2500);
    }, 60);
  }

  // ---- Newest scene picture, in the corner ----
  const thumb = el('button', { id: 'fx-thumb', className: 'fx', ariaLabel: 'Open the newest scene picture', hidden: true });
  let newest = null;
  async function poll() {
    const world = S.world?.scenarioName;
    if (opt.thumb && world && Date.now() > offlineUntil) try {
      const last = (await (await S.bridge('/scenes')).json()).filter(s => s.status === 'done' && s.world === world).at(-1);
      if (last && last.id !== newest?.id) {
        const url = URL.createObjectURL(await (await S.bridge('/view?filename=' + encodeURIComponent(last.file))).blob());
        newest = { ...last, url };
        thumb.replaceChildren(el('img', { src: url, alt: '' }));
      }
    } catch { offlineUntil = Date.now() + 30000; }
    thumb.hidden = !opt.thumb || newest?.world !== world;
    setTimeout(poll, 4000);
  }
  thumb.onclick = () => {
    const n = newest;
    show(n.url, { className: 'whole', secs: 0, keepIt: n.saved === false ? async () => {
      const res = await S.bridge('/keep', { id: n.id });
      if (!res.ok) throw new Error((await res.json()).error);
      n.saved = true;
    } : null });
  };

  // ---- The log and the clock ----
  const hurt = el('div', { id: 'fx-hurt', className: 'fx', hidden: true });
  const pause = w => { if (!w.paused) document.querySelector('.clock-hud button')?.click(); };
  S.on((w, entry) => {
    if (!w?.player) return;
    memory(w);
    if (entry.roll) roll(entry.roll);
    if (entry.key === 'sim.quest.complete') setTimeout(() => finished(w, entry.params?.title), 0);
    if (entry.key?.startsWith('sim.time.passes') && /\b(sle(ep|pt)\w*|asleep|dream\w*|bed|nap)\b/i.test(entry.text)) setTimeout(() => dream(w), 0); // typed "I go to sleep": the game skips the night in one go
    if (!['dialogue', 'story', 'flavor'].includes(entry.type) || entry.text.length > 600 || entry.text.startsWith('>')) return;
    const name = entry.params?.name, where = place(w)?.name;
    mem.talk = [...mem.talk, { t: entry.t, type: entry.type, text: entry.text.slice(0, 400), name, place: where }].slice(-600);
    if (entry.type === 'dialogue' && name) {
      if (name !== w.player.name) mem.met[name] = { t: entry.t, place: where };
      if (opt.portraits) talk(w, entry);
      if (opt.talkPause && entry.params.target === w.player.name) setTimeout(() => pause(w), 0);
    }
    save();
  });
  window.addEventListener('blur', () => { if (opt.blurPause && S.world) pause(S.world); });
  setInterval(() => {
    const w = S.world, playing = !!w?.player && !!document.querySelector('.game-root');
    for (const x of [face, thumb, hurt]) x.style.visibility = playing ? '' : 'hidden';
    const you = !thumb.hidden && document.querySelector('.player-hud')?.getBoundingClientRect(); // stays under the player panel, wherever that is
    if (you) {
      const log = document.querySelector('.hud-log')?.getBoundingClientRect(), under = log && log.top > you.top && log.left < you.left + 190 && log.right > you.left;
      const room = Math.min(130, (under ? log.top : 1e4) - you.bottom - 16); // between the player panel and the story log: smaller when it's tight, gone when there's no room
      thumb.style.left = `${Math.min(you.left, innerWidth - 198)}px`;
      thumb.style.top = `${you.bottom + 140 > innerHeight ? you.top - 140 : you.bottom + 8}px`;
      thumb.style.setProperty('--h', `${room}px`);
      if (room < 46) thumb.style.visibility = 'hidden';
    }
    if (!playing) return;
    memory(w);
    const hp = w.player.hp / w.player.maxHp;
    hurt.hidden = !(opt.lowHealth && hp > 0 && hp < .25 && !w.player.dead);
    try { arrive(w); sleepy(w); creatures(w); company(w); mourn(w); goals(w); } catch (e) { console.warn('[extras]', e); }
  }, 1500);
  document.body.append(face, thumb, hurt);
  poll();

  // ---- Newspaper ----
  function newspaper(w) {
    const today = dayAt(w.gameTimeSecs), of = d => mem.talk.filter(l => dayAt(l.t) === d);
    const day = of(today - 1).length > 3 ? today - 1 : today, lines = of(day);
    const news = lines.filter(l => l.type !== 'dialogue' && l.text.length > 50).slice(-5);
    const heard = lines.filter(l => l.type === 'dialogue' && l.name !== w.player.name && l.text.length > 30).slice(-4);
    const headline = s => { const t = first(s).replace(/[.!?]$/, '').split(' '); return t.length > 8 ? t.slice(0, 8).join(' ') + '...' : t.join(' '); };
    const piece = (h, p, img) => el('article', {}, img, el('h2', { textContent: h }), el('p', { textContent: p }));
    const shot = el('img', { alt: '', hidden: true });
    scenePic(w, s => Number(s.day) === day && s.kind !== 'end').then(u => { if (u) { shot.src = u; shot.hidden = false; } });
    const sky = { clear: 'Clear skies.', rain: 'Rain. Bring a cloak.', snow: 'Snow. Stay warm.', fog: 'Fog. Mind the road.' }, kind = w.weather?.kind ?? 'clear';
    const kids = [
      ...news.map((l, i) => piece(headline(l.text), l.text, i ? null : shot)),
      ...heard.map(l => piece(`Overheard${l.place ? `: ${l.place}` : ''}`, l.text)),
      ...(w.quests ?? []).filter(q => !q.status || q.status === 'active').slice(0, 3).map(q => piece('Help wanted', q.title)),
      ...Object.entries(mem.beasts).filter(([, b]) => b.day === day).slice(0, 2).map(([n, b]) => piece(`${n} seen${b.place ? ` near ${b.place}` : ''}`, b.about || b.look)),
      piece('Weather', sky[kind] ?? kind.replace(/_/g, ' ')),
    ];
    if (!news.length && !heard.length) kids.unshift(piece('Nothing happens', 'A quiet day. Our reporter went home early.'));
    paper(el('div', { className: 'fx-sheet' }, el('h1', { textContent: `The ${w.scenarioName} Herald` }),
      el('div', { className: 'd' }, el('span', { textContent: `Day ${day}` }), el('span', { textContent: 'Price: one coin' })), el('div', { className: 'c' }, ...kids)));
  }

  // ---- Menu tabs ----
  async function openBook() { try { window.open((await S.bridge('/book')).url); } catch (e) { sayWhy(e); } }
  const inGame = make => () => S.world?.player ? (memory(S.world), make(S.world)) : [el('p', { textContent: 'Load or start a game first.' })];
  const button = (textContent, onclick) => el('button', { className: 'small', textContent, onclick });
  const note = textContent => el('p', { className: 'mm-dim', textContent });
  const DIRS = ['east', 'southeast', // the world's y goes up, the compass turns the other way
     'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
  const steps = (w, e) => {
    const dx = e.pos[0] - w.player.pos[0], dy = e.pos[1] - w.player.pos[1], d = Math.round(Math.hypot(dx, dy));
    return d < 2 ? 'right here' : `${d} steps ${DIRS[(Math.round(Math.atan2(-dy, dx) / (Math.PI / 4)) + 8) % 8]}`;
  };
  const search = (label, find) => {
    const out = el('div', {}, ...find('')), box = el('input', { type: 'search', placeholder: label, ariaLabel: label, oninput: () => out.replaceChildren(...find(box.value.trim().toLowerCase())) });
    return [box, out];
  };

  const POSES = { 'smiling together': 'smiling', 'striking heroic poses': 'striking a heroic pose', 'making silly faces': 'making a silly face', 'showing peace signs': 'showing a peace sign', 'arms around shoulders': 'arms crossed, confident', 'sitting by a campfire': 'sitting by a campfire', 'raising their drinks': 'raising a drink', 'back to back, ready to fight': 'ready to fight' }; // for a group: for one person
  const shot = { pose: 'smiling together' }, wanted = { name: null, crime: 'Stealing sweet rolls', reward: '500 coins' };
  let picked = new Set();
  function photo(w, people) {
    const safe = people.some(isYoung), r = place(w), pose = safe && shot.pose.includes('drinks') ? 'smiling together' : shot.pose, solo = people.length === 1;
    const text = `${crowd(people)}. ${solo ? '' : `${people.length} people ${pose}. `}${people.map(e => `${e.name} is ${person(e, safe)}${solo ? `, ${POSES[pose]}` : ''}.`).join(' ')}${r && !(safe && unfit(`${r.name}. ${r.description}`)) ? ` Background: ${r.name}.` : ''}`;
    if (safe && ADULT.test(text)) return toast(`Not drawn: ${refusal(people.find(isYoung), text)}`);
    toast('Say cheese!');
    art('photo', text, { safe, seed: Math.floor(Math.random() * 1e9), rush: 10, people: people.length }).then(({ url, file }) => {
      keep('Photo', people.map(e => e.name).join(', '), file);
      show(url, { className: 'whole', secs: 0, file });
    }, sayWhy);
  }
  function poster(e) {
    toast('Printing the poster');
    portrait(e, CALM, 10).then(({ url }) => paper(el('div', { className: 'fx-sheet fx-wanted' }, el('h1', { textContent: 'WANTED' }), el('img', { src: url, alt: e.name }),
      el('h2', { textContent: e.name }), el('p', { textContent: `Wanted for: ${wanted.crime}` }), el('strong', { textContent: wanted.reward }))), sayWhy);
  }
  tab('Pictures', inGame(w => {
    const cast = w.entities.filter(e => isPerson(e) && !e.dead && !animal(e) && dist(e, w.player) < 14).sort((a, b) => dist(a, w.player) - dist(b, w.player)).slice(0, 8);
    picked = new Set([...picked].filter(e => cast.includes(e)));
    if (!picked.size) picked.add(w.player);
    if (!cast.some(e => e.name === wanted.name)) wanted.name = w.player.name;
    const field = (k, label) => el('label', { className: 'mm-pick' }, label, el('input', { value: wanted[k], oninput: e => { wanted[k] = e.target.value; } }));
    return [
      check(opt, 'portraits', 'Show who is talking', () => face.classList.remove('on')),
      check(opt, 'moods', 'Change their face with their mood'),
      check(opt, 'arrivals', 'Paint new places when I arrive'),
      check(opt, 'dreams', 'Dream when I sleep'),
      check(opt, 'bosses', 'Boss intros'),
      check(opt, 'monsters', 'Draw creatures for the monster book'),
      check(opt, 'thumb', 'Newest scene picture in the corner'),
      check(opt, 'pages', 'A page in the storybook for every quest I finish, and one for the end'),
      check(opt, 'grave', 'A gravestone with my story when I die'),
      check(opt, 'pals', 'Tell me when someone joins me, with their picture'),
      pick(opt, 'shape', 'Scene shape', ['Automatic', 'Tall', 'Square', 'Wide']),
      note('For scenes and photos. Automatic: tall for one person, square for two, wide for more.'),
      el('h3', { textContent: 'Read' }),
      el('div', { className: 'mm-row' }, button('Newspaper', () => newspaper(w)), button('Storybook', openBook)),
      el('h3', { textContent: 'Take a photo' }),
      ...cast.map(e => el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: picked.has(e), onchange: ev => ev.target.checked ? picked.add(e) : picked.delete(e) }), e.name)),
      pick(shot, 'pose', 'Pose', Object.keys(POSES)),
      button('Take photo', () => picked.size > 4 ? toast('Up to 4 people fit in a photo') : picked.size ? photo(w, [...picked]) : toast('Pick at least one person')),
      el('h3', { textContent: 'Wanted poster' }),
      pick(wanted, 'name', 'Who', cast.map(e => e.name)), field('crime', 'Crime'), field('reward', 'Reward'),
      button('Print poster', () => poster(cast.find(e => e.name === wanted.name) ?? w.player)),
    ];
  }));
  // gone: what to do when the player deleted the file, or it was never saved.
  const picture = (file, title, gone) => {
    const i = el('img', { alt: title });
    load(file).then(async u => { if (u) i.src = u; else if (!await onDisk(file)) { urls.delete(file); gone?.(); save(); refresh(); } });
    return i;
  };
  tab('Today', inGame(w => { // a recap of the day in the game
    const day = dayAt(w.gameTimeSecs), lines = mem.talk.filter(l => dayAt(l.t) === day), some = (a, n = 6) => a.slice(0, n).join(', ') + (a.length > n ? ` and ${a.length - n} more` : '');
    const people = Object.entries(mem.met).filter(([, m]) => dayAt(m.t) === day).map(([n]) => n), spots = [...new Set(lines.map(l => l.place).filter(Boolean))], pics = mem.album.filter(a => a.day === day);
    const did = [spots.length && `were in ${some(spots)}`, people.length && `talked with ${some(people)}`, pics.length && `got ${pics.length} new picture${pics.length > 1 ? 's' : ''}`].filter(Boolean);
    return [
      el('h3', { textContent: `Day ${day}, ${clock(w.gameTimeSecs)}` }),
      el('p', { textContent: did.length ? `Today you ${did.join(', ')}.` : 'Nothing to tell yet today. Go and talk to someone!' }),
      ...(lines.length ? [el('h3', { textContent: 'The last things that happened' }), ...lines.slice(-8).map(l => el('p', { className: 'mm-dim', textContent: `${clock(l.t)}  ${l.text.length > 170 ? l.text.slice(0, 169) + '…' : l.text}` }))] : []),
      pics.length ? el('div', { className: 'mm-grid' }, ...pics.map(a => { const i = picture(a.file, a.title, () => { mem.album = mem.album.filter(x => x !== a); }); return el('button', { onclick: () => show(i.src, { className: 'whole', secs: 0, file: a.file }) }, i, `${a.kind}: ${a.title}`); })) : null,
      lines.length ? button('Copy today', () => navigator.clipboard.writeText(lines.map(l => `[${stamp(l)}] ${l.text}`).join('\n')).then(() => toast('Copied'), () => toast("Couldn't copy"))) : null,
    ].filter(Boolean);
  }));
  tab('Album', inGame(() => [
    mem.album.length ? null : el('p', { textContent: 'Your places, photos, dreams and bosses are kept here.' }),
    el('div', { className: 'mm-grid' }, ...mem.album.slice(-60).reverse().map(a => {
      const i = picture(a.file, a.title, () => { mem.album = mem.album.filter(x => x !== a); });
      return el('button', { onclick: () => show(i.src, { className: 'whole', secs: 0, file: a.file }) }, i, `${a.kind}: ${a.title}`);
    })),
    el('h3', { textContent: 'Achievements' }),
    ...GOALS.map(([name, how]) => el('p', { className: mem.won[name] ? '' : 'mm-dim', textContent: `${mem.won[name] ? '🏆' : '🔒'} ${name}: ${how}` })),
  ].filter(Boolean)));
  tab('Monsters', inGame(() => {
    const all = Object.entries(mem.beasts);
    if (!all.length) return [el('p', { textContent: 'Animals and enemies you meet get a page here.' })];
    return all.map(([name, b]) => el('section', {},
      b.file ? Object.assign(picture(b.file, name, () => { delete b.file; }), { style: 'width:100%;border-radius:4px' }) : button('Draw', () => sketch(name, true)),
      el('b', { textContent: name }), el('p', { textContent: b.about || b.look }),
      note([b.level && `Level ${b.level}`, b.place && `first seen at ${b.place}`, `day ${b.day}`].filter(Boolean).join(', '))));
  }));
  tab('Party', inGame(w => {
    const names = Object.keys(mem.pals).sort((a, b) => !!mem.pals[a].left - !!mem.pals[b].left);
    return names.length ? names.map(n => pal(w, n)) : [el('p', { textContent: 'Everyone who travels with you gets a card here. Get to know people, then ask them to come with you.' })];
  }));
  const stamp = l => `Day ${dayAt(l.t)}, ${clock(l.t)}`;
  tab('Tools', inGame(w => [
    el('h3', { textContent: 'Find someone' }),
    ...search('Name of someone you met', q => {
      const hits = Object.entries(mem.met).filter(([n]) => n.toLowerCase().includes(q)).sort((a, b) => b[1].t - a[1].t).slice(0, 8);
      return hits.length ? hits.map(([n, m]) => {
        const e = w.entities.find(x => x.name === n);
        return el('p', {}, `${n}: ${!e ? 'not around' : e.dead ? 'dead' : steps(w, e)}. Last talked ${stamp(m).toLowerCase()}${m.place ? `, ${m.place}` : ''}. `, ...(e?.pos && !e.dead && dist(e, w.player) >= 2 ? [['🚶 Walk', 'walkTo'], ['Follow', 'follow']].map(([label, what]) => button(label, () => { window.__modMenu.toggle(); window.__helper[what](e); })) : []));
      }) : [note('People you have talked to show up here.')];
    }),
    el('h3', { textContent: 'Search conversations' }),
    ...search('A word or name', q => q.length < 2 ? [] : mem.talk.filter(l => l.text.toLowerCase().includes(q)).slice(-20).reverse().map(l => el('p', { textContent: `${stamp(l)}: ${l.text}` }))),
    button('Copy the whole story', () => navigator.clipboard.writeText(mem.talk.map(l => `[${stamp(l)}] ${l.text}`).join('\n')).then(() => toast('Copied'), () => toast("Couldn't copy"))),
    el('h3', { textContent: 'My notes' }),
    el('textarea', { rows: 5, value: mem.notes, ariaLabel: 'My notes', oninput: e => { mem.notes = e.target.value; save(); } }),
    el('h3', { textContent: 'Helpers' }),
    check(opt, 'blurPause', 'Pause when I switch to another window'),
    check(opt, 'talkPause', 'Pause when someone talks to me'),
    check(opt, 'lowHealth', 'Red edges when my health is low'),
    check(opt, 'dice', 'Show dice rolls'),
    check(opt, 'achievements', 'Show achievements'),
    note('F8 draws the scene. F10 hides the whole interface.'),
  ]));
  // ---- Where everything is saved ----
  const STORES = { // folders inside the game's own data folder
    art: ['Paintings, photos and portraits', 'forge-art', 'Places, dreams, bosses, creatures, photos, and faces in conversations.'],
    photos: ['Photos of the game', 'forge-art/photos', 'From the F2 key: the game as you see it, without the interface.'],
    props: ['Things and items', 'forge-art/props', 'Barrels, beds, trees and what\'s in your bag. Always saved, because the world shows them all the time.'],
    sprites: ['Walking sprites', 'forge-sprites', 'Always saved. If you delete one, that person gets the game\'s own sprite back.'],
    saves: ['Your saved games', 'saves', 'The game\'s own folder, not ours. Careful: deleting things here deletes your worlds!'],
  };
  const mb = n => n < 1e5 ? `${Math.ceil(n / 1e3)} KB` : `${(n / 1e6).toFixed(1)} MB`;
  async function sizeOf(dir) {
    const names = (await store.storeList(dir)).filter(n => /\.(png|webp|jpg)$/.test(n));
    const sizes = await Promise.all(names.map(n => store.storeSize(`${dir}/${n}`)));
    return [names.length, sizes.reduce((a, b) => a + b, 0)];
  }
  const fill = (p, job) => { job.then(([n, size]) => { p.textContent = `${n} ${n === 1 ? 'picture' : 'pictures'}, ${mb(size)}`; }, () => { p.textContent = ''; }); return p; };
  const openMod = what => S.bridge('/folder', { open: what }).then(async r => { if (!r.ok) throw new Error((await r.json()).error); toast('Opened in File Explorer'); }).catch(sayWhy);
  const folder = ([title, dir, about]) => el('section', {}, el('b', { textContent: title }), note(about), dir === 'saves' ? null : fill(note('...'), sizeOf(dir)),
    button('Open folder', async () => { await store.storeMkdir(dir); store.revealStorePath(dir); }));
  tab('Folders', () => [
    el('h3', { textContent: 'Save new pictures' }),
    check(opt, 'saveScenes', 'Scene pictures'),
    check(opt, 'saveArt', 'Paintings, dreams, bosses, creatures and photos'),
    check(opt, 'saveFaces', 'Faces in conversations'),
    note('Turn one off and those pictures are thrown away when you close the game. Until then you can still open one and press "Save this picture". Faces are used again and again, so without saving they have to be drawn again each time you play.'),
    el('h3', { textContent: 'Where they are' }),
    note('You can delete pictures you don\'t want in these folders.'),
    el('section', {}, el('b', { textContent: 'Scene pictures' }), note('The ones from F8 and from conversations.'),
      fill(note('...'), S.bridge('/folder').then(r => r.json()).then(r => [r.count, r.size])), button('Open folder', () => openMod('scenes'))),
    ...Object.values(STORES).map(folder),
    el('section', {}, el('b', { textContent: 'The mod itself' }), note('The README and the settings file.'), button('Open folder', () => openMod('mod'))),
  ]);
  window.__extras = { roll, show, art, moodOf, save, get mem() { return mem; } };
})();
