@echo off
REM Double-click this file: it starts the database and the app, then opens the website.
title AdLedger
cd /d "%~dp0"
echo Starting AdLedger, please wait...

netstat -ano | findstr /r /c:"127.0.0.1:3306 .*LISTENING" >nul || start "AdLedger database - keep open" /min cmd /c .\start-mysql.bat
set tries=0
:database
netstat -ano | findstr /r /c:"127.0.0.1:3306 .*LISTENING" >nul && goto backend
set /a tries+=1
if %tries% geq 40 goto failed
ping -n 2 127.0.0.1 >nul
goto database

:backend
curl -s -o nul http://localhost:5000/ || start "AdLedger app - keep open" /min cmd /c .\start-backend.bat
set tries=0
:website
curl -s -o nul http://localhost:5000/ && goto ready
set /a tries+=1
if %tries% geq 40 goto failed
ping -n 2 127.0.0.1 >nul
goto website

:ready
start "" http://localhost:5000
echo.
echo AdLedger is open in your browser: http://localhost:5000
echo Keep the two small windows open. Close them when you are done.
ping -n 8 127.0.0.1 >nul
exit /b 0

:failed
echo.
echo AdLedger could not start. Restart the computer and try again.
pause
exit /b 1
