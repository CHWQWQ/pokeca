@echo off
chcp 65001 >nul
title 寶可夢卡牌圖鑑
cd /d "%~dp0"
set PORT=8800

rem 沒有 Python 的話，直接用瀏覽器打開 index.html（大部分功能一樣能用）
where python >nul 2>nul
if errorlevel 1 (
  echo 找不到 Python，改成直接用瀏覽器打開 index.html
  start "" "%~dp0index.html"
  timeout /t 3 >nul
  exit /b
)

echo.
echo   網站已啟動：http://127.0.0.1:%PORT%/
echo   瀏覽器會自動打開；要關掉網站，直接關掉這個黑色視窗就好
echo.

rem 等伺服器真的開好（最多 10 秒）才開瀏覽器；網址帶 ?intro，首頁一定會播開頭動畫
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 40;$i++){try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',%PORT%);$c.Close();break}catch{Start-Sleep -Milliseconds 250}};Start-Process 'http://127.0.0.1:%PORT%/index.html?intro'"
python -m http.server %PORT% --bind 127.0.0.1
