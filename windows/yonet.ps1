# Balta - yeniden başlat / durdur / kaldır
param([ValidateSet('yeniden', 'durdur', 'kaldir')] [string]$islem = 'yeniden')
$dir = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
$flag = Join-Path $dir 'data\DURDUR'
$script = Join-Path $dir 'src\index.js'

function Stop-Balta {
    # Bekçi döngüsüne "durma" işareti bırak, sonra SADECE bu klasördeki Balta'yı kapat
    New-Item -ItemType File -Force $flag | Out-Null
    Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine.Contains($script) } |
        ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {} }
    for ($i = 0; $i -lt 15 -and (Test-Path $flag); $i++) { Start-Sleep 1 }   # bekçi işareti görüp çıksın
    Stop-ScheduledTask -TaskName 'Balta' -ErrorAction SilentlyContinue
    Remove-Item $flag -ErrorAction SilentlyContinue
}

switch ($islem) {
    'yeniden' { Stop-Balta; Start-Sleep 1; Start-ScheduledTask -TaskName 'Balta'; Write-Host 'Balta yeniden başlatıldı.' }
    'durdur'  { Stop-Balta; Write-Host 'Balta durduruldu (bilgisayar yeniden açılınca tekrar başlar).' }
    'kaldir'  {
        Stop-Balta
        Unregister-ScheduledTask -TaskName 'Balta' -Confirm:$false -ErrorAction SilentlyContinue
        Remove-NetFirewallRule -DisplayName 'Balta paneli' -ErrorAction SilentlyContinue
        Write-Host "Otomatik başlatma kaldırıldı. Kayıtlar $dir\data klasöründe duruyor."
    }
}
Start-Sleep 2
