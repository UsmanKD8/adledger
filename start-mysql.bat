@echo off
REM Starts the local MySQL 8.4 server used by AdLedger (keep this window open).
REM Data folder: %USERPROFILE%\AdLedgerMySQL\data
"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe" --defaults-file="%USERPROFILE%\AdLedgerMySQL\my.ini" --console
