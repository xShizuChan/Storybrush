// A tidier bag: sorted into shelves with tabs, favorites, junk, a mark on new things, and what would change if you wore it.
// The game draws its own bag from the lists it gets here (installer: __bagOpen, __bagSort, __bagGroup, __bagMenu, __bagNote).
(() => {
  // ---- Which shelf does a thing belong on? (pure, tested in test_mod.mjs) ----
  const SHELVES = { fav: ['★', 'Favorites'], quest: ['❗', 'For your quests'], hand: ['⚔', 'Weapons and tools'], wear: ['👕', 'Clothes and armor'], jewel: ['💍', 'Jewelry'], potion: ['🧪', 'Potions and medicine'], food: ['🍎', 'Food and drink'], supply: ['🎒', 'Supplies'],
    paper: ['📜', 'Books and papers'], key: ['🔑', 'Keys'], stuff: ['🪵', 'Materials'], rich: ['💎', 'Valuables'], other: ['📦', 'Everything else'], junk: ['🗑', 'Junk'] };
  const WEAR = ['head', 'face', 'innerTorso', 'torso', 'gloves', 'pants', 'boots'];
  const POTION = /\b(potions?|elixirs?|tonics?|salves?|ointments?|bandages?|medicines?|medicinal|antidotes?|poultices?|pills?|tablets?|syringes?|med ?kits?|first.aid|remed(y|ies)|balms?|draughts?|philters?|painkillers?|tinctures?)\b/i;
  const FOOD = /\b(bread|loa(f|ves)|cheese|apples?|pears?|berr(y|ies)|fruits?|vegetables?|carrots?|potato(es)?|onions?|meat|ham|bacon|sausages?|jerky|fish|stew|soup|broth|pies?|cakes?|biscuits?|cookies?|crackers?|rolls?|buns?|pastr(y|ies)|tarts?|eggs?|milk|butter|honey|jam|rations?|snacks?|cand(y|ies)|chocolate|sandwich(es)?|burgers?|pizza|noodles?|rice|nuts?|water(skin)?|ale|beer|wine|mead|cider|tea|coffee|juice|soda|brandy|whisk(e)?y|rum|drinks?|meals?|flask of|food|lunch(box)?|dinner|porridge|mushrooms?|herring|pickles?|oats?|grain|flour)\b/i;
  const PAPER = /\b(books?|tomes?|grimoires?|scrolls?|letters?|notes?|notebooks?|maps?|charts?|journals?|diar(y|ies)|ledgers?|manuals?|parchments?|newspapers?|documents?|permits?|contracts?|cards?|photos?|photographs?|recipes?|pages?|papers?|posters?|tickets?|invitations?|blueprints?|sketch(es|books?)?|textbooks?|almanacs?|pamphlets?|deeds?|passports?)\b/i;
  const RICH = /\b(gems?|gemstones?|rub(y|ies)|sapphires?|emeralds?|diamonds?|opals?|amethysts?|topaz(es)?|pearls?|jewels?|gold(en)?|silver|ingots?|goblets?|chalices?|figurines?|statuettes?|idols?|troph(y|ies)|crowns?|antiques?|heirlooms?|treasures?|coins?|relics?|artifacts?)\b/i;
  /** t: what the thing is. quests: the texts of your active quests, in lower case. */
  function shelfOf(t, quests = '') {
    const type = t.type ?? 'misc', name = t.name ?? '', text = `${name}. ${t.description ?? ''}`;
    if (name.length > 3 && quests.includes(name.toLowerCase())) return 'quest';
    if (t.opens) return 'key';
    if (type === 'wieldable') return PAPER.test(name) && !/staff|wand|blade|sword|knife|bow/i.test(name) ? 'paper' : 'hand';
    if (WEAR.includes(type)) return 'wear';
    if (type === 'necklace' || type === 'ring') return 'jewel';
    if (type === 'material') return 'stuff';
    if (type === 'consumable') return POTION.test(name) ? 'potion' : FOOD.test(name) ? 'food' : POTION.test(text) ? 'potion' : FOOD.test(text) ? 'food' : 'supply';
    return /\bkeys?\b/i.test(name) ? 'key' : PAPER.test(name) ? 'paper' : FOOD.test(name) ? 'food' : POTION.test(name) ? 'potion' : RICH.test(name) ? 'rich' : 'other';
  }
  const RANK = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const score = t => Math.max(0, RANK.indexOf(t.quality)) * 10 + (t.attributeBonus?.amount ?? 0) + (t.skillBonus?.amount ?? 0) + (t.perks?.length ?? 0) * 3;
  const SLOTS = { wieldable: ['wieldable1', 'wieldable2'] };
  const slotsOf = t => SLOTS[t.type] ?? ([...WEAR, 'necklace', 'ring'].includes(t.type) ? [t.type] : []);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  /** What you gain and lose if you wear t in place of old, one line each. */
  function change(t, old) {
    const sum = new Map(), add = (x, by) => { if (x?.attributeBonus) sum.set(cap(x.attributeBonus.key), (sum.get(cap(x.attributeBonus.key)) ?? 0) + by * x.attributeBonus.amount); if (x?.skillBonus) sum.set(x.skillBonus.name, (sum.get(x.skillBonus.name) ?? 0) + by * x.skillBonus.amount); };
    add(t, 1); add(old, -1);
    const perks = x => (x?.perks ?? []).map(p => p.name), out = [...sum].filter(([, n]) => n).map(([k, n]) => `${n > 0 ? '▲ +' : '▼ −'}${Math.abs(n)} ${k}`);
    return [...out, ...perks(t).filter(p => !perks(old).includes(p)).map(p => `▲ ${p}`), ...perks(old).filter(p => !perks(t).includes(p)).map(p => `▼ ${p}`)];
  }
  /** Better things in the bag than what is worn: [{ item, slot, old }] */
  function better(me) {
    const out = [], worn = { ...me.equipment }, bag = [...(me.inventory ?? [])].sort((a, b) => score(b.template) - score(a.template));
    for (const item of bag) {
      const s = score(item.template), slot = s && slotsOf(item.template).sort((a, b) => (worn[a] ? score(worn[a].template) : -1) - (worn[b] ? score(worn[b].template) : -1))[0];
      if (!slot || worn[slot] && score(worn[slot].template) >= s) continue;
      out.push({ item, slot, old: worn[slot] });
      worn[slot] = item;
    }
    return out;
  }
  window.__bagRules = { SHELVES, shelfOf, change, better, score, slotsOf };
  if (!window.__modMenu?.sheet) return; // the test only needs what's above

  const S = window.__sceneImages, { el, check, options, refresh, tab } = window.__modMenu, { toast, guard } = S, KEEP = 'storybrush-bag';
  const opt = options({ bagTabs: true, bagSortBy: null });
  let books = {};
  try { books = JSON.parse(localStorage.getItem(KEEP)) ?? {}; } catch { }
  const bookOf = w => books[`${w.scenarioName}|${w.rngSeed}`] ??= { at: Date.now(), fav: [], junk: [], seen: Date.now() }; // the first time, nothing counts as new
  const save = () => { for (const k of Object.keys(books).sort((a, b) => books[b].at - books[a].at).slice(12)) delete books[k]; S.put(KEEP, JSON.stringify(books)); }; // the last few stories are enough
  let now = null, open = null, tabOn = 'all'; // now: what the game gave the bag it draws. open: since when the bag is open

  const questText = w => (w.quests ?? []).filter(q => q.status === 'active' || !q.status).map(q => JSON.stringify([q.title, q.objectives])).join(' ').toLowerCase();
  let quests = '';
  const marks = (w, item) => { const b = bookOf(w), id = item.template.id; return { fav: b.fav.includes(id), junk: b.junk.includes(id), fresh: item.gainedAt > (open?.since ?? b.seen) }; };
  const homeOf = (w, item) => { const m = marks(w, item); return m.fav ? 'fav' : m.junk ? 'junk' : shelfOf(item.template, quests); };
  const shown = (w, list) => !opt.bagTabs || tabOn === 'all' ? list : list.filter(i => tabOn === 'new' ? marks(w, i).fresh : homeOf(w, i) === tabOn);

  window.__bagOpen = guard(ctx => {
    now = { ...ctx, me: ctx.world.player };
    quests = questText(ctx.world);
  });
  window.__bagSort = guard(list => now && shown(now.world, list));
  window.__bagGroup = guard((list, sorted) => {
    if (!now || !opt.bagTabs) return;
    const by = Map.groupBy(shown(now.world, sorted(list)), i => homeOf(now.world, i));
    return Object.keys(SHELVES).filter(k => by.has(k)).map(k => ({ type: k, label: SHELVES[k].join(' '), items: by.get(k) }));
  });
  let last = null;
  window.__bagSorted = guard(state => { // the way you sorted it last time
    if (last && state !== last) opt.bagSortBy = state; // changed by you
    last = state;
    return opt.bagSortBy ?? { ...state, group: true };
  });
  const mark = (kind, item) => {
    const b = bookOf(now.world), id = item.template.id, other = kind === 'fav' ? 'junk' : 'fav', on = !b[kind].includes(id);
    b[kind] = on ? [...b[kind], id] : b[kind].filter(x => x !== id);
    b[other] = b[other].filter(x => x !== id);
    save(); redraw();
  };
  window.__bagMenu = guard(item => {
    if (!opt.bagTabs || !now) return [];
    const m = marks(now.world, item);
    return [{ label: m.fav ? '★ No longer a favorite' : '★ Favorite', onPick: () => mark('fav', item), hint: 'Always on top, and never sold by accident' }, { label: m.junk ? '🗑 Not junk after all' : '🗑 Junk', onPick: () => mark('junk', item), hint: 'Sell all your junk with one button in a shop' }];
  });
  window.__bagNote = guard((item, w) => {
    if (!opt.bagTabs || !w?.player || !item?.template) return;
    const t = item.template, worn = Object.values(w.player.equipment ?? {}).filter(Boolean), slots = slotsOf(t), out = [];
    if (w.player.inventory.includes(item)) { const m = marks(w, item); if (m.fav) out.push('★ Favorite'); if (m.junk) out.push('🗑 Junk'); }
    if (shelfOf(t, questText(w)) === 'quest') out.push('❗ Named in one of your quests');
    if (slots.length && !worn.includes(item)) {
      const old = slots.map(s => w.player.equipment?.[s]).filter(Boolean).sort((a, b) => score(a.template) - score(b.template))[0], full = slots.every(s => w.player.equipment?.[s]);
      if (full && old.template !== t) out.push(`Instead of ${old.template.name}:`, ...(c => c.length ? c : ['no difference in numbers'])(change(t, old.template)));
    }
    return out.join('\n') || undefined;
  });

  // ---- What the mod adds around the game's bag ----
  const redraw = () => { now?.bump(); setTimeout(dress, 30); };
  const keyOf = n => { let f = n[Object.keys(n).find(k => k.startsWith('__reactFiber$'))]; for (let i = 0; f && i < 6; i++, f = f.return) if (typeof f.key === 'string') return f.key; }; // the game's own id for the cell
  const itemAt = cell => { const id = keyOf(cell); return now?.me.inventory.find(i => i.id === id); };
  const small = (textContent, title, onclick) => el('button', { className: 'small', textContent, title, onclick });
  function dress() {
    const col = document.querySelector('.player-panel .bag-col[data-item-drop="bag"], .modal .bag-col[data-item-drop="bag"]'), w = now?.world;
    if (!col || !w || !opt.bagTabs) {
      if (open && !col) { const b = bookOf(open.w); b.seen = b.at = Date.now(); save(); open = null; tabOn = 'all'; }
      if (!col) warned = null;
      document.querySelectorAll('.fb-tabs').forEach(n => n.remove());
      return;
    }
    open ??= { w, since: bookOf(w).seen };
    const bag = now.me.inventory, count = new Map(), fresh = bag.filter(i => marks(w, i).fresh).length;
    for (const i of bag) { const k = homeOf(w, i); count.set(k, (count.get(k) ?? 0) + 1); }
    if (tabOn !== 'all' && tabOn !== 'new' && !count.has(tabOn) || tabOn === 'new' && !fresh) { tabOn = 'all'; return redraw(); }
    const p = now.partner, shop = p?.entity?.merchant && !p.drag, chest = p?.drag && p.entity, junk = bag.filter(i => marks(w, i).junk), up = p ? [] : better(now.me);
    const key = JSON.stringify([tabOn, fresh, [...count], !!shop, !!chest, junk.length, up.map(u => u.item.id)]);
    let bar = col.querySelector('.fb-tabs');
    if (!bar) { bar = el('div', { className: 'fb-tabs' }); col.querySelector('.bag-head').after(bar); }
    if (bar.dataset.key !== key) {
      bar.dataset.key = key;
      const tabBtn = (id, icon, name, n) => el('button', { className: `small${tabOn === id ? ' on' : ''}`, title: name, ariaLabel: `${name}: ${n}`, onclick: () => { tabOn = tabOn === id ? 'all' : id; redraw(); } }, icon, el('small', { textContent: n }));
      bar.replaceChildren(...[
        ...(bag.length > 5 ? [tabBtn('all', 'All', 'Everything', bag.length), fresh ? tabBtn('new', '✨', 'New since you last looked', fresh) : null, ...Object.keys(SHELVES).filter(k => count.has(k)).map(k => tabBtn(k, ...SHELVES[k], count.get(k)))] : []),
        up.length ? small(`⬆ Wear better gear (${up.length})`, up.map(u => `${u.item.template.name}${u.old ? ` instead of ${u.old.template.name}` : ''}`).join('\n'), () => { for (const u of up) now.equip(w, now.me, u.item.id, u.slot); redraw(); }) : null,
        shop && junk.length ? small(`🗑 Sell junk (${junk.length})`, `Puts all of it in the basket:\n${junk.map(i => i.template.name).join('\n')}`, () => { for (const i of junk) p.onBagClick(i, { shiftKey: true }); }) : null,
        chest && tabOn !== 'all' && tabOn !== 'fav' ? small('⇥ Put all of these away', `Moves everything on this shelf into ${p.title}`, () => { for (const i of shown(w, [...bag])) if (!marks(w, i).fav) p.drag.toPartner(i, i.count); redraw(); }) : null].filter(Boolean));
    }
    for (const cell of col.querySelectorAll('.item-cell')) {
      const i = itemAt(cell), m = i && marks(w, i), tag = m ? [m.fav && 'fav', m.junk && 'junk', m.fresh && 'new'].filter(Boolean).join(' ') : '';
      if ((cell.dataset.fb ?? '') !== tag) if (tag) cell.dataset.fb = tag; else delete cell.dataset.fb;
    }
  }
  setInterval(dress, 300);
  let warned = null;
  window.addEventListener('click', e => { // before the game's own click
    const cell = e.target.closest?.('.item-cell'), p = now?.partner;
    if (!cell || !p || !opt.bagTabs || e.button || !document.querySelector('.modal .bag-col')?.isConnected) return;
    const mine = !!cell.closest('[data-item-drop="bag"]'), item = mine ? itemAt(cell) : p.items.find(i => i.id === keyOf(cell)), stop = () => { e.stopPropagation(); e.preventDefault(); };
    if (!item) return;
    if (mine && !p.drag && marks(now.world, item).fav && warned !== item.id && !cell.classList.contains('in-basket')) { warned = item.id; stop(); return toast(`${item.template.name} is a favorite. Click it again if you mean it.`); }
    if ((e.ctrlKey || e.metaKey) && p.drag && !(!mine && p.stealable?.(item))) { stop(); (mine ? p.drag.toPartner : p.drag.toBag)(item, 1); redraw(); } // one instead of the whole pile
  }, true);

  window.__bag = { ui: () => [check(opt, 'bagTabs', 'Shelves in the bag: tabs, favorites, junk, and what changes when you wear something', () => { redraw(); refresh(); }),
    el('p', { className: 'mm-dim', textContent: 'Click a thing in your bag to make it a favorite or junk. In a chest, Ctrl-click moves one instead of the whole pile.' })] };
  document.head.append(el('style', { textContent: `
.fb-tabs{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 8px}
.fb-tabs:empty{display:none}
.fb-tabs button{display:flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:14px}
.fb-tabs button small{opacity:.65;font-size:11px}
.fb-tabs button.on{background:var(--accent);color:var(--bg);border-color:var(--accent)}
.fb-tabs button.on small{opacity:.9}
.item-cell[data-fb] .item-icon{position:relative}
.item-cell[data-fb~=new] .item-icon::before{content:"";position:absolute;left:4px;top:4px;width:9px;height:9px;border-radius:9px;background:#5fd38a;box-shadow:0 0 6px #5fd38a;z-index:2}
.item-cell[data-fb~=fav] .item-icon::after{content:"★";position:absolute;right:4px;top:0;color:#ffd34d;text-shadow:0 1px 3px #000;font-size:15px;z-index:2}
.item-cell[data-fb~=junk]{opacity:.55}
.item-cell[data-fb~=junk] .item-icon::after{content:"🗑";position:absolute;right:3px;top:1px;font-size:12px;z-index:2}
.fb-note{white-space:pre-line;margin-top:6px;padding-top:6px;border-top:1px solid var(--border);font-size:.92em}` }));
})();
