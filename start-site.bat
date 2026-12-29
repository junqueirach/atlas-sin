@echo off
rem Starts the local site and opens it in the browser. Double-click to run.
title Atlas SIN - local server
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and try again.
  pause
  exit /b 1
)

if not exist "node_modules\vite\bin\vite.js" (
  echo First run: installing the site's packages. This needs internet.
  call npm ci
  if errorlevel 1 (
    echo The installation failed. The reason is shown above.
    pause
    exit /b 1
  )
)

echo Starting the site. The browser opens by itself when it is ready.
echo Keep this window open. Close it to stop the site.
echo.
node "node_modules\vite\bin\vite.js" --port 5173 --strictPort --open /pt/

echo.
echo The site has stopped. If the message above says that port 5173 is in use,
echo the site is already running in another window: http://localhost:5173/pt/
pause
