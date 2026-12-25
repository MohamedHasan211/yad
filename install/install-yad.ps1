# Yad — one line, nothing to click.
#
#   $ErrorActionPreference='Stop'; irm 'https://raw.githubusercontent.com/MohamedHasan211/yad/main/install/install-yad.ps1' | iex
#
# It installs Yad beside OpenSky (a different folder, a different settings file,
# so both can run and be compared), puts the Arabic speech model in place, points
# Yad at the Ollama model already on this PC, and starts it.
#
# Nothing here changes OpenSky, and nothing is deleted. Running it again updates
# Yad and keeps its settings.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$repo = 'MohamedHasan211/yad'
$model = 'qwen3-vl:2b-instruct'
$work = Join-Path $env:TEMP ('yad-' + [guid]::NewGuid().ToString('N').Substring(0, 8))

function Say($text) { Write-Host "  $text" }

function Step($text) { Write-Host ''; Write-Host "== $text" -ForegroundColor Cyan }

function Test-Program($name) {
  return [bool](Get-Command $name -ErrorAction SilentlyContinue)
}

Step 'التنزيل'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$setup = Join-Path $work 'Yad-Setup.exe'
$sums = Join-Path $work 'SHA256SUMS.txt'
$base = "https://github.com/$repo/releases/latest/download"
Invoke-WebRequest "$base/Yad-Setup.exe" -OutFile $setup -UseBasicParsing
try { Invoke-WebRequest "$base/SHA256SUMS.txt" -OutFile $sums -UseBasicParsing } catch { $sums = $null }

if ($sums) {
  $wanted = (Get-Content $sums | Where-Object { $_ -match 'Yad-Setup\.exe' } | Select-Object -First 1) -split '\s+' | Select-Object -First 1
  $got = (Get-FileHash $setup -Algorithm SHA256).Hash.ToLower()
  if ($wanted -and $wanted.ToLower() -ne $got) {
    throw "الملف اللي اتنزل مش مطابق للبصمة. مش هسطب حاجة مش متأكد منها."
  }
  Say 'الملف مطابق للبصمة.'
} else {
  Say 'مفيش ملف بصمات في الإصدار، كمّلت من غير التحقق.'
}

Step 'التسطيب (جنب OpenSky، مش فوقه)'
$before = @(Get-Process -Name 'Yad' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)
Start-Process -FilePath $setup -ArgumentList '/S' -Wait
$install = Join-Path $env:LOCALAPPDATA 'Programs\Yad\Yad.exe'
if (-not (Test-Path $install)) {
  $found = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Programs') -Filter 'Yad.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { $install = $found.FullName } else { throw 'التسطيب خلص بس مش لاقي Yad.exe.' }
}
Say "اتسطب في: $install"

Step 'الصوت العربي'
$speech = Join-Path (Split-Path $install) 'resources\whisper\ggml-large-v3-q5_0.bin'
if (Test-Path $speech) {
  $size = [math]::Round((Get-Item $speech).Length / 1GB, 2)
  Say "موديل الكلام موجود ($size جيجا)."
} else {
  Say 'موديل الكلام مش جوه الحزمة، هحمّله.'
  $folder = Join-Path (Split-Path $install) 'resources\whisper'
  New-Item -ItemType Directory -Force -Path $folder | Out-Null
  Invoke-WebRequest 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-q5_0.bin' -OutFile (Join-Path $folder 'ggml-large-v3-q5_0.bin') -UseBasicParsing
}

Step 'Ollama'
if (-not (Test-Program 'ollama')) {
  Say 'Ollama مش موجود، هسطبه.'
  if (Test-Program 'winget') {
    winget install --id Ollama.Ollama -e --silent --accept-package-agreements --accept-source-agreements | Out-Null
  } else {
    $ollama = Join-Path $work 'OllamaSetup.exe'
    Invoke-WebRequest 'https://ollama.com/download/OllamaSetup.exe' -OutFile $ollama -UseBasicParsing
    Start-Process -FilePath $ollama -ArgumentList '/SILENT' -Wait
  }
  $env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path', 'User')
}

$ollama = Get-Command 'ollama' -ErrorAction SilentlyContinue
if (-not $ollama) {
  $guess = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
  if (Test-Path $guess) { $ollama = Get-Item $guess } else { throw 'مش لاقي ollama بعد التسطيب.' }
}
$running = $false
try { $null = Invoke-WebRequest 'http://127.0.0.1:11434/api/tags' -UseBasicParsing -TimeoutSec 3; $running = $true } catch { }
if (-not $running) {
  Say 'بشغّل Ollama.'
  Start-Process -FilePath $ollama.Source -ArgumentList 'serve' -WindowStyle Hidden
  for ($i = 0; $i -lt 30 -and -not $running; $i++) {
    Start-Sleep -Seconds 1
    try { $null = Invoke-WebRequest 'http://127.0.0.1:11434/api/tags' -UseBasicParsing -TimeoutSec 2; $running = $true } catch { }
  }
}
if (-not $running) { throw 'Ollama مش شغال. شغّله مرة واحدة وبعدين شغّل السطر تاني.' }
Say 'Ollama شغال.'

$have = (& $ollama.Source list) 2>$null
if ($have -notmatch [regex]::Escape($model)) {
  Say "بنزّل موديل الرؤية $model (مرة واحدة)."
  & $ollama.Source pull $model
} else {
  Say "موديل الرؤية موجود."
}

Step 'إعدادات يد'
$settings = Join-Path $env:APPDATA 'Yad'
New-Item -ItemType Directory -Force -Path $settings | Out-Null
$config = @{
  provider      = 'ollama'
  models        = @{ ollama = $model }
  language      = 'ar'
  shareControls = $true
  voice         = $true
  localVoice    = $true
  autoListen    = $false
  reviewMode    = 'matters'
  preferences   = 'المستخدم بيتكلم عربي مصري. رد بالعربي وبالعامية المصرية. أسماء العناصر على الشاشة زي ما هي.'
  onboarded     = $true
} | ConvertTo-Json -Depth 5
$target = Join-Path $settings 'preferences.json'
if (Test-Path $target) {
  Say 'فيه إعدادات قديمة ليد، مش هلمسها.'
} else {
  # The app reads this once on its first start and then owns it.
  Set-Content -Path (Join-Path $settings 'yad-setup.json') -Value $config -Encoding UTF8
  Say 'الإعدادات اتكتبت، ويد هيقراها أول مرة.'
}

Step 'الاختصارات'
$desktop = [Environment]::GetFolderPath('Desktop')
$link = Join-Path $desktop 'Yad.lnk'
if (-not (Test-Path $link)) {
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($link)
  $shortcut.TargetPath = $install
  $shortcut.WorkingDirectory = Split-Path $install
  $shortcut.Description = 'Yad'
  $shortcut.Save()
  Say 'اختصار على الديسكتوب.'
} else {
  Say 'الاختصار موجود.'
}

Step 'التشغيل'
Get-Process -Name 'Yad' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Process -FilePath $install
Start-Sleep -Seconds 3
$open = Get-Process -Name 'Yad' -ErrorAction SilentlyContinue
if ($open) {
  Say 'يد فتح. اضغط Ctrl+Space وقول طلبك.'
} else {
  Say 'يد مش فاتح. شغّله من الاختصار وقولي.'
}

Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
Write-Host ''
Write-Host 'خلص.' -ForegroundColor Green
