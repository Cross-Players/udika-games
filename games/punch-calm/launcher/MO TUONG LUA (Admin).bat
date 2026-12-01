@echo off
rem Cho phep dien thoai / iPad / LED trong mang noi bo ket noi toi PUNCH CALM (cong 8780, 8443).
rem Chi mo cho mang "Private" (mang noi bo), KHONG mo cho mang cong cong. Can chuot phai - Run as administrator.
net session >nul 2>nul
if not %errorlevel%==0 (
  echo.
  echo  Can quyen quan tri: chuot phai vao tep nay - chon "Run as administrator".
  echo.
  pause
  exit /b 1
)
netsh advfirewall firewall delete rule name="PUNCH CALM (LAN)" >nul 2>nul
netsh advfirewall firewall add rule name="PUNCH CALM (LAN)" dir=in action=allow protocol=TCP localport=8780,8443 profile=private
echo.
echo  Da mo cong 8780 va 8443 cho mang Private. Neu Wi-Fi dang la "Public": Settings - Network - chon Wi-Fi - Private.
echo.
pause
