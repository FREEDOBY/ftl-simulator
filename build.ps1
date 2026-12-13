# 빌드 + 테스트 원클릭 스크립트 (VS2019 BuildTools 번들 CMake/Ninja 사용)
# 사용법:  .\build.ps1           — configure(필요 시) + build + ctest
#          .\build.ps1 -Clean    — build/ 삭제 후 처음부터
param([switch]$Clean)

$bt = "C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools"
$cmakeDir = "$bt\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin"
$ninjaDir = "$bt\Common7\IDE\CommonExtensions\Microsoft\CMake\Ninja"
$vsw = "C:\Program Files (x86)\Microsoft Visual Studio\Installer"
$root = $PSScriptRoot

if ($Clean -and (Test-Path "$root\build")) { Remove-Item -Recurse -Force "$root\build" }

$inner = "set PATH=$vsw;$cmakeDir;$ninjaDir;%PATH% && " +
         "`"$bt\VC\Auxiliary\Build\vcvars64.bat`" >nul && cd /d $root && "
if (-not (Test-Path "$root\build\build.ninja")) {
  $inner += "cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Debug && "
}
$inner += "cmake --build build && ctest --test-dir build --output-on-failure"

cmd /c $inner
exit $LASTEXITCODE
