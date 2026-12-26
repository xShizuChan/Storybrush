// Getting around: walking to your quest, a compass, a wheel of things to do and a tidier story log.
// The installer lets the game hand over its own "walk there" and "do this" (window.__game), so nothing here fakes clicks.
(() => {
  const { el, check, pick, options, refresh, tab } = window.__modMenu;
  const S = window.__sceneImages, { toast } = S, M = window.__map;
  const opt = options({ autoQuest: false, compass: true, wheel: true, logFaces: true, talkOnly: false, cleanLog: true, warn: true, replies: true, foes: true });
  const world = () => S.world?.player?.pos && document.querySelector('.game-root') ? S.world : null;
  const at = e => [e.pos[0] + e.size[0] / 2, e.pos[1] + e.size[1] / 2];
  const typing = e => e.target.matches?.('input,textarea,select,[contenteditable]');
  const quiet = b => { for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) b.addEventListener(t, e => e.stopPropagation()); return b; }; // or the game's panel under it reacts too
  const hash = name => { let h = 7; for (const c of name) h = Math.imul(h, 31) + c.charCodeAt(0) >>> 0; return h; }; // a steady number for a name

  // ---- Walking ----
  function walk(p, name) {
    const w = world(), g = window.__game;
    if (!w || !g) return toast('Load a game first');
    g.walk([Math.floor(p[0]), Math.floor(p[1])]);
    toast(`Walking to ${name}`);
    setTimeout(() => { if (!w.player.walk && !w.player.moving && Math.hypot(at(w.player)[0] - p[0], at(w.player)[1] - p[1]) > 3) toast(`No way to ${name} from here. Open the map (M) and click it there.`); }, 900);
  }
  const walkTo = e => walk(at(e), e.name);
  const apart = (a, b) => Math.hypot(at(a)[0] - at(b)[0], at(a)[1] - at(b)[1]);
  const hostile = e => e.type === 'npc' && !e.dead && (e.hostile || e.stance === 'hostile');

  // ---- Following someone: you walk after them until you walk somewhere yourself ----
  let lead = null; // { w, e, to }
  function follow(e) {
    const w = world();
    if (!w || !window.__game) return toast('Load a game first');
    lead = { w, e };
    toast(`Following ${e.name}. Walk anywhere yourself to stop.`);
    talkBar();
  }
  function stopFollow(why) {
    if (!lead) return;
    lead = null;
    if (why) toast(why);
    talkBar();
  }
  setInterval(() => {
    if (!lead) return;
    const w = world(), { e } = lead;
    if (w !== lead.w || w.player.dead) return stopFollow();
    if (e.dead || !w.entities.includes(e)) return stopFollow(`${e.name} is gone`);
    if (w.paused) return;
    const me = at(w.player), p = at(e), d = apart(w.player, e);
    if (d > 90) return stopFollow(`You lost ${e.name}`);
    if (d < 2.3 || w.player.walk && lead.to && Math.hypot(p[0] - lead.to[0], p[1] - lead.to[1]) < 1.5) return; // close enough, or on the way there already
    lead.to = p;
    window.__game.walk([0, 1].map(i => Math.floor(p[i] + (me[i] - p[i]) * 1.4 / d))); // the spot beside them
  }, 500);
  const unfollow = () => lead && stopFollow(`You stopped following ${lead.e.name}`);
  window.addEventListener('keydown', e => { if (!typing(e) && (window.__firstPerson?.on ? /^(Key[WASD]|Arrow(Up|Down))$/ : /^(Key[WASD]|Arrow\w+)$/).test(e.code)) unfollow(); }, true);
  window.addEventListener('pointerdown', e => { if (e.target.closest?.('.game-canvas,.minimap') && e.target.id !== 'fp-view') unfollow(); }, true); // in first person a press can also be a look around

  // ---- Suggested replies: a few things to say when someone talks to you ----
  const FOLLOW = /\b(follow me|come with me|come along|(?:right )?this way|with me\b[.!,]|keep up)/i;
  const SAY = [ // the first one that fits what was said
    [/\b(hand (?:it )?over|your (?:money|purse|coins?|gold|silver|valuables)(?: or|, now|!)|surrender|you(?:'ll| will) (?:pay for|die|regret)|(?:kill|gut|hurt) you|last warning|don't move)\b/i, ["I don't want any trouble", "Let's talk about this", 'Back off!']],
    [FOLLOW, ['Lead the way', 'Where are we going?', "I can't right now"]],
    [/\b(?:can|could|will|would) you (?:please )?(?:help|bring|find|fetch|take|carry|look|check|deliver|get|see|lend|go|talk)|\bi need (?:someone|somebody|you|your|help|a )|\bneeds? (?:a hand|help|hands)|\b(?:a|do me a) favou?r\b|\blooking for (?:someone|help|hands)|\bwould you mind\b/i, ["I'll help you", "What's in it for me?", "I can't right now"]],
    [/\b(?:\d+|two|three|five|ten|twenty|fifty) (?:\w+ )?(?:silver|gold|coppers?|coins?|crowns?|shillings?|credits?|dollars?|marks?)\b|\bfor sale\b|\b(?:the|my) price\b|\bcosts? you\b/i, ["I'll take it", 'Can you go a little lower?', 'No, thank you']],
    [/\b(who are you|your name|what do they call you|(?:never|haven't) seen you|new (?:here|face|in town)|stranger)\b/i, [null, "I'm just passing through", 'Why do you ask?']], // null: your name
    [/\b(farewell|goodbye|good ?night|safe travels|until next time|see you|be off|on your way)\b/i, ['Goodbye', 'Take care', 'Wait, one more question']],
    [/\b(thank you|thanks|grateful|in your debt|owe you)\b/i, ["You're welcome", 'Any time', 'You owe me one']],
    [/(?:^|[.!?,;:]["”]?\s+)(?:so |and |but |well, )?(?:do|does|did|are|is|am|was|were|have|has|can|could|will|would|should|shall|may)(?:n't)?\b[^.!?]*\?/i, ['Yes', 'No', 'Why do you ask?']],
    [/\b(what|where|when|why|who|how|which)\b[^.!?]*\?/i, ['Let me explain', "I'd rather not say", 'What do you think?']],
    [/\b(hello|good (?:morning|day|evening|afternoon)|greetings|welcome|well met|hail)\b/i, ["Hello! What's new here?", 'Do you need help with anything?', "I'm only looking around"]],
    [/(?:)/, ['Tell me more', 'Do you need help with anything?', 'Goodbye']]];
  const replies = (text, me = 'a traveler') => SAY.find(([r]) => r.test(text.replace(/’/g, "'")))[1].map(s => s ?? `My name is ${me.split(' ')[0]}`);
  const talk = quiet(el('div', { id: 'fh-say', className: 'fx', hidden: true }));
  document.body.append(talk);
  let asked = null; // { w, e, text, till }: who waits for an answer
  function talkBar() {
    const { w, e, text } = asked ?? {}, small = (textContent, onclick, title = '') => el('button', { className: 'small', textContent, title, onclick });
    talk.hidden = !asked && !lead;
    if (talk.hidden) return;
    const q = asked && M.quest(w), done = () => { asked = null; talkBar(); };
    talk.replaceChildren(...[
      ...(asked ? [el('b', { textContent: `Say to ${e.name.split(' ')[0]}:` }),
        q?.name === e.name ? small('★ About my quest', () => { done(); act(`talk to ${e.name} about my quest: ${q.text}`); }, q.text) : null,
        ...replies(text, w.player.name).map(s => small(s, () => { done(); act(`say to ${e.name}: "${s}"`); })),
        lead?.e !== e && (FOLLOW.test(text) || e.moving || e.walk) ? small('🚶 Follow', () => { done(); follow(e); }, `Walk after ${e.name}`) : null,
        small('✕', done, 'Hide these. Turn them off in F7, Helpers')] : []),
      lead ? el('span', { textContent: `🚶 Following ${lead.e.name}` }) : null, lead ? small('Stop', () => stopFollow()) : null].filter(Boolean));
    beside();
  }
  function beside() { // in the middle, or as far to the right as the story log needs
    const log = document.querySelector('.hud-log')?.getBoundingClientRect(), me = talk.getBoundingClientRect();
    talk.style.left = `${log && log.bottom > me.top && log.top < me.bottom && log.left < innerWidth / 2 ? Math.max(innerWidth / 2, log.right + 10 + me.width / 2) : innerWidth / 2}px`;
  }
  S.on((w, entry) => {
    if (/^sim\.quest\.(complete|failed)$/.test(entry.key)) setTimeout(() => { if (w.trackedQuest?.status !== 'active') w.trackedQuest = w.quests.find(q => q.status === 'active') ?? null; }, 0); // the panel goes on with your next quest
    if (entry.type !== 'dialogue' || !w.player) return;
    const { name, target } = entry.params ?? {};
    if (name === w.player.name && asked) { asked = null; return talkBar(); } // you said something yourself
    const e = opt.replies && target === w.player.name && name !== target && w.entities.find(x => x.name === name && x.type === 'npc');
    if (!e || e.dead) return;
    asked = { w, e, text: entry.text.match(/["“](.+)["”]/s)?.[1] ?? entry.text, till: Date.now() + 90000 };
    talkBar();
  });
  setInterval(() => { // nobody waits forever
    if (asked && (world() !== asked.w || asked.w.player.dead || asked.e.dead || Date.now() > asked.till && !asked.w.paused || apart(asked.w.player, asked.e) > 14)) { asked = null; talkBar(); }
    if (!talk.hidden) beside();
    talk.style.visibility = document.querySelector('.modal-backdrop,.modal,#fc-edit') || !world() ? 'hidden' : '';
  }, 700);
  const act = text => window.__game ? window.__game.act(text) : toast('Load a game first');
  function goQuest() {
    const w = world(), q = w && M.quest(w);
    if (!q) return toast(w ? "Your quest doesn't name a place or person I can find" : 'Load a game first');
    if (!q.to) return toast(`${q.name} is not on this level. Go through a door first.`);
    if (there(w, q)) return act(q.text); // already there: do the step, the game doesn't do it for you
    walk(q.to, q.name);
  }
  const there = (w, q) => q?.to && Math.hypot(at(w.player)[0] - q.to[0], at(w.player)[1] - q.to[1]) <= 3;
  let lastGoal = null;
  function questButtons() { // on the game's quest panel; added again whenever the game rebuilds it
    const title = document.querySelector('.quest-hud-title');
    if (!title || title.querySelector('.fh-go')) return;
    title.append(quiet(el('button', { className: 'small fh-go', textContent: '🚶 Take me there', title: 'Walk to the next step of your quest', onclick: () => { const w = world(), step = w && !M.quest(w) && M.step(w); if (step) act(`ask someone nearby about my quest: ${step}`); else goQuest(); } })),
      quiet(el('button', { className: `small fh-auto${opt.autoQuest ? ' on' : ''}`, textContent: 'Auto', title: 'Walk to every new quest step by itself',
        onclick: e => { opt.autoQuest = !opt.autoQuest; lastGoal = null; e.target.classList.toggle('on', opt.autoQuest); toast(opt.autoQuest ? 'Auto-walk is on. You walk to each new quest step by yourself.' : 'Auto-walk is off'); refresh(); } })));
  }
  setInterval(() => {
    const w = world();
    questButtons();
    tidyLog(w);
    const go = document.querySelector('.fh-go');
    if (go && w) {
      const q = M.quest(w), here = there(w, q), step = M.step(w);
      go.hidden = go.nextSibling.hidden = !!w.player.dead || !step;
      go.textContent = !q ? '💬 Ask around' : here ? '✔ Do it' : '🚶 Take me there';
      go.title = !q ? "This step doesn't name a place on your map yet. Ask someone nearby about it" : here ? 'You are there. Do this step of your quest' : 'Walk to the next step of your quest';
    }
    warnings(w);
    if (!w || !opt.autoQuest || w.paused || !window.__game) return;
    const q = M.quest(w), goal = q?.to && `${q.text}|${q.name}`;
    if (!goal || goal === lastGoal) return; // once for each new step, so walking somewhere else yourself is never undone
    lastGoal = goal;
    if (Math.hypot(at(w.player)[0] - q.to[0], at(w.player)[1] - q.to[1]) > 3) walk(q.to, q.name);
  }, 1000);

  // ---- Things the game changes quietly: a note while they are on ----
  const warn = el('div', { id: 'fh-warn', hidden: true }), foes = el('div', { id: 'fh-foes', hidden: true }), topBox = el('div', { id: 'fh-top', className: 'fx' }, foes, warn);
  document.body.append(topBox);
  let waiting = null; // the name of the drawing program, while it is busy with something of your own
  setInterval(async () => {
    try { waiting = world() && opt.warn && await S.online() ? (await (await S.bridge('/waiting')).json()).waiting : null; } catch { waiting = null; }
  }, 5000);
  // Enemies close by, with their health
  setInterval(() => {
    const w = world(), near = w && opt.foes && !w.player.dead ? w.entities.filter(e => hostile(e) && e.pos && e.maxHp && apart(e, w.player) < 12).sort((a, b) => apart(a, w.player) - apart(b, w.player)) : [];
    const rows = near.slice(0, 4).map(e => [e.name, e.level ?? 1, Math.max(0, Math.round(e.hp)), Math.round(e.maxHp)]), key = JSON.stringify([rows, near.length]);
    topBox.style.top = `${(document.querySelector('.top-hud')?.getBoundingClientRect().bottom ?? 80) + 8}px`;
    foes.hidden = !rows.length || near.length === 1 && document.querySelector('#ff-bar')?.hidden === false; // the bar in a fight shows that one already
    if (foes.dataset.key === key) return;
    foes.dataset.key = key;
    foes.replaceChildren(...rows.map(([name, level, hp, max]) => el('div', { title: `${hp} of ${max} health` }, el('span', { textContent: name }), el('small', { textContent: `Lv ${level}` }), el('div', { className: 'bar' }, el('i', { style: `width:${Math.min(100, hp / max * 100)}%` })))),
      ...(near.length > 4 ? [el('small', { textContent: `and ${near.length - 4} more` })] : []));
  }, 400);
  let hushed = '', perkTold = '';
  function warnings(w) {
    const hud = !document.querySelector('.game-root.hud-hidden'), clean = document.body.classList.contains('mm-clean');
    const text = !w || !opt.warn ? '' : w.heartbeatsOff ? 'The game master only answers when you do something. Press H to let it act on its own again.' : !hud && !clean ? 'The panels are hidden. Press U to show them again.' : waiting ? `🎨 ${waiting} is busy with something else. New pictures wait until it's free.` : '';
    warn.hidden = !text || text === hushed;
    if (!warn.hidden && warn.dataset.t !== text) { warn.dataset.t = text; warn.replaceChildren(text, quiet(el('button', { className: 'small', textContent: '✕', ariaLabel: 'Hide this note', onclick: () => { hushed = text; warn.hidden = true; } }))); }
    const perks = w && document.querySelector('.portrait-plus')?.dataset.tip; // the game's own small + on your portrait
    if (perks && perks !== perkTold) { perkTold = perks; toast(`${perks}. Press P to spend them.`); }
  }
  // "Remember this": a line from the story goes into the game's own notes, which the game master reads every turn
  const pin = quiet(el('button', { id: 'fh-pin', className: 'small fx', textContent: '📌', title: 'Remember this: the game master keeps it in mind', ariaLabel: 'Remember this', hidden: true }));
  document.body.append(pin);
  let pinned = null;
  document.addEventListener('mouseover', e => {
    const line = e.target.closest?.('.log-entries > .log-dialogue, .log-entries > .log-story');
    if (!line) { if (!e.target.closest?.('#fh-pin')) pin.hidden = true; return; }
    const r = line.getBoundingClientRect();
    pinned = line; pin.hidden = false; pin.style.left = `${r.right - 30}px`; pin.style.top = `${r.top}px`;
  });
  pin.onclick = () => {
    const w = world(), text = pinned?.textContent.replace(/^\[[^\]]*\]\s*/, '').slice(0, 300);
    if (!w || !text) return;
    if ((w.notes ??= []).some(n => n.text === text)) return toast('Already in your notes');
    w.notes.push({ label: 'Remember', text, pinned: true });
    pin.hidden = true;
    toast('The game master will remember this. Change or remove it in your journal (J) > Notes.');
  };

  // ---- Compass ----
  const bearing = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI; // clockwise from north; the world's y goes up
  function turned() { // how far the view is turned: where you look in first person, or read from the N on the minimap
    if (window.__firstPerson?.on) return window.__firstPerson.turn;
    const n = document.querySelector('.minimap-north')?.getBoundingClientRect(), m = document.querySelector('.minimap')?.getBoundingClientRect();
    return n && m ? Math.atan2(n.x + n.width / 2 - m.x - m.width / 2, m.y + m.height / 2 - n.y - n.height / 2) * 180 / Math.PI : 0;
  }
  const side = deg => ((deg % 360) + 540) % 360 - 180; // -180..180, 0 is the top of the screen
  const compass = el('div', { id: 'fh-compass', className: 'fx', hidden: true });
  document.body.append(compass);
  const point = () => {
    const w = world();
    compass.hidden = !w || !opt.compass || !!document.querySelector('.modal-backdrop,.modal');
    if (compass.hidden) return;
    const me = at(w.player), turn = turned(), q = M.quest(w);
    const marks = [['N', 0, 'north', 'North'], ['E', 90, '', 'East'], ['S', 180, '', 'South'], ['W', 270, '', 'West'],
      ...M.places(w).filter(p => p.icon !== '•').slice(0, 4).map(p => [p.icon, bearing(me, p.p), 'place', `${p.name}: ${M.toward(w, p.p)}`])];
    if (q?.to && !there(w, q)) marks.push(['★', bearing(me, q.to), 'quest', `${q.name}: ${q.where}`]);
    const shown = marks.map(([text, deg, cls, title]) => [text, Math.round(side(deg + turn)), cls, title]).map(m => m[2] === 'quest' ? [m[1] < -94 ? '◀★' : m[1] > 94 ? '★▶' : '★', Math.max(-94, Math.min(94, m[1])), m[2], m[3]] : m) // the star waits at the edge when your quest is behind you
      .filter(m => Math.abs(m[1]) <= 100).sort((a, b) => (b[2] === 'quest') - (a[2] === 'quest')) // the star first, then the letters, then the nearest places: what comes later makes room
      .reduce((out, m) => out.some(o => Math.abs(o[1] - m[1]) < (o[2] === 'quest' ? 16 : 12)) ? out : [...out, m], []), key = JSON.stringify(shown);
    if (compass.dataset.key === key) return; // unchanged: the tooltips stay up
    compass.dataset.key = key;
    compass.replaceChildren(...shown.map(([textContent, d, className, title]) => el('span', { textContent, className, title, style: `left:${50 + d / 2}%` })));
  };
  setInterval(point, 400);

  // ---- Things to do here: a wheel while R is held, a list after a short press ----
  const HERE = [[/\b(inn|tavern|pub|bar)\b/, 'Order a drink'], [/market|shop|store\b|stall|bazaar/, "Ask what's for sale"], [/chapel|church|temple|shrine|altar/, 'Say a prayer'], [/library|archive|school|academy|reading/, 'Read a book'],
    [/smith|forge\b|workshop|lab/, 'Ask if I can help with the work'], [/forest|wood\b|grove|garden|park|meadow/, 'Look for useful plants'], [/\bwell\b|spring|pond|lake|river|fountain/, 'Drink some water'], [/house|home|dorm|bunk|cottage|bedroom/, 'Rest for a while']];
  function ideas(w) { // [label, what to type or what to run]
    const me = at(w.player), far = e => Math.hypot(at(e)[0] - me[0], at(e)[1] - me[1]);
    const near = (type, max) => w.entities.filter(e => e.type === type && !e.dead && e.pos && e.name && far(e) < max).sort((a, b) => far(a) - far(b));
    const here = (M.where(w) ?? '').toLowerCase(), q = M.quest(w), idea = HERE.find(([r]) => r.test(here)), thing = near('object', 3)[0];
    const around = near('npc', 8), foe = around.find(hostile), people = around.filter(e => !hostile(e) && !S.animal(e)).slice(0, 2), pet = !people.length && !foe && around.find(S.animal);
    return [foe && [`Attack ${foe.name}`, `attack ${foe.name}`], ...people.map(e => [`Talk to ${e.name}`, `say hello to ${e.name}`]), people[0] && (people[0].moving || people[0].walk) && [`Follow ${people[0].name}`, () => follow(people[0])],
      pet && [`Pet ${pet.name}`, `pet ${pet.name}`],
      idea && [idea[1], idea[1]],
      q && (there(w, q) ? [`Quest: ${q.text.length > 34 ? q.text.slice(0, 32) + '…' : q.text}`, q.text] : q.to ? [`Walk to ${q.name}`, goQuest] : [`Ask where ${q.name} is`, `ask someone nearby where ${q.name} is`]),
      thing && [`Look at: ${thing.name}`, `look closely at the ${thing.name.toLowerCase()}`],
      ['Look around', 'look around'], ['Search the area', 'search the area carefully'], ['Rest a moment', 'rest for a moment']].filter(Boolean).slice(0, 6);
  }
  const wheel = el('div', { id: 'fh-wheel', className: 'fx', hidden: true });
  document.body.append(wheel);
  let mouse = [innerWidth / 2, innerHeight / 2], down = 0;
  window.addEventListener('pointermove', e => { mouse = [e.clientX, e.clientY]; }, true);
  const closeWheel = () => { wheel.hidden = true; };
  function openWheel() {
    const w = world();
    if (!w) return;
    const list = ideas(w), fit = (v, max, pad) => Math.max(pad, Math.min(max - pad, v));
    wheel.style.left = `${fit(mouse[0], innerWidth, 300)}px`;
    wheel.style.top = `${fit(mouse[1], innerHeight, 170)}px`;
    wheel.replaceChildren(el('b', { textContent: 'What can I do here?' }), ...list.map(([textContent, what], i) => {
      const a = -Math.PI / 2 + i * 2 * Math.PI / list.length;
      return el('button', { textContent, style: `left:${Math.round(Math.cos(a) * 190)}px;top:${Math.round(Math.sin(a) * 110)}px`, onclick: () => { closeWheel(); if (typeof what === 'function') what(); else act(what); } });
    }));
    wheel.hidden = false;
  }
  window.__helper = { ideas, openWheel, goQuest, walk, walkTo, follow, replies, bearing, side, unfollow, compass: point };
  const free = e => opt.wheel && world() && !typing(e) && !e.ctrlKey && !e.altKey && !e.metaKey && !document.querySelector('.modal,#mod-menu,#fc-edit');
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !wheel.hidden) { e.stopPropagation(); return closeWheel(); }
    if (e.code !== 'KeyR' || !free(e)) return;
    e.stopPropagation();
    if (e.repeat) return;
    down = Date.now();
    if (wheel.hidden) openWheel(); else closeWheel();
  }, true);
  window.addEventListener('keyup', e => {
    if (e.code !== 'KeyR' || wheel.hidden || !down) return;
    const held = Date.now() - down;
    down = 0;
    const b = wheel.querySelector('button:hover');
    if (b) b.click(); else if (held > 350) closeWheel(); // held and let go beside the choices: never mind. A short press leaves it open to click
  }, true);
  window.addEventListener('pointerdown', e => { if (!wheel.hidden && !wheel.contains(e.target) && !e.target.closest?.('.fh-idea')) closeWheel(); }, true);
  setInterval(() => { // a light bulb beside "F7 Mods" opens the same list
    const chip = document.querySelector('#fc-f7');
    if (chip && !chip.querySelector('.fh-idea')) chip.lastElementChild.before(el('button', { className: 'small fh-idea', textContent: '💡', title: 'What can I do here? (R)', ariaLabel: 'What can I do here?', onclick: () => { mouse = [innerWidth / 2, innerHeight / 2]; if (wheel.hidden) openWheel(); else closeWheel(); } }));
  }, 1000);

  // ---- The story log: a color and a face for each speaker, and "talk only" ----
  // Only attributes and styles are set on the game's lines; their text is left alone, so the game can keep updating them.
  const low = (box, change) => { const down = box && box.scrollHeight - box.scrollTop - box.clientHeight < 60; change(); if (down) box.scrollTop = box.scrollHeight; }; // was at the bottom: stays there
  function tidyLog(w) {
    const box = document.querySelector('.log-controls');
    if (box && !box.querySelector('.fh-talk')) box.append(el('label', { className: 'log-autoscroll fh-talk', title: 'Show only what people say' },
      el('input', { type: 'checkbox', checked: opt.talkOnly, onchange: e => { opt.talkOnly = e.target.checked; document.body.classList.toggle('fh-talkonly', opt.talkOnly); } }), ' talk only'));
    const list = document.querySelector('.log-entries');
    if (!w || !list) return;
    low(list, () => { for (const d of list.querySelectorAll('.log-dialogue:not([data-fh])')) {
      d.dataset.fh = 'line';
      const name = d.textContent.replace(/^\[[^\]]*\]\s*/, '').match(/^(.+?)(?: \(to [^)]+\))?: /)?.[1];
      if (!name) continue;
      d.style.setProperty('--fh', name === w.player.name ? 'var(--accent)' : `hsl(${hash(name) % 360} 70% 68%)`);
      const e = opt.logFaces && w.entities.find(x => x.name === name);
      if (e) M.faceOf(e).then(u => { if (u) low(list, () => { d.style.setProperty('--fh-face', `url(${u})`); d.dataset.fh = 'face'; }); });
    } });
  }
  document.body.classList.toggle('fh-talkonly', opt.talkOnly);
  document.body.classList.toggle('fh-clean', opt.cleanLog);

  tab('Helpers', () => [
    el('h3', { textContent: 'Quests' }),
    el('div', { className: 'mm-row' }, el('button', { className: 'small', textContent: '🚶 Take me to my quest', onclick: goQuest })),
    check(opt, 'autoQuest', 'Auto-walk: go to every new quest step by yourself', () => { lastGoal = null; document.querySelector('.fh-auto')?.classList.toggle('on', opt.autoQuest); }),
    el('p', { className: 'mm-dim', textContent: 'The same two buttons are on the quest panel. Walk anywhere else and auto-walk waits for the next step.' }),
    el('h3', { textContent: 'On screen' }),
    check(opt, 'replies', 'Suggest a few answers when someone talks to me', () => { if (!opt.replies) { asked = null; talkBar(); } }),
    check(opt, 'foes', 'Health of enemies close to me'),
    check(opt, 'cleanLog', 'Hide technical lines like "hp_delta amount=-10" in the story log', () => document.body.classList.toggle('fh-clean', opt.cleanLog)),
    check(opt, 'warn', 'Tell me while the game master is resting (H) or the panels are hidden (U)'),
    check(opt, 'compass', 'Compass with your quest star and places near you'),
    check(opt, 'wheel', '"What can I do here?" on the R key (hold it for a wheel) and the 💡 button'),
    check(opt, 'logFaces', 'Faces beside what people say in the story log', () => toast('New lines get faces from now on')),
    check(opt, 'talkOnly', 'Story log: show only what people say', () => { document.body.classList.toggle('fh-talkonly', opt.talkOnly); const c = document.querySelector('.fh-talk input'); if (c) c.checked = opt.talkOnly; }),
  ]);
  document.head.append(el('style', { textContent: `
.quest-hud-title{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center}
.quest-hud-title .fh-go{margin-left:auto}
.quest-hud-title .small{padding:2px 8px;font-size:12px;border-radius:999px}
.fh-auto.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 28%,transparent)}
#fh-compass{left:50%;bottom:86px;width:340px;height:24px;margin-left:-170px;pointer-events:auto;overflow:hidden;border-radius:999px;background:linear-gradient(90deg,transparent,#10131bb8 18%,#10131bb8 82%,transparent)}
#fh-compass[hidden],#fh-wheel[hidden],#fh-say[hidden],#fh-foes[hidden],.fh-go[hidden],.fh-auto[hidden],#fh-warn[hidden],#fh-pin[hidden]{display:none}
#fh-top{left:50%;translate:-50% 0;display:flex;flex-direction:column;gap:8px;align-items:center;z-index:40}
#fh-foes{display:grid;gap:5px;padding:8px 14px;border-radius:12px;background:color-mix(in srgb,var(--panel) 88%,transparent);color:var(--text);border:1px solid #b5434b;font:13px var(--ui-font);pointer-events:auto}
#fh-foes>div{display:grid;grid-template-columns:minmax(120px,auto) auto 130px;gap:10px;align-items:center}#fh-foes small{color:var(--text-dim)}
#fh-foes .bar{height:9px;border-radius:9px;background:#0008;overflow:hidden}#fh-foes i{display:block;height:100%;background:linear-gradient(90deg,#c8323e,#ff6b6b);transition:width .3s}
#fh-say{left:50%;bottom:118px;translate:-50% 0;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center;width:max-content;max-width:min(760px,56vw);pointer-events:auto;padding:6px 10px;border-radius:18px;background:color-mix(in srgb,var(--panel) 90%,transparent);color:var(--text);border:1px solid var(--border);font:14px var(--ui-font)}
#fh-say button{border-radius:999px;padding:5px 12px;font-size:14px}#fh-say button:hover{border-color:var(--accent)}
body.mm-clean #fh-say,body.mm-clean #fh-top{display:none}
body.fh-clean .log-entries>.log-receipt{display:none}
#fh-warn{display:flex;gap:8px;align-items:center;pointer-events:auto;padding:5px 6px 5px 14px;border-radius:999px;background:var(--panel);color:var(--text);border:1px solid #e0b34d;font:13px var(--ui-font);max-width:80vw}
#fh-warn button,#fh-pin{border-radius:999px;padding:1px 7px}
#fh-pin{pointer-events:auto;z-index:60;opacity:.85}#fh-pin:hover{opacity:1}
.brain-thinking::after{content:"The game master is thinking…";position:absolute;left:50%;top:100%;translate:-50% 2px;white-space:nowrap;padding:3px 12px;border-radius:999px;background:var(--panel);color:var(--text);border:1px solid var(--border);font:13px var(--ui-font)}
body:has(.brain-thinking) #fh-warn{display:none}
#fh-compass span{position:absolute;top:50%;translate:-50% -50%;font:600 13px var(--ui-font);color:#cfd6e6;cursor:default;transition:left .3s}
#fh-compass .north{color:#ff8f8f}#fh-compass .quest{color:#ffd34d;font-size:18px;z-index:1}#fh-compass .place{font-size:14px}
#fh-wheel{width:0;height:0;pointer-events:auto;z-index:99990}
#fh-wheel b{position:absolute;translate:-50% -50%;white-space:nowrap;padding:6px 14px;border-radius:999px;background:var(--panel);color:var(--text);border:1px solid var(--border);font:600 13px var(--ui-font)}
#fh-wheel button{position:absolute;translate:-50% -50%;white-space:nowrap;border-radius:999px;padding:8px 16px;box-shadow:0 6px 22px #0009}
#fh-wheel button:hover{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 30%,var(--panel))}
.log-dialogue[data-fh]{border-left:3px solid var(--fh,transparent);padding-left:7px;margin:3px 0}
.log-dialogue[data-fh=face]{background:var(--fh-face) no-repeat 7px 3px/26px 26px;padding-left:40px;min-height:32px;flex-shrink:0;box-sizing:border-box}
body.fh-talkonly .log-entries>:not(.log-dialogue){display:none}
@media(prefers-reduced-motion:reduce){#fh-compass span{transition:none}}` }));
})();
