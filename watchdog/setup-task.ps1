# Registra o vigia como tarefa do Windows: inicia sozinho ao ligar o PC,
# roda em segundo plano para sempre (sem limite de 3 dias), e se travar
# por algum motivo o proprio Windows reinicia ele. Nao usa nenhuma senha.

$ErrorActionPreference = 'Stop'
$Base = $PSScriptRoot
$TaskName = 'VigiaTVLaJuana'

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Base\ssap-watchdog.ps1`""

$trigger = New-ScheduledTaskTrigger -AtStartup
$trigger.Delay = 'PT30S'   # espera 30s a rede subir antes de comecar

$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest

$settings = New-ScheduledTaskSettingsSet `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
    -StartWhenAvailable `
    -DontStopOnIdleEnd `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries

Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger `
    -Principal $principal -Settings $settings -Force | Out-Null

Write-Host "Tarefa '$TaskName' instalada: inicia ao ligar o PC, sem limite de tempo, reinicia sozinha se cair."
Start-ScheduledTask -TaskName $TaskName
Write-Host "Rodando agora. Veja o arquivo watchdog-ssap.log nesta pasta em alguns segundos."
