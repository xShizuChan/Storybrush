# Play Anywhere RPG.bat runs this. It finds Forge or ComfyUI, checks what's there, starts everything, then the game.
param([switch]$CheckOnly, [int]$Watch)  # CheckOnly: find things and report, but change and start nothing
if ($Watch) {  # the hidden helper: waits until the game closes, then stops this bridge, and only this one
  foreach ($i in 1..1800) { if (Get-Process 'Anywhere RPG' -ErrorAction SilentlyContinue) { break }; Start-Sleep 1 }
  while (Get-Process 'Anywhere RPG' -ErrorAction SilentlyContinue) { Start-Sleep 3 }
  Get-CimInstance Win32_Process | Where-Object { ($_.ProcessId -eq $Watch -or $_.ParentProcessId -eq $Watch) -and $_.CommandLine -match 'bridge\.py' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  exit 0
}
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
$here = $PSScriptRoot
$data = "$env:APPDATA\Anywhere RPG\storybrush"  # pictures and settings, so this folder can be replaced by a newer one
$settingsFile = "$data\launcher.json"
if (-not $CheckOnly) {  # older versions kept them in this folder; nothing already there is overwritten
  [void](New-Item -ItemType Directory -Force "$data\output")
  foreach ($f in @(Get-ChildItem -LiteralPath "$here\output" -File -ErrorAction SilentlyContinue)) { if (-not (Test-Path -LiteralPath "$data\output\$($f.Name)")) { Move-Item -LiteralPath $f.FullName "$data\output" } }
  foreach ($f in 'scene_settings.json', 'launcher.json') { if ((Test-Path -LiteralPath "$here\$f") -and -not (Test-Path "$data\$f")) { Move-Item -LiteralPath "$here\$f" $data } }
}
$top = New-Object Windows.Forms.Form -Property @{ TopMost = $true }  # so questions don't open behind other windows

function Say($text) { Write-Host "  $text" }
function Ask($text, $buttons = 'YesNo') { [string][Windows.Forms.MessageBox]::Show($top, $text, 'Storybrush', $buttons, 'Question') }
function Stop-With($text) {
  Write-Host "`n  $text`n" -ForegroundColor Yellow
  if (-not $CheckOnly) { [void][Windows.Forms.MessageBox]::Show($top, $text, 'Storybrush') }
  exit 1
}
function Get-Status($url) {
  try { [int](Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 5).StatusCode }
  catch { if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 } }
}

if ($here -match '[\[\]]') { Stop-With "Windows can't start the mod from a folder with [ or ] in its name:`n$here`n`nRename that folder or move the mod, then start this again." }
if (-not $CheckOnly) {  # started twice by accident: the first one carries on
  $only = New-Object Threading.Mutex $false, 'Storybrush'
  try { $first = $only.WaitOne(0) } catch { $first = $true }  # the last one was closed halfway, that's fine
  if (-not $first) { Stop-With 'This is already starting. Look for the other window.' }
}

# ---- Find Forge or ComfyUI ----
function Get-Engine($folder) {
  if (-not $folder -or -not (Test-Path -LiteralPath $folder)) { return }
  foreach ($f in $folder, (Split-Path $folder)) {
    if (-not $f) { continue }
    if ((Test-Path -LiteralPath "$f\webui-user.bat") -and (Test-Path -LiteralPath "$f\modules_forge")) { return [pscustomobject]@{ kind = 'Forge'; folder = $f } }
    if ((Test-Path -LiteralPath "$f\ComfyUI\main.py") -and (Test-Path -LiteralPath "$f\python_embeded\python.exe")) { return [pscustomobject]@{ kind = 'ComfyUI'; folder = $f } }
  }
}
function Find-Engines {
  Say 'Looking for Forge or ComfyUI...'
  $skip = 'Windows', 'Program Files', 'Program Files (x86)', 'ProgramData', '$Recycle.Bin', 'System Volume Information', 'Recovery', 'PerfLogs', 'AppData', 'node_modules'
  $level = @([IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -and $_.IsReady } | ForEach-Object { $_.RootDirectory.FullName })
  $level += $env:USERPROFILE, "$env:USERPROFILE\Desktop", "$env:USERPROFILE\Documents", "$env:USERPROFILE\Downloads"
  $found = @()
  foreach ($depth in 1..3) {
    $next = @()
    foreach ($dir in $level) {
      foreach ($d in (Get-ChildItem -LiteralPath $dir -Directory -ErrorAction SilentlyContinue)) {
        if ($skip -contains $d.Name) { continue }
        $e = Get-Engine $d.FullName
        if ($e) { $found += $e } else { $next += $d.FullName }
      }
    }
    $level = $next
  }
  $found | Sort-Object folder -Unique | Sort-Object { $_.kind -ne 'Forge' }
}

$engine = $null
if (Test-Path $settingsFile) { try { $engine = Get-Engine (Get-Content $settingsFile -Raw | ConvertFrom-Json).folder } catch { } }  # damaged: just look again
if (-not $engine) {
  foreach ($e in @(Find-Engines)) {
    if ($CheckOnly) { Say "Found $($e.kind): $($e.folder)"; if (-not $engine) { $engine = $e }; continue }
    if ((Ask "Found $($e.kind) here:`n$($e.folder)`n`nUse this one to draw the pictures?") -eq 'Yes') { $engine = $e; break }
  }
}
while (-not $engine -and -not $CheckOnly) {
  if ((Ask "Choose your Forge or ComfyUI folder.`n`nForge: the folder with webui-user.bat in it.`nComfyUI (portable): the folder with run_nvidia_gpu.bat in it.`n`nNo Forge or ComfyUI yet? Press Cancel, install one first, then start this again." 'OKCancel') -ne 'OK') { exit 1 }
  $dialog = New-Object Windows.Forms.FolderBrowserDialog -Property @{ Description = 'Your Forge or ComfyUI folder' }
  if ($dialog.ShowDialog($top) -ne 'OK') { continue }
  $engine = Get-Engine $dialog.SelectedPath
  if (-not $engine) { [void][Windows.Forms.MessageBox]::Show($top, "That folder doesn't look like Forge or portable ComfyUI.", 'Storybrush') }
}
if (-not $engine) { Stop-With 'No Forge or ComfyUI found.' }
$isForge = $engine.kind -eq 'Forge'
if ($isForge -and -not (Select-String -LiteralPath "$($engine.folder)\modules_forge\presets.py" -Pattern 'anima' -Quiet -ErrorAction SilentlyContinue)) {
  Stop-With "This Forge is too old for Anima models:`n$($engine.folder)`n`nGet Forge Neo: https://github.com/Haoming02/sd-webui-forge-classic (branch neo)"
}
if (-not $CheckOnly) { @{ folder = $engine.folder } | ConvertTo-Json | Set-Content $settingsFile -Encoding UTF8 }
Say "Drawing with $($engine.kind) in $($engine.folder)"

# ---- The model files ----
if ($isForge) {
  $models = "$($engine.folder)\models"; $python = "$($engine.folder)\venv\Scripts\python.exe"
  $dirs = @{ model = "$models\Stable-diffusion"; encoder = "$models\text_encoder"; vae = "$models\VAE"; lora = "$models\Lora"; full = "$models\Stable-diffusion" }
} else {
  $models = "$($engine.folder)\ComfyUI\models"; $python = "$($engine.folder)\python_embeded\python.exe"
  $dirs = @{ model = "$models\diffusion_models"; encoder = "$models\text_encoders"; vae = "$models\vae"; lora = "$models\loras"; full = "$models\checkpoints" }
}
function Test-Header($file, $pattern) {  # what's inside, so renamed files are recognized too
  try {
    $s = [IO.File]::Open($file, 'Open', 'Read', 'ReadWrite')
    try {
      $b = New-Object byte[] 8; [void]$s.Read($b, 0, 8)
      $n = [int][Math]::Min([BitConverter]::ToInt64($b, 0), 4MB); if ($n -le 0) { return $false }
      $t = New-Object byte[] $n; $got = $s.Read($t, 0, $n)
      [Text.Encoding]::UTF8.GetString($t, 0, $got) -match $pattern
    } finally { $s.Dispose() }
  } catch { $false }
}
$need = @(
  @{ what = 'model'; url = 'diffusion_models/anima-base-v1.0.safetensors'; inside = 'llm_adapter\.'; named = 'anima' },
  @{ what = 'encoder'; url = 'text_encoders/qwen_3_06b_base.safetensors'; inside = 'embed_tokens\.weight[^}]*\[\s*151936\s*,\s*1024\s*\]'; named = 'qwen_?3_0?6b|anima' },
  @{ what = 'vae'; url = 'vae/qwen_image_vae.safetensors'; inside = '"encoder\.conv1\.weight"'; named = 'qwen_image_vae|anima|wan_2\.1' }
)
$files = @{}
foreach ($n in $need) {
  $files[$n.what] = Get-ChildItem -LiteralPath $dirs[$n.what] -Filter *.safetensors -Recurse -ErrorAction SilentlyContinue |
    Sort-Object { $_.Name -notmatch $n.named } | Where-Object { Test-Header $_.FullName $n.inside } | Select-Object -First 1 -ExpandProperty Name
}
$missing = @($need | Where-Object { -not $files[$_.what] })
$animaPage = 'https://huggingface.co/circlestone-labs/Anima'
if (-not $missing.Count) { Say "Anima model: found ($($files.model))" }
else {
  # No Anima: any all-in-one checkpoint will do, like Illustrious.
  $full = Get-ChildItem -LiteralPath $dirs.full -Filter *.safetensors -Recurse -ErrorAction SilentlyContinue |
    Where-Object { Test-Header $_.FullName '"(conditioner\.embedders|cond_stage_model)\.' } | Select-Object -First 1 -ExpandProperty Name
  if ($full) { Say "Checkpoint: found ($full). Anima checkpoints work even better: $animaPage" }
  else {
    $list = ($missing | ForEach-Object { "$(Split-Path $_.url -Leaf)  in  $($dirs[$_.what])" }) -join "`n"
    if ($CheckOnly) { Say "No checkpoint. Missing for Anima:`n$list" }
    else {
      if ((Ask "The pictures need a checkpoint, and I didn't find one that works.`n`nAnima works best. It's free for personal use. Put these files here:`n`n$list`n`nYes: open the Anima page. You'll find them under Files, in split_files. Start this again when they're in place.`nNo: start anyway, because your checkpoints are in another folder.") -eq 'Yes') {
        Start-Process "$animaPage/tree/main/split_files"
        Stop-With 'No checkpoint yet, so nothing was started.'
      }
      Say 'Checkpoint: none found here, starting anyway'
    }
  }
}

$lora = 'rpgchara-anima-base1-v1.safetensors'
if (Get-ChildItem -LiteralPath $dirs.lora -Filter $lora -Recurse -ErrorAction SilentlyContinue) { Say 'Sprite LoRA: found' }
elseif ($CheckOnly) { Say 'Sprite LoRA: missing, would be copied' }
elseif (Test-Path "$here\LoRA\$lora") { [void](New-Item -ItemType Directory -Force $dirs.lora); Copy-Item "$here\LoRA\$lora" $dirs.lora; Say 'Sprite LoRA: copied' }
else { Say "Sprite LoRA: none yet. Only new walking sprites need one. The README says where to get it." }

# ---- The mods ----
$steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
if (-not $steam) { Stop-With 'Steam was not found.' }
$playing = Get-Process 'Anywhere RPG' -ErrorAction SilentlyContinue
if ($CheckOnly) { Say "Game running: $([bool]$playing)"; Say "Python: $(Test-Path -LiteralPath $python)"; exit 0 }
if (-not (Test-Path -LiteralPath $python)) { Stop-With "$($engine.kind) isn't set up yet: its Python is missing.`n$python`n`nStart $($engine.kind) by itself once, then start this again." }
if ($playing) {
  if ((Ask 'The game is already open. Close it now so the mods can load? Save your game first!') -ne 'Yes') { exit 1 }
  $playing | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [void]$_.CloseMainWindow() }
  $playing | Wait-Process -Timeout 30 -ErrorAction SilentlyContinue
  if (Get-Process 'Anywhere RPG' -ErrorAction SilentlyContinue) { Stop-With 'The game is still open. Close it, then start this again.' }
}
try { Say ((& "$here\Game Mod\install.ps1") -replace ' Restart.*', '') }
catch { if ((Ask "The mods could not be added:`n$($_.Exception.Message)`n`nStart the game without them?") -ne 'Yes') { exit 1 }; Start-Process 'steam://rungameid/5103870'; exit 0 }

# ---- Forge or ComfyUI ----
if ($isForge) {
  $bat = "$($engine.folder)\webui-user.bat"
  $text = [IO.File]::ReadAllText($bat, [Text.Encoding]::Default)
  $ownPort = [regex]::Match($text, '(?m)^\s*set\s+"?COMMANDLINE_ARGS=.*--port[ =](\d+)').Groups[1].Value
  $address = "http://127.0.0.1:$(if ($ownPort) { $ownPort } else { 7860 })"; $ready = "$address/sdapi/v1/sd-models"
  if ($text -notmatch '(?m)^\s*set\s+"?COMMANDLINE_ARGS=.*--api(?!\S)') {  # the mods talk to Forge through its API
    Copy-Item -LiteralPath $bat "$bat.bak" -Force
    if ($text -match '(?m)^\s*set\s+COMMANDLINE_ARGS=') { $text = [regex]::Replace($text, '(?m)^(\s*set\s+COMMANDLINE_ARGS=[^\r\n]*)', '$1 --api') }
    else { $text = [regex]::Replace($text, '(?m)^(\s*call\s)', "set COMMANDLINE_ARGS=%COMMANDLINE_ARGS% --api`r`n`$1") }
    [IO.File]::WriteAllText($bat, $text, [Text.Encoding]::Default)
    Say 'Added --api to webui-user.bat (the old file is webui-user.bat.bak)'
  }
  $start = { Start-Process -PassThru -FilePath $bat -WorkingDirectory $engine.folder -WindowStyle Minimized }
} else {
  $address = 'http://127.0.0.1:8188'; $ready = "$address/system_stats"
  $start = { Start-Process -PassThru -FilePath $python -ArgumentList '-s', 'ComfyUI\main.py', '--windows-standalone-build', '--disable-auto-launch' -WorkingDirectory $engine.folder -WindowStyle Minimized }
}
# Our own bridge from last time, perhaps an older version of it (on 8188 it would also look like ComfyUI)
Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -match 'bridge\.py' -and ($_.CommandLine -match '--(forge|comfy) http' -or $_.CommandLine.Contains($here)) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$state = Get-Status $ready
if ($state -eq 404) { Stop-With "$($engine.kind) is open, but the mods can't talk to it. Close it, then start this again." }
if ($state -ne 200) {
  Say "Starting $($engine.kind). The first time can take several minutes..."
  $window = & $start
  $began = Get-Date; $until = $began.AddMinutes(30); $gone = $null; $told = $false
  while ((Get-Status $ready) -ne 200) {
    if ((Get-Date) -gt $until) { Stop-With "$($engine.kind) didn't start. Look for an error in its window." }
    if (-not $gone -and $window.HasExited) { $gone = Get-Date }
    if ($gone -and (Get-Date) -gt $gone.AddMinutes(1)) { Stop-With "$($engine.kind) closed again before it was ready.`n`nStart it by itself to see the error, then start this again." }
    if (-not $told -and (Get-Date) -gt $began.AddMinutes(3)) { $told = $true; Say "Still waiting. If $($engine.kind)'s window (in the taskbar) shows an error, close both windows and fix that first." }
    Start-Sleep 2
  }
}
Say "$($engine.kind): ready"

# ---- The bridge between the game and Forge or ComfyUI ----
$port = 8188; $bridgeArgs = "--forge $address"
if (-not $isForge) {
  $port = 8288; $bridgeArgs = "--comfy $address"; if (-not $missing.Count) { $bridgeArgs += " --files `"$($files.model)|$($files.encoder)|$($files.vae)`"" }
  $has = Start-Process -FilePath $python -ArgumentList "-s -c `"import sys; sys.path.insert(0, sys.argv[1]); import fastapi, uvicorn, websockets`" `"$here\lib`"" -Wait -PassThru -WindowStyle Hidden
  if ($has.ExitCode -ne 0) {
    Say 'Getting three small Python packages for the bridge...'
    $got = Start-Process -FilePath $python -ArgumentList "-s -m pip install --quiet --disable-pip-version-check --upgrade --target `"$here\lib`" fastapi==0.127.1 uvicorn websockets" -Wait -PassThru -NoNewWindow
    if ($got.ExitCode -ne 0) { Stop-With "The packages couldn't be installed. Check your internet, then start this again." }
  }
}
$bridge = Start-Process -FilePath $python -ArgumentList "-s -u `"$here\bridge.py`" $bridgeArgs --port $port" -WorkingDirectory $here -WindowStyle Hidden -PassThru -RedirectStandardOutput "$here\bridge.log" -RedirectStandardError "$here\bridge-errors.log"
foreach ($i in 1..30) { if ((Get-Status "http://127.0.0.1:$port/auto") -eq 200) { break }; Start-Sleep 1 }
if ((Get-Status "http://127.0.0.1:$port/auto") -ne 200) { Stop-With "The bridge didn't start. Something else may be using port $port. Details are in bridge-errors.log." }
Say 'Bridge: ready'

# ---- Desktop shortcut, the first time and when this folder has moved ----
$made = "$here\shortcut.done"
if (-not (Test-Path $made) -or "$(Get-Content $made -Raw -Encoding UTF8)".Trim() -ne $here) {
  try {
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Anywhere RPG with mods.lnk'))
  $link.TargetPath = "$here\Play Anywhere RPG.bat"; $link.WorkingDirectory = $here
  $exe = Get-ChildItem "$steam\steamapps\common\Anywhere RPG\*.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($exe) { $link.IconLocation = "$($exe.FullName),0" }
  $link.Save(); Set-Content $made $here -Encoding UTF8
  Say 'Put a shortcut on your desktop'
  } catch { Say "No shortcut this time ($($_.Exception.Message)). You can always start Play Anywhere RPG.bat in this folder." }
}

# ---- Play ----
Start-Process 'steam://rungameid/5103870'
Start-Process powershell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Watch $($bridge.Id)" -WindowStyle Hidden
Write-Host "`n  Have fun! Press F7 in the game for the mods.`n  This window closes by itself." -ForegroundColor Green
foreach ($i in 1..60) { if (Get-Process 'Anywhere RPG' -ErrorAction SilentlyContinue) { break }; Start-Sleep 1 }
exit 0
