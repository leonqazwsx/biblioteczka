# Generates the app icon (host/Biblioteczka.Host/Assets/biblioteczka.ico) and the MSIX package
# images (host/package/Assets) from host/package/icon-source.png, a square transparent master.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File host/tools/make-icon.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$source = [System.Drawing.Image]::FromFile((Resolve-Path (Join-Path $PSScriptRoot '..\package\icon-source.png')))
$out = Join-Path $PSScriptRoot '..\Biblioteczka.Host\Assets\biblioteczka.ico'
New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null

function New-Scaled([System.Drawing.Image]$image, [int]$size) {
  # Halve in steps first: one big bicubic jump to 16 px loses the shelf and spine bands.
  $current = $image
  while ($current.Width -ge $size * 4) {
    $half = [int][Math]::Ceiling($current.Width / 2)
    $next = New-Object System.Drawing.Bitmap $half, $half
    $g = [System.Drawing.Graphics]::FromImage($next)
    $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
    $g.DrawImage($current, 0, 0, $half, $half)
    $g.Dispose()
    if ($current -ne $image) { $current.Dispose() }
    $current = $next
  }
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
  $g.DrawImage($current, 0, 0, $size, $size)
  $g.Dispose()
  if ($current -ne $image) { $current.Dispose() }
  return $bmp
}

function New-IconPng([int]$size) {
  $bmp = New-Scaled $source $size
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  return ,$ms.ToArray()
}

$sizes = 16, 20, 24, 32, 40, 48, 64, 256
$images = foreach ($size in $sizes) { ,(New-IconPng $size) }
$stream = New-Object System.IO.MemoryStream
$writer = New-Object System.IO.BinaryWriter $stream
$writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $dim = if ($sizes[$i] -ge 256) { 0 } else { $sizes[$i] }
  $writer.Write([byte]$dim); $writer.Write([byte]$dim); $writer.Write([byte]0); $writer.Write([byte]0)
  $writer.Write([uint16]1); $writer.Write([uint16]32)
  $writer.Write([uint32]$images[$i].Length); $writer.Write([uint32]$offset)
  $offset += $images[$i].Length
}
foreach ($img in $images) { $writer.Write($img) }
$writer.Flush()
[System.IO.File]::WriteAllBytes($out, $stream.ToArray())
"wrote $out"

# MSIX package images (Store listing, Start menu, taskbar).
$assets = Join-Path $PSScriptRoot '..\package\Assets'
New-Item -ItemType Directory -Force -Path $assets | Out-Null
$square = @{ 'StoreLogo.png' = 50; 'Square44x44Logo.png' = 44; 'Square150x150Logo.png' = 150;
  'Square44x44Logo.targetsize-24_altform-unplated.png' = 24; 'Square44x44Logo.targetsize-48_altform-unplated.png' = 48 }
foreach ($name in $square.Keys) { [System.IO.File]::WriteAllBytes((Join-Path $assets $name), (New-IconPng $square[$name])) }
$wide = New-Object System.Drawing.Bitmap 310, 150
$g = [System.Drawing.Graphics]::FromImage($wide)
$icon = New-Scaled $source 150
$g.DrawImage($icon, 80, 0, 150, 150)
$wide.Save((Join-Path $assets 'Wide310x150Logo.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $wide.Dispose(); $icon.Dispose()
$source.Dispose()
"wrote $assets"
