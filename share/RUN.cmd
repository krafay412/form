@echo off
setlocal
cd /d "%~dp0"
node run.mjs
if errorlevel 1 echo The runner stopped with an error. Review the message above before retrying.
pause
