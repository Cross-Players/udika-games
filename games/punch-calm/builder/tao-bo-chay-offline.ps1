# PUNCH CALM — TẠO BỘ CHẠY WINDOWS OFFLINE (chạy MỘT lần trên máy Windows CÓ Internet, không cần cài sẵn Node/Python).
# Kết quả: release\PunchCalm-Offline-<phiên bản>-NguoiLon.zip và ...-TreEm.zip (+ SHA256SUMS.txt, BAO_CAO_DONG_GOI.txt)
# Mỗi ZIP: node.exe, máy chủ, game, WASM MediaPipe, 2 mô hình AI, phông, âm thanh, "START PUNCH CALM.bat".
# Mã thoát: 0 = xong · 10 Node · 20 npm ci · 30 test · 40 bản Người lớn · 50 bản Trẻ em · 60 kiểm tra gói · 70 bản web · 1 lỗi khác.
$ErrorActionPreference = "Stop"
$NodeVer = "v22.20.0"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Version = (Get-Content (Join-Path $Root "package.json") -Raw | ConvertFrom-Json).version
$Rel = Join-Path $Root "release"
$Tools = Join-Path $Root ".build-tools"
$NodeDir = Join-Path $Tools "node-$NodeVer-win-x64"
New-Item -ItemType Directory -Force -Path $Rel, $Tools | Out-Null
$Log = Join-Path $Rel "tao-bo-chay.log"
Start-Transcript -Path $Log -Force | Out-Null
$script:Code = 1
function Step($n, $t) { $script:Code = $n; Write-Host ""; Write-Host "=== $t" -ForegroundColor Cyan }
function Run($what) {
  # chạy lệnh ngoài; mã thoát khác 0 → dừng với thông báo rõ
  & cmd.exe /d /c $what
  if ($LASTEXITCODE -ne 0) { throw "Lệnh thất bại (mã $LASTEXITCODE): $what" }
}
try {
  Write-Host "PUNCH CALM $Version — tạo bộ chạy offline" -ForegroundColor Green
  Step 1 "0/6 Dọn gói cũ (tránh dùng nhầm ZIP phiên bản trước)"
  $old = Get-ChildItem $Rel -Filter "PunchCalm-Offline-*" -ErrorAction SilentlyContinue
  if ($old) {
    $bk = Join-Path $Rel ("_cu\" + (Get-Date -Format "yyyyMMdd-HHmmss"))
    New-Item -ItemType Directory -Force -Path $bk | Out-Null
    $old | Move-Item -Destination $bk
    Write-Host "Đã chuyển $($old.Count) mục cũ sang $bk"
  }
  Remove-Item (Join-Path $Rel "SHA256SUMS.txt"), (Join-Path $Rel "BAO_CAO_DONG_GOI.txt") -ErrorAction SilentlyContinue

  Step 10 "1/6 Node $NodeVer portable (không cài vào máy)"
  if (-not (Test-Path (Join-Path $NodeDir "node.exe"))) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $zip = Join-Path $Tools "node-$NodeVer-win-x64.zip"
    $base = "https://nodejs.org/dist/$NodeVer/"
    $sums = (Invoke-WebRequest -UseBasicParsing ($base + "SHASUMS256.txt")).Content
    $line = ($sums -split "`n") | Where-Object { $_ -match "\s+node-$NodeVer-win-x64\.zip\s*$" } | Select-Object -First 1
    if (-not $line) { throw "SHASUMS256.txt không có node-$NodeVer-win-x64.zip" }
    $want = ($line.Trim() -split "\s+")[0].ToLower()
    $ProgressPreference = "SilentlyContinue"
    Invoke-WebRequest -UseBasicParsing ($base + "node-$NodeVer-win-x64.zip") -OutFile $zip
    $got = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
    if ($got -ne $want) { Remove-Item $zip -Force; throw "SHA-256 Node KHÔNG khớp ($got <> $want)" }
    Expand-Archive $zip -DestinationPath $Tools -Force
    Write-Host "Node tải xong, SHA-256 khớp nodejs.org: $want"
  }
  $env:PATH = "$NodeDir;$env:PATH"
  $nv = & (Join-Path $NodeDir "node.exe") --version
  Write-Host "Dùng Node $nv tại $NodeDir"

  Step 20 "2/6 Cài thư viện đúng package-lock.json (npm ci)"
  Run "npm ci --no-audit --no-fund"

  Step 30 "3/6 Chạy bộ test tự động"
  Run "npm test"

  Step 40 "4/6 Đóng gói bản NGƯỜI LỚN (build + mô hình AI + node.exe + kiểm offline)"
  Run "npm run package:event"

  Step 50 "5/6 Đóng gói bản TRẺ EM"
  Run "npm run package:event:kids"

  Step 60 "6/6 Kiểm tra gói"
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $report = @("PUNCH CALM $Version — bao cao dong goi $(Get-Date -Format s)", "Node build: $nv", "")
  foreach ($style in @(@{ n = "NguoiLon"; k = "NGUOI LON" }, @{ n = "TreEm"; k = "TRE EM" })) {
    $f = Join-Path $Rel "PunchCalm-Offline-$Version-$($style.n).zip"
    if (-not (Test-Path $f)) { throw "Không thấy $f" }
    $z = [IO.Compression.ZipFile]::OpenRead($f)
    try {
      $names = $z.Entries | ForEach-Object { $_.FullName }
      foreach ($need in @("runtime/node.exe", "START PUNCH CALM.bat", "hand_landmarker.task", "pose_landmarker_lite.task", "vision_wasm_internal.wasm", "server/arena-server.mjs", "server/show.mjs", "PHIEN_BAN.txt")) {
        if (-not ($names | Where-Object { $_ -like "*$need" })) { throw "$(Split-Path $f -Leaf) THIẾU $need" }
      }
      foreach ($big in @("hand_landmarker.task", "pose_landmarker_lite.task", "node.exe")) {
        $e = $z.Entries | Where-Object { $_.FullName -like "*$big" } | Select-Object -First 1
        if ($e.Length -lt 1MB) { throw "$big trong $(Split-Path $f -Leaf) quá nhỏ ($($e.Length) byte) — tải hỏng" }
      }
      $pv = $z.Entries | Where-Object { $_.FullName -like "*PHIEN_BAN.txt" } | Select-Object -First 1
      $sr = New-Object IO.StreamReader($pv.Open()); $txt = $sr.ReadToEnd(); $sr.Close()
      if ($txt -notmatch [regex]::Escape($Version) -or $txt -notmatch $style.k) { throw "$(Split-Path $f -Leaf): PHIEN_BAN.txt không đúng phiên bản/phong cách ($txt)" }
      $count = $z.Entries.Count
    } finally { $z.Dispose() }
    $h = (Get-FileHash $f -Algorithm SHA256).Hash.ToLower()
    "{0}  {1}" -f $h, (Split-Path $f -Leaf) | Add-Content (Join-Path $Rel "SHA256SUMS.txt")
    $mb = "{0:N1}" -f ((Get-Item $f).Length / 1MB)
    $report += "$(Split-Path $f -Leaf): $mb MB, $count tep, SHA-256 $h"
    Write-Host "OK $(Split-Path $f -Leaf) ($mb MB, $count tệp) — đủ node.exe, máy chủ, WASM, 2 mô hình AI" -ForegroundColor Green
  }
  $report += ""
  $report += "Khoa SHA-256 (dua vao git de lan sau phai khop):"
  foreach ($lk in @("scripts\assets.lock.json", "runtime\runtime.lock.json")) { if (Test-Path $lk) { $report += "--- $lk"; $report += Get-Content $lk } }
  if ($env:PC_WEB -eq "1") {
    # rc.8: thêm bản WEB production cho thư mục con /punch-calm/ (đặt PC_WEB=1). Mã thoát 70 nếu lỗi.
    Step 70 "7/7 Bản WEB production /punch-calm/ (build + kiểm đường dẫn + ZIP)"
    Run "npm run build:web"
    $report += ""
    Get-ChildItem $Rel -Filter "PunchCalm-Web-*.sha256.txt" | ForEach-Object { $report += "WEB: " + (Get-Content $_.FullName) }
  }
  $report | Set-Content (Join-Path $Rel "BAO_CAO_DONG_GOI.txt") -Encoding UTF8
  Write-Host ""
  Write-Host "XONG. Bộ chạy offline nằm trong $Rel" -ForegroundColor Green
  Write-Host "Chép ZIP sang máy sự kiện -> giải nén -> NGẮT INTERNET -> bấm 'START PUNCH CALM.bat'."
  Stop-Transcript | Out-Null
  exit 0
} catch {
  Write-Host ""
  Write-Host "LỖI (mã $script:Code): $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "Nhật ký đầy đủ: $Log"
  Stop-Transcript | Out-Null
  exit $script:Code
}
