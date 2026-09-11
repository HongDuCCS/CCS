# 打 Android debug APK（Capacitor 壳模式：App 加载线上站点）
# 用法：pnpm --filter @ccs/mobile apk     或   pwsh apps/mobile/scripts/build-apk.ps1
# 可选参数：-ServerUrl https://你的域名   （默认指向移动端 Pages 站点）
param([string]$ServerUrl = "https://co-create-m.pages.dev")

$ErrorActionPreference = "Stop"

# ── 环境：JDK 17-21 与 Android SDK（本机默认位置，可用环境变量覆盖）──
$tools = "C:\Users\Qiuxi\android-tools"
$jdk = if ($env:JAVA_HOME -and (Test-Path $env:JAVA_HOME)) { $env:JAVA_HOME } else { Join-Path $tools "jdk21" }
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $tools "sdk" }

if (-not (Test-Path (Join-Path $jdk "bin\java.exe"))) { throw "找不到 JDK：$jdk" }
if (-not (Test-Path (Join-Path $sdk "platforms"))) { throw "找不到 Android SDK：$sdk" }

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
Write-Host "→ 同步到原生工程（server.url = $ServerUrl）" -ForegroundColor Cyan
pnpm --filter @ccs/mobile exec cap sync android
Pop-Location

Write-Host "→ Gradle 打包 debug APK" -ForegroundColor Cyan
Push-Location (Join-Path $mobileDir "android")
.\gradlew.bat assembleDebug
Pop-Location

$apk = Join-Path $mobileDir "android\app\build\outputs\apk\debug\app-debug.apk"
if (Test-Path $apk) {
  Write-Host "`n✅ APK: $apk" -ForegroundColor Green
  Write-Host "   安装：adb install -r `"$apk`"" -ForegroundColor Gray
} else {
  throw "构建结束但没找到 APK"
}
