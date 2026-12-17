# Vigia leve das TVs LG do La Juana - SEM Node.js, SEM ares-cli.
# Fala direto com a TV pelo mesmo protocolo (SSAP) que qualquer app de
# controle remoto de celular usa. So PowerShell + .NET, que ja vem no Windows.

param(
    [switch]$Once,          # roda um ciclo so e sai (usado para teste)
    [string]$UpdateFile,    # aplica uma atualizacao de um arquivo local em vez do Drive
    [switch]$LibraryOnly   # teste de transicoes, sem conectar as TVs
)

$Version = 4
$Base = $PSScriptRoot
$App  = 'es.mundocomida.pantallas'
$Tvs  = @{ lajuana1 = '192.168.1.62'; lajuana2 = '192.168.1.85' }
$LogFile = "$Base\watchdog-ssap.log"
$TaskName = 'VigiaTVLaJuana'

# Atualizacao remota: o vigia busca no GitHub (e no Drive, como reserva) e so
# aceita arquivos assinados com a chave privada que fica no PC do dono.
$UpdateRawUrl = 'https://raw.githubusercontent.com/alexroger/mundo-comida-tv/main/vigia-latest.json'
$UpdateFolderId = '1KuBZFILlv-xRPDQ0O2oABWIrmV_HMjdT'
$UpdateEveryHours = 6
$UpdatePubKey = '<RSAKeyValue><Modulus>518B9hJP7aBPJ6FMuqFqoSnhys3fmxgxMGDbdu+FxHJ2ltKJg1n4k0ZgQwZlLJ0UgIYrZpby6T+3QsanOhMQ3Q1AjmHYVuVwALRFTUVlQK+jPm0dbHDML3GLec1djKurfdVUBEJLuwQIJPnE4m+5aUJDltH5anTdME7891FC3bx9QnLHOTvBY43AL6tbJ6ZcaxXR45/zL8So0o53mHwVopvc2s72ViYKke+qUxThcTkT8w478GGColVEINKXeqde2Ta8czJLqCwXx62gp/NIM7lfMbdGTd++4wVx3pqtoQXNAmO7j6liazj75OY3xwwNKyBizK+z0V4Hlq01y7VkltpOklihIfMoZX0JSIekPDDJxzmpTEkSBWOG3Nj/VpkI11wLuKFJYrJNlMaGO7p3xkBP8YPr33HMxcWQi3KgFv1kRKvPvS4dcBOYM1vq/P4/LED4be7M8Vdvmq4yruNQYcDLT3mT2XPw6AJjPx4Mc21KETwY5VF/oluyezayosKR</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>'

function Log($msg) {
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg"
    Add-Content -Path $LogFile -Value $line
    Write-Host $line
}

function Get-LatestUpdateJson {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $wc = New-Object Net.WebClient
    $wc.Encoding = [Text.Encoding]::UTF8
    if ($UpdateRawUrl) {
        try { return $wc.DownloadString("$($UpdateRawUrl)?t=$([DateTime]::UtcNow.Ticks)") }
        catch { Log "GitHub indisponivel ($($_.Exception.Message)), tentando o Drive" }
    }
    $html = $wc.DownloadString("https://drive.google.com/embeddedfolderview?id=$UpdateFolderId")
    $best = $null; $bestVer = $Version
    foreach ($block in ($html -split 'flip-entry"')) {
        $nm = [regex]::Match($block, 'vigia-v(\d+)\.json')
        $idm = [regex]::Match($block, '/file/d/([\w-]{20,})')
        if (-not $idm.Success) { $idm = [regex]::Match($block, 'entry-([\w-]{20,})') }
        if ($nm.Success -and $idm.Success -and [int]$nm.Groups[1].Value -gt $bestVer) {
            $bestVer = [int]$nm.Groups[1].Value; $best = $idm.Groups[1].Value
        }
    }
    if (-not $best) { return $null }
    $wc.DownloadString("https://drive.google.com/uc?export=download&id=$best")
}

function Invoke-UpdateCheck {
    try {
        $json = if ($UpdateFile) { [IO.File]::ReadAllText($UpdateFile) } else { Get-LatestUpdateJson }
        if (-not $json) { return }
        $u = $json | ConvertFrom-Json
        $newVer = [int]$u.version
        if ($newVer -le $Version) { return }

        $scriptBytes = [Convert]::FromBase64String($u.script)
        $sig = [Convert]::FromBase64String($u.sig)
        $ms = New-Object IO.MemoryStream
        $hdr = [Text.Encoding]::UTF8.GetBytes("vigia-tv-lajuana v=$newVer`n")
        $ms.Write($hdr, 0, $hdr.Length); $ms.Write($scriptBytes, 0, $scriptBytes.Length)
        $rsa = New-Object Security.Cryptography.RSACryptoServiceProvider
        $rsa.FromXmlString($UpdatePubKey)
        if (-not $rsa.VerifyData($ms.ToArray(), 'SHA256', $sig)) {
            Log "atualizacao v$newVer IGNORADA: assinatura invalida"
            return
        }

        $tmp = "$PSCommandPath.new"
        [IO.File]::WriteAllBytes($tmp, $scriptBytes)
        $errs = $null
        [void][Management.Automation.Language.Parser]::ParseFile($tmp, [ref]$null, [ref]$errs)
        if ($errs.Count) {
            Remove-Item -LiteralPath $tmp -Force
            Log "atualizacao v$newVer IGNORADA: script novo com erro de sintaxe"
            return
        }
        Copy-Item -LiteralPath $PSCommandPath -Destination "$PSCommandPath.bak" -Force
        Move-Item -LiteralPath $tmp -Destination $PSCommandPath -Force
        Log "atualizado da v$Version para a v$newVer"

        if (-not $Once) {
            Log "reiniciando para usar a versao nova..."
            Start-Process powershell.exe -WindowStyle Hidden -ArgumentList @(
                '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
                "Start-Sleep 5; Start-ScheduledTask -TaskName '$TaskName'")
            exit 0
        }
    } catch {
        Log "verificacao de atualizacao falhou: $($_.Exception.Message)"
    }
}

# ---------------------------------------------------------------------------
# Cliente WebSocket minimo (TLS, handshake RFC6455, frames de texto) - porta
# direta da classe WebSocket do slopbro.py (ja comprovada contra estas TVs).
# ---------------------------------------------------------------------------
class SimpleWebSocket {
    [System.Net.Sockets.TcpClient]$TcpClient
    [System.Net.Security.SslStream]$SslStream
    [byte[]]$RecvBuf = [byte[]]::new(0)

    SimpleWebSocket([string]$HostName, [int]$Port) {
        $this.TcpClient = New-Object System.Net.Sockets.TcpClient
        $pending = $this.TcpClient.ConnectAsync($HostName, $Port)
        if (-not $pending.Wait(3000)) { $this.TcpClient.Close(); throw 'TCP indisponivel' }
        $pending.GetAwaiter().GetResult()
        $callback = { param($s,$cert,$chain,$errors) $true }  # a TV usa certificado autoassinado, de proposito
        $this.SslStream = New-Object System.Net.Security.SslStream($this.TcpClient.GetStream(), $false, $callback)
        $this.SslStream.AuthenticateAsClient($HostName)
        $this.Handshake($HostName, $Port)
    }

    [void] Handshake([string]$HostName, [int]$Port) {
        $keyBytes = New-Object byte[] 16
        (New-Object Random).NextBytes($keyBytes)
        $key = [Convert]::ToBase64String($keyBytes)
        # Sem header Origin de proposito, igual ao slopbro.
        $req = "GET / HTTP/1.1`r`nHost: ${HostName}:${Port}`r`nUpgrade: websocket`r`nConnection: Upgrade`r`nSec-WebSocket-Key: $key`r`nSec-WebSocket-Version: 13`r`n`r`n"
        $reqBytes = [Text.Encoding]::ASCII.GetBytes($req)
        $this.SslStream.Write($reqBytes, 0, $reqBytes.Length)
        $this.SslStream.Flush()

        $header = $this.ReadHttpHeaders()
        $statusLine = ($header -split "`r`n")[0]
        if ($statusLine -notmatch ' 101 ') { throw "handshake inesperado: $statusLine" }

        $sha1 = [Security.Cryptography.SHA1]::Create()
        $guid = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
        $expected = [Convert]::ToBase64String($sha1.ComputeHash([Text.Encoding]::ASCII.GetBytes($key + $guid)))
        $acceptLine = ($header -split "`r`n") | Where-Object { $_ -match '^Sec-WebSocket-Accept:' }
        $accept = ($acceptLine -split ':', 2)[1].Trim()
        if ($accept -ne $expected) { throw 'Sec-WebSocket-Accept invalido' }
    }

    [string] ReadHttpHeaders() {
        $all = New-Object IO.MemoryStream
        $buf = New-Object byte[] 4096
        while ($true) {
            $allBytes = $all.ToArray()
            $bytes = [Text.Encoding]::ASCII.GetString($allBytes)
            if ($bytes.Contains("`r`n`r`n")) {
                $idx = $bytes.IndexOf("`r`n`r`n")
                $headerPart = $bytes.Substring(0, $idx)
                $restStart = $idx + 4
                $restLen = $allBytes.Length - $restStart
                if ($restLen -gt 0) {
                    $rest = New-Object byte[] $restLen
                    [Array]::Copy($allBytes, $restStart, $rest, 0, $restLen)
                    $this.RecvBuf = $rest
                }
                return $headerPart
            }
            $n = $this.SslStream.Read($buf, 0, $buf.Length)
            if ($n -le 0) { throw 'conexao fechada durante o handshake' }
            $all.Write($buf, 0, $n)
        }
        return ''
    }

    [byte[]] RecvExact([int]$n) {
        while ($this.RecvBuf.Length -lt $n) {
            $need = $n - $this.RecvBuf.Length
            $buf = New-Object byte[] ([Math]::Max(4096, $need))
            $read = $this.SslStream.Read($buf, 0, $buf.Length)
            if ($read -le 0) { throw 'conexao fechada' }
            $newBuf = New-Object byte[] ($this.RecvBuf.Length + $read)
            [Array]::Copy($this.RecvBuf, 0, $newBuf, 0, $this.RecvBuf.Length)
            [Array]::Copy($buf, 0, $newBuf, $this.RecvBuf.Length, $read)
            $this.RecvBuf = $newBuf
        }
        $data = New-Object byte[] $n
        [Array]::Copy($this.RecvBuf, 0, $data, 0, $n)
        $remaining = $this.RecvBuf.Length - $n
        $newRecvBuf = New-Object byte[] $remaining
        [Array]::Copy($this.RecvBuf, $n, $newRecvBuf, 0, $remaining)
        $this.RecvBuf = $newRecvBuf
        return $data
    }

    [void] SendText([string]$text) {
        $payload = [Text.Encoding]::UTF8.GetBytes($text)
        $len = $payload.Length
        $out = New-Object Collections.Generic.List[byte]
        $out.Add([byte](0x80 -bor 0x1))  # FIN + text opcode
        if ($len -lt 126) {
            $out.Add([byte](0x80 -bor $len))
        } elseif ($len -lt 65536) {
            $out.Add([byte](0x80 -bor 126))
            $lb = [BitConverter]::GetBytes([uint16]$len); [Array]::Reverse($lb)
            $out.AddRange($lb)
        } else {
            $out.Add([byte](0x80 -bor 127))
            $lb = [BitConverter]::GetBytes([uint64]$len); [Array]::Reverse($lb)
            $out.AddRange($lb)
        }
        $mask = New-Object byte[] 4
        (New-Object Random).NextBytes($mask)
        $out.AddRange($mask)
        $masked = New-Object byte[] $len
        for ($i = 0; $i -lt $len; $i++) { $masked[$i] = $payload[$i] -bxor $mask[$i % 4] }
        $out.AddRange($masked)
        $bytes = $out.ToArray()
        $this.SslStream.Write($bytes, 0, $bytes.Length)
        $this.SslStream.Flush()
    }

    [string] RecvText([int]$timeoutMs) {
        $this.SslStream.ReadTimeout = $timeoutMs
        while ($true) {
            $b01 = $this.RecvExact(2)
            $fin = ($b01[0] -band 0x80) -ne 0
            $opcode = $b01[0] -band 0x0F
            $masked = ($b01[1] -band 0x80) -ne 0
            $len = [int]($b01[1] -band 0x7F)
            if ($len -eq 126) {
                $lb = $this.RecvExact(2); [Array]::Reverse($lb); $len = [BitConverter]::ToUInt16($lb, 0)
            } elseif ($len -eq 127) {
                $lb = $this.RecvExact(8); [Array]::Reverse($lb); $len = [int][BitConverter]::ToUInt64($lb, 0)
            }
            $mask = if ($masked) { $this.RecvExact(4) } else { $null }
            $payload = if ($len -gt 0) { $this.RecvExact($len) } else { [byte[]]::new(0) }
            if ($mask) {
                for ($i = 0; $i -lt $payload.Length; $i++) { $payload[$i] = $payload[$i] -bxor $mask[$i % 4] }
            }
            if ($opcode -eq 0x1) { return [Text.Encoding]::UTF8.GetString($payload) }
            elseif ($opcode -eq 0x9) { $this.SendRaw(0xA, $payload) }  # ping -> pong
            elseif ($opcode -eq 0x8) { return $null }  # close
            # ignora outros frames e continua
        }
        return $null
    }

    [void] SendRaw([int]$opcode, [byte[]]$payload) {
        $len = $payload.Length
        $out = New-Object Collections.Generic.List[byte]
        $out.Add([byte](0x80 -bor $opcode))
        $out.Add([byte](0x80 -bor $len))
        $mask = New-Object byte[] 4
        (New-Object Random).NextBytes($mask)
        $out.AddRange($mask)
        $masked = New-Object byte[] $len
        for ($i = 0; $i -lt $len; $i++) { $masked[$i] = $payload[$i] -bxor $mask[$i % 4] }
        $out.AddRange($masked)
        $bytes = $out.ToArray()
        $this.SslStream.Write($bytes, 0, $bytes.Length)
    }

    [void] Close() {
        try { $this.SslStream.Close() } catch {}
        try { $this.TcpClient.Close() } catch {}
    }
}

# ---------------------------------------------------------------------------
# Camada SSAP: registrar (parear) e enviar comandos
# ---------------------------------------------------------------------------
$Manifest = @{
    manifestVersion = 1
    appVersion = '1.0'
    appId = 'tv.lajuana.watchdog'
    vendorId = 'lajuana'
    localizedAppNames = @{ '' = 'Vigia La Juana' }
    localizedVendorNames = @{ '' = 'La Juana' }
    permissions = @('LAUNCH','CLOSE','READ_APP_STATUS','READ_INSTALLED_APPS','READ_RUNNING_APPS','READ_POWER_STATE')
}

# Chaves ficam em ProgramData: a conta SYSTEM sempre consegue gravar ali,
# independente de onde a pasta do vigia foi copiada.
$KeyDir = Join-Path $(if ($env:ProgramData) { $env:ProgramData } else { [IO.Path]::GetTempPath() }) 'VigiaTVLaJuana'
if (-not $LibraryOnly -and -not (Test-Path -LiteralPath $KeyDir)) { New-Item -ItemType Directory -Path $KeyDir -Force | Out-Null }

# Se uma TV pedir pareamento de novo logo depois de parear, para de insistir
# nela por um tempo, para nao ficar enchendo a tela de pedidos.
$LastPairing = @{}
$PausedUntil = @{}

function Get-KeyPath($ip) {
    $kp = Join-Path $KeyDir "$ip.key"
    $bundled = Join-Path $Base "$ip.key"
    if (-not (Test-Path -LiteralPath $kp) -and (Test-Path -LiteralPath $bundled)) {
        Copy-Item -LiteralPath $bundled -Destination $kp -Force
    }
    $kp
}

function Register-SSAP($ws, $ip) {
    $storedKey = ''
    $kp = Get-KeyPath $ip
    if (Test-Path -LiteralPath $kp) { $storedKey = ([IO.File]::ReadAllText($kp)).Trim() }

    $payload = @{ forcePairing = $false; pairingType = 'PROMPT'; manifest = $Manifest }
    if ($storedKey) { $payload['client-key'] = $storedKey }
    $msg = @{ id = 'register_1'; type = 'register'; payload = $payload }
    $ws.SendText(($msg | ConvertTo-Json -Depth 10 -Compress))

    # Da tempo de a pessoa pegar o controle e aceitar. Um timeout de leitura
    # no meio quebra a conexao TLS e o "aceitar" na TV iria para o nada.
    $deadline = (Get-Date).AddSeconds(120)
    $prompted = $false
    while ((Get-Date) -lt $deadline) {
        $remainingMs = [int][Math]::Max(1000, ($deadline - (Get-Date)).TotalMilliseconds)
        $raw = $ws.RecvText($remainingMs)
        if ($null -eq $raw) { throw 'conexao fechada durante registro' }
        $m = $raw | ConvertFrom-Json
        if ($m.type -eq 'registered') {
            $newKey = $m.payload.'client-key'
            if ($newKey -and $newKey -ne $storedKey) {
                try {
                    [IO.File]::WriteAllText($kp, $newKey)
                    Log "$ip : pareado, chave salva em $kp"
                } catch {
                    Log "$ip : ERRO ao salvar a chave em $kp - $($_.Exception.Message)"
                }
            }
            return
        }
        if ($m.type -eq 'response' -and $m.payload.pairingType) {
            if (-not $prompted) {
                $prompted = $true
                $hint = if ($storedKey) { "chave salva foi recusada pela TV" } else { "sem chave salva em $kp" }
                Log "$ip : aceite o pareamento na tela da TV... ($hint)"
                $prev = $LastPairing[$ip]
                $LastPairing[$ip] = Get-Date
                if ($prev -and ((Get-Date) - $prev).TotalMinutes -lt 10) {
                    $PausedUntil[$ip] = (Get-Date).AddMinutes(30)
                    throw 'a TV pediu pareamento de novo logo em seguida; pausando esta TV por 30 min para nao incomodar'
                }
            }
            continue
        }
        if ($m.type -eq 'error') { throw "registro recusado: $($m.error)" }
    }
    throw 'tempo esgotado esperando o pareamento'
}

function Invoke-SSAP($ws, $uri, $payload) {
    $id = "req_$(Get-Random)"
    $msg = @{ id = $id; type = 'request'; uri = $uri; payload = $payload }
    $ws.SendText(($msg | ConvertTo-Json -Depth 10 -Compress))
    $deadline = (Get-Date).AddSeconds(15)
    while ((Get-Date) -lt $deadline) {
        $raw = $ws.RecvText(15000)
        if ($null -eq $raw) { throw 'conexao fechada' }
        $m = $raw | ConvertFrom-Json
        if ($m.id -eq $id) { return $m }
    }
    throw "tempo esgotado esperando resposta de $uri"
}

# Uma TV tem sua propria sessao e estado. Trocar de app, canal ou HDMI
# significa uso manual; nunca confundir uma resposta vazia com troca de app.
$Observations = @{}
$Connections = @{}
function New-Observation {
    @{ mode = 'boot'; lastLaunch = 0L; offlineSince = 0L }
}
function Get-LaunchDecision($s, [string]$power, [string]$foreground, [long]$now, [bool]$connected) {
    if (-not $connected) {
        if (-not $s.offlineSince) { $s.offlineSince = $now }
        return $false
    }
    # Um corte completo de energia pode impedir a TV de anunciar standby.
    # Perda de transporte prolongada (120s) e um indicio, nao um evento certo.
    if ($s.offlineSince -and ($now - $s.offlineSince) -ge 120 -and $power -eq 'Active') {
        $s.mode = 'boot'; $s.lastLaunch = 0L
    }
    $s.offlineSince = 0L
    if ($power -in @('Active Standby','Suspend','Power Off')) {
        $s.mode = 'boot'; $s.lastLaunch = 0L
        return $false
    }
    if ($power -eq 'Screen Off' -or ($power -and $power -ne 'Active')) { return $false }
    if (-not $foreground) { return $false }
    if ($foreground -eq $App) {
        $s.mode = 'playing'
        return $false
    }
    if ($s.mode -eq 'playing') {
        $s.mode = 'manual'
        return $false
    }
    if ($s.mode -eq 'manual') { return $false }
    # Depois de detectar standby, so iniciar com energia ativa confirmada.
    if ($power -ne 'Active') { return $false }
    if ($s.lastLaunch -and ($now - $s.lastLaunch) -lt 60) { return $false }
    $s.lastLaunch = $now
    return $true
}
function Get-Observation($ip) {
    if (-not $Observations.ContainsKey($ip)) {
        $s = New-Observation
        $file = Join-Path $KeyDir "$ip.state.json"
        try {
            if (Test-Path -LiteralPath $file) {
                $saved = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
                if ($saved.mode -in @('manual','playing','boot')) { $s.mode = $saved.mode }
                $s.lastLaunch = [long]$saved.lastLaunch
                $s.offlineSince = [long]$saved.offlineSince
            }
        } catch { Log "$ip : estado anterior indisponivel - $_" }
        $Observations[$ip] = $s
    }
    $Observations[$ip]
}
function Save-Observation($ip, $s) {
    $file = Join-Path $KeyDir "$ip.state.json"
    try {
        $tmp = "$file.tmp"
        [IO.File]::WriteAllText($tmp, ($s | ConvertTo-Json -Compress))
        Move-Item -LiteralPath $tmp -Destination $file -Force
    } catch { Log "$ip : nao foi possivel salvar estado - $_" }
}
function Close-Connection($ip) {
    if ($Connections.ContainsKey($ip)) {
        try { $Connections[$ip].Close() } catch {}
        $Connections.Remove($ip)
    }
}
function Invoke-TvCheck($name, $ip) {
    if ($PausedUntil[$ip] -and (Get-Date) -lt $PausedUntil[$ip]) { return }
    $s = Get-Observation $ip
    $before = $s | ConvertTo-Json -Compress
    $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $transport = $false
    try {
        if (-not $Connections.ContainsKey($ip)) {
            $ws = [SimpleWebSocket]::new($ip, 3001)
            $Connections[$ip] = $ws
            $transport = $true
            Register-SSAP $ws $ip
        }
        $transport = $true
        $ws = $Connections[$ip]
        $pr = Invoke-SSAP $ws 'ssap://com.webos.service.tvpower/power/getPowerState' @{}
        $power = if ($pr.type -eq 'response' -and $pr.payload.returnValue -ne $false) { [string]$pr.payload.state } else { '' }
        $currentApp = ''
        if ($power -notin @('Active Standby','Suspend','Power Off','Screen Off')) {
            $fg = Invoke-SSAP $ws 'ssap://com.webos.applicationManager/getForegroundAppInfo' @{}
            if ($fg.type -eq 'response' -and $fg.payload.returnValue -ne $false) { $currentApp = [string]$fg.payload.appId }
        }
        $launch = Get-LaunchDecision $s $power $currentApp $now $true
        Log "$name : energia='$power' app='$currentApp' modo=$($s.mode)"
        if ($launch) {
            Log "$name : abrindo $App no inicio da TV ..."
            $r = Invoke-SSAP $ws 'ssap://system.launcher/launch' @{ id = $App }
            if ($r.type -eq 'error' -or $r.payload.returnValue -eq $false) { Log "$name : falha ao abrir: $($r.error)" }
        }
    } catch {
        # Erros de pareamento, de resposta ou de permissao nao significam TV desligada.
        if (-not $transport) { [void](Get-LaunchDecision $s '' '' $now $false) }
        Close-Connection $ip
        Log "$name : erro - $_"
    } finally {
        if (($s | ConvertTo-Json -Compress) -ne $before) { Save-Observation $ip $s }
    }
}

if ($LibraryOnly) { return }
# Impede duplicatas v4 na mesma maquina (copias antigas v3 devem ser encerradas).
$instance = New-Object System.Threading.Mutex($false, 'Global\MundoComidaTVLaJuanaV4')
try { $owned = $instance.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
if (-not $owned) { Log 'Vigia v4 ja esta em execucao'; exit 0 }
Log "=== Vigia SSAP v$Version iniciado (PID $PID) ==="
Invoke-UpdateCheck
if ($Once) {
    foreach ($d in $Tvs.Keys) { Invoke-TvCheck $d $Tvs[$d]; Close-Connection $Tvs[$d] }
    exit 0
}

$nextUpdateCheck = (Get-Date).AddHours($UpdateEveryHours)
while ($true) {
    $logItem = Get-Item -LiteralPath $LogFile -ErrorAction SilentlyContinue
    if ($logItem -and $logItem.Length -gt 2MB) { Move-Item -LiteralPath $LogFile -Destination "$LogFile.old" -Force }
    if ((Get-Date) -ge $nextUpdateCheck) {
        Invoke-UpdateCheck
        $nextUpdateCheck = (Get-Date).AddHours($UpdateEveryHours)
    }
    foreach ($d in $Tvs.Keys) { Invoke-TvCheck $d $Tvs[$d] }
    Start-Sleep -Seconds 5
}
