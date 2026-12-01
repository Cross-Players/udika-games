@echo off
rem Dung may chu PUNCH CALM an toan (luu du lieu truoc khi tat).
setlocal
cd /d "%~dp0"
set "NODE=%~dp0runtime\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" server\syscheck.mjs --stop --data data
timeout /t 4 >nul
