# open HoDroid - acoes de sistema do Windows
# Licenca: AGPL-3.0-or-later
param([string]$Action = 'lock')

switch ($Action) {
  'lock'  { rundll32.exe user32.dll,LockWorkStation; Write-Output 'bloqueado' }
  'sleep' { rundll32.exe powrprof.dll,SetSuspendState 0,1,0; Write-Output 'dormindo' }
  default { Write-Error "Acao desconhecida: $Action"; exit 1 }
}
