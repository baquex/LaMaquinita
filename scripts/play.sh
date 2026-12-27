#!/bin/sh
# Starts La Maquinita in its production-like stack, opens the browser, and stops the app when the tab is closed.
# macOS / Linux twin of scripts/play.ps1 (Windows). The leaderboard is kept in a Docker volume between runs.
set -e
cd "$(dirname "$0")/.."

PORT="${WEB_PORT:-8080}"
URL="http://localhost:$PORT"
COMPOSE="docker compose -f compose.prod.yml"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is not installed. Install Docker Desktop first: https://www.docker.com/products/docker-desktop/"; exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "Starting Docker..."
  [ "$(uname)" = "Darwin" ] && open -a Docker
  i=0; until docker info >/dev/null 2>&1; do
    i=$((i+1)); [ $i -gt 60 ] && { echo "Docker did not start. Start it manually and try again."; exit 1; }
    sleep 3
  done
fi

echo "Starting La Maquinita (the first run builds the app and can take several minutes)..."
$COMPOSE up -d --build

echo "Waiting for the app..."
i=0; until curl -fs "$URL/api/games" >/dev/null 2>&1; do
  i=$((i+1)); [ $i -gt 90 ] && { echo "The app did not start. See: $COMPOSE logs"; exit 1; }
  sleep 2
done

echo "Ready: $URL"
if [ "${NO_BROWSER:-0}" != "1" ]; then
  case "$(uname)" in Darwin) open "$URL" ;; *) xdg-open "$URL" >/dev/null 2>&1 || true ;; esac
fi
echo "Close the browser tab to stop the app. Your leaderboard is saved."

while :; do
  sleep 3
  stale=$(curl -fs "$URL/api/presence" 2>/dev/null | grep -o '"stale":[a-z]*' | cut -d: -f2 || true)
  [ "$stale" = "true" ] && break
done

echo "Browser closed. Stopping the app..."
$COMPOSE down
echo "Stopped. Run this script again to play."
