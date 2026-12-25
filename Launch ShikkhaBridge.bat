@echo off
title ShikkhaBridge - Learning Recovery System
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [ShikkhaBridge] Node.js is required to run this application.
  echo Please install Node.js LTS from https://nodejs.org/ and run this file again.
  echo.
  pause
  exit /b 1
)

node "%~dp0launch.mjs"
if errorlevel 1 (
  echo.
  echo ShikkhaBridge exited with an error.
  pause
)
