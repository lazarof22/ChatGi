# ChatGi - Copia de seguridad (MongoDB + archivos subidos)
# Uso:  npm run backup        (desde la raiz del proyecto)
#       powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -OutDir D:\backups -KeepDays 30
#
# Genera backups\chatgi-backup-AAAAMMDD-HHMMSS.zip con:
#   db\      volcado de MongoDB (mongodump) o volcado JSON (scripts\db-dump.mjs) si mongodump no esta instalado
#   uploads\ archivos del chat (files, avatares y avatares de equipos)
#   env\     server\.env (solo si se indica -IncludeEnv; contiene secretos, protegelo)
param(
  [string]$OutDir = "",
  [int]$KeepDays = 14,
  [switch]$IncludeEnv
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $root "backups" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$tmp = Join-Path $OutDir "_tmp-$stamp"
$dbOut = Join-Path $tmp "db"
$upOut = Join-Path $tmp "uploads"
New-Item -ItemType Directory -Force -Path $dbOut, $upOut | Out-Null

# Leer MONGO_URI desde server\.env (o usar el valor por defecto)
$mongoUri = "mongodb://127.0.0.1:27017/chatgi"
$envFile = Join-Path $root "server\.env"
if (Test-Path $envFile) {
  $line = Get-Content $envFile | Where-Object { $_ -match '^\s*MONGO_URI\s*=' } | Select-Object -First 1
  if ($line) { $mongoUri = ($line -replace '^\s*MONGO_URI\s*=\s*', '').Trim() }
}

function Find-MongoTool([string]$name) {
  $base = "C:\Program Files\MongoDB\Server"
  if (Test-Path $base) {
    $versions = Get-ChildItem $base -Directory | Sort-Object Name -Descending
    foreach ($v in $versions) {
      $candidate = Join-Path $v.FullName "bin\$name.exe"
      if (Test-Path $candidate) { return $candidate }
    }
  }
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

Write-Host "ChatGi - creando copia de seguridad..."
$dumpOk = $false
$mongodump = Find-MongoTool "mongodump"
if ($mongodump) {
  try {
    & $mongodump --uri="$mongoUri" --out="$dbOut" --quiet | Out-Null
    if ($LASTEXITCODE -eq 0) { $dumpOk = $true; Write-Host "  MongoDB: volcado con mongodump" }
  } catch {
    Write-Warning "mongodump fallo: $($_.Exception.Message)"
  }
}
if (-not $dumpOk) {
  # Alternativa sin mongodump: volcar todas las colecciones a JSON (Extended JSON)
  # usando el driver de MongoDB que ya trae el servidor. Funciona con mongod en marcha.
  Remove-Item -Path $dbOut -Recurse -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force -Path $dbOut | Out-Null
  Write-Host "  mongodump no disponible: usando volcado JSON (scripts\db-dump.mjs)..."
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { throw "No se encontro mongodump ni Node.js para volcar la base de datos." }
  & $node.Source (Join-Path $root "scripts\db-dump.mjs") dump $dbOut
  if ($LASTEXITCODE -ne 0) { Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue; throw "Fallo el volcado de la base de datos." }
  $dumpOk = $true
}

$uploads = Join-Path $root "server\uploads"
if (Test-Path $uploads) {
  foreach ($sub in @("files", "avatars", "group-avatars")) {
    $src = Join-Path $uploads $sub
    if (Test-Path $src) { Copy-Item -Path $src -Destination (Join-Path $upOut $sub) -Recurse -Force }
  }
  Write-Host "  Archivos subidos: incluidos"
}

if ($IncludeEnv -and (Test-Path $envFile)) {
  $envOut = Join-Path $tmp "env"
  New-Item -ItemType Directory -Force -Path $envOut | Out-Null
  Copy-Item -Path $envFile -Destination (Join-Path $envOut "server.env") -Force
}

$zip = Join-Path $OutDir "chatgi-backup-$stamp.zip"
Compress-Archive -Path (Join-Path $tmp "*") -DestinationPath $zip -CompressionLevel Optimal -Force
Remove-Item -Path $tmp -Recurse -Force

$sizeMb = [math]::Round((Get-Item $zip).Length / 1MB, 2)
Write-Host "  Backup creado: $zip ($sizeMb MB)"

# Rotacion: eliminar backups con mas de KeepDays dias
if ($KeepDays -gt 0) {
  $limit = (Get-Date).AddDays(-$KeepDays)
  Get-ChildItem $OutDir -Filter "chatgi-backup-*.zip" | Where-Object { $_.LastWriteTime -lt $limit } | ForEach-Object {
    Remove-Item $_.FullName -Force
    Write-Host "  Backup antiguo eliminado: $($_.Name)"
  }
}

Write-Host ""
Write-Host "Para restaurar:"
Write-Host "  1) Deten el servidor ChatGi."
Write-Host "  2) Descomprime el ZIP en una carpeta temporal."
Write-Host "  3) Restaura la base de datos (con MongoDB en marcha):"
Write-Host "     - Si el ZIP trae db\chatgi:  mongorestore --uri=`"$mongoUri`" --drop `"carpeta_temporal\db`""
Write-Host "     - Si el ZIP trae db con archivos .json:  node scripts\db-dump.mjs restore `"carpeta_temporal\db`""
Write-Host "  4) Copia el contenido de uploads en $root\server\uploads."
Write-Host "  5) Inicia el servidor (npm start)."
