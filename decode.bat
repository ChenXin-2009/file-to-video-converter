@echo off

echo ========================================
echo   Video to File - Decoder
echo ========================================
echo.

python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found
    goto end
)

set "INPUT_VIDEO="
for /f "delims=" %%i in ('powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Filter = 'MP4 (*.mp4)|*.mp4|All (*.*)|*.*'; if($d.ShowDialog() -eq 'OK'){$d.FileName}"') do set "INPUT_VIDEO=%%i"

if "%INPUT_VIDEO%"=="" (
    echo [INFO] No file selected
    goto end
)

echo Input: %INPUT_VIDEO%
echo.

python file2video.py decode "%INPUT_VIDEO%"

:end
echo.
echo Press any key to exit...
pause >nul
