@echo off
cd /d "%~dp0"
rem Check that a real Python works (the Microsoft Store shortcut does not count)
python -c "pass" >nul 2>nul
if %errorlevel%==0 (
  python run.py
  goto :eof
)
py -c "pass" >nul 2>nul
if %errorlevel%==0 (
  py run.py
  goto :eof
)
echo Python not found. Opening AVERA in your default browser...
start "" "%~dp0index.html"
timeout /t 3 >nul
