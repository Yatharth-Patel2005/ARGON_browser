@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 exit /b 1
if not exist "node_modules" call npm ci
if errorlevel 1 exit /b 1
call npm test
if errorlevel 1 exit /b 1
call npm run build:win
if errorlevel 1 exit /b 1
echo Argon Dev installer built in dist.
