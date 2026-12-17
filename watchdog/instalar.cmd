@echo off
REM Instala o vigia das TVs como tarefa do Windows: roda sempre em segundo
REM plano e comeca sozinho quando o computador liga. Nao pede nenhuma senha.
REM Rode este arquivo como Administrador (botao direito > Executar como administrador).

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo.
    echo [ERRO] Precisa rodar como Administrador.
    echo Clique com o botao direito neste arquivo e escolha "Executar como administrador".
    echo.
    pause
    exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-task.ps1"

echo.
pause
