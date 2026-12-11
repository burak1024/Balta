# Balta - Windows kurulumu
# Bilgisayar her açıldığında Balta'yı (oturum açılmasa bile) arka planda başlatır.
param([switch]$Sessiz)   # -Sessiz: soru sormadan kur (uyku ayarına dokunmaz)
$ErrorActionPreference = 'Stop'

# Yönetici olarak çalışmıyorsa kendini yönetici olarak yeniden başlat
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Start-Process powershell.exe -Verb RunAs -ArgumentList ("-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" + $(if ($Sessiz) { " -Sessiz" } else { "" }))
    exit
}

$dir = Split-Path -Parent (Split-Path -Parent $PSCommandPath)   # balta klasörü
Set-Location $dir
New-Item -ItemType Directory -Force (Join-Path $dir 'data') | Out-Null
Start-Transcript -Path (Join-Path $dir 'data\kurulum.log') -Force | Out-Null
trap { Write-Host "HATA: $_" -ForegroundColor Red; Stop-Transcript | Out-Null; if (-not $Sessiz) { Read-Host 'Kapatmak için Enter' }; exit 1 }
Write-Host "`n=== Balta Windows kurulumu ===  ($dir)`n" -ForegroundColor Cyan

# Dış programları çalıştır: ilerleme yazıları hata sanılmasın, sadece çıkış kodu kontrol edilsin
function Invoke-Native([string]$exe, [string[]]$argList) {
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    & $exe @argList 2>&1 | ForEach-Object { "$_" } | Where-Object { $_ -notmatch 'pulling manifest|\[\?25' } | Out-Host
    $code = $LASTEXITCODE; $ErrorActionPreference = $old
    if ($code -ne 0) { throw "$exe başarısız oldu (çıkış kodu $code)" }
}

function Update-PathFromSystem {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

# 1) Node.js (22.13 veya üstü)
$needNode = $true
if (Get-Command node -ErrorAction SilentlyContinue) {
    $v = [version]((node -p "process.versions.node").Trim())
    if ($v -ge [version]'22.13.0') { $needNode = $false }
}
if ($needNode) {
    Write-Host '>> Node.js kuruluyor...' -ForegroundColor Yellow
    Invoke-Native 'winget' @('install', '--id', 'OpenJS.NodeJS.LTS', '-e', '--accept-source-agreements', '--accept-package-agreements')
    Update-PathFromSystem
}
$node = (Get-Command node).Source
Write-Host ">> Node $(node -v)  ($node)"

# 2) Ollama (ücretsiz yerel yapay zekâ) + model
$ollama = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
if (-not (Test-Path $ollama)) {
    $cmd = Get-Command ollama -ErrorAction SilentlyContinue
    if ($cmd) { $ollama = $cmd.Source }
}
if (-not (Test-Path $ollama)) {
    Write-Host '>> Ollama kuruluyor...' -ForegroundColor Yellow
    Invoke-Native 'winget' @('install', '--id', 'Ollama.Ollama', '-e', '--accept-source-agreements', '--accept-package-agreements')
    Update-PathFromSystem
    $ollama = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
}
if (-not (Test-Path '.env')) { Copy-Item '.env.example' '.env' }
# Pi ekranı için rastgele anahtar (yoksa üret)
$envText = Get-Content '.env' -Raw -Encoding UTF8
if ($envText -notmatch '(?m)^EKRAN_ANAHTARI=\S+') {
    $key = -join ((1..24) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
    if ($envText -match '(?m)^EKRAN_ANAHTARI=') { $envText = $envText -replace '(?m)^EKRAN_ANAHTARI=.*$', "EKRAN_ANAHTARI=$key" }
    else { $envText = $envText.TrimEnd() + "`r`n`r`n# Raspberry Pi dokunmatik ekranı için anahtar`r`nEKRAN_ANAHTARI=$key`r`n" }
    [IO.File]::WriteAllText((Join-Path $dir '.env'), $envText, (New-Object Text.UTF8Encoding $false))
}
$model = (Select-String -Path '.env' -Pattern '^OLLAMA_MODEL=(.+)$' | Select-Object -First 1).Matches.Groups[1].Value
if (-not $model) { $model = 'qwen2.5:7b' }
Write-Host ">> Yapay zekâ modeli hazırlanıyor: $model (ilk seferde birkaç GB iner, internet hızına göre sürebilir)..." -ForegroundColor Yellow
try { Invoke-RestMethod http://127.0.0.1:11434/api/version -TimeoutSec 2 | Out-Null }
catch { Start-Process $ollama -ArgumentList 'serve' -WindowStyle Hidden; Start-Sleep 5 }
Invoke-Native $ollama @('pull', $model)

# 3) Paketler
Write-Host '>> Paketler kuruluyor...' -ForegroundColor Yellow
Invoke-Native (Join-Path (Split-Path $node) 'npm.cmd') @('install', '--omit=dev')

# Daha önce kurulduysa: çalışan Balta'yı önce durdur (başlatma dosyası değişecek)
if (Get-ScheduledTask -TaskName 'Balta' -ErrorAction SilentlyContinue) {
    Write-Host '>> Çalışan Balta durduruluyor...' -ForegroundColor Yellow
    & (Join-Path $dir 'windows\yonet.ps1') durdur
}

# 4) Başlatma dosyası (kayıtları data\balta.log dosyasına yazar)
New-Item -ItemType Directory -Force (Join-Path $dir 'data') | Out-Null
$start = @"
@echo off
rem Balta bekçisi: node kapanırsa/çökerse 10 sn sonra yeniden başlatır.
rem data\DURDUR dosyası varsa (yonet.ps1 durdur) döngüden çıkar.
cd /d "$dir"
if exist data\DURDUR del data\DURDUR
:basla
if exist data\balta.log for %%A in (data\balta.log) do if %%~zA GTR 5000000 move /y data\balta.log data\balta.eski.log >nul
echo [%date% %time%] Balta baslatiliyor >> data\balta.log
"$node" --disable-warning=ExperimentalWarning "$dir\src\index.js" >> data\balta.log 2>&1
if exist data\DURDUR goto son
echo [%date% %time%] Balta kapandi (kod %errorlevel%), 10 sn sonra yeniden baslatilacak >> data\balta.log
ping -n 11 127.0.0.1 >nul
goto basla
:son
del data\DURDUR
echo [%date% %time%] Balta durduruldu >> data\balta.log
"@
Set-Content -Path (Join-Path $dir 'windows\baslat.cmd') -Value $start -Encoding Default

# 5) Zamanlanmış görev: bilgisayar açılınca başlat, çökerse 1 dk sonra yeniden başlat
Write-Host '>> Otomatik başlatma görevi oluşturuluyor...' -ForegroundColor Yellow
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$dir\windows\baslat.cmd`"" -WorkingDirectory $dir
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
$user = "$env:USERDOMAIN\$env:USERNAME"
Unregister-ScheduledTask -TaskName 'Balta' -Confirm:$false -ErrorAction SilentlyContinue
try {
    # Açılışta, oturum açılmasa bile çalışır (şifre saklanmaz)
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $trigger.Delay = 'PT30S'
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType S4U -RunLevel Limited
    Register-ScheduledTask -TaskName 'Balta' -Action $action -Trigger $trigger -Principal $principal -Settings $settings `
        -Description 'Balta - WhatsApp grup takip asistanı' | Out-Null
    Write-Host '   Bilgisayar açıldığında (oturum açılmasa bile) başlayacak.'
} catch {
    # Yedek: kullanıcı oturum açınca başlat
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName 'Balta' -Action $action -Trigger $trigger -Principal $principal -Settings $settings `
        -Description 'Balta - WhatsApp grup takip asistanı' | Out-Null
    Write-Host '   Oturum açıldığında başlayacak (açılışta başlatma bu hesapta desteklenmedi).' -ForegroundColor Yellow
}

# 6) Aynı ağdaki telefonlardan panele erişim (sadece özel/ev ağı)
$port = (Select-String -Path '.env' -Pattern '^PORT=(\d+)' | Select-Object -First 1).Matches.Groups[1].Value
if (-not $port) { $port = '8080' }
Remove-NetFirewallRule -DisplayName 'Balta paneli' -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName 'Balta paneli' -Direction Inbound -Protocol TCP -LocalPort $port -Action Allow -Profile Private | Out-Null

# 7) Uyku modu: bilgisayar uyursa Balta da durur
$ans = if ($Sessiz) { 'h' } else { Read-Host "`nBilgisayar prize takılıyken hiç uyku moduna geçmesin mi? (Balta'nın kesintisiz çalışması için önerilir) [E/h]" }
if ($ans -eq '' -or $ans -match '^[eEyY]') {
    powercfg /change standby-timeout-ac 0
    powercfg /change hibernate-timeout-ac 0
    Write-Host '   Uyku modu (prizdeyken) kapatıldı. Ekran yine kapanabilir, sorun değil.'
}

# 8) Şimdi başlat
Start-ScheduledTask -TaskName 'Balta'
$ip = (Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1).IPv4Address.IPAddress
Write-Host "`nKurulum tamam." -ForegroundColor Green
Write-Host "  Panel (bu bilgisayardan):  http://localhost:$port"
Write-Host "  Panel (aynı ağdaki telefondan):  http://${ip}:$port"
Write-Host "  Kayıtlar:  $dir\data\balta.log"
$ekKey = (Select-String -Path (Join-Path $dir '.env') -Pattern '^EKRAN_ANAHTARI=(\S+)' | Select-Object -First 1).Matches.Groups[1].Value
Write-Host "  Raspberry Pi ekranı adresi:  http://$($ip):$port/?ekran=1&anahtar=$ekKey" -ForegroundColor Cyan
Write-Host "  .env içinde PANEL_PASSWORD belirlemeyi unutmayın (değiştirince windows\yeniden-baslat.bat dosyasını çalıştırın)."
Stop-Transcript | Out-Null
if (-not $Sessiz) { Read-Host "`nKapatmak için Enter" }
