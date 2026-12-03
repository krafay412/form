@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto missing_node
node -e "if(Number(process.versions.node.split('.')[0])<20)process.exit(1)"
if errorlevel 1 goto missing_node
call npm ci --cache .npm-cache --no-fund --no-audit
if errorlevel 1 goto failed
call npm run install-browser
if errorlevel 1 goto failed
echo.
echo Installation complete. Run SETUP.cmd next.
pause
exit /b 0
:missing_node
echo Install Node.js 20 or newer with npm, then run this again.
pause
exit /b 1
:failed
echo Installation did not finish. Read the error above and try again.
pause
exit /b 1
