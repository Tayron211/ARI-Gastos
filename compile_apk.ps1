# Compila ARI-Control.apk usando los fuentes actuales en android_app/ (sin sobrescribir MainActivity.java)
$ErrorActionPreference = "Stop"

$env:JAVA_HOME = "C:\Android\jdk-17\jdk-17.0.21.1+2"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"

$SDK_DIR = "C:\Android"
$BUILD_TOOLS = "$SDK_DIR\build-tools\35.0.0"
$PLATFORM_JAR = "$SDK_DIR\platforms\android-36\android.jar"
$PROJECT_DIR = (Get-Location).Path
$ANDROID_DIR = Join-Path $PROJECT_DIR "android_app"

Write-Host ">>> Sincronizando assets web hacia android_app/assets..."
$assetsDir = Join-Path $ANDROID_DIR "assets"
New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null
foreach ($f in @("index.html", "prestamos.html", "gastos.html", "conversor.html", "manifest.json", "sw.js", "ota-manifest.json", "version.json")) {
    $src = Join-Path $PROJECT_DIR $f
    if (Test-Path $src) { Copy-Item $src (Join-Path $assetsDir $f) -Force }
}
foreach ($d in @("css", "js", "icons")) {
    $srcDir = Join-Path $PROJECT_DIR $d
    $dstDir = Join-Path $assetsDir $d
    if (Test-Path $srcDir) {
        if (Test-Path $dstDir) { Remove-Item -Recurse -Force $dstDir }
        Copy-Item -Recurse -Force $srcDir $dstDir
    }
}

$buildDir = Join-Path $ANDROID_DIR "build"
if (Test-Path $buildDir) { Remove-Item -Recurse -Force $buildDir }
New-Item -ItemType Directory -Path "$buildDir\compiled_res", "$buildDir\classes", "$buildDir\gen" -Force | Out-Null

Write-Host ">>> Compilando recursos con aapt2..."
& "$BUILD_TOOLS\aapt2.exe" compile --dir "$ANDROID_DIR\res" -o "$buildDir\compiled_res\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

Write-Host ">>> Enlazando recursos con aapt2 link..."
& "$BUILD_TOOLS\aapt2.exe" link `
    -o "$buildDir\app_unaligned.apk" `
    -I "$PLATFORM_JAR" `
    --manifest "$ANDROID_DIR\AndroidManifest.xml" `
    --min-sdk-version 21 `
    --target-sdk-version 34 `
    --version-code 385 `
    --version-name "3.8.5" `
    --java "$buildDir\gen" `
    --auto-add-overlay `
    "$buildDir\compiled_res\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Host ">>> Compilando Java con JDK 17..."
$javaFiles = Get-ChildItem -Path "$ANDROID_DIR\src\*.java", "$buildDir\gen\*.java" -Recurse | Select-Object -ExpandProperty FullName
& javac -encoding UTF-8 -source 1.8 -target 1.8 -cp "$PLATFORM_JAR" -d "$buildDir\classes" $javaFiles
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

Write-Host ">>> Convirtiendo a DEX con d8..."
$classFiles = Get-ChildItem -Path "$buildDir\classes\*.class" -Recurse | Select-Object -ExpandProperty FullName
& cmd /c "`"$BUILD_TOOLS\d8.bat`" --lib `"$PLATFORM_JAR`" --output `"$buildDir`" $($classFiles -join ' ')"
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

Write-Host ">>> Empaquetando classes.dex y assets..."
Push-Location $buildDir
& jar uf "$buildDir\app_unaligned.apk" classes.dex
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "jar uf classes.dex failed" }
Pop-Location

Push-Location $ANDROID_DIR
& jar uf "$buildDir\app_unaligned.apk" -C "$ANDROID_DIR" assets
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "jar uf assets failed" }
Pop-Location

Write-Host ">>> Alineando APK con zipalign..."
$alignedApk = "$buildDir\app_aligned.apk"
& "$BUILD_TOOLS\zipalign.exe" -v -p 4 "$buildDir\app_unaligned.apk" $alignedApk | Out-Null
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

$keystore = Join-Path $PROJECT_DIR "release.keystore"
if (-not (Test-Path $keystore)) {
    & keytool -genkeypair -v -keystore $keystore -alias aricontrol -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass aricontrol2026 -keypass aricontrol2026 `
        -dname "CN=Ari-Control, OU=Finanzas, O=Ari, L=Lima, ST=Lima, C=PE"
}

Write-Host ">>> Firmando ARI-Control.apk..."
$finalApk = Join-Path $PROJECT_DIR "ARI-Control.apk"
if (Test-Path $finalApk) { Remove-Item -Force $finalApk }
& cmd /c "`"$BUILD_TOOLS\apksigner.bat`" sign --ks `"$keystore`" --ks-pass pass:aricontrol2026 --key-pass pass:aricontrol2026 --out `"$finalApk`" `"$alignedApk`""
if ($LASTEXITCODE -ne 0) { throw "apksigner sign failed" }

& cmd /c "`"$BUILD_TOOLS\apksigner.bat`" verify `"$finalApk`""
if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed" }

Write-Host ">>> APK listo: $finalApk ($( [math]::Round((Get-Item $finalApk).Length / 1MB, 2) ) MB)"
