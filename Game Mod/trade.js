// Trading: fairer prices, haggling, shops that remember what you sold them, and jobs for money.
// The game asks for its prices here (installer: __price, __shop, __traded, __stocked). None of it uses the AI unless you turn that on.
(() => {
  // ---- The rules (no game needed, so the test can try them) ----
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n)), DAY = 86400;
  /** What a shop asks (buying) or pays. Never so good that buying and selling the same thing makes money. */
  function price(value, buying, { charisma = 5, better = 0, deal = 1, plenty = 0, likes = false, stolen = false } = {}) {
    const gap = .05 + .4 * Math.exp(-(charisma - 1) / 12);
    if (buying) return Math.ceil(value * Math.max(1.02, (1 + gap) * (1 - better) * (2 - deal) * (likes ? .95 : 1)));
    return Math.floor(value * Math.min(.95, (1 - gap) * (1 + better) * deal * (likes ? 1.1 : 1) * (1 - Math.min(.5, plenty * .04))) * (stolen ? .25 : 1));
  }
  const ASKS = { little: { name: 'A little', by: .05, chance: 20 }, fair: { name: 'A good deal', by: .1, chance: 0 }, lot: { name: 'A lot', by: .18, chance: -22 } };
  const haggleChance = (ask, charisma, skill = 0, more = 0) => clamp(45 + ASKS[ask].chance + (charisma - 4) * 4 + skill * 4 + more, 5, 95);
  /** The same dice for the same words, so a shop's jobs don't change while you look. */
  const dice = seed => { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
  window.__tradeRules = { price, haggleChance, dice, ASKS };
  if (!window.__modMenu?.sheet) return; // the test only needs what's above

  // ---- In the game ----
  const S = window.__sceneImages, { el, check, options, tab, sheet, toggle } = window.__modMenu, { toast, guard } = S;
  const opt = options({ trade: true, haggle: true, jobs: true, aiHaggle: false, aiJobs: false });
  const world = () => window.__play?.world?.player && document.querySelector('.game-root') ? window.__play.world : null;
  const R = () => window.__rpg, F = () => window.__fight, dayOf = w => Math.floor(w.gameTimeSecs / DAY), mods = w => window.__class?.mods(w) ?? {};
  const book = m => { m.sb ??= {}; m.sb.sold ??= {}; m.sb.plenty ??= {}; return m.sb; };
  const plenty = (w, m, type) => { const p = m?.sb?.plenty?.[type]; return p ? Math.max(0, p.n - (w.gameTimeSecs - p.at) / DAY * 3) : 0; };
  const deal = (w, m) => m?.sb?.deal?.day === dayOf(w) ? m.sb.deal.by : 1;
  /** What this shop deals in: the kind of thing most of its goods are. */
  function likes(m) {
    const n = {};
    for (const i of m?.stock ?? []) n[i.template.type] = (n[i.template.type] ?? 0) + (i.template.value ?? 0) * i.count;
    const [top, all] = [Object.entries(n).sort((a, b) => b[1] - a[1])[0], Object.values(n).reduce((a, b) => a + b, 0)];
    return top && top[1] > all * .4 ? top[0] : null;
  }
  const charisma = w => R()?.attributes(w).charisma ?? w.progress.attributes.charisma;
  window.__price = (w, item, buying) => {
    if (!opt.trade || !w?.progress) return undefined;
    const t = item.template ?? item, m = window.__shop?.merchant;
    return price(t.value ?? 0, !!buying, { charisma: charisma(w), better: mods(w).prices, deal: deal(w, m), plenty: plenty(w, m, t.type), likes: !!m && likes(m) === t.type, stolen: item.stolenAtSecs !== undefined });
  };
  window.__traded = guard((w, shop, basket) => {
    const m = shop.merchant, b = opt.trade && m && book(m);
    if (!b) return;
    const count = (list, wants, by) => { for (const [id, n] of Object.entries(wants)) { const t = list?.find(i => i.id === id)?.template; if (!t) continue; b.sold[t.id] = Math.max(0, (b.sold[t.id] ?? 0) + by * n); b.plenty[t.type] = { n: Math.max(0, plenty(w, m, t.type) + by * n), at: w.gameTimeSecs }; } };
    count(w.player.inventory, basket.sell, 1); count(m.stock, basket.buy, -1);
  });
  window.__stocked = guard((w, shop, stock) => { // new goods came in. What you sold them is still there, if nobody bought it.
    const b = opt.trade && shop.merchant?.sb;
    if (!b?.sold) return;
    for (const [id, n] of Object.entries(b.sold)) { const t = w.itemTemplates.find(t => t.id === id), left = t && Math.round(n * (.4 + Math.random() * .6)); if (left) R()?.give({ inventory: stock }, t, left); }
    b.sold = {};
    return stock;
  });
  /** The till fills up again: about a fifth of what the goods are worth each day. */
  function till(w, m) {
    const b = book(m), today = dayOf(w), days = today - (b.day ?? today), worth = (m.stock ?? []).reduce((n, i) => n + (i.template.value ?? 0) * i.count, 0);
    b.day = today;
    if (days > 0 && m.stock) m.funds = Math.max(m.funds ?? 0, Math.min(worth, (m.funds ?? 0) + Math.round(worth * .2 * days)));
  }

  // ---- Haggling: once a day in each shop ----
  const talker = w => w.progress.skills.filter(s => /haggl|barter|negotiat|persua|trad(?:e|ing)|diplom/i.test(s.name)).sort((a, b) => b.level - a.level)[0];
  function haggle(w, shop) {
    const m = shop.merchant, b = book(m), skill = talker(w);
    if (b.deal?.day === dayOf(w)) return toast(b.deal.by > 1 ? 'You already have a good price here today' : 'They have had enough of haggling for today');
    const chance = (ask, more = 0) => Math.round(haggleChance(ask, charisma(w), skill?.level, (mods(w).haggle ?? 0) + more));
    const said = el('p', { className: 'mm-dim' }), words = opt.aiHaggle ? el('textarea', { rows: 2, maxLength: 300, placeholder: 'What do you say? A good reason or a bit of charm helps.' }) : null;
    const go = async ask => {
      let more = 0, reply = '';
      if (words?.value.trim()) {
        for (const x of buttons) x.disabled = true;
        said.textContent = `${shop.name} thinks about it…`;
        try {
          const a = await F().story(`You play the shopkeeper "${shop.name}"${shop.description ? ` (${String(shop.description).slice(0, 200)})` : ''} in a story game. World: ${String(w.worldBackground).slice(0, 400)}\nThe customer ${w.player.name} asks for a better price and says: "${words.value.trim()}"\nHow convincing is that for this shopkeeper, from 0 (rude or silly) to 10 (brilliant)? And one short answer in their own voice that doesn't say if they agree.\nReturn ONLY JSON: {"convincing":5,"answer":"..."}`);
          more = (clamp(Number(a?.convincing) || 0, 0, 10) - 5) * 6; reply = String(a?.answer ?? '').slice(0, 200);
        } catch (e) { console.warn('[trade]', e.message); }
      }
      const won = Math.random() * 100 < chance(ask, more);
      b.deal = { day: dayOf(w), by: won ? 1 + ASKS[ask].by : .95 };
      if (won && skill) R()?.train(w, skill.name);
      shop.speech = { text: reply || (won ? ['Fine, fine. For you.', "You drive a hard bargain. All right.", 'Just this once!'] : ['Do I look like a charity?', 'Ha! No.', 'My prices are fair as they are.'])[Math.floor(Math.random() * 3)], until: w.activeRealSecs + 6 };
      page.close();
      toast(won ? `It worked! Prices here are ${Math.round(ASKS[ask].by * 100)}% better for you today` : `${shop.name} isn't amused. Prices are 5% worse today`);
      window.__play.onWorldChanged?.();
    };
    const buttons = Object.entries(ASKS).map(([k, a]) => el('button', { onclick: () => go(k) }, el('b', { textContent: a.name }), el('small', { textContent: `${Math.round(a.by * 100)}% better, ${chance(k)}% chance` })));
    const page = sheet(`Haggle with ${shop.name}`, 'small-sheet', el('p', { textContent: 'How much better should the prices be? You can try once a day in each shop. If it goes wrong, they get a bit worse until tomorrow.' }), words ?? '', el('div', { className: 'fr-asks' }, ...buttons), said);
    words?.focus();
  }

  // ---- Jobs ----
  const areaOf = r => r.size[0] * r.size[1];
  const regionAt = (w, [x, y]) => w.regions.filter(r => x >= r.position[0] && y >= r.position[1] && x < r.position[0] + r.size[0] && y < r.position[1] + r.size[1]).sort((a, b) => areaOf(a) - areaOf(b))[0]?.name;
  const plural = (n, s) => n === 1 ? s : /(?:s|x|ch|sh)$/i.test(s) ? `${s}es` : /[^aeiou]y$/i.test(s) ? `${s.slice(0, -1)}ies` : /(?<!hu)man$/i.test(s) ? s.replace(/man$/i, 'men') : /wolf$/i.test(s) ? s.replace(/f$/i, 'ves') : `${s}s`;
  const count = (me, id) => me.inventory.filter(i => i.template.id === id).reduce((n, i) => n + i.count, 0);
  /** Today's jobs in this shop. */
  function offers(w, shop) {
    const b = book(shop.merchant), today = dayOf(w);
    if (b.offers?.day === today) return b.offers.list;
    const rand = dice(`${w.rngSeed}|${shop.id}|${today}`), pick = l => l[Math.floor(rand() * l.length)], far = e => Math.hypot(e.pos[0] - shop.pos[0], e.pos[1] - shop.pos[1]), list = [], cash = n => Math.max(3, Math.round(n));
    const foes = {}, level = w.progress.level;
    for (const e of w.entities) if (e.type === 'npc' && e.stance === 'hostile' && !e.dead && e.pos) (foes[S.kin(e)] ??= []).push(e);
    const lvl = l => l[0].level ?? l[0].npcTemplate?.level ?? 3, hunted = Object.entries(foes).filter(([, l]) => lvl(l) <= level + 5).sort((a, b) => Math.min(...a[1].map(far)) - Math.min(...b[1].map(far))).slice(0, 4), h = hunted.length && pick(hunted);
    if (h) { const n = Math.min(h[1].length, 1 + Math.floor(rand() * 3)), near = h[1].sort((a, b) => far(a) - far(b))[0]; list.push({ kind: 'bounty', what: h[0], n, title: `Bounty: ${n} ${plural(n, h[0])}`, text: `Beat ${n} ${plural(n, h[0])} (level ${lvl(h[1])})${regionAt(w, near.pos) ? `, last seen in ${regionAt(w, near.pos)}` : ''}`, pay: cash(n * (7 + 3 * lvl(h[1])) * (1 + rand() * .4)) }); }
    const goods = {};
    for (const e of w.entities) if (e !== w.player && e !== shop && !e.dead) for (const i of e.inventory ?? []) if (['material', 'consumable', 'misc'].includes(i.template.type) && i.template.value >= 1 && i.template.value <= 40) (goods[i.template.id] ??= { t: i.template, n: 0 }).n += i.count;
    const g = Object.values(goods), s = g.length && pick(g);
    if (s) { const n = Math.min(s.n, 1 + Math.floor(rand() * 3)); list.push({ kind: 'supply', want: s.t.id, what: s.t.name, n, title: `Wanted: ${n} × ${s.t.name}`, text: `Bring ${n} × ${s.t.name} to ${shop.name}`, pay: cash(s.t.value * n * 1.9 + 4) }); }
    const people = w.entities.filter(e => e.type === 'npc' && e !== shop && !e.dead && !e.stance && e.pos && !S.animal(e) && !/\d$/.test(e.name) && far(e) > 8), p = people.length && pick(people);
    if (p) list.push({ kind: 'delivery', to: p.id, what: p.name, title: `Delivery for ${p.name}`, text: `Bring the package to ${p.name}${regionAt(w, p.pos) ? `, usually found near ${regionAt(w, p.pos)}` : ''}`, pay: cash(6 + Math.min(40, far(p) * .2) + rand() * 6) });
    list.push({ kind: 'shift', title: 'Help out for a few hours', text: 'Carry boxes, sweep the floor and be nice to customers for 4 hours', pay: cash(8 + charisma(w) + rand() * 6) });
    b.offers = { day: today, list };
    return list;
  }
  const jobs = w => ((w.sb ??= {}).jobs ??= []), questOf = (w, j) => w.quests.find(q => q.id === j.id);
  function take(w, shop, o) {
    if (o.kind === 'shift') {
      o.taken = true;
      R().time(w, 4 * 3600, `${w.player.name} helps out at ${shop.name}'s`);
      R().money(w, w.player, o.pay);
      toast(`Four hours later: ${R().cash(w.currency, o.pay)} for your work`);
      return window.__play.onWorldChanged?.();
    }
    if (jobs(w).length >= 5) return toast('Five jobs at once is enough. Finish or drop one first.');
    const id = `sb-job-${Math.round(w.gameTimeSecs)}-${jobs(w).length}-${Math.floor(Math.random() * 1e6)}`;
    o.taken = true;
    const job = { ...o, id, from: shop.id, giver: shop.name, done: 0 };
    if (o.kind === 'delivery') { const t = R().item(w, { name: `Package for ${o.what}`, type: 'misc', quality: 'common', value: 0, description: `A sealed package from ${shop.name}. ${o.what} is waiting for it.` }); R().give(w.player, t, 1); job.item = t.id; }
    jobs(w).push(job);
    w.quests.push({ id, title: o.title, objectives: [{ id: `${id}-o`, root: { id: `${id}-t`, text: `${o.text}. ${shop.name} pays ${R().cash(w.currency, o.pay)}.`, type: o.n > 1 ? 'count' : 'bool', target: o.n ?? 1, current: 0, prerequisites: [] } }], status: 'active' });
    R().say(w, 'story', `New job from ${shop.name}: ${o.title}.`);
    R().tell(w, 'action', `${w.player.name} took a job from ${shop.name}: ${o.text}. The game itself checks and pays this one`, { always: true, actors: [w.player.name, shop.name] });
    toast(`Job taken: ${o.title}. It's in your journal.`);
    if (opt.aiJobs) F().story(`You write small jobs for a story game. World: ${String(w.worldBackground).slice(0, 600)}\nThe shopkeeper "${shop.name}" gave ${w.player.name} this job: ${o.text}.\nGive it a short title (at most 6 words) and one or two sentences in the shopkeeper's own voice on why it matters to them. Change no facts.\nReturn ONLY JSON: {"title":"...","why":"..."}`)
      .then(a => { const q = questOf(w, job); if (!q) return; q.title = job.title = String(a?.title ?? '').trim().slice(0, 60) || q.title; if (a?.why) { shop.speech = { text: String(a.why).slice(0, 260), until: w.activeRealSecs + 12 }; R().say(w, 'dialogue', `${shop.name}: “${String(a.why).slice(0, 260)}”`); } window.__play.onWorldChanged?.(); }, e => console.warn('[jobs]', e.message));
    window.__play.onWorldChanged?.();
  }
  function finish(w, job) {
    const q = questOf(w, job);
    w.sb.jobs = jobs(w).filter(j => j !== job);
    if (job.item) drop(w, job);
    R().money(w, w.player, job.pay);
    if (q?.status === 'active') { const t = q.objectives[0].root; t.current = t.target; R().questEnd(w, q, 'complete'); }
    toast(`${job.title}: done! ${R().cash(w.currency, job.pay)} for you`);
    window.__play.onWorldChanged?.();
  }
  const drop = (w, job) => { const i = w.player.inventory.find(i => i.template.id === job.item); if (i) R().take(w.player.inventory, i, 1); };
  function giveUp(w, job) {
    const q = questOf(w, job);
    w.sb.jobs = jobs(w).filter(j => j !== job);
    if (job.item) drop(w, job);
    if (q?.status === 'active') { w.quests = w.quests.filter(x => x !== q); if (w.trackedQuest === q) w.trackedQuest = null; }
    toast('Job dropped'); window.__play.onWorldChanged?.();
  }
  window.__jobs = { beaten(w, foe) {
    for (const j of [...jobs(w)]) if (j.kind === 'bounty' && j.what === S.kin(foe)) { j.done++; const q = questOf(w, j); if (q) q.objectives[0].root.current = Math.min(j.n, j.done); if (j.done >= j.n) finish(w, j); }
  } };
  /** Someone took the package, or the story itself said a job is over. */
  const look = guard(() => {
    const w = world();
    if (!w?.sb?.jobs?.length || !R()) return;
    for (const j of [...w.sb.jobs]) {
      const q = questOf(w, j), near = j.to && w.entities.find(e => e.id === j.to), to = near || j.to && window.__loop?.all(w, 'entities').find(e => e.id === j.to); // someone far away is kept with their place
      if (!q || q.status === 'failed') { w.sb.jobs = jobs(w).filter(x => x !== j); if (j.item) drop(w, j); continue; }
      if (q.status !== 'active' || q.pending === 'next') { finish(w, j); continue; } // the story itself ticked it off
      if (j.kind === 'delivery' && (!to || to.dead)) { giveUp(w, j); toast(`${j.what} can't take the package anymore`); continue; }
      if (near?.pos && count(w.player, j.item) && Math.hypot(to.pos[0] - w.player.pos[0], to.pos[1] - w.player.pos[1]) < 2.2) { to.speech = { text: 'Oh, for me? Thank you!', until: w.activeRealSecs + 6 }; finish(w, j); }
    }
  });
  function board(w, shop) {
    const body = el('div', { className: 'fr-jobs' }), page = sheet(`Jobs at ${shop.name}'s`, 'fr-sheet', body), pay = o => el('b', { textContent: R().cash(w.currency, o.pay) });
    const make = () => {
      const mine = jobs(w).filter(j => j.from === shop.id && j.kind === 'supply'), list = offers(w, shop).filter(o => !o.taken);
      body.replaceChildren(...mine.map(j => { const has = count(w.player, j.want), ok = has >= j.n; return el('div', { className: 'fr-job on' }, el('span', { textContent: '📦' }), el('div', {}, el('h3', { textContent: j.title }), el('small', { textContent: `You have ${Math.min(has, j.n)} of ${j.n}` })), pay(j), el('button', { className: 'primary', textContent: 'Hand over', disabled: !ok, onclick: () => { let left = j.n; for (const i of [...w.player.inventory]) if (i.template.id === j.want && left) { const n = Math.min(left, i.count); R().take(w.player.inventory, i, n); left -= n; } finish(w, j); make(); } })); }),
        ...list.map(o => el('div', { className: 'fr-job' }, el('span', { textContent: { bounty: '⚔️', supply: '📦', delivery: '✉️', shift: '🧹' }[o.kind] }), el('div', {}, el('h3', { textContent: o.title }), el('small', { textContent: o.text })), pay(o), el('button', { textContent: o.kind === 'shift' ? 'Do it now' : 'Take it', onclick: () => { take(w, shop, o); make(); } }))),
        ...mine.length + list.length ? [] : [el('p', { textContent: 'Nothing left for today. Come back tomorrow.' })]);
    };
    make();
    return page;
  }

  // The two buttons in the shop window
  const strip = guard(() => {
    const spot = document.querySelector('.trade-bar.shop-bar > span:first-child'), w = world(), shop = window.__shop;
    if (!spot || !w || !R() || !shop?.merchant || shop.type !== 'npc') return;
    till(w, shop.merchant);
    const love = opt.trade && likes(shop.merchant), had = book(shop.merchant).deal?.day === dayOf(w), key = `${shop.id}|${love}|${had}|${deal(w, shop.merchant)}|${opt.haggle}|${opt.jobs}|${dayOf(w)}`;
    if (spot.dataset.key === key) return;
    spot.dataset.key = key; spot.className = 'fr-strip';
    spot.replaceChildren(...opt.haggle && opt.trade ? [el('button', { className: 'small', disabled: had, title: 'Ask for better prices, once a day', textContent: had ? deal(w, shop.merchant) > 1 ? `🗣 ${Math.round((deal(w, shop.merchant) - 1) * 100)}% better today` : '🗣 No more haggling today' : '🗣 Haggle', onclick: () => haggle(w, shop) })] : [], ...opt.jobs ? [el('button', { className: 'small', textContent: '📋 Jobs', onclick: () => board(w, shop) })] : [],
      ...love ? [el('small', { textContent: `Pays more for ${{ wieldable: 'weapons and tools', consumable: 'food and medicine', material: 'materials', misc: 'odds and ends', necklace: 'jewelry', ring: 'jewelry' }[love] ?? 'clothes and armor'}`, title: 'The more of one kind you sell here, the less they pay for the next one. It recovers in a few days.' })] : []);
  });
  setInterval(() => { strip(); look(); }, 500);

  window.__trade = { opt, offers, take, finish, jobs, haggle, board, extra: () => [check(opt, 'aiHaggle', 'Haggle in your own words (one AI turn each time)'), check(opt, 'aiJobs', 'Jobs come with a little story (one AI turn for each job you take)')] };

  tab('Trade', () => {
    const w = world(), list = w ? jobs(w) : [], where = j => j.kind === 'delivery' ? w.entities.find(e => e.id === j.to) : j.kind === 'supply' ? w.entities.find(e => e.id === j.from) : w.entities.filter(e => e.stance === 'hostile' && !e.dead && e.pos && S.kin(e) === j.what).sort((a, b) => F().away(a, w.player) - F().away(b, w.player))[0];
    return [
      check(opt, 'trade', 'Fairer prices, and shops that remember'), el('p', { className: 'mm-dim', textContent: 'Charisma and class skills get you better prices. Shops keep what you sell them, pay less for the tenth of the same kind, and have more money again after a day or two.' }),
      check(opt, 'haggle', 'Haggle button in shops'), check(opt, 'jobs', 'Jobs button in shops: bounties, deliveries, things they need, a few hours of work'),
      ...R() ? [] : [el('p', { textContent: 'This game version moved some things, so jobs wait for an update.' })],
      el('h3', { textContent: 'Your jobs' }), ...list.length ? list.map(j => el('div', { className: 'fr-job' }, el('div', {}, el('b', { textContent: j.title }), el('small', { textContent: `${j.text}${j.n > 1 && j.kind === 'bounty' ? ` · ${j.done} of ${j.n}` : ''}` })), el('b', { textContent: R()?.cash(w.currency, j.pay) ?? j.pay }), el('button', { className: 'small', textContent: 'Go', title: 'Walk there', onclick: () => { const e = where(j); if (!e) return toast("I don't know where that is right now"); toggle(); window.__helper.walkTo(e); } }), el('button', { className: 'small', textContent: '✕', title: 'Drop this job', ariaLabel: 'Drop this job', onclick: () => { giveUp(w, j); window.__modMenu.refresh(true); } }))) : [el('p', { className: 'mm-dim', textContent: 'None yet. Shops have new ones every day: open a shop and click Jobs.' })],
    ];
  });
  document.head.append(el('style', { textContent: `
.mm-sheet.fr-sheet{height:max-content;max-height:90vh}.fr-strip{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.fr-strip small{opacity:.8}.fr-asks{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.fr-asks button{display:grid;gap:2px;padding:10px}.fr-asks small{opacity:.8}
.fr-jobs{display:grid;gap:8px}.fr-job{display:flex;gap:12px;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:var(--bg2)}.fr-job.on{border-color:var(--accent)}.fr-job>div{flex:1;display:grid;min-width:0}.fr-job h3{margin:0;font-size:16px}.fr-job>span{font-size:24px}.fr-job>b{color:var(--accent);white-space:nowrap}.fr-job small{opacity:.85}` }));
})();
