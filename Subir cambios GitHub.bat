@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Validador FOMAG - Subir cambios a GitHub

where git >nul 2>&1
if errorlevel 1 (
    echo [ERROR] No se encontro Git instalado en el sistema.
    pause
    exit /b 1
)

set "msgCommit="
set /p "msgCommit=Escribe el mensaje del commit (o deja vacio para cancelar): "
if "%msgCommit%"=="" (
    echo Operacion cancelada.
    pause
    exit /b 0
)

echo.
echo Ejecutando: git add .
git add .
echo Ejecutando: git commit -m "%msgCommit%"
git commit -m "%msgCommit%"
echo Ejecutando: git push origin main
git push origin main

if errorlevel 1 (
    echo.
    echo [AVISO] Hubo un problema al subir los cambios. Revisa el mensaje arriba.
) else (
    echo.
    echo [OK] Cambios subidos correctamente a origin main.
)
echo.
pause
