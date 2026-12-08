# Builds data/places.json from the static place pages (places/*.html + en/places/*.html) and the
# descriptions + photo galleries in classic.html (<script id="mo-place-db"> and <script id="mo-gal-db">). Read-only on the sources; re-run after editing pages.
# Usage (from the project root):  powershell -ExecutionPolicy Bypass -File tools\extract-places.ps1
$ErrorActionPreference = 'Stop'
$enc = New-Object System.Text.UTF8Encoding($false)
function Get-Html([string]$s) { [System.Net.WebUtility]::HtmlDecode(($s -replace '<[^>]+>', '').Trim()) }
$idx = [IO.File]::ReadAllText((Resolve-Path 'classic.html'), $enc)
$galJson = [regex]::Match($idx, '<script type="application/json" id="mo-gal-db">(.*?)</script>', 'Singleline').Groups[1].Value
$gal = $galJson | ConvertFrom-Json
$descJson = [regex]::Match($idx, '<script type="application/json" id="mo-place-db">(.*?)</script>', 'Singleline').Groups[1].Value
$desc = ($descJson | ConvertFrom-Json).desc
$out = New-Object System.Collections.ArrayList
foreach ($f in Get-ChildItem places -Filter *.html) {
  $h = [IO.File]::ReadAllText($f.FullName, $enc)
  $slug = $f.BaseName
  $ld = [regex]::Match($h, '<script type="application/ld\+json">(.*?)</script>', 'Singleline').Groups[1].Value | ConvertFrom-Json
  $dl = @{}
  foreach ($m in [regex]::Matches($h, '<dt>(.*?)</dt><dd[^>]*>(.*?)</dd>')) { $dl[(Get-Html $m.Groups[1].Value)] = (Get-Html $m.Groups[2].Value) }
  $cap = [regex]::Match($h, '<figcaption>(.*?)</figcaption>', 'Singleline').Groups[1].Value
  $credit = Get-Html (($cap -split ' — <a')[0])
  $creditUrl = [regex]::Match($cap, 'href="([^"]+)"').Groups[1].Value
  $near = @()
  foreach ($m in [regex]::Matches($h, '<li><a href="\.\./places/([^"]+)\.html">[^<]*</a><br><span class="small">[^<]*?نحو ([\d.]+) كم</span>')) { $near += ,@($m.Groups[1].Value, [double]$m.Groups[2].Value) }
  $en = @{}
  $ef = Join-Path 'en\places' $f.Name
  if (Test-Path $ef) {
    $eh = [IO.File]::ReadAllText((Resolve-Path $ef), $enc)
    foreach ($m in [regex]::Matches($eh, '<dt>(.*?)</dt><dd[^>]*>(.*?)</dd>')) { $en[(Get-Html $m.Groups[1].Value)] = (Get-Html $m.Groups[2].Value) }
  }
  $d = $null; if ($desc -and $desc.PSObject.Properties[$slug]) { $d = $desc.$slug }
  # gallery: keyed by place id, or by the site's coordinates rounded to 2 decimals
  $g = @(); $pk = 'place:' + $slug; $sk = 'site:' + ('{0:F2},{1:F2}' -f [double]$ld.geo.latitude, [double]$ld.geo.longitude)
  if ($gal.PSObject.Properties[$pk]) { $g = @($gal.$pk) } elseif ($gal.PSObject.Properties[$sk]) { $g = @($gal.$sk) }
  [void]$out.Add([ordered]@{
    id = $slug; ar = $ld.name; en = $ld.alternateName
    lat = $ld.geo.latitude; lon = $ld.geo.longitude
    type = @{ ar = $dl['النوع']; en = $en['Type'] }; gov = @{ ar = $dl['المحافظة']; en = $en['Governorate'] }
    access = @{ ar = $dl['الوصول']; en = $en['Access'] }; guide = @{ ar = $dl['المرشد']; en = $en['Guide'] }
    family = $dl['مناسب للعائلات']
    img = $ld.image; credit = $credit; creditUrl = $creditUrl
    desc = $d; near = $near; gallery = $g
  })
}
New-Item -ItemType Directory -Force data | Out-Null
$json = $out | ConvertTo-Json -Depth 6 -Compress
[IO.File]::WriteAllText((Join-Path (Get-Location) 'data\places.json'), $json, $enc)
"places: $($out.Count); with desc: $(($out | ? { $_.desc }).Count); with image: $(($out | ? { $_.img }).Count); bytes: $($json.Length)"
