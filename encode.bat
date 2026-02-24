@echo off

echo ========================================
echo   File to Video - Encoder
echo ========================================
echo.

python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found
    goto end
)

set "INPUT_FILE="
for /f "delims=" %%i in ('powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Filter = 'All Files (*.*)|*.*'; if($d.ShowDialog() -eq 'OK'){$d.FileName}"') do set "INPUT_FILE=%%i"

if "%INPUT_FILE%"=="" (
    echo [INFO] No file selected
    goto end
)

echo Input: %INPUT_FILE%
echo.

python file2video.py encode "%INPUT_FILE%"

:end
echo.
echo Press any key to exit...
pause >nul
