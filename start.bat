@echo off
chcp 65001 >nul
cd /d "%~dp0"
where python >nul 2>nul && (python run.py & goto :eof)
where py >nul 2>nul && (py run.py & goto :eof)
echo 找不到 Python，改用瀏覽器直接開啟 index.html
start "" "%~dp0index.html"
