@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在把網站的修改同步到 GitHub...
echo.
git add -A
git diff --cached --quiet && (
  echo 沒有新的修改，只檢查雲端有沒有更新。
) || (
  git commit -m "更新 %date% %time:~0,5%"
)
git pull --rebase --quiet
git push
echo.
if errorlevel 1 (
  echo 同步失敗，請把上面的訊息給 Claude 看。
) else (
  echo 同步完成！
)
pause
