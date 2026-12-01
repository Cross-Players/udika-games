@echo off
rem Kiem tra may truoc su kien: tep game, AI offline, cong mang, Wi-Fi/LAN, chung chi HTTPS, o dia.
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set "NODE=%~dp0runtime\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" server\syscheck.mjs --dir app --data data
echo.
pause
