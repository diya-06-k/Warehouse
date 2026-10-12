#!/bin/bash

set -u

ROOT="/Users/diyak/Documents/warehouse-layout-designer-1"
cd "$ROOT" || exit 1

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
    echo ""
    echo "Stopping Warehouse Layout Designer..."
    if [ -n "$FRONTEND_PID" ]; then
        kill "$FRONTEND_PID" 2>/dev/null || true
    fi
    if [ -n "$BACKEND_PID" ]; then
        kill "$BACKEND_PID" 2>/dev/null || true
    fi
    echo "Launcher stopped."
}
trap cleanup EXIT INT TERM

# Check required project files
if [ ! -x "$ROOT/.venv-backend/bin/uvicorn" ]; then
    echo "ERROR: Backend dependencies are missing."
    echo "Expected: $ROOT/.venv-backend/bin/uvicorn"
    exit 1
fi

if [ ! -d "$ROOT/frontend/node_modules" ]; then
    echo "ERROR: Frontend dependencies are missing."
    echo "Run: cd frontend && npm install"
    exit 1
fi

# Reuse a healthy backend if one is already running
if curl -fsS --max-time 2 http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
    echo "Backend is already running; reusing it."
else
    if lsof -nP -iTCP:8000 -sTCP:LISTEN >/dev/null 2>&1; then
        echo "ERROR: Port 8000 is occupied by another service."
        echo "Check it with: lsof -nP -iTCP:8000 -sTCP:LISTEN"
        exit 1
    fi

    echo "Starting FastAPI backend..."
    "$ROOT/.venv-backend/bin/uvicorn" backend.main:app \
        --host 127.0.0.1 --port 8000 &
    BACKEND_PID=$!

    for i in {1..30}; do
        if curl -fsS --max-time 2 http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
            break
        fi
        if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
            echo "ERROR: Backend exited before becoming ready."
            exit 1
        fi
        sleep 1
    done

    if ! curl -fsS --max-time 2 http://127.0.0.1:8000/api/health >/dev/null 2>&1; then
        echo "ERROR: Backend did not become ready within 30 seconds."
        exit 1
    fi
fi

# Require the configured frontend port to be available
if lsof -nP -iTCP:5173 -sTCP:LISTEN >/dev/null 2>&1; then
    echo "ERROR: Port 5173 is already occupied."
    echo "Close the other frontend, then run ./start.sh again."
    exit 1
fi

echo "Starting React frontend..."
cd "$ROOT/frontend" || exit 1
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort &
FRONTEND_PID=$!

READY=0
for i in {1..30}; do
    if curl -fsS --max-time 2 http://127.0.0.1:5173/ >/dev/null 2>&1; then
        READY=1
        break
    fi
    if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
        echo "ERROR: Frontend exited before becoming ready."
        exit 1
    fi
    sleep 1
done

if [ "$READY" -ne 1 ]; then
    echo "ERROR: Frontend did not become ready within 30 seconds."
    exit 1
fi

echo ""
echo "Warehouse Layout Designer is running!"
echo "Frontend:  http://127.0.0.1:5173"
echo "Backend:   http://127.0.0.1:8000/api/health"
echo "API docs:  http://127.0.0.1:8000/docs"
echo "Press Control+C to stop services started by this script."
open http://127.0.0.1:5173

# Keep this launcher alive while the frontend runs
wait "$FRONTEND_PID"
