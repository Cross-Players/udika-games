@echo off
chcp 65001 >nul
title PUNCH CALM - Tao bo chay Windows offline
echo PUNCH CALM - TAO BO CHAY WINDOWS OFFLINE
echo Can Internet MOT LAN tren may nay (tai Node portable, thu vien, mo hinh AI). Khong can cai Node hay Python.
echo Thoi gian: khoang 5-15 phut. Ket qua nam trong thu muc release\
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0builder\tao-bo-chay-offline.ps1"
set "RC=%ERRORLEVEL%"
echo.
if not "%RC%"=="0" echo THAT BAI - ma loi %RC%. Xem release\tao-bo-chay.log
if "%RC%"=="0" echo THANH CONG.
if not defined PC_NO_PAUSE pause
exit /b %RC%
