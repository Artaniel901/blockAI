# Read-only check: which Chrome profiles load blockAI, from which folder, under which ID, and where its data is.
# Changes nothing. Usage: powershell -NoProfile -File tools\check-extension-id.ps1
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data'
if (-not (Test-Path $root)) { Write-Output "Chrome profile folder not found: $root"; exit 1 }
$found = 0
foreach ($profile in Get-ChildItem $root -Directory | Where-Object { $_.Name -eq 'Default' -or $_.Name -like 'Profile *' }) {
  foreach ($file in 'Secure Preferences', 'Preferences') {
    $path = Join-Path $profile.FullName $file
    if (-not (Test-Path $path)) { continue }
    try { $json = Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json } catch { continue }
    $settings = $json.extensions.settings
    if (-not $settings) { continue }
    foreach ($entry in $settings.PSObject.Properties) {
      $v = $entry.Value
      if (-not $v.path -or $v.path -notmatch 'block') { continue }
      $found++
      $folder = $v.path
      $link = $null; $target = $null
      if (Test-Path $folder) { $item = Get-Item $folder -Force; $link = $item.LinkType; $target = ($item.Target -join ', ') }
      $store = Join-Path $profile.FullName ("Local Extension Settings\" + $entry.Name)
      $bytes = if (Test-Path $store) { (Get-ChildItem $store -File | Measure-Object Length -Sum).Sum } else { 0 }
      $version = $null
      if (Test-Path (Join-Path $folder 'manifest.json')) { $version = (Get-Content (Join-Path $folder 'manifest.json') -Raw | ConvertFrom-Json).version }
      [pscustomobject]@{
        Profile = $profile.Name; Source = $file; Id = $entry.Name; Folder = $folder
        FolderExists = [bool](Test-Path $folder); LinkType = $link; LinkTarget = $target
        ManifestVersion = $version; StorageBytes = $bytes
      } | Format-List
    }
  }
}
if ($found -eq 0) { Write-Output 'No blockAI registration found in any Chrome profile.' }
Write-Output 'Note: an unpacked extension without a manifest "key" gets its ID from the folder path. Same path = same ID = same data.'
