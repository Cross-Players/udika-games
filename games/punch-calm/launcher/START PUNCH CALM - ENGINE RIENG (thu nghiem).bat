@echo off
rem PUNCH CALM - CHE DO ENGINE RIENG (rc.7, thu nghiem P0.2)
rem Game + camera chay trong cua so ENGINE rieng (Edge, khong bi giam toc khi bi che). Man LED CHI trinh chieu (chup cua so engine
rem tren cung may, khong qua mang). Dong / tai lai / mo lai LED KHONG lam gian doan van choi va camera.
rem Gioi han da do tren may that: hinh game tren LED tre them ~70 ms (trung vi), 45-55 fps. Che do mac dinh van la "START PUNCH CALM.bat".
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title PUNCH CALM - ENGINE RIENG
set "NODE=%~dp0runtime\node.exe"
if not exist "%NODE%" set "NODE=node"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" (
  echo [LOI] Khong thay Microsoft Edge - che do ENGINE RIENG can Edge. Dung "START PUNCH CALM.bat" ^(che do thuong^).
  pause
  exit /b 2
)
"%NODE%" server\syscheck.mjs --running --data data >nul 2>nul
if not %errorlevel%==0 (
  echo Dang khoi dong may chu PUNCH CALM...
  start "PUNCH CALM - MAY CHU (giu cua so nay MO)" "%NODE%" server\arena-server.mjs --dir app --data data
  for /l %%i in (1,1,30) do (
    "%NODE%" server\syscheck.mjs --running --data data >nul 2>nul && goto :ready
    timeout /t 1 >nul
  )
  echo [LOI] May chu khong khoi dong duoc - chay "KIEM TRA HE THONG.bat".
  pause
  exit /b 1
)
:ready
set "PROF=%LOCALAPPDATA%\PunchCalm\edge-profile"
set F=--user-data-dir="%PROF%" --no-first-run --no-default-browser-check --disable-sync --disable-features=Translate,msImplicitSignin,msEdgeSyncConsent,msUndersideButton --edge-skip-compat-layer-relaunch --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --autoplay-policy=no-user-gesture-required --auto-select-desktop-capture-source="PUNCH CALM ENGINE"
rem 1) cua so ENGINE (man hinh chinh, sau ban dieu khien). Lan dau: bam "Cho phep" camera MOT lan trong cua so nay.
start "" "%EDGE%" %F% --new-window --app=http://localhost:8780/display.html?view=engine --window-position=0,0 --window-size=1920,1080
timeout /t 3 >nul
rem 2) Ban dieu khien. Bam "Mo / mo lai LED" -> LED tu mo o che do TRINH CHIEU (tu chon cua so ENGINE, khong hoi).
start "" "%EDGE%" %F% --new-window --app=http://localhost:8780/control --start-maximized
echo.
echo  Da mo: cua so ENGINE + Ban dieu khien. Mo LED tu Ban dieu khien nhu binh thuong.
echo  KHONG dong cua so "PUNCH CALM ENGINE" trong suot su kien (co the de no nam sau ban dieu khien).
timeout /t 8 >nul
