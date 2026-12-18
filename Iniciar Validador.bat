@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Validador FOMAG - Servidor Local

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] No se encontro Node.js en el sistema.
    pause
    exit /b 1
)

node server.mjs
pause
