@echo off
chcp 65001 >nul
title PUNCH CALM - Tao bo chay Windows offline
echo PUNCH CALM - TAO BO CHAY WINDOWS OFFLINE
echo Can Internet MOT LAN tren may nay (tai Node portable, thu vien, mo hinh AI). Khong can cai Node.
echo Thoi gian: khoang 5-15 phut. Ket qua nam trong thu muc release\
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0builder\tao-bo-chay-offline.ps1"
echo.
pause
