[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$SdkDir,
    [Parameter(Mandatory = $true)][string]$Output
)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$sdk = (Resolve-Path -LiteralPath $SdkDir).Path
$outputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (!(Test-Path -LiteralPath $compiler -PathType Leaf)) { throw 'The x64 .NET Framework C# compiler is required.' }

# The NuGet package separates .NET Framework assemblies and native loaders by target.
# Also accept the already-assembled DLL layout used by offline release builds.
$managed = 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll'
$files = [ordered]@{}
if (Test-Path -LiteralPath (Join-Path $sdk 'lib/net462/Microsoft.Web.WebView2.Core.dll') -PathType Leaf) {
    foreach ($name in $managed) { $files[$name] = Join-Path $sdk ('lib/net462/' + $name) }
    $files['WebView2Loader.dll'] = Join-Path $sdk 'runtimes/win-x64/native/WebView2Loader.dll'
    $files['WebView2-LICENSE.txt'] = Join-Path $sdk 'LICENSE.txt'
    $files['WebView2-NOTICE.txt'] = Join-Path $sdk 'NOTICE.txt'
} else {
    foreach ($name in $managed + 'WebView2Loader.dll') { $files[$name] = Join-Path $sdk $name }
    foreach ($name in 'WebView2-LICENSE.txt', 'WebView2-NOTICE.txt') {
        $files[$name] = Join-Path $sdk ('licenses/' + $name)
        if (!(Test-Path -LiteralPath $files[$name] -PathType Leaf)) { $files[$name] = Join-Path $project ('licenses/' + $name) }
    }
}
foreach ($item in $files.GetEnumerator()) {
    if (!(Test-Path -LiteralPath $item.Value -PathType Leaf)) { throw ('Required WebView2 SDK file is missing: ' + $item.Value) }
}
foreach ($name in 'Viewer.cs', 'Launcher.cs', 'icon.ico') {
    if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot $name) -PathType Leaf)) { throw ('Missing build input: ' + $name) }
}
$web = Join-Path $project 'web'
if (!(Test-Path -LiteralPath (Join-Path $web 'index.html') -PathType Leaf)) { throw 'The shared web application is missing.' }

$tmpRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\', '/')
$unique = 'sn-listening-build-' + [guid]::NewGuid().ToString('N')
$temp = Join-Path $tmpRoot $unique
$stage = Join-Path $temp 'app'
[void][IO.Directory]::CreateDirectory($stage)
try {
    foreach ($item in $files.GetEnumerator()) {
        Copy-Item -LiteralPath $item.Value -Destination (Join-Path $stage $item.Key)
    }
    Copy-Item -LiteralPath $web -Recurse -Destination (Join-Path $stage 'web')
    foreach ($notice in 'LICENSE','licenses/THIRD-PARTY.md') {
        $file = Join-Path $project $notice
        if (Test-Path -LiteralPath $file -PathType Leaf) { Copy-Item -LiteralPath $file -Destination $stage }
    }
    $common = @('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001',
        ('/win32icon:' + (Join-Path $PSScriptRoot 'icon.ico')), '/r:System.dll','/r:System.Core.dll','/r:System.Windows.Forms.dll')
    $references = @($managed | ForEach-Object { '/r:' + (Join-Path $stage $_) })
    & $compiler @common @references '/r:System.Drawing.dll' ('/out:' + (Join-Path $stage 'ListenLens.exe')) (Join-Path $PSScriptRoot 'Viewer.cs')
    if ($LASTEXITCODE -ne 0) { throw 'Compiling the WebView2 viewer failed.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = Join-Path $temp 'application.zip'
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $archive, [IO.Compression.CompressionLevel]::Optimal, $false)
    $launcher = Join-Path $temp 'S-N.exe'
    & $compiler @common '/r:System.IO.Compression.dll' ('/resource:' + $archive + ',ListenLens.Bundle') ('/out:' + $launcher) (Join-Path $PSScriptRoot 'Launcher.cs')
    if ($LASTEXITCODE -ne 0) { throw 'Compiling the standalone launcher failed.' }
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($outputPath))
    [IO.File]::Copy($launcher, $outputPath, $true)
    Get-Item -LiteralPath $outputPath | Select-Object Name, Length
} finally {
    $cleanup = [IO.Path]::GetFullPath($temp)
    if ([IO.Path]::GetDirectoryName($cleanup) -eq $tmpRoot -and [IO.Path]::GetFileName($cleanup) -eq $unique) {
        Remove-Item -LiteralPath $cleanup -Recurse -Force
    }
}
