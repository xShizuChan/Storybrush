// Comfort: the welcome screen, a setup check, panels you can move, a search box in the bag, and calendar reminders.
(() => {
  const S = window.__sceneImages, { el, check, pick, options, refresh, tab, toggle } = window.__modMenu;
  const opt = options({ hidden: {}, f7: true, guide: {}, welcomed: false, bagSearch: true, remind: '1 hour', panels: {}, editBtn: false, artNote: true, tidyHud: true });
  const quiet = node => { for (const t of ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'wheel']) node.addEventListener(t, e => e.stopPropagation()); return node; }; // the game must not react

  // ---- Welcome ----
  function welcome() {
    const box = quiet(el('dialog', { id: 'fc-welcome', onclose: () => { opt.welcomed = true; box.remove(); } },
      el('h2', { textContent: 'Storybrush: your game has new toys' }),
      el('div', { className: 'fc-keys' }, ...[['F7', 'The mod menu: looks, art, pictures, tools'], ['F8', 'Draws what is happening right now'], ['F6', 'Move, resize or hide parts of the screen'], ['F10', 'Hides the whole interface, and brings it back']]
        .flatMap(([k, t]) => [el('kbd', { textContent: k }), el('span', { textContent: t })])),
      el('h3', { textContent: 'Pick a look' }),
      window.__looks.presets(),
      el('p', { textContent: 'You can change everything later with F7. On the map, right-click to add a pin.' }),
      el('div', { className: 'fc-row' }, el('button', { textContent: 'New to the game? Show me the first steps', onclick: () => { box.close(); window.__modMenu.show('Guide'); } }), el('button', { className: 'primary', textContent: "Let's go", onclick: () => box.close() }))));
    document.body.append(box);
    box.showModal();
  }
  if (!opt.welcomed) setTimeout(welcome, 1500);

  // ---- Setup check ----
  let report = null;
  async function checkSetup() {
    report = [['…', 'Checking']];
    refresh(true);
    const lines = [], say = (ok, text) => lines.push([ok ? '✅' : '❌', text]);
    const START = 'Close the game and start it with Play Anywhere RPG.bat.';
    const loaded = window.__artChanged && window.__spriteCatalog;
    say(loaded, loaded ? 'The mods are in the game' : `Some of the mods didn't load. ${START}`);
    let r = null;
    try {
      const res = await S.bridge('/check');
      if (res.ok) r = await res.json(); else say(false, `An old version of the helper is running. ${START}`);
    } catch { say(false, `The helper that draws pictures isn't running. ${START}`); }
    if (r) {
      say(true, 'The helper is running');
      say(!r.problem, r.problem ? `${r.problem}.` : `${r.engine} is running and draws with ${r.model}`);
      if (r.running) say(r.lora, r.lora ? 'New walking sprites can be drawn' : 'There is no LoRA for walking sprites. Everything else works. The README says where to get one.');
    }
    report = lines;
    refresh(true);
  }

  // ---- Which checkpoint and sprite LoRA ----
  let choices = null;
  async function loadChoices() {
    try { const res = await S.bridge('/choices'), r = await res.json(); choices = res.ok ? r : { error: r.error }; } catch { choices = { error: S.OFFLINE }; }
    refresh(true);
  }
  async function choose(what) {
    try {
      const res = await S.bridge('/choices', what, 'PUT');
      S.toast(res.ok ? 'Saved. New pictures use it' : (await res.json()).error);
    } catch { S.toast(S.OFFLINE); }
    loadChoices();
  }
  function picker() {
    if (!choices) return [el('button', { textContent: 'Choose a checkpoint or LoRA', onclick: loadChoices })];
    if (choices.error) return [el('p', { textContent: choices.error }), el('button', { textContent: 'Try again', onclick: loadChoices })];
    const list = (key, label, files, none) => { const s = el('select', { onchange: () => choose({ [key]: s.value }) }, el('option', { value: '', textContent: none }), ...files.map(f => el('option', { value: f, textContent: f.replace(/\.safetensors$/, '') }))); s.value = choices[key]; return el('label', { className: 'mm-pick' }, label, s); };
    const mixer = (key, none, first) => { // several LoRAs at once, each with its own strength
      const mix = (choices[key] || '').split('|').filter(Boolean).map(p => p.split(':')), saveMix = () => choose({ [key]: mix.map(m => m.join(':')).join('|') }); // [[name, strength]]
      return [
        ...mix.map((m, i) => el('div', { className: 'fc-lora' },
          el('select', { ariaLabel: 'LoRA', onchange: e => { m[0] = e.target.value; saveMix(); } }, ...choices.loras.filter(f => f === m[0] || !mix.some(x => x[0] === f)).map(f => el('option', { value: f, textContent: f, selected: f === m[0] }))),
          el('input', { type: 'number', min: .1, max: 2, step: .1, value: m[1], title: 'How strong: 1 is full, 0.5 is half', ariaLabel: 'Strength', onchange: e => { m[1] = Math.max(.1, Math.min(2, Number(e.target.value) || 1)); saveMix(); } }),
          el('button', { className: 'small', textContent: 'Remove', onclick: () => { mix.splice(i, 1); saveMix(); } }))),
        mix.length ? null : el('p', { className: 'mm-dim', textContent: none }),
        mix.length < 4 && choices.loras.length > mix.length ? el('select', { ariaLabel: 'Add a LoRA', onchange: e => { mix.push([e.target.value, mix.length ? .6 : first]); saveMix(); } },
          el('option', { value: '', textContent: mix.length ? '+ Mix in another LoRA' : '+ Pick a LoRA' }), ...choices.loras.filter(f => !mix.some(x => x[0] === f)).map(f => el('option', { value: f, textContent: f }))) : null];
    };
    const words = key => el('label', { className: 'mm-pick' }, 'Their words', el('input', { value: choices[key], maxLength: 200, onchange: e => choose({ [key]: e.target.value }) }));
    return [
      list('model', 'Checkpoint', choices.models, 'Pick one for me'),
      el('p', { className: 'mm-dim', textContent: 'Anima checkpoints work best. Illustrious and similar ones work too, but things come out less neat.' }),
      el('h3', { textContent: 'Sprite LoRAs' }),
      ...mixer('sprite_lora', 'None picked: no new walking sprites are drawn.', 1),
      words('sprite_words'),
      el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: choices.sprite_hd, onchange: e => choose({ sprite_hd: e.target.checked }) }), 'HD sprites: drawn at double size, so they come out sharp (2 to 3 times slower, Forge only)'),
      el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: choices.wait, onchange: e => choose({ wait: e.target.checked }) }), 'Wait while I use Forge or ComfyUI for something else'),
      el('p', { className: 'mm-dim', textContent: "For new walking sprites. One LoRA has to draw a character from the front, sides and back, and all of them have to be made for your checkpoint's type. Mix in up to 3 more for style; start those at 0.6 or lower. Their words are on the pages you got them from." }),
      el('h3', { textContent: 'LoRAs for things and places' }),
      ...mixer('art_lora', 'None picked: furniture, items, perk icons and places are drawn in your checkpoint\'s own style.', .8),
      choices.art_lora ? words('art_words') : null,
      el('p', { className: 'mm-dim', textContent: 'Any style LoRA for your checkpoint works. New pictures use it. For the ones you already have: Art > Draw again.' }),
    ].filter(Boolean);
  }

  // ---- Panels: drag to move, scroll to resize ----
  const PANELS = { '.player-hud': 'You', '.hud-log': 'Story', '.hud-right-stack': 'Calendar and quests', '.minimap-wrap': 'Map', '.hud-bottom': 'Actions', '.top-hud': 'Day and place', '.gear-hud': 'Options', '.party-hud': 'Party', '.corner-tools': 'Feedback', '#fx-thumb': 'Scene picture', '#fa-pill': 'Art progress', '#fc-f7': 'Mods button', '#fh-compass': 'Compass' };
  const css = el('style');
  function place() { // translate and scale add to the game's own position; shares of the window, so another window size works too
    css.textContent = Object.entries(opt.panels).filter(([k]) => PANELS[k])
      .map(([k, p]) => `${k}{translate:${p.x}vw ${p.y}vh!important;scale:${p.s}!important;transform-origin:${p.o}!important}`).join('\n')
      + Object.keys(opt.hidden).filter(k => PANELS[k]).map(k => `\nbody:not(.fc-arranging) ${k}{display:none!important}`).join(''); // while arranging, hidden ones show so they can come back
  }
  const LAYOUTS = { // panel sizes, what's hidden, and what it's for
    Minimal: [{ '.player-hud': .85, '.hud-log': .85, '.hud-right-stack': .85 }, ['.corner-tools', '.gear-hud', '#fc-f7', '#fa-pill', '#fh-compass'], 'Small panels, nothing extra'],
    Streamer: [{ '.hud-log': 1.1, '.minimap-wrap': 1.25, '.hud-right-stack': .9 }, ['.corner-tools', '.gear-hud', '#fc-f7', '#fa-pill'], 'A big story log and map, no buttons in the corners'],
  };
  function arrange() {
    const start = structuredClone(opt.panels), now = structuredClone(opt.panels), boxes = [], hid = { ...opt.hidden }, hidden = { ...opt.hidden };
    document.body.classList.add('fc-arranging');
    const keep = () => { opt.panels = now; place(); };
    const draw = () => boxes.forEach(([k, b]) => { const r = document.querySelector(k).getBoundingClientRect(); Object.assign(b.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` }); b.classList.toggle('right', r.x + 260 > innerWidth); }); // right: the label would run off the window
    function shift(k, dx, dy) { // moves a panel, but never out of the window
      const r = document.querySelector(k).getBoundingClientRect(), p = now[k];
      const inside = (from, size, d, max) => Math.max(Math.min(0, max - size) - from, Math.min(Math.max(0, max - size) - from, d));
      p.x += inside(r.x, r.width, dx, innerWidth) / innerWidth * 100;
      p.y += inside(r.y, r.height, dy, innerHeight) / innerHeight * 100;
      keep();
    }
    function grow(k, d) {
      const node = document.querySelector(k), mid = r => [r.x + r.width / 2, r.y + r.height / 2], a = mid(node.getBoundingClientRect());
      now[k].s = Math.round(Math.max(.5, Math.min(1.6, now[k].s + d)) * 20) / 20;
      keep();
      const b = mid(node.getBoundingClientRect());
      shift(k, a[0] - b[0], a[1] - b[1]);
      draw();
    }
    for (const [k, name] of Object.entries(PANELS)) {
      const r = document.querySelector(k)?.getBoundingClientRect();
      if (!r?.width) continue;
      now[k] ??= { x: 0, y: 0, s: 1, o: `${r.x + r.width / 2 < innerWidth / 2 ? 'left' : 'right'} ${r.y + r.height / 2 < innerHeight / 2 ? 'top' : 'bottom'}` };
      const eye = el('button', { className: 'small', textContent: hidden[k] ? 'Show' : 'Hide', onpointerdown: e => e.stopPropagation(), onclick: () => {
        if (hidden[k]) delete hidden[k]; else hidden[k] = true;
        opt.hidden = { ...hidden };
        eye.textContent = hidden[k] ? 'Show' : 'Hide';
        b.classList.toggle('off', !!hidden[k]);
      } });
      const size = (text, d) => el('button', { className: 'small', textContent: text, ariaLabel: `${name}: ${d > 0 ? 'bigger' : 'smaller'}`, onclick: () => grow(k, d), onpointerdown: e => e.stopPropagation() });
      let last = null;
      const b = el('div', {
        className: `fc-box${hidden[k] ? ' off' : ''}`,
        onpointerdown: e => { b.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; },
        onpointermove: e => { if (!last) return; shift(k, e.clientX - last[0], e.clientY - last[1]); last = [e.clientX, e.clientY]; draw(); },
        onpointerup: () => { last = null; },
        onwheel: e => grow(k, e.deltaY < 0 ? .05 : -.05),
      }, el('span', {}, name, size('−', -.1), size('+', .1), eye));
      boxes.push([k, b]);
    }
    const layout = name => { // a ready-made setup; the editor opens again so it can be changed further
      const [sizes, hide] = LAYOUTS[name];
      opt.panels = Object.fromEntries(Object.entries(sizes).filter(([k]) => now[k]).map(([k, s]) => [k, { x: 0, y: 0, s, o: now[k].o }]));
      opt.hidden = Object.fromEntries(hide.map(k => [k, true]));
      close(); arrange();
    };
    const close = () => { layer.remove(); document.body.classList.remove('fc-arranging'); place(); window.removeEventListener('keydown', esc, true); };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); opt.panels = start; opt.hidden = hid; close(); } };
    const done = () => { for (const k in now) if (!now[k].x && !now[k].y && now[k].s === 1) delete now[k]; keep(); close(); };
    const layer = quiet(el('div', { id: 'fc-edit' }, ...boxes.map(b => b[1]), el('div', { className: 'fc-bar' }, el('span', { textContent: "Drag a panel to move it. Scroll on it to change its size. Hide what you don't need." }),
      ...Object.keys(LAYOUTS).map(name => el('button', { textContent: name, title: LAYOUTS[name][2], onclick: () => layout(name) })), el('button', { textContent: 'Put everything back', onclick: () => { opt.panels = {}; opt.hidden = {}; close(); } }),
      el('button', { className: 'primary', textContent: 'Done', onclick: done }))));
    window.addEventListener('keydown', esc, true);
    document.body.append(layer);
    draw();
  }

  function edit() {
    if (!document.querySelector('.game-root')) return S.toast('Load a game first');
    const done = document.querySelector('#fc-edit .primary'); // open already: the same key closes it
    if (done) done.click(); else arrange();
  }
  window.addEventListener('keydown', e => { if (e.key === 'F6' && !e.repeat) { e.preventDefault(); if (document.querySelector('#mod-menu')) toggle(); edit(); } }, true);

  // ---- First steps: they check themselves off as you do them ----
  const STEPS = [
    ['moved', 'Walk around', 'W A S D or the arrow keys. Or click a spot on the minimap.'],
    ['talked', 'Talk to someone', 'Click a person and pick what to do, or type what you say.'],
    ['typed', 'Do anything you can think of', 'Press Enter and type what you want to do, in your own words. The game master decides what happens.'],
    ['paused', 'Pause the game', 'Space. Time stands still, so you can read and think.'],
    ['map', 'Open the big map', 'M, or the round button on the minimap. Click a place to walk there.'],
    ['journal', 'Read your journal', 'J. Your quests and what you know are in there.'],
    ['bag', 'Look in your bag', 'I. Your items, your clothes and your character.'],
    ['saved', 'Save your game', 'F5 saves quickly. F9 loads that save again.']];
  const nextStep = () => STEPS.find(([k]) => !opt.guide[k]);
  function did(k) {
    if (opt.guide[k]) return;
    opt.guide = { ...opt.guide, [k]: true };
    S.toast(nextStep() ? `✅ ${STEPS.find(s => s[0] === k)[1]}` : '✅ You know the basics now. Have fun!');
    showChip();
    refresh();
  }
  let from = null;
  setInterval(() => {
    const w = S.world;
    if (!w?.player || !nextStep() || !document.querySelector('.game-root')) return;
    if (from?.w !== w) from = { w, p: [...w.player.pos] };
    if (Math.hypot(w.player.pos[0] - from.p[0], w.player.pos[1] - from.p[1]) > 1) did('moved');
    if (w.paused) did('paused');
    if (w.typedActions?.length) did('typed');
    if (document.querySelector('.map-modal')) did('map');
    if (document.querySelector('.player-panel')) did('bag');
  }, 1000);
  S.on((w, entry) => { if (entry.type === 'dialogue' && w.player && [entry.params?.name, entry.params?.target].includes(w.player.name)) did('talked'); });
  const typing = e => e.target.matches?.('input,textarea,[contenteditable]');
  window.addEventListener('keydown', e => { if (!S.world?.player || typing(e)) return; if (e.code === 'KeyJ') did('journal'); if (e.key === 'F5') did('saved'); }, true);
  window.addEventListener('click', e => { if (e.target.closest?.('[data-tut="journal"]')) did('journal'); }, true);

  // ---- The "F7 Mods" button, with the next first step ----
  const stepBtn = el('button', { className: 'small', onclick: () => window.__modMenu.show('Guide') });
  const chip = el('div', { id: 'fc-f7', className: 'fx' },
    el('button', { className: 'small', textContent: 'F7  Mods', title: 'Open the mod menu', onclick: toggle }), stepBtn,
    el('button', { className: 'small', textContent: '✕', ariaLabel: 'Hide this button', title: 'Hide this. F7 still opens the menu', onclick: () => { opt.f7 = false; showChip(); S.toast('F7 opens the mod menu any time'); } }));
  function showChip() {
    const step = nextStep();
    chip.hidden = !opt.f7;
    chip.firstChild.textContent = `${window.__modMenu.keyOf('F7')}  Mods`;
    stepBtn.hidden = !step;
    if (step) { stepBtn.textContent = `Next: ${step[1]}`; stepBtn.title = step[2]; }
  }
  showChip();
  document.body.append(chip);
  document.body.classList.toggle('fc-editbtn', opt.editBtn);
  const tidyHud = () => document.body.classList.toggle('fc-tidy', opt.tidyHud);
  tidyHud();

  // ---- Pictures off? Say so once, or it just looks like the mod does nothing ----
  let artTold = false;
  setInterval(async () => {
    if (artTold || !opt.artNote || !S.world?.player || !document.querySelector('.game-root')) return;
    artTold = true;
    if (!await S.online()) S.toast('Pictures are off: the art helper is not running. Start the game with the mod\'s launcher to get them. F7 > Setup checks it.');
  }, 5000);

  // ---- The load screen: a picture, who, how far and where, for every save ----
  const text = async path => new TextDecoder().decode(await window.vivarium.storeRead(path));
  let saves = null; // [{ name, when, savedAt, seed, line, pic }], name and when as the game writes them on its rows
  async function saveLines() {
    const out = [];
    for (const world of await window.vivarium.storeList('saves')) for (const f of await window.vivarium.storeList(`saves/${world}`)) {
      if (!f.endsWith('.meta.json')) continue;
      try {
        const m = JSON.parse(await text(`saves/${world}/${f}`)), s = JSON.parse(await text(`saves/${world}/${f.replace('.meta.json', '.json')}`)), p = s.entities.find(e => e.type === 'player');
        const w = { ...s, player: p }, q = window.__map.quest(w);
        out.push({ name: m.name, when: new Date(m.savedAt).toLocaleString(document.documentElement.lang || undefined), savedAt: m.savedAt, seed: s.rngSeed, dead: !!p.dead, line: [p.name, `level ${s.progress?.level ?? 1}`, window.__map.where(w), q && `★ ${q.text}`].filter(Boolean).join(' · '), pic: () => savePic(w, m.savedAt) });
      } catch (e) { console.warn('[comfort] save', f, e); }
    }
    return out;
  }
  window.__saves = saveLines;
  const stampOf = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; }; // scene pictures are named after the time they were drawn
  async function savePic(w, savedAt) { // the last scene before that save, or a painting of that day, or your face, or anything from this story
    const url = await S.picture(w, s => s.kind !== 'end' && s.id.slice(0, 15) <= stampOf(savedAt));
    if (url) return url;
    const key = `forge-mem|${w.scenarioName}|${w.player.id}|${w.player.name}`, day = Math.floor(w.gameTimeSecs / 86400) + 1, album = JSON.parse(localStorage.getItem(`${key}|${w.rngSeed}`) ?? localStorage.getItem(key) ?? '{}').album ?? [];
    for (const a of album.filter(a => a.day <= day).slice(-3).reverse()) {
      const data = await window.vivarium.storeRead(`forge-art/${a.file}.webp`).catch(() => null);
      if (data) return URL.createObjectURL(new Blob([data], { type: 'image/webp' }));
    }
    return await window.__map.faceOf(w.player) ?? S.picture(w, s => s.kind !== 'end');
  }
  setInterval(async () => {
    const rows = [...document.querySelectorAll('.editor-screen .list-row')].filter(r => r.querySelector('button.primary')?.textContent.trim() === 'Load');
    if (!rows.length) { saves = null; return; }
    saves ??= saveLines();
    const list = await saves;
    for (const r of rows) {
      if (r.querySelector('.fc-save')) continue;
      const hit = list.find(s => r.firstElementChild.textContent.startsWith(s.name) && r.textContent.includes(s.when));
      if (!hit) continue;
      r.firstElementChild.append(el('div', { className: 'muted fc-save', textContent: hit.line }));
      hit.pic().then(url => { if (url && r.isConnected) r.firstElementChild.append(el('img', { className: 'fc-shot', src: url, alt: '' })); }, () => {});
    }
  }, 700);

  const KEYS = [['W A S D', 'Walk'], ['Enter', 'Type what you want to do'], ['Space', 'Pause'], ['M', 'Map'], ['J', 'Journal and quests'], ['I', 'Bag'], ['P', 'Character'], ['C', 'Sneak'], ['F', 'Get in or out of a vehicle'], ['R', 'What can I do here? Hold it for a wheel'], ['V', 'First person: see through your own eyes'], ['F2', 'Take a photo of the game'],
    ['U', "Hide the game's panels"], ['F5 / F9', 'Quick save and load'], ['Esc', 'Menu'], ['F6', 'Move or hide parts of the screen'], ['F7', 'This menu'], ['F8', 'Draw this scene'], ['F10', 'Hide everything']];
  tab('Guide', () => {
    showChip();
    const w = S.world?.player && document.querySelector('.game-root') ? S.world : null, left = STEPS.filter(([k]) => !opt.guide[k]).length, q = w && window.__map.quest(w);
    return [
      el('p', { textContent: 'This game is a story told by an AI game master. Click things, or type anything you want to do, and the world answers.' }),
      el('h3', { textContent: left ? `First steps (${STEPS.length - left} of ${STEPS.length} done)` : 'First steps: all done!' }),
      ...STEPS.map(([k, name, how]) => el('p', { className: opt.guide[k] ? 'mm-dim' : '', textContent: opt.guide[k] ? `✅ ${name}` : `⬜ ${name}: ${how}` })),
      left === STEPS.length ? null : el('button', { className: 'small', textContent: 'Start them again', onclick: () => { opt.guide = {}; showChip(); refresh(true); } }),
      el('h3', { textContent: 'Where do I go?' }),
      ...(!w ? [el('p', { className: 'mm-dim', textContent: 'Load or start a game first.' })] : [
        el('p', { textContent: `You are in ${window.__map.where(w) ?? 'the wild'}.` }),
        q ? el('p', { textContent: `★ Your quest: ${q.text}` }) : el('p', { className: 'mm-dim', textContent: (w.quests ?? []).some(x => x.status === 'active') ? 'Your journal (J) says what your quests need next.' : 'No quest yet. Talk to people, and one will find you.' }),
        q ? el('p', { textContent: `${q.name} is ${q.where}. The star on the minimap points there.` }) : null,
        el('div', { className: 'mm-row' }, q?.to ? el('button', { className: 'small', textContent: '🚶 Take me there', onclick: () => { toggle(); window.__helper.goQuest(); } }) : null, el('button', { className: 'small', textContent: 'Open the map', onclick: () => { toggle(); window.__map.openMap(); } })),
        ...(shops => shops.length ? [el('h3', { textContent: 'Shops' }), ...shops.slice(0, 8).map(e => el('p', {}, `🛒 ${e.name}: ${window.__map.toward(w, e.pos)} `,
          el('button', { className: 'small', textContent: 'Go', onclick: () => { toggle(); window.__helper.walk(e.pos, e.name); } })))] : [])(w.entities.filter(e => e.type === 'npc' && e.merchant && !e.dead && e.pos)),
        el('h3', { textContent: 'Places near you' }),
        ...window.__map.places(w).map(p => el('p', { textContent: `${p.icon} ${p.name}: ${window.__map.toward(w, p.p)}` })),
      ]),
      el('h3', { textContent: 'Keys' }),
      el('div', { className: 'fc-keys' }, ...KEYS.flatMap(([k, t]) => [el('kbd', { textContent: k }), el('span', { textContent: t })])),
      el('p', { className: 'mm-dim', textContent: 'If you changed keys in the game\'s options, yours count.' }),
      el('h3', { textContent: "Change the mod's keys" }),
      ...window.__modMenu.keysUI(),
    ].filter(Boolean);
  }, true);

  // ---- Search in the bag, and wherever the game shows a list of items with the same tools ----
  function search() {
    for (const tools of document.querySelectorAll('.bag-tools')) {
      let box = tools.querySelector('.fc-find');
      if (box && !opt.bagSearch) box.remove();
      if (!box && opt.bagSearch) {
        box = quiet(el('input', { type: 'search', className: 'fc-find', placeholder: 'Search', ariaLabel: 'Search items', oninput: search }));
        box.addEventListener('keydown', e => { if (e.key === 'Escape') { box.value = ''; box.blur(); search(); } });
        tools.prepend(box);
      }
      const q = opt.bagSearch ? box.value.trim().toLowerCase() : '', bag = tools.closest('.bag-col') ?? tools.parentElement.parentElement;
      if (!q && !bag.dataset.found) continue;
      const about = q && new Map((S.world?.itemTemplates ?? []).map(t => [t.name, `${t.type} ${t.quality} ${t.description}`.toLowerCase()]));
      for (const cell of bag.querySelectorAll('.item-grid>div')) {
        const name = cell.querySelector('img[alt]')?.alt || cell.textContent;
        cell.style.display = q && !name.toLowerCase().includes(q) && !about.get(name)?.includes(q) ? 'none' : '';
      }
      for (const g of bag.querySelectorAll('.bag-group')) g.style.display = q && ![...g.querySelectorAll('.item-grid>div')].some(c => !c.style.display) ? 'none' : '';
      if (q) bag.dataset.found = 1; else delete bag.dataset.found;
    }
  }
  setInterval(search, 400);

  // ---- Calendar ----
  const LEAD = { Off: 0, '30 minutes': 1800, '1 hour': 3600, '2 hours': 7200 };
  const told = new Set();
  function next(ev, now) { // when it starts next
    const every = { daily: 86400, weekly: 604800 }[ev.recurrence];
    return ev.startSecs > now || !every ? ev.startSecs : ev.startSecs + Math.ceil((now - ev.startSecs) / every) * every;
  }
  setInterval(() => {
    const w = S.world, lead = LEAD[opt.remind];
    if (!lead || !w?.player || !w.calendar) return;
    for (const ev of w.calendar) {
      const start = next(ev, w.gameTimeSecs), left = start - w.gameTimeSecs, key = `${w.player.id}|${ev.id}|${start}`;
      if (left <= 0 || left > lead || told.has(key)) continue;
      told.add(key);
      const min = Math.round(left / 60);
      S.toast(`${ev.name} starts in ${min >= 90 ? `${Math.round(min / 60)} hours` : min > 55 ? 'an hour' : `${min} minutes`}${ev.location ? `, at ${ev.location}` : ''}`);
    }
  }, 2000);

  tab('Setup', () => [
    el('h3', { textContent: 'Is everything working?' }),
    el('button', { textContent: 'Check my setup', onclick: checkSetup }),
    ...(report ?? []).map(([icon, text]) => el('p', { textContent: `${icon} ${text}` })),
    el('h3', { textContent: 'Pictures are drawn with' }),
    ...picker(),
    ...(window.__gameOptions ? [
      el('h3', { textContent: 'New places' }),
      el('label', { className: 'mm-check' }, el('input', { type: 'checkbox', checked: window.__gameOptions.get().placeGenRange >= 128, onchange: e => window.__gameOptions.set('placeGenRange', e.target.checked ? 128 : 64) }), 'Get towns and villages ready from further away'),
      el('p', { className: 'mm-dim', textContent: "People are then more often there when you arrive. The game may make places you never visit, which can use up its world points faster." }),
    ] : []),
    el('h3', { textContent: 'Panels' }),
    el('button', { textContent: 'Move, resize and hide panels (F6)', onclick: () => { toggle(); edit(); } }),
    check(opt, 'tidyHud', 'Tidy panels: buttons you rarely need show up when you point at their panel', tidyHud),
    check(opt, 'f7', 'Show the "F7 Mods" button', showChip),
    check(opt, 'editBtn', 'Show the game\'s "Edit mode" button (the T key always works)', () => document.body.classList.toggle('fc-editbtn', opt.editBtn)),
    check(opt, 'artNote', 'Tell me when pictures are off'),
    el('h3', { textContent: 'Helpers' }),
    check(opt, 'bagSearch', 'Search box in the bag', search),
    pick(opt, 'remind', 'Remind me', Object.keys(LEAD)),
    el('p', { className: 'mm-dim', textContent: 'Before something on your calendar starts, in game time.' }),
    el('button', { textContent: 'Show the welcome screen', onclick: () => { toggle(); welcome(); } }),
    el('h3', { textContent: 'Support' }),
    el('p', { className: 'mm-dim', textContent: 'Storybrush is free. If you like it, you can leave a tip.' }),
    el('button', { textContent: '☕ Ko-fi', title: 'Opens ko-fi.com/xshizuchan in your browser', onclick: () => window.vivarium.openUrl('https://ko-fi.com/xshizuchan') }),
  ]);
  place();
  document.head.append(css, el('style', { textContent: `
#fc-welcome{width:min(560px,92vw);box-sizing:border-box;padding:26px;border:1px solid var(--accent);border-radius:20px;background:var(--panel);color:var(--text);font-family:var(--ui-font);box-shadow:0 24px 90px #000c}
#fc-welcome::backdrop{background:#000a;backdrop-filter:blur(4px)}
#fc-welcome h2{margin:0 0 14px;color:var(--accent);font-size:24px}
#fc-welcome h3{margin:18px 0 4px;font-size:16px}
#fc-welcome p{color:var(--text-dim);font-size:14px}
.fc-keys{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;align-items:center}
.fc-keys kbd{min-width:34px;text-align:center;padding:4px 8px;border-radius:8px;background:var(--panel2);border:1px solid var(--border);font:600 14px var(--ui-font)}
.fc-row{display:flex;justify-content:flex-end}
#fc-edit{user-select:none;position:fixed;inset:0;z-index:99997;background:#0005}
.fc-box{position:absolute;box-sizing:border-box;border:2px dashed var(--accent);border-radius:12px;cursor:move;touch-action:none;background:#0003}
.fc-lora{display:grid;grid-template-columns:1fr 64px auto;gap:6px;margin:6px 0}
.fc-lora select,.fc-lora input{min-width:0;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:6px;font:inherit}
.fc-box.right span{left:auto;right:4px}
.fc-box.off{border-style:dotted;background:#000a}
.fc-box span button{pointer-events:auto}
body.fc-arranging #fx-thumb[hidden],body.fc-arranging #fa-pill[hidden]{display:none!important}
#fc-f7{left:14px;bottom:58px;display:flex;gap:3px;pointer-events:auto;opacity:.78}
body:has(.screen-overlay,.editor-screen,.newgame-overview) #fc-f7,body:not(:has(.game-root)) #fc-f7>:not(:first-child){display:none}
body:not(.fc-editbtn) .gear-hud>button:nth-child(2){display:none}
.fc-save{color:var(--accent);font-size:.9em}
.list-row>:has(>.fc-shot){position:relative;padding-left:124px;min-height:76px}.fc-shot{position:absolute;left:0;top:0;width:112px;height:76px;object-fit:cover;object-position:50% 25%;border-radius:8px}
.newgame-overview-cols>.progress-panel{min-width:440px}.newgame-overview-cols>:not(.progress-panel){min-width:0;flex:1 1 0}
.newgame-overview::before{content:"New here? Everything is ready: just press Begin Adventure. The tabs above change the world, and you never have to touch them.";display:block;margin:0 0 10px;padding:8px 12px;border-radius:8px;border:1px solid var(--accent);color:var(--text)}
#fc-f7:hover{opacity:1}
body.fc-tidy #fc-f7{left:60px;bottom:9px;height:35px;align-items:center}
body.fc-tidy #fc-f7 button{max-width:176px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
body.fc-tidy .hud-log:has(>.log-entries)>.log-controls{position:absolute;inset:0 0 auto;z-index:2;padding:6px 12px;border:0;border-bottom:1px solid var(--border);border-radius:inherit;border-bottom-left-radius:0;border-bottom-right-radius:0;background:var(--panel);opacity:0;pointer-events:none;transition:opacity .15s}
body.fc-tidy .hud-log:is(:hover,:focus-within)>.log-controls{opacity:1;pointer-events:auto}
body.fc-tidy .hotbar-slot:has(>.muted:last-child){width:30px;opacity:.4;transition:opacity .15s}
body.fc-tidy .hotbar-area:hover .hotbar-slot{opacity:1}
body.fc-tidy .corner-tools button{max-width:40px;padding-inline:10px;overflow:hidden;white-space:nowrap;opacity:.6;transition:max-width .2s,opacity .2s}
body.fc-tidy .corner-tools button:is(:hover,:focus-visible){max-width:200px;opacity:1}
body.fc-tidy .location-hud>.muted:last-child{display:none}
body.fc-tidy .quest-hud:not(:hover,:focus-within) .fh-auto:not(.on){display:none}
#fc-f7 button{border-radius:999px}
#mod-menu .fc-keys{font-size:14px}
.fc-box:hover{background:color-mix(in srgb,var(--accent) 18%,transparent)}
.fc-box span{position:absolute;left:4px;top:4px;display:flex;gap:6px;align-items:center;white-space:nowrap;padding:3px 8px;border-radius:8px;background:var(--panel);color:var(--text);font:600 13px var(--ui-font)}
.fc-bar{position:absolute;left:50%;top:42%;translate:-50% 0;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:14px;background:var(--panel);color:var(--text);border:1px solid var(--border);box-shadow:0 10px 40px #000a;font:14px var(--ui-font)}
.fc-find{width:130px;box-sizing:border-box;padding:3px 10px;font:inherit;font-size:.85em;background:var(--bg);color:var(--text);border:1px solid var(--border)}` }));
})();
