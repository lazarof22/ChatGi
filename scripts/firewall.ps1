# ChatGi - Abrir (o cerrar) el puerto del servidor en el Firewall de Windows
# Uso (PowerShell como Administrador):
#   powershell -ExecutionPolicy Bypass -File scripts\firewall.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\firewall.ps1 -Port 4000
#   powershell -ExecutionPolicy Bypass -File scripts\firewall.ps1 -Remove
param(
  [int]$Port = 4000,
  [switch]$Remove
)

$ErrorActionPreference = "Stop"
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host "Este script necesita permisos de administrador. Abre PowerShell como Administrador y vuelve a intentarlo." -ForegroundColor Red
  exit 1
}

$ruleName = "ChatGi LAN TCP $Port"

if ($Remove) {
  $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
  if ($existing) {
    $existing | Remove-NetFirewallRule
    Write-Host "Regla '$ruleName' eliminada." -ForegroundColor Yellow
  } else {
    Write-Host "La regla '$ruleName' no existe."
  }
  exit 0
}

# Recrear la regla para evitar duplicados
Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule `
  -DisplayName $ruleName `
  -Description "Permite el acceso a ChatGi desde la red local (LAN) por el puerto TCP $Port." `
  -Direction Inbound `
  -Action Allow `
  -Protocol TCP `
  -LocalPort $Port `
  -Profile Private, Domain `
  -Enabled True | Out-Null

Write-Host "Regla '$ruleName' creada correctamente (perfiles Privado y Dominio)." -ForegroundColor Green
Write-Host "Los equipos de la misma red ya pueden abrir:  http://<IP-de-este-equipo>:$Port"
Write-Host ""
Write-Host "Nota: si el perfil de red de Windows esta en 'Publico', cambialo a 'Privado' o agrega ese perfil manualmente."
Write-Host "Para cerrar el puerto:  powershell -ExecutionPolicy Bypass -File scripts\firewall.ps1 -Remove"
