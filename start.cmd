@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:8787"
node server/index.js
pause
