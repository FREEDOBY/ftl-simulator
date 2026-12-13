# 각 폴더 usecase.md의 mermaid 블록을 usecase.svg로 렌더링
# 다이어그램 수정 후 이 스크립트를 다시 실행하면 SVG가 갱신된다.
$root = $PSScriptRoot
foreach ($dir in Get-ChildItem $root -Directory) {
    $md = Join-Path $dir.FullName "usecase.md"
    if (-not (Test-Path $md)) { continue }
    $c = Get-Content $md -Raw -Encoding UTF8
    if ($c -match '(?s)```mermaid\r?\n(.+?)```') {
        $tmp = Join-Path $env:TEMP "diagram.mmd"
        $matches[1] | Set-Content $tmp -Encoding UTF8 -NoNewline
        $svg = Join-Path $dir.FullName "usecase.svg"
        npx -y @mermaid-js/mermaid-cli -i $tmp -o $svg -b white | Out-Null
        Write-Host "rendered: $svg"
    }
}
