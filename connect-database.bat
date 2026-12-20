@echo off
REM First copy the Connection URI (mysql://...) in Filess, then double-click this file.
REM It saves the link on this computer only and loads the AdLedger tables.
cd /d "%~dp0"
backend\venv\Scripts\python.exe database\load_remote.py --from-clipboard
pause
