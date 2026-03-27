@echo off
setlocal EnableExtensions

cd /d "%~dp0"

set "APP_PORT=5173"
set "PREVIEW_PORT=4173"
set "PROJECT_DIR=%CD%"
set "PS1=%~dp0reiniciar-app.ps1"

echo.
echo [1/5] Cerrando residuos del proyecto...
if exist "%PS1%" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%" -ProjectDir "%PROJECT_DIR%" -AppPort %APP_PORT% -PreviewPort %PREVIEW_PORT%
)

echo.
echo [2/5] Limpiando cache temporal...
if exist "dist" rmdir /s /q "dist"
if exist ".vite" rmdir /s /q ".vite"
if exist "node_modules\.vite" rmdir /s /q "node_modules\.vite"
if exist ".vite-temp" rmdir /s /q ".vite-temp"
del /q /f "npm-debug.log*" 2>nul
del /q /f "vite*.log" 2>nul

echo.
echo [3/5] Verificando dependencias...
if not exist "node_modules" (
  call npm install
)
if not exist "node_modules\.bin\vite.cmd" (
  call npm install
)

echo.
echo [4/5] Iniciando servidor limpio...
start "Museo 3D Server" cmd /k "cd /d ""%PROJECT_DIR%"" && npm run dev -- --force --host 127.0.0.1 --port %APP_PORT% --strictPort"

echo.
echo [5/5] Abre esta URL en unos segundos:
echo         http://127.0.0.1:%APP_PORT%
echo.
exit /b 0
