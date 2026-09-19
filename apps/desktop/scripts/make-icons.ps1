<#
  生成 Windows 客户端图标（PNG + 多尺寸 ICO）

  用法：
    pnpm --filter @ccs/desktop icon

  换成正式 logo（推荐）：
    1. 把一张 1024x1024 的 PNG 放在 apps/desktop/ 下
    2. pnpm --filter @ccs/desktop exec tauri icon .\logo-1024.png
    （tauri icon 会覆盖 src-tauri/icons 下的同名文件，本脚本可不再运行）

  本脚本只依赖 System.Drawing，兼容 Windows PowerShell 5.1 与 PowerShell 7。
#>
param(
  [string]$OutDir = (Join-Path $PSScriptRoot '..\src-tauri\icons')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$OutDir = [System.IO.Path]::GetFullPath($OutDir)
if (-not (Test-Path $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}

# 品牌色：与网页 favicon 一致（#1E40AF 蓝底 + 白色 C）
$brandColor = [System.Drawing.Color]::FromArgb(255, 30, 64, 175)
$textColor = [System.Drawing.Color]::White

# ── 画一张 logo：圆角方块 + 白色 C ──────────────────────────────
function New-LogoBitmap([int]$Size) {
  $bmp = [System.Drawing.Bitmap]::new($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear([System.Drawing.Color]::Transparent)

  $pad = [int][Math]::Round($Size * 0.02)
  $side = $Size - $pad * 2
  $radius = [single]($side * 0.22)
  $d = [single]($radius * 2)

  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $path.AddArc([single]$pad, [single]$pad, $d, $d, 180, 90)
  $path.AddArc([single]($pad + $side - $d), [single]$pad, $d, $d, 270, 90)
  $path.AddArc([single]($pad + $side - $d), [single]($pad + $side - $d), $d, $d, 0, 90)
  $path.AddArc([single]$pad, [single]($pad + $side - $d), $d, $d, 90, 90)
  $path.CloseFigure()

  $bgBrush = [System.Drawing.SolidBrush]::new($brandColor)
  $g.FillPath($bgBrush, $path)

  $font = [System.Drawing.Font]::new(
    'Segoe UI',
    [single]($side * 0.66),
    [System.Drawing.FontStyle]::Bold,
    [System.Drawing.GraphicsUnit]::Pixel
  )
  $format = [System.Drawing.StringFormat]::new()
  $format.Alignment = [System.Drawing.StringAlignment]::Center
  $format.LineAlignment = [System.Drawing.StringAlignment]::Center
  $textBrush = [System.Drawing.SolidBrush]::new($textColor)
  $rect = [System.Drawing.RectangleF]::new(0, 0, [single]$Size, [single]$Size)
  $g.DrawString('C', $font, $textBrush, $rect, $format)

  $bgBrush.Dispose()
  $textBrush.Dispose()
  $font.Dispose()
  $format.Dispose()
  $path.Dispose()
  $g.Dispose()
  return $bmp
}

# ── 取像素：GDI+ 的 Format32bppArgb 内存布局就是 BGRA，可直接用 ──
function Get-PixelBuffer([System.Drawing.Bitmap]$Bitmap) {
  $w = $Bitmap.Width
  $h = $Bitmap.Height
  $rect = [System.Drawing.Rectangle]::new(0, 0, $w, $h)
  $locked = $Bitmap.LockBits(
    $rect,
    [System.Drawing.Imaging.ImageLockMode]::ReadOnly,
    [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
  )
  try {
    $stride = $locked.Stride
    $buffer = New-Object byte[] ($stride * $h)
    [System.Runtime.InteropServices.Marshal]::Copy($locked.Scan0, $buffer, 0, $buffer.Length)
  } finally {
    $Bitmap.UnlockBits($locked)
  }
  return [pscustomobject]@{ Buffer = $buffer; Stride = $stride; Width = $w; Height = $h }
}

# ── 造一个 ICO 用的 DIB：BITMAPINFOHEADER + 自下而上的 BGRA + 全零 AND 掩码 ──
function New-IconDib([System.Drawing.Bitmap]$Bitmap) {
  $px = Get-PixelBuffer $Bitmap
  $w = $px.Width
  $h = $px.Height

  $ms = [System.IO.MemoryStream]::new()
  $bw = [System.IO.BinaryWriter]::new($ms)
  try {
    $bw.Write([int]40)              # biSize
    $bw.Write([int]$w)              # biWidth
    $bw.Write([int]($h * 2))        # biHeight = XOR 高度 + AND 掩码高度
    $bw.Write([int16]1)             # biPlanes
    $bw.Write([int16]32)            # biBitCount
    $bw.Write([int]0)               # biCompression = BI_RGB
    $bw.Write([int]0)               # biSizeImage
    $bw.Write([int]0)               # biXPelsPerMeter
    $bw.Write([int]0)               # biYPelsPerMeter
    $bw.Write([int]0)               # biClrUsed
    $bw.Write([int]0)               # biClrImportant

    for ($y = $h - 1; $y -ge 0; $y--) {
      $bw.Write($px.Buffer, $y * $px.Stride, $w * 4)
    }

    $maskStride = [int]([Math]::Ceiling($w / 32.0) * 4)
    $mask = New-Object byte[] ($maskStride * $h)
    $bw.Write($mask, 0, $mask.Length)
    $bw.Flush()

    return ,$ms.ToArray()
  } finally {
    $bw.Dispose()
    $ms.Dispose()
  }
}

Write-Host "-> 生成图标到 $OutDir"

# ── PNG ────────────────────────────────────────────────────────
$pngTargets = [ordered]@{
  '32x32.png'      = 32
  '128x128.png'    = 128
  '128x128@2x.png' = 256
  'icon.png'       = 512
}
foreach ($name in $pngTargets.Keys) {
  $size = $pngTargets[$name]
  $bmp = New-LogoBitmap $size
  try {
    $bmp.Save((Join-Path $OutDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $bmp.Dispose()
  }
  Write-Host ("   PNG  {0}  ({1}x{1})" -f $name, $size)
}

# ── 多尺寸 ICO ─────────────────────────────────────────────────
$icoSizes = @(16, 24, 32, 48, 64, 128, 256)
$dibs = New-Object System.Collections.ArrayList
foreach ($size in $icoSizes) {
  $bmp = New-LogoBitmap $size
  try {
    [void]$dibs.Add((New-IconDib $bmp))
  } finally {
    $bmp.Dispose()
  }
}

$icoPath = Join-Path $OutDir 'icon.ico'
$fs = [System.IO.File]::Create($icoPath)
$bw = [System.IO.BinaryWriter]::new($fs)
try {
  $count = $dibs.Count
  $bw.Write([uint16]0)              # idReserved
  $bw.Write([uint16]1)              # idType = icon
  $bw.Write([uint16]$count)         # idCount

  $offset = 6 + 16 * $count
  for ($i = 0; $i -lt $count; $i++) {
    $size = $icoSizes[$i]
    $length = $dibs[$i].Length
    $dim = 0
    if ($size -lt 256) { $dim = $size }
    $bw.Write([byte]$dim)           # bWidth（0 表示 256）
    $bw.Write([byte]$dim)           # bHeight
    $bw.Write([byte]0)              # bColorCount
    $bw.Write([byte]0)              # bReserved
    $bw.Write([uint16]1)            # wPlanes
    $bw.Write([uint16]32)           # wBitCount
    $bw.Write([uint32]$length)      # dwBytesInRes
    $bw.Write([uint32]$offset)      # dwImageOffset
    $offset += $length
  }
  foreach ($dib in $dibs) {
    $bw.Write($dib, 0, $dib.Length)
  }
  $bw.Flush()
} finally {
  $bw.Dispose()
  $fs.Dispose()
}

# ── 回读校验（格式不合法时这里会抛错）─────────────────────────
$icon = [System.Drawing.Icon]::new($icoPath)
try {
  $icoKb = [Math]::Round((Get-Item $icoPath).Length / 1KB, 1)
  Write-Host ("   ICO  icon.ico  ({0} 个尺寸：{1}，{2} KB，默认取 {3}x{3})" -f `
      $icoSizes.Count, ($icoSizes -join '/'), $icoKb, $icon.Width)
} finally {
  $icon.Dispose()
}

Write-Host "完成。" -ForegroundColor Green
