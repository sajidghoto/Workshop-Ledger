#!/bin/bash
cd "$(dirname "$0")/backend"

if [ ! -d venv ]; then
    echo "Setting up Workshop Ledger for the first time... this happens once."
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
else
    source venv/bin/activate
fi

echo ""
echo "============================================================"
echo " Workshop Ledger is starting..."
echo " Open this in your browser:   http://localhost:8000"
echo " To use it from your phone/tablet on the same WiFi, use"
echo " your computer's local IP instead of 'localhost'."
echo " Press CTRL+C in this window to stop the app."
echo "============================================================"
echo ""

python -m uvicorn main:app --host 0.0.0.0 --port 8000
