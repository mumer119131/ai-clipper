@echo off
setlocal
if not exist "%~dp0scripts\windows-launcher.ps1" (
    echo Extract the entire AI Clipper ZIP, then open this file from the extracted folder.
    pause
    exit /b 1
)
start "" "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0scripts\windows-launcher.ps1"
