param(
    [switch]$NoBrowser,
    [switch]$KayKit,
    [switch]$Duelist,
    [ValidateRange(0, 86400)][int]$RunForSeconds = 0
)
$ErrorActionPreference = 'Stop'
$server = $null
$readyFile = Join-Path ([IO.Path]::GetTempPath()) ('arcane-game-' + [guid]::NewGuid().ToString('N') + '.json')
try {
    $root = Join-Path $PSScriptRoot 'prototype'
    if (-not (Test-Path -LiteralPath (Join-Path $root 'index.html') -PathType Leaf)) {
        throw '找不到 prototype/index.html。请保持启动脚本与 prototype 文件夹位于同一目录。'
    }
    $node = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    $nodePath = if ($node) { $node.Source } else { $null }
    if (-not $nodePath) {
        foreach ($candidate in @('E:\Program Files\nodejs\node.exe', "$env:ProgramFiles\nodejs\node.exe")) {
            if (Test-Path -LiteralPath $candidate -PathType Leaf) { $nodePath = $candidate; break }
        }
    }
    if (-not $nodePath) { throw '未找到现有 Node.js。请提供已安装 node.exe 的位置；启动器不会自动安装软件。' }
    $nodeCode = @'
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = process.env.ARCANE_GAME_ROOT, ready = process.env.ARCANE_GAME_READY;
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8',
 '.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary',
 '.wasm':'application/wasm','.ico':'image/x-icon'};
const server = http.createServer((req,res) => {
 if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
 let rel; try { rel = decodeURIComponent(new URL(req.url,'http://localhost').pathname); }
 catch { res.writeHead(400); res.end('Bad request'); return; }
 if (rel === '/') rel = '/index.html';
 const file = path.resolve(root, '.' + rel);
 if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
 fs.stat(file, (err, stat) => {
  if (err || !stat.isFile()) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, {'Content-Type':types[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length':stat.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  if (req.method === 'HEAD') { res.end(); return; }
  const stream = fs.createReadStream(file); stream.on('error', () => res.destroy()); stream.pipe(res);
 });
});
let port = 8850;
server.on('error', err => {
 if (err.code === 'EADDRINUSE' && port < 8950) { port++; server.listen(port,'127.0.0.1'); }
 else { fs.writeFileSync(ready,JSON.stringify({error:err.message})); process.exit(1); }
});
server.on('listening', () => fs.writeFileSync(ready,JSON.stringify({url:`http://127.0.0.1:${port}/index.html`,pid:process.pid})));
server.listen(port,'127.0.0.1');
'@
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($nodeCode))
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $nodePath
    $info.Arguments = '-e "eval(Buffer.from(''' + $encoded + ''',''base64'').toString())"'
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.EnvironmentVariables['ARCANE_GAME_ROOT'] = [IO.Path]::GetFullPath($root)
    $info.EnvironmentVariables['ARCANE_GAME_READY'] = $readyFile
    $server = [Diagnostics.Process]::Start($info)
    $deadline = [DateTime]::UtcNow.AddSeconds(12)
    while (-not (Test-Path -LiteralPath $readyFile)) {
        if ($server.HasExited) { throw '本地服务器启动失败，Node.js 已退出。' }
        if ([DateTime]::UtcNow -gt $deadline) { throw '本地服务器启动超时。' }
        Start-Sleep -Milliseconds 100
    }
    $status = Get-Content -Raw -Encoding UTF8 -LiteralPath $readyFile | ConvertFrom-Json
    if ($status.error) { throw ('本地服务器错误：' + $status.error) }
    if ($Duelist) { $status.url += '?duelist=1' }
    elseif ($KayKit) { $status.url += '?kaykit=1&meadow=1' }
    $response = Invoke-WebRequest -UseBasicParsing -Uri $status.url -TimeoutSec 5
    if ($response.StatusCode -ne 200) { throw '游戏页面响应异常。' }
    Write-Host ('游戏已启动：' + $status.url) -ForegroundColor Green
    Write-Host '保留此窗口。回到此窗口按 Enter 或 Ctrl+C，即可关闭本次服务器。'
    Write-Host '关闭浏览器标签页不会关闭服务器；本次进度不支持退出后续玩。'
    if (-not $NoBrowser) { Start-Process $status.url | Out-Null }
    if ($RunForSeconds -gt 0) { Start-Sleep -Seconds $RunForSeconds }
    else { [void](Read-Host '结束试玩后按 Enter') }
} catch {
    Write-Host ('启动失败：' + $_.Exception.Message) -ForegroundColor Red
    exit 1
} finally {
    if ($server -and -not $server.HasExited) {
        $server.Kill()
        $server.WaitForExit()
        Write-Host '本次游戏服务器已停止。'
    }
    if (Test-Path -LiteralPath $readyFile) { Remove-Item -LiteralPath $readyFile -Force }
}
