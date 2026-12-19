# 打 Android debug APK（Capacitor 壳模式：App 加载线上站点）
# 用法：pnpm --filter @ccs/mobile apk     或   pwsh apps/mobile/scripts/build-apk.ps1
# 可选参数：-ServerUrl https://你的域名   （默认指向移动端 Pages 站点）
param([string]$ServerUrl = "https://co-create-m.pages.dev")

$ErrorActionPreference = "Stop"

# ── 环境：JDK 17-21 与 Android SDK（通过 JAVA_HOME / ANDROID_HOME 指定）──
$jdk = $env:JAVA_HOME
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { "" }

if (-not $jdk -or -not (Test-Path (Join-Path $jdk "bin\java.exe"))) {
  throw "找不到 JDK：请先设置 JAVA_HOME（JDK 17-21），例如 C:\Program Files\Eclipse Adoptium\jdk-21"
}
if (-not $sdk -or -not (Test-Path (Join-Path $sdk "platforms"))) {
  throw "找不到 Android SDK：请先设置 ANDROID_HOME（或 ANDROID_SDK_ROOT）"
}

$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
$env:Path = "$jdk\bin;$env:Path"
$env:CAP_SERVER_URL = $ServerUrl

$mobileDir = Resolve-Path (Join-Path $PSScriptRoot "..")
$repoRoot = Resolve-Path (Join-Path $mobileDir "..\..")

Write-Host "→ 构建前端（Vite）" -ForegroundColor Cyan
Push-Location $repoRoot
pnpm --filter @ccs/mobile build
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "前端构建失败" }

if (-not (Test-Path (Join-Path $mobileDir "android"))) {
  Write-Host "→ 首次生成 Android 原生工程" -ForegroundColor Cyan
  pnpm --filter @ccs/mobile exec cap add android
  if ($LASTEXITCODE -ne 0) { Pop-Location; throw "生成 Android 工程失败（cap add android）" }
}

Write-Host "→ 同步到原生工程（server.url = $ServerUrl）" -ForegroundColor Cyan
pnpm --filter @ccs/mobile exec cap sync android
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "同步 Android 工程失败（cap sync）" }
Pop-Location

$apk = Join-Path $mobileDir "android\app\build\outputs\apk\debug\app-debug.apk"
if (Test-Path $apk) { Remove-Item $apk -Force }

Write-Host "→ Gradle 打包 debug APK" -ForegroundColor Cyan
Push-Location (Join-Path $mobileDir "android")
.\gradlew.bat assembleDebug
$gradleExit = $LASTEXITCODE
Pop-Location
if ($gradleExit -ne 0) { throw "Gradle 打包失败（退出码 $gradleExit）" }

if (Test-Path $apk) {
  Write-Host "`n✅ APK: $apk" -ForegroundColor Green
  Write-Host "   安装：adb install -r `"$apk`"" -ForegroundColor Gray
} else {
  throw "构建结束但没找到 APK"
}
