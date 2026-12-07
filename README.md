# Workshop Ledger — Local Inventory Tracker

A fully local, offline inventory tracker for a workshop/mill: record purchase
bills from the hardware shop, track items used on your machines, and manage
tools/items lent to neighboring mills (with return / paid / replaced
resolution). No internet connection, cloud account, or subscription needed —
everything runs on your own computer and is stored in one local file.

## What it does

- **Custom item groups** — Nuts, Rolla, Chani, or anything you define
- **Items** with name, brand, group, unit, and a reorder level for low-stock alerts
- **Machines/places** — track where each item gets used
- **Purchase bills** — enter what you bought (multi-line, like the shop bill)
- **Usage entries** — record what got consumed and where
- **Lending to neighboring mills** — track tools/items lent out, and resolve
  them later as **Returned**, **Paid For**, or **Replaced** with another item
  (supports partial resolution — e.g. lend 10, get 6 back and 4 replaced)
- **Reports** — by group, by item (with full movement history), by machine,
  plus bill history and a loans/returns tracker — all filterable by date and
  **printable** (Print button opens your browser's print dialog → Save as PDF)

## Requirements

- Python 3.9 or newer installed on your computer
  (Get it from https://www.python.org/downloads/ if you don't have it —
  on Windows, tick "Add Python to PATH" during install.)

## First-time setup & running the app

**Windows:** double-click `start.bat`

**Mac / Linux:** open Terminal in this folder and run:
```
./start.sh
```

The first run will take a minute to set itself up. After that, open your
browser to:

```
http://localhost:8000
```

To use it from a phone or tablet on the same WiFi (e.g. on the shop floor),
find your computer's local IP address (e.g. `192.168.1.20`) and visit
`http://192.168.1.20:8000` from that device instead.

To stop the app, go back to the terminal/command window and press `Ctrl+C`.

## Your data

All data lives in a single file: `backend/data/inventory.db`. To back up your
records, just copy that file somewhere safe. To start fresh, close the app
and delete that file (a new empty one is created automatically next run).

## Suggested first steps

1. Go to **Setup → Item Groups** and add your groups (Nuts, Rolla, Chani, ...)
2. Go to **Setup → Items** and add items with brand, under the right group
3. Go to **Setup → Machines** and add the machines/places you use items on
4. Go to **Setup → Neighboring Mills** and **Setup → Shops** if you lend
   items or want shop history
5. Use **New Purchase Bill** whenever you get a bill from the hardware shop
6. Use **Record Usage** whenever something is used on a machine
7. Use **Lend Items** and **Loans & Returns** to track anything given to a
   neighboring mill, and resolve it later
8. Check **Reports** any time for stock levels, spend, and history —
   click **Print** on any report to save it as a PDF or print it

## Project structure

```
inventory-app/
├── start.sh / start.bat     ← one-click launchers
├── backend/
│   ├── main.py               ← FastAPI app + all API routes
│   ├── database.py           ← SQLite schema & connection
│   ├── requirements.txt
│   └── data/inventory.db     ← your data (created on first run)
└── frontend/
    ├── index.html
    ├── styles.css
    └── app.js                 ← all screens/logic, no build step needed
```
