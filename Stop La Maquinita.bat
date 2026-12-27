@echo off
title Stop La Maquinita
cd /d "%~dp0"
docker compose -f compose.prod.yml down
echo.
echo Stopped. Your leaderboard is saved.
pause
