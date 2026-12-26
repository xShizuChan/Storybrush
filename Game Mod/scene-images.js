// Scene Images for Anywhere RPG: sends each dialogue beat to the Forge bridge, which draws it.
// Loaded by index.html; the installer adds one call to window.__sceneLog in the game's log function.
(() => {
  // 8188 with Forge; 8288 with ComfyUI, which uses 8188 itself.
  let found = null;
  async function bridge(path, body, method = 'POST') {
    for (const base of found ? [found] : ['http://127.0.0.1:8188', 'http://127.0.0.1:8288']) {
      try {
        if (!found) { if (typeof (await (await fetch(base + '/auto')).json()).auto !== 'boolean') continue; found = base; }
        return await fetch(base + path, body && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      } catch { found = null; }
    }
    throw new TypeError('no bridge');
  }
  const QUIET_MS = 6000;  // a beat ends when nobody has said or done anything for this long
  const NEAR = 14;        // only people within this many tiles of the player count
  const KINDS = new Set(['dialogue', 'story', 'flavor']);

  let world = null, beat = [], timer = null;
  // The story on screen. A loaded one is known right away, not only once it writes its first line.
  const current = () => { const w = window.__play?.world; if (w?.player && w !== world && document.querySelector('.game-root')) { world = w; beat = []; } return world; };

  const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
  const first = s => clean(s).split(/(?<=[.!?])\s/)[0];
  const look = e => clean(e.physicalDescription || e.npcTemplate?.physicalDescription || e.description || e.npcTemplate?.description);
  const ages = e => [e.voiceProfile, e.npcTemplate?.voiceProfile].flatMap(v => v?.age ?? []);
  const worn = e => Object.values(e.equipment ?? {}).map(i => i?.template?.name).filter(Boolean).slice(0, 4).join(', ');
  const near = (w, e) => Math.hypot(e.pos[0] - w.player.pos[0], e.pos[1] - w.player.pos[1]) <= NEAR;

  // Scenes with a child or teenager are drawn only when they're everyday ones, and only in safe mode:
  // the prompt is built from looks and place alone (no story text), and the bridge locks it to clothed, wholesome art.
  const PRIVATE = /\bbath(?:s|e|ing|tub|room|house|er)?s?\b|shower|bedroom|brothel|changing (?:room|area|stall|hut|cubicle|tent)|hot ?spring|sauna|lavator|toilet|washroom|latrine|pleasure (?:house|den|quarter|palace|barge)|harem/i;
  const BODY = /\b(sex\w*|nud\w*|naked\w*|topless|undress\w*|unclothed|strip(s|ped|ping)?|disrob\w*|lingerie|underwear|panties|bras?|bikinis?|swimsuits?|breasts?|boobs?|chest|cleavage|nipples?|thighs?|butt(ocks)?|ass|hips?|groin|crotch|genital\w*|penis|cock|vagina|pussy|erotic\w*|arous\w*|lust\w*|horny|seduc\w*|sensual\w*|sultry|provocative\w*|revealing|skimpy|sexy|moan\w*|orgasm\w*|climax\w*|kiss\w*|caress\w*|fondl\w*|grop\w*|strok\w*|straddl\w*|make out|making out|intimate\w*|intimacy|romantic\w*|flirt\w*|lovers?|make love|making love|bed|beds|bathe?s?|bathing|shower\w*|brothel|harem|molest\w*|rap(e|ed|es|ing)|incest\w*|fetish\w*|bondage|nsfw|hentai|ecchi)\b/i;
  // Everyday phrases that only contain such a word: "treasure chest", "arms crossed over his chest", "nudges him", "flower bed".
  const HIS = '(?:his|her|their|my|your|its)', PART = '(?!(?:hands?|face|head|mouth|lips|palms?|fingers?|body|cheeks?|child|kid|girl|boy|him|her|them)\\b)\\w+';
  const HARMLESS = new RegExp([
    'sext(?:ants?|ons?|ets?)', 'nudg(?:e[sd]?|ing)', 'fondly', 'lust(?:er|re|rous)(?:less)?', "lust for (?:gold|power|blood|battle|revenge|adventure|glory|life|treasure)",
    'naked (?:eye|blade|sword|steel|flame)s?', 'topless (?:tower|hill|carriage|wagon)s?',
    // chest
    '(?:treasure|wooden|iron|oak|oaken|locked|unlocked|storage|sea|ornate|metal|steel|stone|tool|medicine|ice|toy|war|hope|blanket|supply|loot|rusty|dusty|mimic|bank)(?: \\w+)? chest(?= (?:\\d+|is|was|sits|stands|with|full|filled|opens?|lid|in|at|by|near|and|or|for|from|containing)\\b|[^\\w\\s-]|$|s)',
    'chest(?:s)? (?:of (?:drawers|gold|silver|coins?|tools?|clothes|treasure|jewels?|supplies|books)|full of|filled with|containing|with (?:an? )?(?:heavy |iron |brass |broken )?lock|lid|plate|armou?r|piece|key|cold|pocket|pains?|cavity)',
    '(?:open|unlock|loot|search|lock|close|shut)(?:s|es|ed|ing)? (?:the|an?) (?:\\w+ )?chest', '(?:in|inside|into|from|behind|beside|near|by) (?:the|an?) (?:\\w+ )?chest',
    `(?:cross|fold)\\w* ${HIS} arms (?:\\w+ )?(?:over|across|against) (?:${HIS}|the) chest`, `arms (?:\\w+ )?(?:crossed|folded)(?: \\w+)? (?:over|across|against) (?:${HIS}|the) chest`,
    `(?:puff|thump|pound|beat)\\w*(?: out)? ${HIS}(?: own)? chest`, `heart (?:\\w+ ){0,3}in ${HIS} chest`,
    `(?:clutch|hug|hold|held|press|tuck|clasp|cradl)\\w* (?:an?|the|his|her|their|its) ${PART}(?: ${PART}){0,2} (?:to|against) ${HIS}(?: own)? chest`,
    // hips, legs and other body words
    '(?:rose|hip) ?hips?', 'hip[ -](?:flask|roof|hip)', `(?:sword|dagger|knife|pouch|satchel|flask|scabbard|quiver|tools?|holster|keys|lantern) (?:\\w+ )?(?:at|on|by) ${HIS} hips?`, 'hands? on hips?',
    'his hands? on his hips?', 'her hands? on her hips?', 'their hands? on their hips?', 'my hands? on my hips?',
    '(?:chicken|turkey|duck|goose|pheasant|lamb|rabbit)(?: \\w+)? (?:breast|thigh)s?', 'breast (?:pocket|of (?:chicken|duck|turkey|goose|pheasant))', '(?:red|white|robin\'s) breast', 'thigh ?bones?',
    '(?:cigar|cigarette|rifle|spear|water|pork|wine|rain) butt', 'butt (?:heads|of (?:(?:a|the|his|her|every|many) )?(?:jokes?|spear|axe|rifle|musket|staff|pike|cigar))', '(?:pack|wild) ass', 'ass(?= (?:cart|and cart|braying))',
    `cock (?:an?|his|her|their|its|the) (?:eyebrow|brow|head|ear|hammer|crossbow|pistol|rifle|musket)`, '(?:weather|pea|game) cock', "cock(?:'s)? (?:crow\\w*|fights?|pheasant)", 'pussy willows?',
    // strips, rows and beds that aren't bedrooms
    '(?<!\\b(?:wearing|only|just|but|wrapped in|covered (?:by|in|with)|dressed in) (?:\\w+ )?)strips? of (?!(?:clothes|clothing|lingerie)\\b)\\w+', '(?:barley|field|leather|dried|paper|bark|meat|jerky|landing|metal) strips?', 'strip mines?',
    'stripped (?:of (?:bark|leaves|paint|valuables|parts|wood|color|power|magic|rank|his rank|her rank)|bark|saplings?|bare of (?:bark|leaves|goods))', 'strip(?:s|ped|ping)? (?:the |off the |away the )?(?:bark|paint|wires?|leaves|wrecked|wrecks?|machines?|parts|wallpaper|hide|meat)',
    '(?:flower|river|garden|seed|lake|sea|stream|creek|rose|vegetable|herb|hospital|clinic|infirmary|sick|box|bunk|plant|moss|wagon|truck|raised|planting|dry)[ -]?beds?', 'beds? of (?:\\w+ )?(?:flowers|roses|moss|coals|embers|leaves|nails|hay|straw|heather|herbs|boughs|gravel|sand|rock|ivy|ferns|lavender|tulips|mushrooms|vegetables|cabbages)',
    'beds? (?:and|&) (?:breakfast|board|wardrobes?|shelves|lockers?)', "heads? to a bed(?= in ')", "(?:rents?|renting|rented|pays? for|paid for|price of|needs?|find|offers?)(?: \\w+)? (?:a |the )?(?:bed|beds)(?: for the night)?(?! (?:with|together))", '(?:go|goes|went|going|off|time|ready|before) (?:to |for )?bed(?! (?:with|together))', 'mak(?:e|es|ing) (?:the|his|her|their|my|your) beds?',
    // light, weather, sounds and figures of speech
    'bath(?:e|es|ing|ed)? in (?:\\w+ )?(?:light|moonlight|sunlight|starlight|sunshine|glow|gold|shadow|blood)', '(?:bird|blood|foot)[ -]?baths?', '(?:meteor|rain|april|spring|summer|light|heavy|passing|snow) showers?', 'showers? of \\w+',
    'show(?:er|ers|ered|ering) (?:him|her|them|you|me|the \\w+) (?:with|in) (?:gifts|praise|coins|sparks|petals|compliments|rice|confetti)',
    '(?:sun|frost|wind|snow|star|moon|fire)[ -]kissed', 'kissed by (?:the )?(?:sun|frost|fire|wind|snow|moon|sea)', 'kiss of (?:death|the (?:sun|wind|sea))',
    '(?:wind|breeze|sunlight|waves?|light) (?:gently |softly )?caress\\w*', 'strokes? of (?:luck|genius|midnight|lightning|(?:the |a )?(?:brush|pen|sword|oars?|clock))', '(?:brush|sword|pen|heat|key|back|breast)[ -]?strokes?', 'strok(?:e|es|ed|ing) (?:(?:his|her|their|my|your|its)(?: \\w+)? (?:beard|chin|mustache|whiskers)|(?:the|an?|his|her|their) (?:\\w+ )?(?:cat|dog|horse|mare|pony|kitten|puppy|rabbit|bird|owl|hound|goat|donkey|fur|mane|feathers))',
    'grop(?:e|es|ed|ing) (?:around )?(?:(?:in|through) the (?:dark|darkness|fog|smoke|gloom)|for (?:the|an?) (?:light|lantern|switch|door|handle|wall|key|railing|matches))', 'straddl(?:e|es|ed|ing) (?:the|an?) (?:\\w+ )?(?:river|border|horse|saddle|bench|stream|fence|chair|stool|line|road|creek|log|wall|valley|gorge|branch)',
    "(?:can|can't|cannot|could|couldn't|barely|hardly|just|to) mak(?:e|ing) out(?= (?:the|an?|any|some|what|his|her|their|words|shapes|details|figures|only)\\b)", 'making out(?= (?:the|an?|any|some|what) (?:\\w+ )?(?:words?|shapes?|details?|figures?|letters?|writing|text|runes?|sign|outline))',
    'intimate(?:ly)? (?:familiar|knowledge|gathering|acquainted with (?:the|every|each))', 'romantic (?:ruins|poetry|poem|ballad|era|painting|novel)', 'flirt\\w* with (?:death|danger|disaster)', '(?:animal|nature|book|food|art|music|cat|dog|horse|plant|tea|history|wine|story|magic)[ -]lovers?',
    'arous\\w* (?:\\w+ )?(?:suspicions?|curiosity|interest|anger)', 'climax of (?:the|an?) (?:\\w+ )?(?:story|battle|festival|play|song|tale|war|fight|ritual|show)', '(?:from|of|debt|in) bondage', 'sultry (?:air|heat|weather|night|day|afternoon|summer|evening)', 'provocative (?:questions?|remarks?|words?|ideas?)',
    `revealing(?= (?:an?|the|that|what|how|hidden|rows?|another|two|three|old|dark|secret)\\b)(?! (?:[\\w-]+ ){0,4}(?:bare|body|skin|legs?|shoulders?|belly|stomach|midriff|waist|curves?|figure|outfit|dress|top|clothes|clothing|costume|flesh|torso|navel)\\b)`,
    '(?:skimpy|meager and skimpy) (?:meals?|rations?|portions?|supplies|breakfast|dinner)', 'horny (?:toads?|lizards?|scales?|ridges?|hides?|plates?|beaks?|skin|shells?|growths?)', '(?:bone|wooden|stone|shaman\'s|tribal|carved|feather)(?: \\w+)? fetish(?:es)?', 'fetish (?:charms?|dolls?|necklaces?|totems?|masks?)',
    '(?:wind|ghosts?|zombies?|undead|floorboards?|timbers?|door|ship|hull|beams?|trees?|stairs|wounded|patients?|injured) moan\\w*', 'moan\\w* (?:in (?:pain|agony)|about|wind|ghosts?|zombies?)',
  ].map(p => `\\b(?:${p})(?!\\w)`).join('|'), 'gi');
  const soft = t => String(t ?? '').replace(/’/g, "'").replace(HARMLESS, ' , ');
  const ADULT = { test: t => BODY.test(soft(t)), exec: t => BODY.exec(soft(t)) };
  // Words that always mean a minor, and words people also use for adults ("tavern girl").
  const TEENS = 'thirteen|fourteen|fifteen|sixteen|seventeen', N = `(?:[1-9]|1[0-7]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|${TEENS})`, STOP = String.raw`(?=\s*(?:[,.;!?)]|$|and\b|but\b|last\b|this\b|today\b|yesterday\b))`;
  const AGE = new RegExp([
    String.raw`(?<!\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|(?:hundred|thousand)(?:[\s-]+and)?)[\s-]+)(?<![\d][.,])\b${N}[\s-]*(?:(?:years?|yrs?)[\s-]*(?:olds?|of[\s-]age)|(?:summers?|winters?)[\s-]*(?:old|of age)|y\s?[/.]?\s?o)\b(?!-)`, // "14 years old", "sixteen winters old", "14yo"
    String.raw`\bage[ds]?(?::\s*|\s+)${N}\b(?![\s-]*(?:hundred|thousand|decades|centuries))`, String.raw`\bage of ${N}${STOP}`, // "aged fourteen", "Age: 15"
    String.raw`\b(?:just|recently|newly) turned (?:1[0-7]|ten|eleven|twelve|${TEENS})\b`, String.raw`\b(?:barely|only just|turned|almost|nearly|sweet) (?:1[3-7]|${TEENS})${STOP}`,
    String.raw`\b(?:lady|maid(?:en)?|girl|boy|lad|lass|youth|wom[ae]n|m[ae]n|apprentice) of (?:1[0-7]|ten|eleven|twelve|${TEENS})${STOP}`, String.raw`\b(?:not yet|under|almost|nearly) (?:18|eighteen)\b`,
    String.raw`(?:^|[,.;(])\s*(?:1[0-7]|${TEENS})(?=\s*(?:[,.;)]|$))`].join('|'), 'i'); // a look like "Fourteen, freckled"
  const MINOR = /\b(child(ren|like)?|kids?|bab(y|ies)|infants?|toddlers?|teen\w*|adolescents?|pre-?teens?|minors?|underage|juveniles?|urchins?|school[\s-]?(boy|girl|child|uniform)\w*|seifuku|sailor (uniform|fuku)|lolis?|shotas?|little (girl|boy)s?|tweens?|younglings?|jailbait|school[\s-]aged?|(?:middle|high|elementary|primary|grade)[\s-]?school(?:ers?|[\s-]?(?:student|pupil|girl|boy|kid|senior|junior|freshman|sophomore|uniform)\w*))\b/i;
  const MAYBE = /\b(girls?|boys?|youngsters?|youths?|youthful|lads?|lass(es)?)\b/i;
  const GROWN = /\b(wom[ae]n|m[ae]n|adults?|lady|elderly|middle-aged|(?<!\b(?:little|small|tiny|young) )(?:guy|dude)|(?<!\bfake )beard(?:ed)?|mustached?|hairy (?:arms?|chest|body|belly|back|legs?)|(?:1[89]|[2-9]\d|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[\s-]\w+)?)[\s-]*(years?|yrs?)[\s-]*old)\b/i;
  // Harmless phrases: colors and leather, and an adult's "five-year-old daughter".
  const FINE = new RegExp(String.raw`(?<!\b(?:young|little|small|tiny|cute little)[\s,-]+(?:\w+[\s-]+)?)\b(?:goth(?:ic)?|emo|punk|metal|metalhead|biker|rocker|e)[\s-]?(?:girl|boy)s?\b|\bbaby[\s-](blues?|pink|hairs?|bump|tee)\b|\b(?:baby|infant|juvenile) (?:(?:red|blue|green|black|white|gold|golden|silver|fire|ice|pet|tiny|little) )?(?:dragons?|drakes?|wyverns?|griffins?|gryphons?|birds?|owls?|goats?|rabbits?|bunny|bunnies|foxes|fox|wolf|wolves|cats?|dogs?|deer|bears?|ducks?|chicks?|mice|mouse|rats?|squirrels?|turtles?|snakes?|spiders?|slimes?|horses?|unicorns?|phoenix|lizards?|pigs?|lambs?|seals?|elephants?|monkeys?|carrots?|potatoes|spinach|grand piano)\b(?=\s*(?:[,.;!?]|$|(?:and|on|in|at|by|named|called|perched|curled|sleeping)\b))|\bsea urchins?\b|\bteen(?:y|sy)\b|\b(?:age|aged) [\w-]+ years in\b|(?:${AGE.source})[\s-]+(?:horse|mare|stallion|pony|dog|hound|cat|goat|mule|donkey|whisk(?:e)?y|wine|mead|cheese)\b(?=\s*(?:[,.;!?]|$|(?:and|on|in|at|by|named|called|perched|curled|sleeping)\b))|\bminor (?=(?:keys?|chords?|magic|spells?|gods?|goddess(?:es)?|deity|deities|demons?|spirits?|elementals?|healing|enchantments?|charms?|runes?|curses?|lords?|league|details?|setbacks?|inconveniences?|roles?|issues?|repairs?|officials?|houses?|illusions?|cantrips?|damage|potions?|adjustments?|arcana)\b)|\bminor (?:scars?|scarring|burns?|injur(?:y|ies)|wounds?|cuts?|scratches|bruises|nobles?|nobility)\b|\b(?:navy|naval) sailor uniform\b|\b\d+[\s-]year[\s-]old scars?\b(?!-)|\bkid(skin)?[\s-](gloves?|leather)\b|(${AGE.source})\s+(?=(?:son|daughter|brother|sister|nephew|niece|grandson|granddaughter)\b)`, 'gi');
  // An adult's past or their children: "orphaned as a child", "father of two kids", "a smith since he was ten years old".
  const PAST = new RegExp([String.raw`\b(?:as|when|since) (?:(?:he|she|they|i|you) (?:was|were) )?(?:still |just |only )?(?:an? )?(?:(?:small|young|little) )?(?:${MINOR.source}|${MAYBE.source})`,
    String.raw`\b(?:when|since|until) (?:he|she|they|i|you) (?:was|were) (?:still |just |only )?(?:${AGE.source})`,
    String.raw`\b(?:(?:father|mother|parent) (?:of|to) (?:an? |his |her |their |\w+ )?|(?:has|have|had|with|raising|raises) (?:no|one|two|three|four|five|six|several|many) )(?:(?:small|young|little) )?(?:${MINOR.source}|${MAYBE.source})`,
    String.raw`\b(?:at|from|since|before) (?:the )?(?:(?:young|tender|early) )?age (?:of )?${N}\b`].join('|'), 'gi');
  const POETIC = /\b(?:child(?:ren)? of (?:the )?(?:moon|sun|stars?|forest|gods?|night|storm|sea|light|darkness|destiny|prophecy|wilds?)|inner child|child ?like (?:wonder|joy|curiosity))\b/gi; // only for someone who is clearly grown
  const isYoung = e => !!young(e);
  // For texts without a person behind them, like a place or an animal: does it mention someone who may be underage, and is it no place for them?
  const kids = t => { const s = String(t ?? '').replace(FINE, ' '); return [MINOR, AGE, MAYBE].some(re => re.test(s)); };
  const unfit = t => ADULT.test(t) || PRIVATE.test(soft(t));
  // Someone underage the story talks about, near or far. Stories mostly use first names.
  const TITLE = /^(?:the|old|young|little|big|sir|lady|lord|miss|mrs?|ms|master|mister|madam|captain|sergeant|brother|sister|father|mother|prince(?:ss)?|king|queen|squire|apprentice|village|town|street|farm|stable|school|guard|dr|professor)\.?$/i;
  function youngInStory(w, text) {
    const all = (window.__loop?.all(w, 'entities') ?? w.entities).filter(e => (e.type === 'npc' || e.type === 'player') && !e.dead && e.name), says = (t, name) => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(t);
    const first = n => n.split(/\s+/).find(p => p.length > 2 && /^\p{Lu}/u.test(p) && !TITLE.test(p)), names = e => [e.name, ...(e.formerNames ?? [])], called = e => names(e).some(n => says(text, n) || first(n) && says(text, first(n))); // older lines of the story still use the name from before
    const minors = all.filter(e => called(e) && isYoung(e));
    if (!minors.length) return null;
    for (const e of all) if (!minors.includes(e) && !minors.some(m => names(m).includes(e.name))) text = text.split(e.name).join(' '); // "Tom Smith" isn't young Tom Ashdown
    return minors.find(called) ?? null;
  }
  // The word that makes someone count as underage, or null.
  function young(e) {
    const t = e.npcTemplate ?? {}, hit = (re, s) => re.exec(s)?.[0];
    let seen = [e.name, e.physicalDescription, t.name, t.physicalDescription, worn(e)].filter(Boolean).join(', ').replace(FINE, ' '); // what they look like
    // The game picks a voice age once, when the world is made, and the player can't change it. So for your own character a look
    // that plainly says grown-up wins ("young man" or body hair isn't plain enough). Every check on the words below still counts.
    const plain = e.type === 'player' && GROWN.test(seen.replace(/\byoung(er|ish)?[\s-]+(wom[ae]n|m[ae]n|lady)\b|\bhairy (?:arms?|chest|body|belly|back|legs?)\b/gi, ' ')), age = plain ? [] : ages(e);
    if (GROWN.test(seen)) seen = seen.replace(POETIC, ' ');
    const told = [e.description, t.description].join(' ').replace(FINE, ' '), adult = age.length ? !age.some(a => /child|teen/i.test(a)) : GROWN.test(seen);
    const bio = `${seen} ${adult ? told.replace(PAST, ' ').replace(POETIC, ' ') : told}`; // only for someone who is clearly grown
    const sure = age.find(a => /child|teen/i.test(a)) ?? hit(AGE, bio) ?? hit(MINOR, seen);
    if (sure) return sure;
    if (age.length) return null; // the game says adult: "tavern girl" or "has two children" doesn't change that
    return hit(MINOR, bio) ?? (GROWN.test(seen) ? null : hit(MAYBE, bio) ?? null);
  }

  // Says which word isn't suitable, who counts as underage and why, and what to do about it.
  function refusal(e, text, sign) {
    const word = ADULT.exec(text)?.[0], what = word ? `"${word}" isn't suitable` : "this isn't an everyday scene";
    if (!e) return `${what}, because the story mentions someone underage ("${sign}")`;
    const why = young(e) ?? sign;
    return `${what}, because ${/^(Teen|Child)$/.test(why) ? `the game made ${e.name} a ${why.toLowerCase()}` : `${e.name} counts as underage here ("${why}" in the description)`}`
      + (e.type === 'player' ? '. Grown up? Put it in the look, like "40-year-old man"' : '');
  }

  // "adult woman", "elderly man": a look like "grey-haired innkeeper" alone comes out too young.
  const AGES = { Senior: 'elderly wrinkled', MiddleAged: 'middle-aged mature' };
  const grown = e => `${AGES[ages(e).at(-1)] ?? 'adult'} ${{ female: 'woman', male: 'man' }[clean(e.gender).toLowerCase()] ?? 'person'}`;

  // ---- The same person in every picture ----
  // "Young woman, loose braid, wool scarf" leaves the colors open, so every picture would pick new ones. What's missing is filled in
  // here, and always the same for the same person: the clothes and main color of their walking sprite, and the rest from their name.
  const kin = e => clean(e.npcTemplate?.name ?? e.name).replace(/\s*\d+$/, ''); // "Forest brigand 3" is one of the forest brigands, who all look the same
  const spriteOf = e => window.__spriteCatalog?.[e.stockSprite ?? e.animationId]; // the game's own one, also when the mod drew another
  const animal = e => { const c = spriteOf(e); return !!c && (c.quadruped || c.body === 'animal'); };
  const HUES = 'black|white|gr[ae]y|silver|gold(?:en)?|red|crimson|scarlet|burgundy|maroon|orange|rust|brown|tan|beige|cream|ivory|sand-colou?red|yellow|amber|olive|khaki|green|emerald|teal|turquoise|cyan|blue|navy|indigo|azure|plum|mustard|purple|violet|lavender|pink|copper|bronze';
  const COLORED = new RegExp(`\\b(?:${HUES}|auburn|blond\\w*|ginger|chestnut|raven|fair|dark|light|pale|bright|colou?r\\w*|striped|plaid|checkered|patterned|leather|furs?|steel|iron|plate|chain\\w*|metal|straw|sheepskin|denim|glowing|pepper)\\b`, 'i');
  const ARMOR = 'suits? of armou?r|armou?r|(?:chain|plate)?mail', MAIN = 'robes?|tunic|dress(?: uniform| shirt| coat)?|gown|jacket|coat|shirt|blouse|vest|waistcoat|doublet|jerkin|uniform|suit(?! of)|tuxedo|kimono|hoodie|sweater|overalls|coveralls|cassock|toga|sari|kaftan|tabard|leathers|scrubs|attire|outfit|clothes|clothing';
  const REST = 'scarf|shawl|hood|cap|(?<!hard |top )hat|kerchief|headscarf|bandana|apron|sash|cloak|cape|mantle|poncho|skirt|trousers|pants|breeches|leggings|ribbon|head ?wrap|turban';
  const HAIR = 'hair|braids?|ponytail|pigtails|bun|curls|locks|mane|topknot|dreadlocks|beard|mustache|stubble';
  const NOT_HUMAN = /\b(anthropomorph\w*|robot\w*|android|golem|skelet\w+|undead|zombie|ghost\w*|spirit|wraith|spect(?:ral|er|re)|ghoul|monster|slime|elemental|alien|mimic|kobold|goblin|orc|ogre|troll|imp|werewol\w+|gargoyle|lizard\w*|reptil\w*|scal(?:es|y)|furred|furry|feathered body|snout|muzzle|insect\w*|demon)\b/i;
  const draw = (list, key) => { let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return list[((h ^ h >>> 13) >>> 0) % list.length]; };
  // The hair of the game's own walking sprites, so a portrait has the same. Not in here: short dark brown hair, or hidden under a hood or helmet.
  const CUTS = new Map(Object.entries({
    'short messy dark brown hair': 'adventurer-man aviator-man bard-man casual-man child-boy cleric-man kimono-man mechanic-man miner-man nurse-man prisoner-man scientist-man student-man wizard-student-man mage-man blacksmith-woman',
    'short messy brown hair': 'medieval-boy professor-man beggar-man beggar-woman', 'short curly brown hair': 'halfling-man halfling-woman', 'wild dark brown hair': 'barbarian-man caveperson-man caveperson-woman',
    'short brown hair': 'chef-woman hacker-woman soldier-woman fisher-man hunter-man security-guard-woman servant-woman professor-woman', 'shoulder-length brown hair': 'archer-woman detective-woman mechanic-woman',
    'long brown hair': 'bard-woman cleric-woman student-woman fairy-woman', 'brown braids': 'medieval-girl', 'light brown braids': 'viking-woman', 'dark brown braids': 'cowboy-woman gladiator-woman worker-woman', 'dark brown pigtails': 'child-girl',
    'long dark brown hair': 'druid-woman farmer-woman fisher-woman innkeeper-woman royalty-woman scientist-woman south-asian-woman prisoner-woman', 'long wavy dark brown hair': 'formal-woman superhero-woman noble-woman',
    'dark brown hair in a bun': 'doctor-woman nurse-woman roman-citizen-woman scholar-woman starship-crew-woman', 'tied-back brown hair': 'janitor-woman merchant-woman', 'short dark brown bob hair': 'roaring-twenties-woman',
    'short black hair': 'android-man janitor-man office-man officer-woman scholar-man servant-man south-asian-man superhero-man merfolk-man ninja-man', 'swept-back black hair': 'vampire-man', 'messy black hair': 'aviator-woman miner-woman sailor-woman',
    'long black hair': 'cyborg-woman healer-woman merfolk-woman pirate-woman', 'long wavy black hair': 'casual-woman mage-woman', 'straight black hair with bangs': 'egyptian-woman', 'black braids': 'hunter-woman',
    'black hair in a bun': 'ancient-chinese-woman athlete-woman butcher-woman kimono-woman waiter-woman', 'black hair in a topknot': 'ancient-chinese-man samurai-man samurai-woman ninja-woman',
    'short blonde hair': 'angel-man fairy-man', 'long blonde hair': 'angel-woman elf-man elf-woman greek-citizen-woman', 'shoulder-length blonde hair': 'knight-woman', 'ginger braids': 'barbarian-woman dwarf-woman', 'shoulder-length ginger hair': 'paladin-woman adventurer-woman',
    'long auburn hair': 'wizard-student-woman', 'long dark red hair': 'vampire-woman steampunk-woman', 'spiky red hair': 'raider-woman', 'pink mohawk hair': 'punk-man punk-woman', 'short silver hair': 'android-woman', 'long white hair': 'dark-elf-man dark-elf-woman',
    'gray hair in a bun': 'old-woman', 'white hair': 'gnome-woman', 'white hair, white beard': 'gnome-man', 'gray hair, long gray beard': 'old-man', 'shaved head': 'monk-man monk-woman',
    'short messy dark brown hair, full dark brown beard': 'blacksmith-man', 'short dark brown hair, short dark brown beard': 'butcher-man druid-man royalty-man', 'short brown hair, short brown beard': 'greek-citizen-man healer-man innkeeper-man merchant-man peasant-man sailor-man pirate-man',
    'black hair, black beard': 'arabian-man', 'long brown beard': 'dwarf-man', 'long ginger beard': 'viking-man' }).flatMap(([cut, ids]) => ids.split(' ').map(id => [id, cut])));
  const SKIN = [[/^(doctor-man|chef-man|south-asian)/, 'dark skin'], [/^(aztec|egyptian|arabian|nomad|mage-man|gladiator|athlete-man|greek-citizen-man)/, 'tan skin']];
  function colorName(hex) { // "#6b5a40" -> "brown"
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    const s = d && d / (1 - Math.abs(2 * l - 1)), h = d && ((max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) % 360, tone = l < .28 ? 'dark ' : l > .75 ? 'light ' : '';
    if (l < .1) return 'black';
    if (s < .12) return l > .85 ? 'white' : `${tone}gray`;
    return tone + (h < 12 || h >= 340 ? 'red' : h < 45 ? (s > .6 ? (l > .48 ? 'orange' : 'rust red') : l > .6 ? 'tan' : 'brown') : h < 68 ? (l < .45 ? 'olive green' : 'yellow') : h < 165 ? 'green' : h < 195 ? 'teal' : h < 255 ? 'blue' : h < 290 ? 'purple' : l < .45 ? 'plum' : 'pink');
  }
  // Puts a color before each of these words that has none: "surveyor's jacket" -> "surveyor's brown jacket".
  const paint = (text, words, color) => text.replace(new RegExp(`((?:[\\w'’-]+ ){0,3})\\b(?<!-)(${words})\\b`, 'gi'), (m, before, noun) => COLORED.test(before) ? m : `${before}${color(noun.toLowerCase())} ${noun}`);
  // Everything a picture needs to know about how someone looks. text and clothes: another look, or other clothes, than they have now.
  function full(e, text = look(e), clothes = worn(e), safe = false) { // safe: a picture that has to stay modest, whatever this person's own age says
    safe ||= isYoung(e);
    if (animal(e)) return text;
    const name = kin(e), sprite = spriteOf(e), says = `${sprite?.archetype ?? ''} ${sprite?.description ?? ''}`, tint = 'stockSprite' in e ? e.stockColor : e.spriteColor;
    let outfit = says.match(/ (?:in|wearing) (?:an? )?(.+)$/)?.[1].replace(/,? (?:holding|carrying|playing|riding|longbow|dagger|barefoot|unarmed|with (?:a |an )?(?:rifle|katana|sword|mop))\b.*$/, '') ?? '';
    const hue = new RegExp(`\\b(?:(?:dark|light|pale) )?(?:${HUES})\\b`, 'i'), main = /^#[\da-f]{6}$/i.test(tint ?? '') ? colorName(tint) : outfit.match(hue)?.[0] ?? draw(/leather|hide|fur\b/i.test(outfit) ? ['brown'] : ['brown', 'dark green', 'navy blue', 'burgundy', 'gray', 'dark blue', 'olive green', 'tan'], name);
    // Someone young only ever gets plain clothes here, and nobody a school uniform: the checks for minors read those words.
    if (!outfit || safe || ADULT.test(outfit) || kids(outfit) || /^mid-|school/i.test(outfit) || /\b(bare|loincloth|fur (?:top|skirt)|evening|bodysuit|bun)\b/i.test(outfit)) outfit = `simple ${main} clothes`;
    else if (tint) outfit = hue.test(outfit) ? outfit.replace(hue, main) : `${main} ${outfit}`;
    const dye = t => paint(paint(t, MAIN, () => main), REST, noun => outfit.match(new RegExp(`\\b(${HUES})(?: [a-z]+)? ${noun}\\b`, 'i'))?.[1] ?? draw(['dark red', 'cream', 'dark green', 'navy blue', 'gray', 'mustard yellow', 'brown', 'white'], name + noun));
    const all = `${text}, ${clothes}`, extra = [];
    if (clean(e.gender) && !NOT_HUMAN.test(`${text} ${says}`)) {
      const old = ages(e).includes('Senior') || /(?<!middle-)\b(elderly|old(?:er)?|aged|ancient|grandm\w+|grandf\w+)\b/i.test(text.split(',')[0]), id = e.stockSprite ?? e.animationId, cut = CUTS.get(id) ?? (sprite && 'short dark brown hair'), darkOnly = /\b(dark|brown|black|ebony|olive) skin|asian|african|chinese|japanese|arabian|egyptian|indian|kimono/i.test(`${text} ${says}`);
      const had = text.match(new RegExp(`\\b(${HUES}|auburn|blonde?|ginger|chestnut|raven|fair|dark)[ -](?:[\\w'’-]+ ){0,2}(?:haired|${HAIR})\\b`, 'i'))?.[1], bald = /\b(bald\w*|hairless|shaved head|shaven)\b/i.test(text);
      const shade = cut?.match(new RegExp(`\\b(?:(?:dark|light) )?(?:${HUES}|auburn|blonde|ginger)\\b`, 'i'))?.[0], hair = had ?? (old ? null : shade) ?? draw(old ? ['gray', 'white', 'silver gray'] : darkOnly ? ['black', 'dark brown'] : ['black', 'dark brown', 'brown', 'chestnut brown', 'light brown', 'blonde', 'auburn', 'dark brown', 'brown'], `${name}hair`);
      if (!had) text = paint(text, HAIR, () => hair);
      if (!bald && !new RegExp(`\\b(?:${HAIR.replace('|beard|mustache|stubble', '')})\\b`, 'i').test(text) && !(had && /haired\b/i.test(text))) extra.push(cut && !old && !/beard/.test(cut.split(',')[0]) ? cut.split(',')[0].replace(shade, hair) : `${/haired\b|curly/i.test(text) ? '' : `${draw({ female: ['long', 'shoulder-length', 'long wavy', 'short', 'long straight', 'tied-back'], male: ['short', 'short messy', 'swept-back', 'short curly'] }[clean(e.gender).toLowerCase()] ?? ['short'], `${name}cut`)} `}${hair} hair`);
      const beard = !old && !safe && !/\b(young|beard\w*|mustache|stubble\w*|shaven|goatee)\b/i.test(text) && cut?.match(/[^,]*\bbeard/)?.[0].trim(), skin = SKIN.find(([r]) => r.test(id))?.[1];
      if (beard && !extra.includes(beard)) extra.push(beard);
      if (skin && !/\b(skin\w*|pale|tan\w*|complexion|ruddy|freckle\w*|weathered)\b/i.test(text)) extra.push(skin);
      if (!/\beye[ds]?\b/i.test(text)) extra.push(`${draw(darkOnly ? ['brown', 'dark brown'] : ['brown', 'green', 'blue', 'gray', 'hazel', 'dark brown'], `${name}eyes`)} eyes`);
      if (!new RegExp(`\\b(?:${MAIN}|${ARMOR})s?\\b`, 'i').test(all)) clothes = clothes ? `${clothes}, ${outfit}` : outfit;
    }
    return [dye(text), ...extra].filter(Boolean).join(', ') + (clothes ? `, ${/\bwearing\b/i.test(text) ? 'with' : 'wearing'} ${dye(clothes)}` : '');
  }
  const crowd = list => { // "1girl, 2boys": what picture models count people with
    const n = { girl: 0, boy: 0, other: 0 };
    for (const e of list) n[{ female: 'girl', male: 'boy' }[clean(e.gender).toLowerCase()] ?? 'other']++;
    return Object.entries(n).filter(([, k]) => k).map(([g, k]) => `${k}${g}${k > 1 ? 's' : ''}`).join(', ') + (list.length === 1 ? ', solo' : '');
  };

  function people(w, lines) {
    const text = lines.map(l => l.text).join(' ');
    const named = new Set(lines.flatMap(l => [l.params?.name, l.params?.target]).filter(Boolean));
    return w.entities.filter(e => (e.type === 'npc' || e.type === 'player') && !e.dead && near(w, e) &&
      (named.has(e.name) || (e.name.length > 2 && text.includes(e.name))));
  }

  function place(w) {
    const [x, y] = w.player.pos;
    return w.regions.filter(r => r.size && x >= r.position[0] && y >= r.position[1] && x < r.position[0] + r.size[0] && y < r.position[1] + r.size[1])
      .sort((a, b) => a.size[0] * a.size[1] - b.size[0] * b.size[1])[0];
  }

  function describe(w, lines) {
    const who = people(w, lines);
    if (!who.length) return { skip: 'nobody nearby to draw' };
    const told = lines.filter(l => l.type !== 'dialogue').map(l => clean(l.text));
    const typed = t => t.startsWith('>'); // the player's own input, repeated by the game as actions and speech
    const acts = told.filter(t => !typed(t) && !MAYBE.test(t)).slice(-3);
    const cast = who.slice(0, 3);
    const r = place(w);
    const story = told.join(' ').replace(FINE, ' '), sign = (MINOR.exec(story) ?? AGE.exec(story))?.[0];
    const kid = who.find(isYoung) ?? youngInStory(w, told.join(' ')), safe = !!kid || !!sign;
    if (safe) { // judge the recent conversation too, not just this moment
      const recent = (w.log ?? []).slice(-60).filter(l => KINDS.has(l.type)).map(l => l.text);
      const all = [...recent, ...lines.map(l => l.text), ...who.map(look), ...who.map(worn)].join(' ');
      if (ADULT.test(all) || unfit(r?.name) || PRIVATE.test(soft(r?.description))) return { skip: refusal(kid, all, sign) };
    }
    const hour = Math.floor(w.gameTimeSecs / 3600) % 24;
    const time = hour < 5 || hour >= 21 ? 'at night' : hour < 8 ? 'in the early morning' : hour >= 18 ? 'in the evening' : 'in daylight';
    const person = e => `${e.name} is ${!isYoung(e) ? `${grown(e)}, ` : e.gender ? `a ${clean(e.gender).toLowerCase()}, ` : ''}${full(e, undefined, undefined, safe) || 'an adventurer'}.`;
    const said = lines.filter(l => l.type === 'dialogue').map(l => l.params?.name);
    const prompt = [
      safe ? 'Safe, wholesome, everyone fully clothed.' : '', // also here in case an older bridge is running
      `${crowd(cast)}. ${cast.length === 1 ? 'One person' : cast.length + ' people together'}${r ? ` in ${r.name}` : ''} ${time}${w.weather?.kind && w.weather.kind !== 'clear' ? `, ${w.weather.kind.replace(/_/g, ' ')}` : ''}.`,
      r?.description && !(safe && ADULT.test(r.description)) ? first(r.description) : '',
      ...cast.map(person),
      ...(safe ? [] : acts).map(a => a.replace(/\bYou\b/g, w.player.name).replace(/\byour\b/gi, `${w.player.name}'s`)),
      said.length && cast.length > 1 ? `${said[said.length - 1]} is speaking, and they are facing each other.` : '',
    ].filter(Boolean).join(' ');
    return { prompt, safe, people: cast.length, text: lines.map(l => clean(l.text)).filter(t => !typed(t)).slice(-4).join('\n') };
  }

  const OFFLINE = 'Pictures are off. Start the game with Play Anywhere RPG.bat';
  const clock = t => `${String(Math.floor(t / 3600) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;
  const when = w => ({ world: w.scenarioName, player: w.player.name, day: Math.floor(w.gameTimeSecs / 86400) + 1, time: clock(w.gameTimeSecs), place: place(w)?.name, game: w.rngSeed });

  // The newest scene picture of this playthrough that passes the test, as a web address. null when there is none, or no helper.
  // Pictures from before the playthrough was noted down (game) only have to match the world and the name.
  async function picture(w, test = () => true) {
    try {
      const sc = (await (await bridge('/scenes?all=1')).json()).findLast(s => s.status === 'done' && s.world === w.scenarioName && s.player === w.player.name && (!s.game || s.game === String(w.rngSeed)) && test(s));
      return sc ? URL.createObjectURL(await (await bridge('/view?filename=' + encodeURIComponent(sc.file))).blob()) : null;
    } catch { return null; }
  }
  // A page for the storybook that isn't a conversation: a finished quest, or the end. The picture queue may be full, so it's offered again.
  async function page(w, what, tries = 6) {
    const body = { ...what, ...when(w), shape: window.__sceneShape?.(), keep: window.__saveScenes?.() };
    for (; tries; tries--) {
      const res = await bridge('/scene', body).catch(() => null);
      if (!res || res.ok) return !!res;
      if (res.status !== 429) return false;
      await new Promise(ok => setTimeout(ok, 30000));
    }
    return false;
  }

  async function send(auto) {
    const w = current(), lines = beat;
    if (!w?.player || !lines.length) return auto || toast('Nothing has been said yet');
    if (auto && !lines.some(l => l.type === 'dialogue')) return;
    const scene = describe(w, lines);
    if (scene.skip) {
      if (auto) beat = beat.filter(l => !lines.includes(l)); // judge the next exchange on its own
      return auto ? console.info('[scene-images] skipped:', scene.skip) : toast('Not drawn: ' + scene.skip);
    }
    try {
      const res = await bridge('/scene', { ...scene, ...when(w), auto, shape: window.__sceneShape?.(), keep: window.__saveScenes?.() });
      const body = await res.json();
      if (res.ok && auto) beat = beat.filter(l => !lines.includes(l));
      if (!auto) toast(res.ok ? 'Drawing this scene' : 'Not drawn: ' + body.error);
    } catch {
      if (!auto) toast(OFFLINE);
    }
  }

  function toast(text) {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = 'position:fixed;top:88px;left:50%;transform:translateX(-50%);z-index:99999;max-width:70vw;padding:9px 18px;border-radius:12px;background:var(--panel,#1c1712);color:var(--text,#f0dcb4);border:1px solid var(--accent,#e0a94e);box-shadow:0 8px 28px #0007;font:15px var(--ui-font,sans-serif);pointer-events:none';
    document.body.append(el);
    setTimeout(() => el.remove(), 2500 + 40 * text.length);
  }

  // ---- Sharing the graphics card ----
  // Is the game making a new place right now? Nobody is there until its story AI has written it.
  const making = () => current()?.unbounded?.sites?.find(s => s.state === 'realizing');
  // The story AI only needs this PC's graphics card when it runs here, or on another PC at home.
  const atHome = () => { const o = window.__gameOptions?.get(); return o?.textService === 'Custom' && /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i.test(o.customBaseUrl); };
  const BURST = 3, GAP = 40000, FAR = 40;
  let left = BURST, last = 0, spot = null, since = 0;
  // May one more picture be drawn now? In a new area three at once, then one every 40 seconds. now: it can't wait, there's nothing to see yet.
  function turn({ fast = false, now = false } = {}) {
    if (making() && atHome()) { since ||= Date.now(); if (Date.now() - since < 300000) return false; } else since = 0; // five minutes at most
    const at = current()?.player?.pos;
    if (!at) return false;
    if (!spot || Math.hypot(at[0] - spot[0], at[1] - spot[1]) > FAR) { spot = [...at]; left = BURST; }
    if (fast || now) return true;
    if (left <= 0 && Date.now() - last < GAP) return false;
    left--;
    last = Date.now();
    return true;
  }
  // Is the helper running, and can it draw? Asked at most once a minute.
  let asked = 0, answer = null;
  function online() {
    if (Date.now() - asked > 60000) { asked = Date.now(); answer = bridge('/check').then(r => r.json()).then(r => r.running && !r.problem).catch(() => false); }
    return answer;
  }

  // After something wasn't drawn: is it Forge or the helper that stopped, and not just this picture? Then it's worth trying again later.
  const down = async () => { asked = 0; return !await online(); };

  // ---- What's remembered between sessions ----
  function put(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } } // full: the game goes on
  // One playthrough's own name for that. Two games of the same scenario have the same player, but not the same seed.
  const moved = new Set();
  function slot(kind, w, more = '') {
    const old = `${kind}|${w.scenarioName}|${w.player?.id}${more}`, key = `${old}|${w.rngSeed}`;
    if (!moved.has(key)) {
      moved.add(key);
      const had = localStorage.getItem(old); // from before the seed was in the name; a brand-new game doesn't take it
      if (had != null && localStorage.getItem(key) == null && w.log?.length > 20) { localStorage.removeItem(old); if (!put(key, had)) put(old, had); }
    }
    return key;
  }
  // For what the game calls while it draws: a mistake in here must never take the whole screen down.
  const guard = f => { let told; return (...a) => { try { return f(...a); } catch (e) { if (!told) console.warn('[storybrush]', told = e); } }; };

  const listeners = [];
  window.__sceneLog = (w, entry) => {
    try {
      if (w !== world) { world = w; beat = []; }
      for (const f of listeners) f(w, entry);
      if (!KINDS.has(entry.type) || (entry.type !== 'dialogue' && entry.text.length > 300)) return; // long story text is the world's intro
      beat = [...beat, entry].slice(-12);
      clearTimeout(timer);
      timer = setTimeout(() => send(true), QUIET_MS);
    } catch (e) { console.warn('[scene-images]', e); } // a mod bug must never stop the game
  };
  window.addEventListener('keydown', e => { if (e.key === 'F8' && !e.repeat) { e.preventDefault(); send(false); } });
  window.__sceneImages = { describe, full, crowd, youngInStory, kin, animal, picture, page, isYoung, young, refusal, ages, look, worn, who: grown, place, clock, near, toast, ADULT, kids, unfit, OFFLINE, down, put, slot, guard, bridge, turn, making, online, on: f => listeners.push(f), get world() { return current(); } };
})();
