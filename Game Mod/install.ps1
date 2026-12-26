param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath
$libs = @($steam) + ([regex]::Matches([IO.File]::ReadAllText("$steam\steamapps\libraryfolders.vdf"), '"path"\s+"([^"]+)"') | ForEach-Object { $_.Groups[1].Value -replace '\\\\', '\' })
$dist = $libs | ForEach-Object { "$_\steamapps\common\Anywhere RPG\resources\app\dist" } | Where-Object { Test-Path -LiteralPath "$_\index.html" } | Select-Object -First 1
if (-not $dist) { throw 'Could not find Anywhere RPG in your Steam libraries.' }
$utf8 = New-Object Text.UTF8Encoding $false
$html = [IO.File]::ReadAllText("$dist\index.html")
$bundle = Join-Path $dist ([regex]::Match($html, 'assets/index-[\w-]+\.js').Value)
$js = [IO.File]::ReadAllText($bundle)
$before = @{ $bundle = $js; "$dist\index.html" = $html }
function Save-Text($file, $text) {  # complete or not at all, so a crash or a full disk can't leave half a game file
  if ($before[$file] -ceq $text) { return }
  [IO.File]::WriteAllText("$file.new", $text, $utf8)
  [IO.File]::Replace("$file.new", $file, [NullString]::Value)
}
$call = 'globalThis.__sceneLog?.($2,$4),'
$files = 'scene-images.js', 'menu.js', 'rooms.js', 'moves.js', 'light.js', 'sprites.js', 'extras.js', 'looks.js', 'art.js', 'map.js', 'comfort.js', 'helper.js', 'first-person.js', 'editor.js', 'saves.js', 'bag.js', 'people.js', 'story.js', 'fight.js', 'classes.js', 'trade.js'
$tag = ($files | ForEach-Object { "<script defer src=`"./$_`"></script>" }) -join ''

# Both edits are undone by removing exactly what was added, so other mods' edits survive.
$html = [regex]::Replace($html, '<script (defer )?src="\./scene-images\.js"></script>(<script (defer )?src="\./[a-z-]+\.js"></script>)*\n    ', '')
$js = [regex]::Replace($js, 'globalThis\.__sceneLog\?\.\([\w$]+,[\w$]+\),', '')
$js = $js.Replace('globalThis.__spriteCatalog=', '')
$js = [regex]::Replace($js, 'globalThis\.__customSheets\?\.\[[\w$]+\]\?\?', '')
$js = [regex]::Replace($js, 'globalThis\.__propArt\?\.\([\w$]+,[\w$]+\)\?\?', '')
$js = [regex]::Replace($js, '\$\{globalThis\.__propKey\?\.\([\w$]+,[\w$]+\)\?\?""\}', '')
$js = [regex]::Replace($js, 'globalThis\.__artRead=[\w$]+;', '')
$js = [regex]::Replace($js, 'globalThis\.__(routine|pack)=[\w$]+;', '')
$js = $js.Replace('globalThis.__loadSave=', '').Replace('globalThis.__play=', '')
$js = [regex]::Replace($js, 'globalThis\.__bagOpen\?\.\(\{[^{}]*\}\);', '')
$js = [regex]::Replace($js, 'globalThis\.__bagSort(ed)?\?\.\(([\w$]+|[\w$]+\([\w$.]+,[\w$]+\))\)\?\?', '')
$js = [regex]::Replace($js, '\(globalThis\.__bagGroup\?\.\([\w$.]+,z=>[\w$]+\(z,[\w$]+\)\)\?\?([\w$]+\([\w$.]+,[\w$]+\))\)', '$1')
$js = [regex]::Replace($js, ',\.\.\.globalThis\.__bagMenu\?\.\([\w$]+\)\?\?\[\]', '')
$js = [regex]::Replace($js, '\(z=>z&&[\w$]+\.jsx\("div",\{className:"fb-note",children:z\}\)\)\(globalThis\.__bagNote\?\.\([\w$]+,[\w$]+\)\),', '')
$js = [regex]::Replace($js, '([\w$]+)\.label\?\?([\w$]+\(\1\.type\)\})', '$2')
$js = [regex]::Replace($js, 'globalThis\.__rpg=\{[^{}]*\};', '')
$js = [regex]::Replace($js, 'globalThis\.__cooldown\?\.\([\w$]+\)\?\?', '')
$js = [regex]::Replace($js, '\.pendingEvents\.some\(z=>!z\.sb\)\)return`', '.pendingEvents.length>0)return`')
$js = [regex]::Replace($js, 'globalThis\.__price\?\.\([\w$]+,[\w$]+,[01]\)\?\?', '')
$js = [regex]::Replace($js, 'globalThis\.__shop=[\w$]+;', '')
$js = [regex]::Replace($js, 'globalThis\.__traded\?\.\([\w$]+,[\w$]+,[\w$]+\);', '')
$js = [regex]::Replace($js, 'globalThis\.__stocked\?\.\([\w$]+,[\w$]+,[\w$]+\)\?\?', '')
$js = [regex]::Replace($js, '&&\(globalThis\.__close\?\.\([\w$]+,[\w$]+\)\?\?!0\)', '')
$js = [regex]::Replace($js, '\(z=>z&&([\w$]+\([\w$]+,[\w$]+,[\w$]+)\*z,([\w$]+)\*z(,[\w$]+,[\w$]+\))\)\(globalThis\.__turn\?\.\([\w$]+,[\w$]+,[\w$]+\)\?\?1\)', '$1,$2$3')
$js = [regex]::Replace($js, 'globalThis\.__prompt\?\.\([\w$]+,[\w$]+\)\?\?', '')
$js = [regex]::Replace($js, '[\w$]+=globalThis\.__bakeName\?\.\([\w$]+,[\w$]+\)\?\?[\w$]+;', '')
$js = [regex]::Replace($js, '\{const z=(await )?globalThis\.__relief\?\.\([\w$,]+\);if\(z!==void 0\)return z\}', '')
$js = [regex]::Replace($js, 'globalThis\.__art(Face|Perk)=[\w$]+;', '')
$js = [regex]::Replace($js, 'globalThis\.__artChanged=[\w$]+;', '')
$js = [regex]::Replace($js, 'globalThis\.__artUrl\?\.\([\w$]+(,1)?\)\?\?', '')
$js = [regex]::Replace($js, '\(globalThis\.__noOutline\?0:([\w$]+\(\)\.objectOutlineWidth)\)', '$1')
$js = [regex]::Replace($js, 'globalThis\.__mapView=\[[\w$,]+\];', '')
$js = [regex]::Replace($js, 'globalThis\.__mapFill\?\.\([\w$.]+\)\?\?', '')
$js = [regex]::Replace($js, '=!!globalThis\.__mapOwn', '=!1')
$js = [regex]::Replace($js, 'labels:!globalThis\.__mapOwn', 'labels:!0')
$js = [regex]::Replace($js, '\(globalThis\.__mapTile\?\.\([\w$]+,[\w$]+\),([\w$]+)\)', '$1')
$js = $js.Replace('globalThis.__mapFinds=', '')
$js = [regex]::Replace($js, 'globalThis\.__mapDraw\?\.\(\);', '')
$js = [regex]::Replace($js, '[\w$]+=globalThis\.__artWall\?\.\([\w$]+\)\?\?[\w$]+;', '')
$js = [regex]::Replace($js, 'if\(globalThis\.__bubble\?\.\([\w$]+\)\)return;', '')
$js = [regex]::Replace($js, '\(([\w$]+\.subject\.imageOnRequest)\|\|await globalThis\.__artHold\?\.\([\w$]+\)\)', '$1')
$js = [regex]::Replace($js, 'await globalThis\.__artMake\?\.\([\w$]+\)\?\?', '')
$js = [regex]::Replace($js, 'globalThis\.__gameOptions=\{get:\(\)=>[\w$]+,set:[\w$]+\};', '')
$js = [regex]::Replace($js, '\((this\.syncCharSprite\([\w$]+,[\w$]+,[\w$]+\)),globalThis\.__charMove\?\.\([\w$]+,[\w$]+,this\)\)', '$1')
$js = [regex]::Replace($js, 'globalThis\.__charAct\?\.\([\w$]+,[\w$]+,[\w$]+\);', '')
$js = [regex]::Replace($js, '\(globalThis\.__game=\{[^{}]*\{[^{}]*\}\},([\w$]+)\)', '$1')
if (-not $Uninstall) {
  # World art: pictures of things, their cached shading, "this picture changed", floor files, outlines.
  $art = @(
    @('((?:async )?function ([\w$]+)\(([\w$]+),([\w$]+),[\w$]+=[\w$]+\)\{return )([\w$]+\.storeRead\()', 'globalThis.__artRead=$2;$1globalThis.__propArt?.($3,$4)??$5', 1),
    @('(function ([\w$]+)\(([\w$]+),([\w$]+)=\{\}\)\{([\w$]+)\(([\w$]+)\(\3\),\4\)\})(?=async function [\w$]+\([\w$]+,[\w$]+\)\{var [\w$]+;const [^;]*"portrait")', 'globalThis.__artFace=$2;$1', 1),
    @('(function ([\w$]+)\(([\w$]+),([\w$]+)=\{\}\)\{[\w$]+\([\w$]+\(\3,!!\4\.world\),\4\)\})', 'globalThis.__artPerk=$2;$1', 1),
    @('(`\$\{[\w$]+\([\w$]+,([\w$]+)\)\}/\$\{[\w$]+\(\2,([\w$]+)\)\}\$\{[\w$]+\})(\.webp`)', '$1$${globalThis.__propKey?.($2,$3)??""}$4', 1),
    @('(finally\{[\w$]+--,[\w$]+\(\),[\w$]+\(\)\}\})(function ([\w$]+)\(([\w$]+)\)\{for\(const ([\w$]+) of [\w$]+\)\5\(\4\)\})', '$1globalThis.__artChanged=$3;$2', 1),
    @('(\.src=)(([\w$]+);try\{await [\w$]+\.decode\(\)\})', '$1globalThis.__artUrl?.($3)??$2', 1),
    @('(/\$\{[\w$]+\}/\$\{[\w$]+\}\.\$\{[\w$]+\()(([\w$]+)\)\.toString\(36\)\}\.webp`)', '$1globalThis.__artUrl?.($3,1)??$2', 1),
    # The game's own pictures: leave this one to the mod, or let the mod draw it. Then the game's options.
    @('(const [\w$]+=[\w$]+\?void 0:)(([\w$]+)\.subject\.imageOnRequest)(\?"held")', '$1($2||await globalThis.__artHold?.($3))$4', 1),
    @('([\w$]+=)(await [\w$]+\.generate\([\w$]+,([\w$]+)\.type,\3\.aspect,)', '$1await globalThis.__artMake?.($3)??$2', 1),
    @('(function ([\w$]+)\(([\w$]+),([\w$]+)\)\{const [\w$]+=[\w$]+\(\3,\4\);[\w$]+!==([\w$]+)\[\3\]&&[\w$]+\(\3\),\5=\{\.\.\.\5,)', 'globalThis.__gameOptions={get:()=>$5,set:$2};$1', 1),
    @('([\w$]+\(\)\.objectOutlineWidth)', '(globalThis.__noOutline?0:$1)', 3),
    # The map function: what it draws, ground fills, wilderness tiles, names, and a call at the end. Then walls and speech bubbles.
    @('(function [\w$]+\(([\w$]+),([\w$]+),([\w$]+),([\w$]+)=\{\}\)\{)(const\{scale:[\w$]+\}=\4,)', '$1globalThis.__mapView=[$2,$3,$4,$5];$6', 1),
    @('(\.fillStyle=)([\w$]+\(([\w$]+)\.defaultTile\.name,35,30\))', '$1globalThis.__mapFill?.($3.defaultTile)??$2', 1),
    @('(\.fillStyle=)([\w$]+\(([\w$]+)\.name,25,\3\.wall\?24:28\))', '$1globalThis.__mapFill?.($3)??$2', 1),
    @('(\.fillStyle=)([\w$]+\(\{area:([\w$]+)\.startArea,index:0\}\))', '$1globalThis.__mapFill?.($3.startGround)??$2', 1),
    @('(=[\w$]+\.imageSmoothingEnabled;[\w$]+\.imageSmoothingEnabled)=!1', '$1=!!globalThis.__mapOwn', 1),
    @('(\.5,1\)\};return [\w$]+\.set\(([\w$]+),)([\w$]+)(\),\3\})', '$1(globalThis.__mapTile?.($3,$2),$3)$4', 1),
    @('(\{labels:)!0(,debug:void 0\})', '$1!globalThis.__mapOwn$2', 1),
    @('(const [\w$]+=)([\w$]+\([\w$]+\);if\([\w$]+\.length!==0\)\{[\w$]+\.font=`)', '$1globalThis.__mapFinds=$2', 1),
    @('(\.strokeStyle="#ffffff",[\w$]+\.stroke\(\)\})(\}const [\w$]+=[\w$]+\(\),[\w$]+=1\.22)', '$1globalThis.__mapDraw?.();$2', 1),
    @('(\.map\(async\(\{key:([\w$]+),url:([\w$]+),capFrac:[\w$]+\}\)=>\{)(try\{)', '$1$3=globalThis.__artWall?.($2)??$3;$4', 1),
    # Light maps: the mod makes them from the shape of the picture. Saved ones have a name of their own.
    @('(async function [\w$]+\(([\w$]+),([\w$]+),[\w$]+\)\{)(try\{const [\w$]+=await [\w$]+\(`\$\{\3\}: cache read`)', '$1$2=globalThis.__bakeName?.($2,$3)??$2;$4', 1),
    @('(function [\w$]+\(([\w$]+)\)\{)(const ([\w$]+)=\2\.width,([\w$]+)=\2\.height,\{ctx:[\w$]+,d:[\w$]+\}=[\w$]+\(\2\),\{height:)', '$1{const z=globalThis.__relief?.($2);if(z!==void 0)return z}$3', 1),
    @('(async function [\w$]+\(([\w$]+),([\w$]+),([\w$]+),([\w$]+)\)\{)(const ([\w$]+)=\2\.width,([\w$]+)=\2\.height,\{ctx:[\w$]+,d:[\w$]+\}=[\w$]+\(\2\);[\w$]+\.fillStyle="rgb\(128, 128, 255\)")', '$1{const z=await globalThis.__relief?.($2,$3,$4,$5);if(z!==void 0)return z}$6', 1),
    # Movement: after a character is placed on the screen, and when someone does something.
    @('(this\.syncCharSprite\(([\w$]+),([\w$]+),[\w$]+\))', '($1,globalThis.__charMove?.($2,$3,this))', 1),
    @('(function [\w$]+\(([\w$]+),([\w$]+),([\w$]+)\)\{var [\w$]+;)(if\(!\4\.vfx\)return;)', '$1globalThis.__charAct?.($2,$3,$4);$5', 1),
    # The game's own AI planner for someone's day, for the Schedule window.
    @('([\w$]+\(\(([\w$]+),([\w$]+),([\w$]+)\)=>void ([\w$]+)\(\2,\3,\{change:\4\}\)\);)', 'globalThis.__routine=$5;$1', 1),
    # Saves: a world as text, and loading one. Then the texts the game sends to its AI.
    @('(function ([\w$]+)\([\w$]+\)\{return JSON\.stringify\([\w$]+\([\w$]+\)\)\}function [\w$]+\([\w$]+\)\{const [\w$]+=JSON\.parse\()', 'globalThis.__pack=$2;$1', 1),
    @('(\(\{controller:)([\w$]+,screen:"game")', '$1globalThis.__play=$2', 2),
    @('(\},loadGame:)(async\([\w$]+,[\w$]+\)=>\{)', '$1globalThis.__loadSave=$2', 1),
    @('(\(([\w$]+)==null\|\|\2\.add\(([\w$]+) in [\w$]+\?\3:[\w$]+\[\3\.split\("/"\)\.pop\(\)\]\),)([\w$]+)(\)\})', '$1globalThis.__prompt?.($3,$4)??$4$5', 1),
    # Walking and doing: the game's own "walk there" and "do this", for the quest walker and the action wheel.
    @('(\{world:([\w$]+),onWalkTo:)([\w$]+)(,onTakePortal:([\w$]+)\}\),[\w$]+&&![\w$]+&&[\w$.]+\([\w$]+,\{queued:[^{}]*?onSubmit:[\w$]+=>\{[\w$]+\(!1\),([\w$]+)\(\2,[\w$]+\),([\w$]+)\([\w$]+\)\})', '$1(globalThis.__game={walk:$3,portal:$5,act:t=>{$6($2,t),$7(t)}},$3)$4', 1),
    @('(redrawSpeechBg\(([\w$]+)\)\{)(const)', '$1if(globalThis.__bubble?.($2))return;$3', 1))
  foreach ($a in $art) {
    $re = [regex]$a[0]; $c = $re.Matches($js).Count
    if ($c -ne $a[2]) { throw "This game version isn't supported yet (art: $c instead of $($a[2])). Nothing was changed." }
    $js = $re.Replace($js, $a[1])
  }
  # The bag. If a game update moves these, the game keeps its own bag and everything else still works.
  $bag = @(
    @('(function [\w$]+\(\{world:([\w$]+),onClose:([\w$]+),bump:([\w$]+),onUse:([\w$]+),partner:([\w$]+)\}\)\{)(?=const [\s\S]{0,4000}?onPick:\(\)=>\{([\w$]+)\(\2,[\w$]+,[\w$]+\.id\),\4\(\)\}\}\]:\[\]\]\)\})', '$1globalThis.__bagOpen?.({world:$2,close:$3,bump:$4,use:$5,partner:$6,equip:$7});'),
    @('(\.useState\()([\w$]+)(\),[\w$]+=([\w$]+)=>\{\2=\4,[\w$]+\(\4\)\},[\w$]+=\([\w$]+,[\w$]+\)=>\{[\w$]+\.open\()', '$1globalThis.__bagSorted?.($2)??$2$3'),
    @('(\.group\?)([\w$]+\(([\w$]+\.inventory),([\w$]+)\))(\.map\([\s\S]{0,400}?className:"item-grid",children:[\w$]+\()(([\w$]+)\(\3,\4\))', '$1(globalThis.__bagGroup?.($3,z=>$7(z,$4))??$2)$5globalThis.__bagSort?.($6)??$6'),
    @('(className:"bag-group-title",children:)([\w$]+\(([\w$]+)\.type\)\})', '$1$3.label??$2'),
    @('(\{[\w$]+\.open\([\w$]+,([\w$]+)\.template\.name,\[\{label:[\w$]+\("inventory\.menu\.use"\)[\s\S]{0,300}?\}\}\]:\[\])(\]\)\})', '$1,...globalThis.__bagMenu?.($2)??[]$3'),
    @('([\w$]+\(([\w$]+),([\w$]+)\)&&([\w$]+)\.jsxs\("div",\{className:"item-stolen")', '(z=>z&&$4.jsx("div",{className:"fb-note",children:z}))(globalThis.__bagNote?.($3,$2)),$1'))
  if (@($bag | Where-Object { ([regex]$_[0]).Matches($js).Count -ne 1 }).Count) { 'The tabs in the bag need an update for this game version. Everything else works.' }
  else { foreach ($a in $bag) { $js = ([regex]$a[0]).Replace($js, $a[1]) } }
  # Fights and classes use the game's own functions for damage, items and so on. Each line finds one of them by what it does.
  $v = '([\w$]+)'
  $rpg = [ordered]@{
    effect     = "function $v\($v,$v\)\{\(\2\.vfx\?\?\(\2\.vfx=\[\]\)\)\.push\(\3\)\}"
    notice     = "function $v\($v,$v\)\{if\(\3\.type!==`"npc`"\|\|!\2\.player\)return;const [\w$]+=[\w$]+\([\w$]+\(\2\),\2,\3\);[\w$]+\.notice=1"
    setHealth  = "function $v\($v,$v,$v,$v\)\{const [\w$]+=[\w$]+\(\3\.hp,\3\.maxHp\);\3\.hp=Math\.max\(0,Math\.min\(\3\.maxHp,\4\)\)"
    die        = "function $v\($v,$v,$v\)\{if\(\3\.dead\)return;\3\.dead=!0,\3\.diedEpoch="
    xp         = "function $v\($v,$v,$v\)\{const $v=\2\.progress;\5\.xp\+=\3;"
    train      = "function $v\($v,$v\)\{const $v=[\w$]+\(\2\.progress\.skills,\3,[^)]*\);if\(\4\)for\(\4\.xp\+="
    raise      = "function $v\($v,$v\)\{const $v=\2\.progress;return \4\.attributePoints<=0"
    item       = "function $v\($v,$v\)\{const\{def:$v,created:$v\}=[\w$]+\(\2\.itemTemplates,\3,"
    give       = "function $v\($v,$v,$v=1,$v=\{\}\)\{[\w$]+\(\2\.inventory,\3,\4,\5\)\}"
    take       = "function $v\($v,$v,$v=\3\.count\)\{const $v=\2\.indexOf\(\3\);if\(\5<0\)return null"
    money      = "function $v\($v,$v,$v,$v=\{\}\)\{const $v=[\w$]+\(\3\),$v=Math\.max\(0,Math\.round\(\6\+\4\)\)"
    loot       = "function $v\($v,$v,$v,$v=0\)\{const [\w$]+=[\w$]+\(\2\),[\w$]+=\[\],[\w$]+=\[\];for\(const\{item:"
    equip      = "function $v\($v,$v,$v,$v\)\{const $v=\3\.inventory\.find\($v=>\7\.id===\4\);if\(!\6\)return!1;const [\w$]+=\5\?\?"
    say        = "function $v\($v,$v,$v,$v\)\{const $v=\{id:\+\+\2\.logCounter"
    tell       = "function $v\($v,$v,$v,$v=\{\}\)\{\(\5\.always\|\|!\5\.actor"
    inRange    = "function $v\($v,$v,$v,$v\)\{const\{off:$v,size:$v\}=[\w$]+\(\2,\3\),$v=\[\3\.pos\[0\]\+\6\[0\],[^;]*;if\([^;]*>\5\)return!1"
    aware      = "function $v\($v,$v\)\{const $v=[\w$]+\(\2\)\.awareness\.get\(\3\.id\);return!!\4&&\4\.notice>=1&&\2\.activeRealSecs-"
    path       = "function $v\($v,$v,$v,$v,$v=\{\}\)\{const [\w$]+=\5\?\[Math\.round\(\3\[0\]\)"
    sneaking   = "function $v\($v\)\{return [\w$]+\(\2\)\.sneaking\}"
    attributes = "function $v\($v\)\{const $v=[\w$]+\(\2\)\.attributes,$v=\{\.\.\.\2\.progress\.attributes\}"
    status     = "function $v\($v,$v,$v,$v\)\{var [\w$]+;const $v=\{id:[\w$]+\(`"se`"\)"
    ai         = "function $v\(\)\{return [\w$]+\([\w$]+\(\)\.textService\)\}"
    tree       = "function $v\($v,$v\)\{return [\w$]+\(\2\)\?!1:\(\2\.progress\.perkTrees\.push\(\3\),!0\)\}"
    questEnd   = "function $v\($v,$v,$v\)\{\3\.status=\4,\3\.pending=void 0"
    cash       = "function $v\($v,$v\)\{return \2\.format\.includes\(`"5`"\)"
    time       = "function $v\($v,$v,$v\)\{let $v=Math\.max\(0,\3\);for\(;\5>0;\)\{const [\w$]+=Math\.min\(3600,\5\)"
    trades     = "function $v\($v\)\{return \2\.type===`"npc`"&&!!\2\.merchant&&!\2\.dead"
    store      = "const [\w$]+=$v\.getState\(\);if\([\w$]+===`"loot`"\)"
  }
  $found = foreach ($k in $rpg.Keys) { $m = ([regex]$rpg[$k]).Matches($js); if ($m.Count -eq 1) { "${k}:$(if ($k -eq 'store') { '()=>' })$($m[0].Groups[1].Value)" } }
  if (@($found).Count -ne $rpg.Count) { "Fights, classes and jobs need an update for this game version. Everything else works." }
  else {
    $js = ([regex]$rpg.effect).Replace($js, "globalThis.__rpg={$(($found -join ',').Replace('$', '$$'))};" + '$0', 1)
    $js = [regex]::Replace($js, '([\w$]+)\.pendingEvents\.length>0\)return(?=`\$\{\1\.pendingEvents\.length\} new event)', '$1.pendingEvents.some(z=>!z.sb))return') # news from a fight waits for the AI's next turn
    $js = [regex]::Replace($js, '(function [\w$]+\([\w$]+,([\w$]+)\)\{return )([\w$]+\([\w$]+\(\2\),\2\.depth,[\w$]+\.difficulty\)\})', '$1globalThis.__cooldown?.($2)??$3') # how long a skill needs
  }
  # Shops: prices, what they keep, and what they get.
  $shop = @(
    @('(function [\w$]+\(([\w$]+),([\w$]+)\)\{return )(Math\.ceil\(\(\3\.value\?\?0\)\*\(1\+[\w$]+\(\2\)\)\)\})', '$1globalThis.__price?.($2,$3,1)??$4'),
    @('(function [\w$]+\(([\w$]+),([\w$]+)\)\{return )(Math\.floor\(\(\3\.template\.value\?\?0\)\*\(1-[\w$]+\(\2\)\)\*)', '$1globalThis.__price?.($2,$3,0)??$4'),
    @('(function [\w$]+\([\w$]+,([\w$]+),([\w$]+)\)\{var [\w$]+,[\w$]+;)(const [\w$]+=[\w$]+\([\w$]+\);let [\w$]+=0,[\w$]+=0;for\(const\[[\w$]+,[\w$]+\]of Object\.entries\(\3\.buy\)\))', '$1globalThis.__shop=$2;$4'),
    @('(function [\w$]+\(([\w$]+),([\w$]+),([\w$]+)\)\{const ([\w$]+)=[\w$]+\(\2,\3,\4\);if\(\5\)return \5;)(const [\w$]+=[\w$]+\(\2\),[\w$]+=\3\.merchant)', '$1globalThis.__traded?.($2,$3,$4);$6'),
    @('(function [\w$]+\(([\w$]+),([\w$]+)\)\{const ([\w$]+)=\3\.merchant;[\s\S]{0,700}?\4\.stock=)([\w$]+)(,\4\.funds=)', '$1globalThis.__stocked?.($2,$3,$5)??$5$6'))
  if (@($shop | Where-Object { ([regex]$_[0]).Matches($js).Count -ne 1 }).Count) { 'Trading needs an update for this game version. Everything else works.' }
  else { foreach ($a in $shop) { $js = ([regex]$a[0]).Replace($js, $a[1]) } }
  # Big world mode: people far away take their turn less often.
  $turn = [regex]'(for\(const ([\w$]+) of\[\.\.\.([\w$]+)\.entities\]\)\2\.type==="npc"&&)([\w$]+\(\3,\2,([\w$]+)),([\w$]+)(,[\w$]+,[\w$]+\))'
  $apart = [regex]'(function [\w$]+\(([\w$]+),[\w$]+\)\{const [\w$]+=\2\.entities\.filter\(([\w$]+)=>!\3\.dead&&\(\3\.type==="npc"\|\|\3\.type==="player"\))(\),[\w$]+=new [\w$]+\(\2\),)'
  if ($turn.Matches($js).Count -eq 1 -and $apart.Matches($js).Count -eq 1) { $js = $turn.Replace($js, '$1(z=>z&&$4*z,$6*z$7)(globalThis.__turn?.($3,$2,$5)??1)'); $js = $apart.Replace($js, '$1&&(globalThis.__close?.($2,$3)??!0)$4') }
  else { 'Big world mode needs an update for this game version. Everything else works.' }
  $find = [regex]'([\w$]+\.has\(([\w$]+)\)\|\|\()(\2\.log\.push\(([\w$]+)\))'
  $sheet = [regex]'(function [\w$]+\(([\w$]+)\)\{return )([\w$]+\[`/src/assets/characters/\$\{\2\}\.png`\]\?\?null\})'
  $catalog = [regex]'(const [\w$]+=10,[\w$]+=)([\w$]+,[\w$]+=[\w$]+,[\w$]+=Object\.assign\(\{"/src/assets/characters/)'
  $n = "$($find.Matches($js).Count)/$($sheet.Matches($js).Count)/$($catalog.Matches($js).Count)"
  if ($n -ne '1/1/1' -or -not $html.Contains('<script type="module"')) { throw "This game version isn't supported yet (found $n matches). Nothing was changed." }
  $js = $find.Replace($js, '$1' + $call + '$3')
  $js = $sheet.Replace($js, '$1globalThis.__customSheets?.[$2]??$3')
  $js = $catalog.Replace($js, '$1globalThis.__spriteCatalog=$2')
  $html = $html.Replace('<script type="module"', "$tag`n    <script type=`"module`"")
  $files | ForEach-Object { Copy-Item "$PSScriptRoot\$_" "$dist\$_" -Force }
  if (Test-Path "$dist\forge-floors") { Remove-Item "$dist\forge-floors" -Recurse }  # only this mod's pictures are in there; older versions had others
  [void](New-Item -ItemType Directory -Force "$dist\forge-floors")
  Copy-Item "$PSScriptRoot\floors\*.webp" "$dist\forge-floors" -Force
} else { $files | Where-Object { Test-Path "$dist\$_" } | ForEach-Object { Remove-Item "$dist\$_" }
  if (Test-Path "$dist\forge-floors") { Remove-Item "$dist\forge-floors" -Recurse }
}
Save-Text $bundle $js
Save-Text "$dist\index.html" $html
if ($Uninstall) { 'Mods removed. Restart the game.' } else { 'Mods installed. Restart the game. Run this again after every game update.' }
