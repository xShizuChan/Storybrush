@echo off
title Storybrush for Anywhere RPG
if not exist "%~dp0launch.ps1" (
  echo Unzip the whole folder first, then start this again.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0launch.ps1"
if errorlevel 1 pause
