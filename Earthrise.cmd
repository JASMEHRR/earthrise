@echo off
title Earthrise
rem Opens Earthrise in your browser on this laptop. Keep this window open while you use it.
cd /d "%~dp0link"
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org and run this again. & pause & exit /b 1)
curl -s -m 1 http://127.0.0.1:5173/link/status >nul 2>nul && (start "" http://127.0.0.1:5173/ & exit /b 0)
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:5173/"
node earthrise-link.js
pause
