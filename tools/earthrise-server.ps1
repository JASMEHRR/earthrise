# Earthrise for Windows: unpacks the web app embedded in this same file and serves it at http://127.0.0.1:5173/.
# Run by dist\Earthrise.cmd (built by tools\make-windows-file.js); $f is the path of that file.
$ErrorActionPreference = 'Stop'
$port = 5173
$url = "http://127.0.0.1:$port/"
$web = Join-Path $env:LOCALAPPDATA 'Earthrise\web'
$crlf = "`r`n"

# Already running from an earlier double-click: just open the page.
$probe = New-Object Net.Sockets.TcpClient
try {
  if ($probe.ConnectAsync('127.0.0.1', $port).Wait(400) -and $probe.Connected) { Start-Process $url; exit 0 }
} catch { } finally { $probe.Close() }

# Unpack a fresh copy every start, so a newer download replaces the old app.
New-Item -ItemType Directory -Force -Path $web | Out-Null
$text = Get-Content -LiteralPath $f -Raw
$count = 0
foreach ($m in [regex]::Matches($text, '(?m)^#FILE (\S+) ([A-Za-z0-9+/=]+)\r?$')) {
  [IO.File]::WriteAllBytes((Join-Path $web $m.Groups[1].Value), [Convert]::FromBase64String($m.Groups[2].Value))
  $count++
}
if ($count -eq 0) { Write-Host 'This file is damaged (no app inside). Download it again.'; exit 1 }

$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8';
  '.png' = 'image/png'; '.svg' = 'image/svg+xml'; '.ico' = 'image/x-icon'; '.webp' = 'image/webp'; '.jpg' = 'image/jpeg' }
$listener = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback, $port)
try { $listener.Start() } catch { Write-Host "Port $port is busy on this PC, so Earthrise cannot start. Close whatever uses it and try again."; exit 1 }
Write-Host "Earthrise is running at $url (only this PC can open it)."
if (-not $env:EARTHRISE_NO_BROWSER) { Start-Process $url }

function Send-Reply($stream, [int]$code, [string]$status, [string]$type, [byte[]]$body) {
  $head = "HTTP/1.1 $code $status" + $crlf + "Content-Type: $type" + $crlf + "Content-Length: $($body.Length)" + $crlf +
    'Cache-Control: no-cache' + $crlf + 'Connection: close' + $crlf + $crlf
  $h = [Text.Encoding]::ASCII.GetBytes($head)
  $stream.Write($h, 0, $h.Length)
  if ($body.Length) { $stream.Write($body, 0, $body.Length) }
}

$root = [IO.Path]::GetFullPath($web).TrimEnd('\') + '\'
while ($true) {
  $client = $listener.AcceptTcpClient()
  try {
    $client.ReceiveTimeout = 3000
    $stream = $client.GetStream()
    $buf = New-Object byte[] 16384
    $n = 0
    do {
      $r = $stream.Read($buf, $n, $buf.Length - $n)
      $n += $r
    } while ($r -gt 0 -and $n -lt $buf.Length -and -not [Text.Encoding]::ASCII.GetString($buf, 0, $n).Contains($crlf + $crlf))
    $parts = ([Text.Encoding]::ASCII.GetString($buf, 0, $n) -split $crlf)[0] -split ' '
    if ($parts.Length -lt 2 -or ($parts[0] -ne 'GET' -and $parts[0] -ne 'HEAD')) { Send-Reply $stream 405 'Method Not Allowed' 'text/plain' ([byte[]]@()); continue }
    $rel = [Uri]::UnescapeDataString(($parts[1] -split '\?')[0]).TrimStart('/')
    if ($rel -eq '') { $rel = 'index.html' }
    $full = [IO.Path]::GetFullPath((Join-Path $web $rel))
    if (-not $full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $full -PathType Leaf)) {
      Send-Reply $stream 404 'Not Found' 'text/plain' ([Text.Encoding]::ASCII.GetBytes('Not found'))
      continue
    }
    $type = $types[[IO.Path]::GetExtension($full).ToLower()]
    if (-not $type) { $type = 'application/octet-stream' }
    $body = [IO.File]::ReadAllBytes($full)
    if ($parts[0] -eq 'HEAD') { $body = [byte[]]@() }
    Send-Reply $stream 200 'OK' $type $body
  } catch {
    # the browser opened a connection and sent nothing, or closed it early: skip it
  } finally { $client.Close() }
}
