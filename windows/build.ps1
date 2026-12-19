# Builds ChartsView.exe with the C# compiler that ships with Windows. lib: DLLs from the NuGet package Microsoft.Web.WebView2 1.0.4402.50
param([string]$Exe = "$PSScriptRoot\ChartsView.exe") # -Exe: build to another file, for example while the app is running
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
Add-Type -AssemblyName System.Drawing

# app.ico from the site icon: small sizes as bitmaps, 256 as PNG
$src = [Drawing.Image]::FromFile("$here\..\public\icon-m-512.png")
$parts = foreach ($n in 16, 20, 24, 32, 40, 48, 64, 256) {
  $b = New-Object Drawing.Bitmap $n, $n
  $g = [Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.DrawImage($src, 0, 0, $n, $n); $g.Dispose()
  $m = New-Object IO.MemoryStream
  if ($n -eq 256) { $b.Save($m, [Drawing.Imaging.ImageFormat]::Png) }
  else {
    $w = New-Object IO.BinaryWriter $m
    foreach ($v in 40, $n, (2 * $n)) { $w.Write([int]$v) }
    $w.Write([int16]1); $w.Write([int16]32); foreach ($v in 1..6) { $w.Write([int]0) }
    for ($y = $n - 1; $y -ge 0; $y--) { for ($x = 0; $x -lt $n; $x++) { $w.Write($b.GetPixel($x, $y).ToArgb()) } }
    $w.Write((New-Object byte[] ([int][Math]::Ceiling($n / 32) * 4 * $n))); $w.Flush()
  }
  @{ n = $n; data = $m.ToArray() }
}
$src.Dispose()
$out = New-Object IO.MemoryStream; $w = New-Object IO.BinaryWriter $out
$w.Write([int16]0); $w.Write([int16]1); $w.Write([int16]$parts.Count); $at = 6 + 16 * $parts.Count
foreach ($p in $parts) { $s = [byte]($p.n % 256); $w.Write($s); $w.Write($s); $w.Write([int16]0); $w.Write([int16]1); $w.Write([int16]32); $w.Write([int]$p.data.Length); $w.Write([int]$at); $at += $p.data.Length }
foreach ($p in $parts) { $w.Write([byte[]]$p.data) }
[IO.File]::WriteAllBytes("$here\app.ico", $out.ToArray())

# The address of your terminal: the first line of site.txt next to this script, for example https://charts.example.com
$siteFile = "$here\site.txt"
if (-not (Test-Path $siteFile)) { throw 'Create windows\site.txt with the address of your server, for example https://charts.example.com' }
$site = "$(Get-Content $siteFile -TotalCount 1)".Trim().TrimEnd('/')
if ($site -notmatch '^https?://[^/\s]+$') { throw "site.txt: expected an address like https://charts.example.com, got '$site'" }

$lib = "$here\lib"; $net = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"; $md = "$env:WINDIR\System32\WinMetadata"
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$Exe" "/win32icon:$here\app.ico" "/win32manifest:$here\app.manifest" `
  /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll "/r:$lib\Microsoft.Web.WebView2.Core.dll" "/r:$lib\Microsoft.Web.WebView2.WinForms.dll" `
  "/r:$net\System.Runtime.dll" "/r:$net\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$net\System.Runtime.WindowsRuntime.dll" "/r:$md\Windows.UI.winmd" "/r:$md\Windows.Data.winmd" "/r:$md\Windows.Foundation.winmd" `
  "/res:$here\app.ico,app.ico" "/res:$siteFile,site.txt" "/res:$here\..\public\icon-m-192.png,icon.png" "/res:$lib\Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.Core.dll" "/res:$lib\Microsoft.Web.WebView2.WinForms.dll,Microsoft.Web.WebView2.WinForms.dll" "/res:$lib\WebView2Loader.dll,WebView2Loader.dll" "$here\ChartsView.cs"
if ($LASTEXITCODE) { throw 'build failed' }
Get-Item $Exe | Select-Object Name, Length
