# open HoDroid - controle do mouse do Windows
# Licenca: AGPL-3.0-or-later
param(
  [string]$Action = 'move',
  [int]$Dx = 0,
  [int]$Dy = 0,
  [string]$Button = 'left'
)

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class MouseCtl {
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, uint dwData, UIntPtr dwExtraInfo);
}
"@

switch ($Action) {
  'move'   { [MouseCtl]::mouse_event(0x0001, $Dx, $Dy, 0, [UIntPtr]::Zero) }
  'click'  {
    if ($Button -eq 'right') {
      [MouseCtl]::mouse_event(0x0008, 0, 0, 0, [UIntPtr]::Zero)
      [MouseCtl]::mouse_event(0x0010, 0, 0, 0, [UIntPtr]::Zero)
    } else {
      [MouseCtl]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
      [MouseCtl]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
    }
  }
  'scroll' {
    $notches = if ($Dy -eq 0) { 1 } else { $Dy }
    [MouseCtl]::mouse_event(0x0800, 0, 0, [uint32]($notches * 120), [UIntPtr]::Zero)
  }
  default  { Write-Error "Acao desconhecida: $Action"; exit 1 }
}
Write-Output "mouse: $Action"
