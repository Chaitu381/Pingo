@echo off
setlocal
cd /d "%~dp0"

echo Checking Node.js...
where node >nul 2>&1
if errorlevel 1 (
  echo ERROR: Node.js is not installed or is not available in PATH.
  echo Install Node.js 22 LTS, reopen Command Prompt, and run this file again.
  pause
  exit /b 1
)

echo Node version:
node --version
echo npm version:
call npm --version

echo.
echo Installing exact dependencies from package-lock.json...
call npm ci
if errorlevel 1 (
  echo.
  echo ERROR: npm install failed. Check your internet, proxy, or npm registry access.
  pause
  exit /b 1
)

echo.
echo Starting the Vite development server...
call npm run dev
endlocal
