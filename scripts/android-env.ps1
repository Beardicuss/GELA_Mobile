$AndroidToolchainRoot = "D:\Android"
$env:JAVA_HOME = Join-Path $AndroidToolchainRoot "jdk-21"
$env:ANDROID_HOME = Join-Path $AndroidToolchainRoot "sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_USER_HOME = Join-Path $AndroidToolchainRoot "user-home"
$env:GRADLE_USER_HOME = "D:\GradleCache"
$env:Path = @(
  (Join-Path $env:JAVA_HOME "bin")
  (Join-Path $env:ANDROID_HOME "platform-tools")
  (Join-Path $env:ANDROID_HOME "cmdline-tools\latest\bin")
  $env:Path
) -join ";"

Write-Host "Android SDK: $env:ANDROID_HOME"
Write-Host "Java: $env:JAVA_HOME"
Write-Host "Gradle cache: $env:GRADLE_USER_HOME"
