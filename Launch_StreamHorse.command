#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "=============================================================="
echo "            StreamHorse Engine Application Launcher"
echo "=============================================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js was not found on your computer."
  echo ""
  echo "Please download and install the LTS version of Node.js from:"
  echo "   https://nodejs.org/"
  echo ""
  echo "After installing Node.js, double-click this file again."
  read -r -p "Press Enter to exit..."
  exit 1
fi

if [ ! -f "backend/.env" ] && [ -f "backend/.env.example" ]; then
  echo "First-time setup: creating backend/.env from template..."
  cp "backend/.env.example" "backend/.env"
fi

if [ ! -d "backend/node_modules" ]; then
  echo "First-time setup: installing backend packages... this only happens once."
  npm install --prefix backend
fi

if [ ! -d "frontend/node_modules" ]; then
  echo "First-time setup: installing frontend packages... this only happens once."
  npm install --prefix frontend
fi

cleanup() {
  echo ""
  echo "Stopping StreamHorse Engine..."
  [ -n "$BACKEND_PID" ] && kill "$BACKEND_PID" 2>/dev/null || true
  [ -n "$FRONTEND_PID" ] && kill "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "Starting Backend API (Port 5000)..."
(cd backend && node -r dotenv/config src/server.js) &
BACKEND_PID=$!

echo "Starting Frontend UI (Port 5173)..."
(cd frontend && npm run dev) &
FRONTEND_PID=$!

echo "Waiting for StreamHorse Engine to become ready at http://localhost:5173..."
for _ in $(seq 1 60); do
  if curl -sf "http://localhost:5000/api/health" >/dev/null 2>&1 && curl -sf "http://localhost:5173" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

echo "Opening http://localhost:5173 in your default browser..."
if command -v open >/dev/null 2>&1; then
  open "http://localhost:5173"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://localhost:5173" >/dev/null 2>&1 || true
fi

echo "StreamHorse Engine is running. Keep this window open while working (Ctrl+C to stop)."
wait
