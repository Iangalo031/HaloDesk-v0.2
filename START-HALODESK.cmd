@echo off
setlocal
cd /d "%~dp0"
echo HaloDesk v0.6.0 - Facebook OAuth, owner login and approved v12.6 motion
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22.16 or newer, then run this file again.
  pause
  exit /b 1
)
if not exist node_modules\next\dist\bin\next (
  call npm ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo For Facebook setup checks, run npm run diagnose:facebook in this folder.
echo For anonymous website and file analysis, run npm run diagnose:preview.
echo Open http://localhost:3000 after Next.js says Ready.
echo If port 3000 is in use, stop the old HaloDesk server with Ctrl+C first.
call npm run dev -- --port 3000
if errorlevel 1 (
  echo Server did not start. Check the message above.
  echo This launcher stays on port 3000 so you do not accidentally view an older server.
  pause
)
