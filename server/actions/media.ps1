# open HoDroid - teclas de midia do Windows
# Licenca: AGPL-3.0-or-later
param([string]$Action = 'playpause')

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class MediaKey {
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@

$map = @{
  playpause = 0xB3
  next      = 0xB0
  prev      = 0xB1
  stop      = 0xB2
  mute      = 0xAD
  volup     = 0xAF
  voldown   = 0xAE
}

$vk = $map[$Action]
if (-not $vk) { Write-Error "Acao desconhecida: $Action"; exit 1 }

[MediaKey]::keybd_event([byte]$vk, 0, 0, [UIntPtr]::Zero)
[MediaKey]::keybd_event([byte]$vk, 0, 2, [UIntPtr]::Zero)
Write-Output "midia: $Action"
