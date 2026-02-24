@echo off

echo ========================================
echo   File-Video Converter - Install
echo ========================================
echo.

python --version
if %errorlevel% neq 0 (
    echo [ERROR] Python not found
    goto end
)

echo [OK] Python installed
echo.
echo Installing dependencies...

pip install opencv-python numpy reedsolo

echo.
echo [OK] Install complete!
echo.
echo NOTE: For faster encoding, install FFmpeg:
echo   https://ffmpeg.org/download.html
echo ========================================

:end
echo.
echo Press any key to exit...
pause >nul
