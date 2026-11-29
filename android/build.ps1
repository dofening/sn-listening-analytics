[CmdletBinding()]
param(
    [string]$WebRoot,
    [string]$OutputApk,
    [string]$BuildTools,
    [string]$PlatformJar,
    [string]$JdkDir
)

$ErrorActionPreference = 'Stop'
$projectDir = $PSScriptRoot
if (!$WebRoot) { $WebRoot = Join-Path $projectDir '../web' }
if (!$OutputApk) { $OutputApk = Join-Path $projectDir '../dist/sn-listening-analytics-1.2.0-android.apk' }
if (!$JdkDir) { $JdkDir = $env:JAVA_HOME }
if (!$JdkDir) { throw 'Set JAVA_HOME or supply -JdkDir for a JDK 17 installation.' }
$sdkRoot = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }
if (!$BuildTools) {
    if (!$sdkRoot) { throw 'Set ANDROID_HOME or supply -BuildTools.' }
    $BuildTools = Join-Path $sdkRoot 'build-tools/35.0.0'
}
if (!$PlatformJar) {
    if (!$sdkRoot) { throw 'Set ANDROID_HOME or supply -PlatformJar.' }
    $PlatformJar = Join-Path $sdkRoot 'platforms/android-35/android.jar'
}
$WebRoot = (Resolve-Path -LiteralPath $WebRoot).Path
$OutputApk = [IO.Path]::GetFullPath($OutputApk)
$java = Join-Path $JdkDir 'bin/java.exe'
$javac = Join-Path $JdkDir 'bin/javac.exe'
$jar = Join-Path $JdkDir 'bin/jar.exe'
$aapt = Join-Path $BuildTools 'aapt2.exe'
$align = Join-Path $BuildTools 'zipalign.exe'
$d8 = Join-Path $BuildTools 'lib/d8.jar'
$signer = Join-Path $BuildTools 'lib/apksigner.jar'
$entryPage = Join-Path $WebRoot 'index.html'
if (!(Test-Path -LiteralPath $entryPage -PathType Leaf)) { throw "Missing app entry page" }
$entryText = [IO.File]::ReadAllText($entryPage)
$resources = @('index.html') + @([regex]::Matches($entryText, '(?:src|href)="([^"#][^"]*)"') |
    ForEach-Object { $_.Groups[1].Value } | Where-Object { $_ -notmatch '^([a-z]+:|//)' } | Select-Object -Unique)
foreach ($file in $resources) {
    if (!(Test-Path -LiteralPath "$WebRoot/$file" -PathType Leaf)) { throw "Missing asset: $file" }
}
foreach ($file in @($java, $javac, $jar, $aapt, $align, $d8, $signer, $PlatformJar)) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing tool: $file" }
}
function Invoke-BuildTool([string]$Tool, [string[]]$Arguments) {
    & $Tool @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Tool failed (exit $LASTEXITCODE): $Tool" }
}

# 每次从干净目录构建。中间文件放在 work，避免将源码或私人导出打进 APK。
$outputDir = Split-Path -Parent $OutputApk
$stage = Join-Path $outputDir ('build-' + [Guid]::NewGuid().ToString('N').Substring(0, 10))
$classes = Join-Path $stage 'classes'
$dex = Join-Path $stage 'dex'
$res = Join-Path $stage 'res'
$generated = Join-Path $stage 'generated'
New-Item -ItemType Directory -Force -Path $stage | Out-Null
Copy-Item -LiteralPath (Join-Path $projectDir 'res') -Destination $res -Recurse
New-Item -ItemType Directory -Force -Path $classes,$dex,$generated,"$res/drawable-nodpi" | Out-Null
Copy-Item -LiteralPath "$WebRoot/icon.png" -Destination "$res/drawable-nodpi/launcher.png"
$javaSrc = Join-Path $projectDir 'src/cn/dofen/listenlens/MainActivity.java'
Invoke-BuildTool $aapt @('compile','--dir',$res,'-o',"$stage/resources.zip")
Invoke-BuildTool $aapt @('link','--manifest',"$projectDir/AndroidManifest.xml",'-I',$PlatformJar,'--java',$generated,'-o',"$stage/base.apk","$stage/resources.zip")
Invoke-BuildTool $javac @('--release','8','-encoding','UTF-8','-classpath',$PlatformJar,'-d',$classes,$javaSrc,"$generated/cn/dofen/listenlens/R.java")
Invoke-BuildTool $jar @('cf',"$stage/classes.jar",'-C',$classes,'.')
Invoke-BuildTool $java @('-cp',$d8,'com.android.tools.r8.D8','--release','--min-api','26','--lib',$PlatformJar,'--output',$dex,"$stage/classes.jar")
# AAPT2 的 Windows 版本在多层 assets 路径留下反斜杠，由 JDK JAR 写入规范 ZIP 路径。
Copy-Item -LiteralPath $WebRoot -Destination "$stage/assets" -Recurse
Invoke-BuildTool $jar @('uf',"$stage/base.apk",'-C',$dex,'classes.dex','-C',$stage,'assets')
Invoke-BuildTool $align @('-f','4',"$stage/base.apk","$stage/aligned.apk")

# Windows 证书存储区托管同一用户下不可导出的专用签名，项目和交付包内无需保存口令。
$alias = 'ListenLens Android APK'
$certificates = @(Get-ChildItem Cert:/CurrentUser/My | Where-Object {
    $_.FriendlyName -eq $alias -and $_.Subject -eq 'CN=ListenLens Android'
})
if ($certificates.Count -gt 1) { throw "Multiple certificates match the Android signing alias." }
if ($certificates.Count -eq 0) {
    New-SelfSignedCertificate -Type Custom -Subject 'CN=ListenLens Android' -FriendlyName $alias `
        -CertStoreLocation Cert:/CurrentUser/My -KeyAlgorithm RSA -KeyLength 3072 `
        -KeyUsage DigitalSignature -KeyExportPolicy NonExportable -NotAfter (Get-Date).AddYears(30) | Out-Null
} elseif (!$certificates[0].HasPrivateKey) {
    throw "The registered Android signer does not have a signing key."
}
Invoke-BuildTool $java @('-jar',$signer,'sign','--ks','NONE','--ks-type','Windows-MY',
    '--ks-provider-name','SunMSCAPI','--ks-key-alias',$alias,'--ks-pass','pass:',
    '--key-pass','pass:','--v4-signing-enabled','false','--out',"$stage/signed.apk","$stage/aligned.apk")
Invoke-BuildTool $java @('-jar',$signer,'verify','--verbose','--print-certs',"$stage/signed.apk")
Invoke-BuildTool $align @('-c','4',"$stage/signed.apk")
Add-Type -AssemblyName System.IO.Compression.FileSystem
$package = [IO.Compression.ZipFile]::OpenRead("$stage/signed.apk")
try {
    foreach ($resourceFile in (Get-ChildItem -LiteralPath $WebRoot -Recurse -File)) {
        $relative = $resourceFile.FullName.Substring($WebRoot.Length + 1).Replace('\','/')
        $entry = $package.GetEntry("assets/$relative")
        if (!$entry) { throw "Packaged resource missing: $relative" }
        $inputStream = $entry.Open()
        try {
            $packagedHash = (Get-FileHash -Algorithm SHA256 -InputStream $inputStream).Hash
        } finally { $inputStream.Dispose() }
        if ($packagedHash -ne (Get-FileHash -Algorithm SHA256 -LiteralPath $resourceFile.FullName).Hash) {
            throw "Packaged resource differs: $relative"
        }
    }
} finally { $package.Dispose() }
Copy-Item -LiteralPath "$stage/signed.apk" -Destination $OutputApk -Force
Write-Output $OutputApk
