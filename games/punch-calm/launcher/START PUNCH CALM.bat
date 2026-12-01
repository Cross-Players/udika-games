@echo off
rem PUNCH CALM - khoi dong may chu cuc bo + mo tro choi. KHONG can Internet, KHONG can cai Node.
setlocal
cd /d "%~dp0"
title PUNCH CALM - MAY CHU (giu cua so nay MO trong suot su kien)
set "NODE=%~dp0runtime\node.exe"
if not exist "%NODE%" (
  where node >nul 2>nul && (set "NODE=node") || (
    echo.
    echo  [LOI] Thieu runtime\node.exe - goi cai dat bi thieu tep. Hay chep lai goi PUNCH CALM day du.
    echo.
    pause
    exit /b 1
  )
)
"%NODE%" server\syscheck.mjs --running --data data >nul 2>nul
if %errorlevel%==0 (
  echo PUNCH CALM dang chay san - mo tro choi...
  start "" "http://localhost:8780/"
  timeout /t 3 >nul
  exit /b 0
)
echo.
echo  Dang khoi dong PUNCH CALM... (lan dau Windows co the hoi quyen mang: chon "Private networks" roi bam Allow)
echo.
"%NODE%" server\arena-server.mjs --dir app --data data --open
echo.
echo  May chu PUNCH CALM da dung. Neu khong phai do ban dong, chay "KIEM TRA HE THONG.bat" de xem loi.
pause
