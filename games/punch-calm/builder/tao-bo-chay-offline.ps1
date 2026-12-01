# PUNCH CALM — TẠO BỘ CHẠY WINDOWS OFFLINE (chạy MỘT lần trên máy Windows CÓ Internet, không cần cài sẵn Node).
# Kết quả: release\PunchCalm-Offline-<phiên bản>-NguoiLon.zip và ...-TreEm.zip
#          Mỗi ZIP chứa: node.exe, máy chủ, game, WASM MediaPipe, 2 mô hình AI, phông, âm thanh, "START PUNCH CALM.bat".
#          Giải nén ZIP sang máy sự kiện → ngắt Internet → bấm START. Không npm, không tải gì khi vận hành.
# Bảo đảm: Node portable phiên bản cố định, đối chiếu SHA-256 với SHASUMS256.txt của nodejs.org; dependency cài bằng "npm ci"
#          theo package-lock.json; mô hình AI ghi/đối chiếu khoá SHA-256 (scripts/assets.lock.json); kiểm tra offline sau build.
$ErrorActionPreference = "Stop"
$NodeVer = "v22.20.0"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Tools = Join-Path $Root ".build-tools"
$NodeDir = Join-Path $Tools "node-$NodeVer-win-x64"
$Log = Join-Path $Root "release\tao-bo-chay.log"
New-Item -ItemType Directory -Force -Path (Join-Path $Root "release"), $Tools | Out-Null
Start-Transcript -Path $Log -Force | Out-Null
function Step($t) { Write-Host ""; Write-Host "=== $t" -ForegroundColor Cyan }
try {
  Step "1/6 Node $NodeVer portable (không cài vào máy)"
  if (-not (Test-Path (Join-Path $NodeDir "node.exe"))) {
    $zip = Join-Path $Tools "node-$NodeVer-win-x64.zip"
    $base = "https://nodejs.org/dist/$NodeVer/"
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $sums = (Invoke-WebRequest -UseBasicParsing ($base + "SHASUMS256.txt")).Content
    $want = ($sums -split "`n" | Where-Object { $_ -match " node-$NodeVer-win-x64\.zip$" }) -split "\s+" | Select-Object -First 1
    if (-not $want) { throw "SHASUMS256 không có node-$NodeVer-win-x64.zip" }
    Invoke-WebRequest -UseBasicParsing ($base + "node-$NodeVer-win-x64.zip") -OutFile $zip
    $got = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
    if ($got -ne $want.ToLower()) { throw "SHA-256 Node KHÔNG khớp ($got <> $want) — dừng" }
    Expand-Archive $zip -DestinationPath $Tools -Force
    Write-Host "Node tải xong, SHA-256 khớp."
  }
  $env:PATH = "$NodeDir;$env:PATH"
  & node --version
  Step "2/6 Cài dependency đúng theo package-lock.json (npm ci)"
  & npm ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "npm ci lỗi" }
  Step "3/6 Chạy bộ test tự động"
  & npm test
  if ($LASTEXITCODE -ne 0) { throw "Test lỗi — không đóng gói" }
  Step "4/6 Đóng gói bản NGƯỜI LỚN (tải mô hình AI + node.exe, kiểm tra offline)"
  & npm run package:event
  if ($LASTEXITCODE -ne 0) { throw "Đóng gói bản Người lớn lỗi" }
  Step "5/6 Đóng gói bản TRẺ EM"
  & npm run package:event:kids
  if ($LASTEXITCODE -ne 0) { throw "Đóng gói bản Trẻ em lỗi" }
  Step "6/6 Kiểm tra gói"
  Get-ChildItem (Join-Path $Root "release\PunchCalm-Offline-*.zip") | ForEach-Object {
    $h = (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLower()
    "{0}  {1}" -f $h, $_.Name | Tee-Object -Append (Join-Path $Root "release\SHA256SUMS.txt")
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $z = [IO.Compression.ZipFile]::OpenRead($_.FullName)
    $names = $z.Entries | ForEach-Object { $_.FullName }
    $z.Dispose()
    foreach ($need in @("node.exe", "START PUNCH CALM.bat", "hand_landmarker.task", "pose_landmarker_lite.task", "vision_wasm_internal.wasm", "arena-server.mjs", "show.mjs")) {
      if (-not ($names | Where-Object { $_ -like "*$need" })) { throw "$($_.Name) THIẾU $need" }
    }
    Write-Host ("OK {0} ({1:N1} MB) — đủ node.exe, máy chủ, WASM, 2 mô hình AI" -f $_.Name, ($_.Length / 1MB)) -ForegroundColor Green
  }
  Write-Host ""
  Write-Host "XONG. Bộ chạy offline nằm trong thư mục release\" -ForegroundColor Green
  Write-Host "Chép ZIP sang máy sự kiện -> giải nén -> NGẮT INTERNET -> bấm 'START PUNCH CALM.bat'."
  Start-Process explorer.exe (Join-Path $Root "release")
} catch {
  Write-Host ""
  Write-Host "LỖI: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "Nhật ký: $Log"
  Stop-Transcript | Out-Null
  exit 1
}
Stop-Transcript | Out-Null
