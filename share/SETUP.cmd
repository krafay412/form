@echo off
setlocal
cd /d "%~dp0"
node setup.mjs
if errorlevel 1 goto failed
node run.mjs --signin
if errorlevel 1 goto failed
node run.mjs --check
if errorlevel 1 goto failed
echo.
echo Ready. Run RUN.cmd when you receive the form link.
pause
exit /b 0
:failed
echo Setup did not finish. Read the error above, then try again.
pause
exit /b 1
