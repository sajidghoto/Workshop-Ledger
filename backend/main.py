"""
Workshop Inventory Tracker - FastAPI backend
Fully local: SQLite file DB, no external services, no internet needed.
"""
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional, List
import os

from database import get_connection, init_db

app = FastAPI(title="Workshop Inventory Tracker")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

init_db()

FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------

class GroupIn(BaseModel):
    name: str


class ItemIn(BaseModel):
    name: str
    brand: Optional[str] = ""
    group_id: int
    unit: Optional[str] = "pcs"
    reorder_level: Optional[float] = 0


class MachineIn(BaseModel):
    name: str
    location: Optional[str] = ""


class MillIn(BaseModel):
    name: str
    contact: Optional[str] = ""
    notes: Optional[str] = ""


class ShopIn(BaseModel):
    name: str
    contact: Optional[str] = ""


class BillItemIn(BaseModel):
    item_id: int
    qty: float
    unit_price: Optional[float] = 0


class BillIn(BaseModel):
    bill_no: Optional[str] = ""
    shop_id: int
    bill_date: str
    note: Optional[str] = ""
    items: List[BillItemIn]


class UsageIn(BaseModel):
    item_id: int
    machine_id: int
    qty: float
    usage_date: str
    used_by: Optional[str] = ""
    note: Optional[str] = ""


class LoanItemIn(BaseModel):
    item_id: int
    qty: float


class LoanIn(BaseModel):
    mill_id: int
    loan_date: str
    note: Optional[str] = ""
    items: List[LoanItemIn]


class ResolutionIn(BaseModel):
    loan_item_id: int
    resolution_type: str  # returned | paid | replaced
    qty: float
    amount: Optional[float] = 0
    replacement_item_id: Optional[int] = None
    replacement_qty: Optional[float] = 0
    resolution_date: str
    note: Optional[str] = ""


def row_to_dict(row):
    return dict(row) if row else None


def rows_to_list(rows):
    return [dict(r) for r in rows]


# ---------------------------------------------------------------------------
# Groups
# ---------------------------------------------------------------------------

@app.get("/api/groups")
def list_groups():
    conn = get_connection()
    rows = conn.execute("""
        SELECT g.*, (SELECT COUNT(*) FROM items i WHERE i.group_id = g.id AND i.is_active = 1) as item_count
        FROM groups g ORDER BY g.name
    """).fetchall()
    conn.close()
    return rows_to_list(rows)


@app.post("/api/groups")
def create_group(g: GroupIn):
    conn = get_connection()
    try:
        cur = conn.execute("INSERT INTO groups (name) VALUES (?)", (g.name.strip(),))
        conn.commit()
        new_id = cur.lastrowid
    except Exception as e:
        conn.close()
        raise HTTPException(400, f"Could not create group: {e}")
    row = conn.execute("SELECT * FROM groups WHERE id=?", (new_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.put("/api/groups/{group_id}")
def update_group(group_id: int, g: GroupIn):
    conn = get_connection()
    conn.execute("UPDATE groups SET name=? WHERE id=?", (g.name.strip(), group_id))
    conn.commit()
    row = conn.execute("SELECT * FROM groups WHERE id=?", (group_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Group not found")
    return row_to_dict(row)


@app.delete("/api/groups/{group_id}")
def delete_group(group_id: int):
    conn = get_connection()
    count = conn.execute("SELECT COUNT(*) c FROM items WHERE group_id=?", (group_id,)).fetchone()["c"]
    if count > 0:
        conn.close()
        raise HTTPException(400, "Cannot delete group that still has items. Move or delete its items first.")
    conn.execute("DELETE FROM groups WHERE id=?", (group_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Items
# ---------------------------------------------------------------------------

@app.get("/api/items")
def list_items(group_id: Optional[int] = None, include_inactive: bool = False):
    conn = get_connection()
    q = """
        SELECT i.*, g.name as group_name
        FROM items i JOIN groups g ON i.group_id = g.id
        WHERE 1=1
    """
    params = []
    if not include_inactive:
        q += " AND i.is_active = 1"
    if group_id:
        q += " AND i.group_id = ?"
        params.append(group_id)
    q += " ORDER BY g.name, i.name"
    rows = conn.execute(q, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@app.post("/api/items")
def create_item(item: ItemIn):
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO items (name, brand, group_id, unit, reorder_level) VALUES (?,?,?,?,?)",
        (item.name.strip(), item.brand, item.group_id, item.unit, item.reorder_level)
    )
    conn.commit()
    new_id = cur.lastrowid
    row = conn.execute("SELECT i.*, g.name as group_name FROM items i JOIN groups g ON i.group_id=g.id WHERE i.id=?", (new_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.put("/api/items/{item_id}")
def update_item(item_id: int, item: ItemIn):
    conn = get_connection()
    conn.execute(
        "UPDATE items SET name=?, brand=?, group_id=?, unit=?, reorder_level=? WHERE id=?",
        (item.name.strip(), item.brand, item.group_id, item.unit, item.reorder_level, item_id)
    )
    conn.commit()
    row = conn.execute("SELECT i.*, g.name as group_name FROM items i JOIN groups g ON i.group_id=g.id WHERE i.id=?", (item_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Item not found")
    return row_to_dict(row)


@app.delete("/api/items/{item_id}")
def delete_item(item_id: int):
    """Soft-delete: mark inactive instead of hard delete, since it may have history."""
    conn = get_connection()
    conn.execute("UPDATE items SET is_active=0 WHERE id=?", (item_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Machines
# ---------------------------------------------------------------------------

@app.get("/api/machines")
def list_machines(include_inactive: bool = False):
    conn = get_connection()
    q = "SELECT * FROM machines"
    if not include_inactive:
        q += " WHERE is_active = 1"
    q += " ORDER BY name"
    rows = conn.execute(q).fetchall()
    conn.close()
    return rows_to_list(rows)


@app.post("/api/machines")
def create_machine(m: MachineIn):
    conn = get_connection()
    cur = conn.execute("INSERT INTO machines (name, location) VALUES (?,?)", (m.name.strip(), m.location))
    conn.commit()
    row = conn.execute("SELECT * FROM machines WHERE id=?", (cur.lastrowid,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.put("/api/machines/{machine_id}")
def update_machine(machine_id: int, m: MachineIn):
    conn = get_connection()
    conn.execute("UPDATE machines SET name=?, location=? WHERE id=?", (m.name.strip(), m.location, machine_id))
    conn.commit()
    row = conn.execute("SELECT * FROM machines WHERE id=?", (machine_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Machine not found")
    return row_to_dict(row)


@app.delete("/api/machines/{machine_id}")
def delete_machine(machine_id: int):
    conn = get_connection()
    conn.execute("UPDATE machines SET is_active=0 WHERE id=?", (machine_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Neighboring Mills
# ---------------------------------------------------------------------------

@app.get("/api/mills")
def list_mills(include_inactive: bool = False):
    conn = get_connection()
    q = "SELECT * FROM mills"
    if not include_inactive:
        q += " WHERE is_active = 1"
    q += " ORDER BY name"
    rows = conn.execute(q).fetchall()
    conn.close()
    return rows_to_list(rows)


@app.post("/api/mills")
def create_mill(m: MillIn):
    conn = get_connection()
    cur = conn.execute("INSERT INTO mills (name, contact, notes) VALUES (?,?,?)", (m.name.strip(), m.contact, m.notes))
    conn.commit()
    row = conn.execute("SELECT * FROM mills WHERE id=?", (cur.lastrowid,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.put("/api/mills/{mill_id}")
def update_mill(mill_id: int, m: MillIn):
    conn = get_connection()
    conn.execute("UPDATE mills SET name=?, contact=?, notes=? WHERE id=?", (m.name.strip(), m.contact, m.notes, mill_id))
    conn.commit()
    row = conn.execute("SELECT * FROM mills WHERE id=?", (mill_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Mill not found")
    return row_to_dict(row)


@app.delete("/api/mills/{mill_id}")
def delete_mill(mill_id: int):
    conn = get_connection()
    conn.execute("UPDATE mills SET is_active=0 WHERE id=?", (mill_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Shops
# ---------------------------------------------------------------------------

@app.get("/api/shops")
def list_shops(include_inactive: bool = False):
    conn = get_connection()
    q = "SELECT * FROM shops"
    if not include_inactive:
        q += " WHERE is_active = 1"
    q += " ORDER BY name"
    rows = conn.execute(q).fetchall()
    conn.close()
    return rows_to_list(rows)


@app.post("/api/shops")
def create_shop(s: ShopIn):
    conn = get_connection()
    cur = conn.execute("INSERT INTO shops (name, contact) VALUES (?,?)", (s.name.strip(), s.contact))
    conn.commit()
    row = conn.execute("SELECT * FROM shops WHERE id=?", (cur.lastrowid,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.put("/api/shops/{shop_id}")
def update_shop(shop_id: int, s: ShopIn):
    conn = get_connection()
    conn.execute("UPDATE shops SET name=?, contact=? WHERE id=?", (s.name.strip(), s.contact, shop_id))
    conn.commit()
    row = conn.execute("SELECT * FROM shops WHERE id=?", (shop_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(404, "Shop not found")
    return row_to_dict(row)


@app.delete("/api/shops/{shop_id}")
def delete_shop(shop_id: int):
    conn = get_connection()
    conn.execute("UPDATE shops SET is_active=0 WHERE id=?", (shop_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Purchase Bills (stock IN)
# ---------------------------------------------------------------------------

@app.get("/api/bills")
def list_bills(date_from: Optional[str] = None, date_to: Optional[str] = None):
    conn = get_connection()
    q = """
        SELECT b.*, s.name as shop_name,
        (SELECT COALESCE(SUM(qty*unit_price),0) FROM bill_items WHERE bill_id=b.id) as total_amount
        FROM bills b JOIN shops s ON b.shop_id = s.id WHERE 1=1
    """
    params = []
    if date_from:
        q += " AND b.bill_date >= ?"
        params.append(date_from)
    if date_to:
        q += " AND b.bill_date <= ?"
        params.append(date_to)
    q += " ORDER BY b.bill_date DESC, b.id DESC"
    rows = conn.execute(q, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@app.get("/api/bills/{bill_id}")
def get_bill(bill_id: int):
    conn = get_connection()
    bill = conn.execute("SELECT b.*, s.name as shop_name FROM bills b JOIN shops s ON b.shop_id=s.id WHERE b.id=?", (bill_id,)).fetchone()
    if not bill:
        conn.close()
        raise HTTPException(404, "Bill not found")
    items = conn.execute("""
        SELECT bi.*, i.name as item_name, i.brand, i.unit, g.name as group_name
        FROM bill_items bi
        JOIN items i ON bi.item_id = i.id
        JOIN groups g ON i.group_id = g.id
        WHERE bi.bill_id = ?
    """, (bill_id,)).fetchall()
    conn.close()
    result = row_to_dict(bill)
    result["items"] = rows_to_list(items)
    return result


@app.post("/api/bills")
def create_bill(bill: BillIn):
    if not bill.items:
        raise HTTPException(400, "Bill must have at least one item line")
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO bills (bill_no, shop_id, bill_date, note) VALUES (?,?,?,?)",
        (bill.bill_no, bill.shop_id, bill.bill_date, bill.note)
    )
    bill_id = cur.lastrowid
    for line in bill.items:
        conn.execute(
            "INSERT INTO bill_items (bill_id, item_id, qty, unit_price) VALUES (?,?,?,?)",
            (bill_id, line.item_id, line.qty, line.unit_price)
        )
    conn.commit()
    conn.close()
    return get_bill(bill_id)


@app.delete("/api/bills/{bill_id}")
def delete_bill(bill_id: int):
    conn = get_connection()
    conn.execute("DELETE FROM bills WHERE id=?", (bill_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Usage entries (stock OUT - consumed)
# ---------------------------------------------------------------------------

@app.get("/api/usage")
def list_usage(date_from: Optional[str] = None, date_to: Optional[str] = None,
               item_id: Optional[int] = None, machine_id: Optional[int] = None):
    conn = get_connection()
    q = """
        SELECT u.*, i.name as item_name, i.brand, i.unit, g.name as group_name, m.name as machine_name
        FROM usage_entries u
        JOIN items i ON u.item_id = i.id
        JOIN groups g ON i.group_id = g.id
        JOIN machines m ON u.machine_id = m.id
        WHERE 1=1
    """
    params = []
    if date_from:
        q += " AND u.usage_date >= ?"
        params.append(date_from)
    if date_to:
        q += " AND u.usage_date <= ?"
        params.append(date_to)
    if item_id:
        q += " AND u.item_id = ?"
        params.append(item_id)
    if machine_id:
        q += " AND u.machine_id = ?"
        params.append(machine_id)
    q += " ORDER BY u.usage_date DESC, u.id DESC"
    rows = conn.execute(q, params).fetchall()
    conn.close()
    return rows_to_list(rows)


@app.post("/api/usage")
def create_usage(u: UsageIn):
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO usage_entries (item_id, machine_id, qty, usage_date, used_by, note) VALUES (?,?,?,?,?,?)",
        (u.item_id, u.machine_id, u.qty, u.usage_date, u.used_by, u.note)
    )
    conn.commit()
    new_id = cur.lastrowid
    row = conn.execute("""
        SELECT u.*, i.name as item_name, i.brand, i.unit, m.name as machine_name
        FROM usage_entries u JOIN items i ON u.item_id=i.id JOIN machines m ON u.machine_id=m.id
        WHERE u.id=?
    """, (new_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.delete("/api/usage/{usage_id}")
def delete_usage(usage_id: int):
    conn = get_connection()
    conn.execute("DELETE FROM usage_entries WHERE id=?", (usage_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Loans (lending to neighboring mills)
# ---------------------------------------------------------------------------

def _loan_item_summary(conn, loan_item_id):
    """Returns resolved qty breakdown for a loan_item."""
    row = conn.execute("""
        SELECT
            COALESCE(SUM(CASE WHEN resolution_type='returned' THEN qty ELSE 0 END),0) as returned_qty,
            COALESCE(SUM(CASE WHEN resolution_type='paid' THEN qty ELSE 0 END),0) as paid_qty,
            COALESCE(SUM(CASE WHEN resolution_type='paid' THEN amount ELSE 0 END),0) as paid_amount,
            COALESCE(SUM(CASE WHEN resolution_type='replaced' THEN qty ELSE 0 END),0) as replaced_qty
        FROM loan_resolutions WHERE loan_item_id = ?
    """, (loan_item_id,)).fetchone()
    return dict(row)


@app.get("/api/loans")
def list_loans(status: Optional[str] = None, date_from: Optional[str] = None, date_to: Optional[str] = None):
    conn = get_connection()
    q = "SELECT l.*, m.name as mill_name FROM loans l JOIN mills m ON l.mill_id = m.id WHERE 1=1"
    params = []
    if date_from:
        q += " AND l.loan_date >= ?"
        params.append(date_from)
    if date_to:
        q += " AND l.loan_date <= ?"
        params.append(date_to)
    q += " ORDER BY l.loan_date DESC, l.id DESC"
    loans = rows_to_list(conn.execute(q, params).fetchall())

    for loan in loans:
        items = conn.execute("""
            SELECT li.*, i.name as item_name, i.brand, i.unit
            FROM loan_items li JOIN items i ON li.item_id = i.id
            WHERE li.loan_id = ?
        """, (loan["id"],)).fetchall()
        item_list = []
        loan_outstanding = 0
        for it in items:
            it = dict(it)
            summary = _loan_item_summary(conn, it["id"])
            resolved = summary["returned_qty"] + summary["paid_qty"] + summary["replaced_qty"]
            it["outstanding_qty"] = it["qty"] - resolved
            it.update(summary)
            item_list.append(it)
            loan_outstanding += it["outstanding_qty"]
        loan["items"] = item_list
        loan["status"] = "Closed" if loan_outstanding <= 0 else ("Partially Resolved" if any(
            (x["returned_qty"] + x["paid_qty"] + x["replaced_qty"]) > 0 for x in item_list
        ) else "Outstanding")

    if status:
        loans = [l for l in loans if l["status"] == status]
    conn.close()
    return loans


@app.get("/api/loans/{loan_id}")
def get_loan(loan_id: int):
    all_loans = list_loans()
    for l in all_loans:
        if l["id"] == loan_id:
            return l
    raise HTTPException(404, "Loan not found")


@app.post("/api/loans")
def create_loan(loan: LoanIn):
    if not loan.items:
        raise HTTPException(400, "Loan must have at least one item line")
    conn = get_connection()
    cur = conn.execute("INSERT INTO loans (mill_id, loan_date, note) VALUES (?,?,?)", (loan.mill_id, loan.loan_date, loan.note))
    loan_id = cur.lastrowid
    for line in loan.items:
        conn.execute("INSERT INTO loan_items (loan_id, item_id, qty) VALUES (?,?,?)", (loan_id, line.item_id, line.qty))
    conn.commit()
    conn.close()
    return get_loan(loan_id)


@app.delete("/api/loans/{loan_id}")
def delete_loan(loan_id: int):
    conn = get_connection()
    conn.execute("DELETE FROM loans WHERE id=?", (loan_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


@app.post("/api/loan-resolutions")
def create_resolution(r: ResolutionIn):
    if r.resolution_type not in ("returned", "paid", "replaced"):
        raise HTTPException(400, "Invalid resolution_type")
    if r.resolution_type == "replaced" and not r.replacement_item_id:
        raise HTTPException(400, "replacement_item_id is required when resolution_type is 'replaced'")

    conn = get_connection()
    li = conn.execute("SELECT * FROM loan_items WHERE id=?", (r.loan_item_id,)).fetchone()
    if not li:
        conn.close()
        raise HTTPException(404, "Loan item not found")
    summary = _loan_item_summary(conn, r.loan_item_id)
    already_resolved = summary["returned_qty"] + summary["paid_qty"] + summary["replaced_qty"]
    outstanding = li["qty"] - already_resolved
    if r.qty > outstanding + 1e-9:
        conn.close()
        raise HTTPException(400, f"Cannot resolve {r.qty}; only {outstanding} still outstanding on this loan line")

    conn.execute("""
        INSERT INTO loan_resolutions
        (loan_item_id, resolution_type, qty, amount, replacement_item_id, replacement_qty, resolution_date, note)
        VALUES (?,?,?,?,?,?,?,?)
    """, (r.loan_item_id, r.resolution_type, r.qty, r.amount or 0,
          r.replacement_item_id, r.replacement_qty or 0, r.resolution_date, r.note))
    conn.commit()
    conn.close()
    return {"ok": True}


@app.delete("/api/loan-resolutions/{resolution_id}")
def delete_resolution(resolution_id: int):
    conn = get_connection()
    conn.execute("DELETE FROM loan_resolutions WHERE id=?", (resolution_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Stock calculation (core of all reports)
# ---------------------------------------------------------------------------

def compute_stock(conn, date_from=None, date_to=None, item_id=None, group_id=None):
    """
    Returns per-item stock movement dict:
    purchased, used, lent_out, returned_in, replaced_in, paid_off, remaining, spend
    Stock = purchased + returned_in + replaced_in - used - (lent_out - returned_in - paid_off - replaced_in resolved against it)
    Simplify: remaining = purchased + returned_in + replaced_in - used - outstanding_loan_qty - paid_off_qty
    """
    item_q = "SELECT i.*, g.name as group_name FROM items i JOIN groups g ON i.group_id=g.id WHERE i.is_active=1"
    params = []
    if item_id:
        item_q += " AND i.id=?"
        params.append(item_id)
    if group_id:
        item_q += " AND i.group_id=?"
        params.append(group_id)
    items = conn.execute(item_q, params).fetchall()

    date_filter_bill = ""
    date_filter_usage = ""
    date_filter_loan = ""
    dparams_bill, dparams_usage, dparams_loan = [], [], []
    if date_from:
        date_filter_bill += " AND b.bill_date >= ?"; dparams_bill.append(date_from)
        date_filter_usage += " AND u.usage_date >= ?"; dparams_usage.append(date_from)
        date_filter_loan += " AND l.loan_date >= ?"; dparams_loan.append(date_from)
    if date_to:
        date_filter_bill += " AND b.bill_date <= ?"; dparams_bill.append(date_to)
        date_filter_usage += " AND u.usage_date <= ?"; dparams_usage.append(date_to)
        date_filter_loan += " AND l.loan_date <= ?"; dparams_loan.append(date_to)

    results = []
    for it in items:
        iid = it["id"]

        purchased_row = conn.execute(f"""
            SELECT COALESCE(SUM(bi.qty),0) as qty, COALESCE(SUM(bi.qty*bi.unit_price),0) as spend
            FROM bill_items bi JOIN bills b ON bi.bill_id=b.id
            WHERE bi.item_id=? {date_filter_bill}
        """, [iid] + dparams_bill).fetchone()

        used_row = conn.execute(f"""
            SELECT COALESCE(SUM(u.qty),0) as qty
            FROM usage_entries u WHERE u.item_id=? {date_filter_usage}
        """, [iid] + dparams_usage).fetchone()

        lent_row = conn.execute(f"""
            SELECT COALESCE(SUM(li.qty),0) as qty
            FROM loan_items li JOIN loans l ON li.loan_id=l.id
            WHERE li.item_id=? {date_filter_loan}
        """, [iid] + dparams_loan).fetchone()

        # resolutions where THIS item was lent out (returned/paid/replaced-away)
        resolved_out_row = conn.execute(f"""
            SELECT
                COALESCE(SUM(CASE WHEN lr.resolution_type='returned' THEN lr.qty ELSE 0 END),0) as returned_qty,
                COALESCE(SUM(CASE WHEN lr.resolution_type='paid' THEN lr.qty ELSE 0 END),0) as paid_qty,
                COALESCE(SUM(CASE WHEN lr.resolution_type='paid' THEN lr.amount ELSE 0 END),0) as paid_amount,
                COALESCE(SUM(CASE WHEN lr.resolution_type='replaced' THEN lr.qty ELSE 0 END),0) as replaced_away_qty
            FROM loan_resolutions lr
            JOIN loan_items li ON lr.loan_item_id = li.id
            JOIN loans l ON li.loan_id = l.id
            WHERE li.item_id=? {date_filter_loan}
        """, [iid] + dparams_loan).fetchone()

        # resolutions where THIS item was received back AS a replacement for something else lent out
        replaced_in_row = conn.execute(f"""
            SELECT COALESCE(SUM(lr.replacement_qty),0) as qty
            FROM loan_resolutions lr
            JOIN loan_items li ON lr.loan_item_id = li.id
            JOIN loans l ON li.loan_id = l.id
            WHERE lr.replacement_item_id=? {date_filter_loan}
        """, [iid] + dparams_loan).fetchone()

        purchased = purchased_row["qty"]
        spend = purchased_row["spend"]
        used = used_row["qty"]
        lent = lent_row["qty"]
        returned_in = resolved_out_row["returned_qty"]
        paid_qty = resolved_out_row["paid_qty"]
        paid_amount = resolved_out_row["paid_amount"]
        replaced_away = resolved_out_row["replaced_away_qty"]
        replaced_in = replaced_in_row["qty"]

        outstanding_loan = lent - returned_in - paid_qty - replaced_away

        # remaining = everything that ever came in, minus everything that permanently left.
        # "returned_in" items are already back in hand (never left materially, so purchased
        # already accounts for them - we don't add them again). What must be subtracted:
        # used (consumed), outstanding_loan (still out, not yet resolved), paid_qty (sold off,
        # never coming back as this item), replaced_away (swapped for a different item, so this
        # item itself never returns). replaced_in adds stock of THIS item received as someone
        # else's replacement.
        remaining = purchased + replaced_in - used - outstanding_loan - paid_qty - replaced_away

        results.append({
            "item_id": iid,
            "item_name": it["name"],
            "brand": it["brand"],
            "group_id": it["group_id"],
            "group_name": it["group_name"],
            "unit": it["unit"],
            "reorder_level": it["reorder_level"],
            "purchased": purchased,
            "spend": round(spend, 2),
            "used": used,
            "lent_out": lent,
            "returned_in": returned_in,
            "replaced_in": replaced_in,
            "paid_qty": paid_qty,
            "paid_amount": round(paid_amount, 2),
            "outstanding_loan": outstanding_loan,
            "remaining": remaining,
            "low_stock": remaining <= it["reorder_level"] and it["reorder_level"] > 0,
        })
    return results


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------

@app.get("/api/reports/items")
def report_by_item(date_from: Optional[str] = None, date_to: Optional[str] = None,
                    group_id: Optional[int] = None, item_id: Optional[int] = None):
    conn = get_connection()
    data = compute_stock(conn, date_from, date_to, item_id=item_id, group_id=group_id)
    conn.close()
    return data


@app.get("/api/reports/groups")
def report_by_group(date_from: Optional[str] = None, date_to: Optional[str] = None):
    conn = get_connection()
    items = compute_stock(conn, date_from, date_to)
    conn.close()
    groups = {}
    for it in items:
        g = groups.setdefault(it["group_name"], {
            "group_id": it["group_id"], "group_name": it["group_name"],
            "purchased": 0, "used": 0, "lent_out": 0, "outstanding_loan": 0,
            "remaining": 0, "spend": 0, "paid_amount": 0, "item_count": 0, "low_stock_count": 0
        })
        g["purchased"] += it["purchased"]
        g["used"] += it["used"]
        g["lent_out"] += it["lent_out"]
        g["outstanding_loan"] += it["outstanding_loan"]
        g["remaining"] += it["remaining"]
        g["spend"] += it["spend"]
        g["paid_amount"] += it["paid_amount"]
        g["item_count"] += 1
        if it["low_stock"]:
            g["low_stock_count"] += 1
    return sorted(groups.values(), key=lambda x: x["group_name"])


@app.get("/api/reports/item/{item_id}/history")
def item_history(item_id: int):
    """Full movement timeline for one item: purchases, usage, loans, resolutions."""
    conn = get_connection()
    item = conn.execute("SELECT i.*, g.name as group_name FROM items i JOIN groups g ON i.group_id=g.id WHERE i.id=?", (item_id,)).fetchone()
    if not item:
        conn.close()
        raise HTTPException(404, "Item not found")

    events = []
    for row in conn.execute("""
        SELECT b.bill_date as date, bi.qty, bi.unit_price, s.name as shop_name, b.bill_no
        FROM bill_items bi JOIN bills b ON bi.bill_id=b.id JOIN shops s ON b.shop_id=s.id
        WHERE bi.item_id=?
    """, (item_id,)).fetchall():
        events.append({"date": row["date"], "type": "Purchase", "qty": row["qty"],
                        "detail": f"From {row['shop_name']}" + (f" (Bill #{row['bill_no']})" if row["bill_no"] else "")})

    for row in conn.execute("""
        SELECT u.usage_date as date, u.qty, m.name as machine_name, u.used_by
        FROM usage_entries u JOIN machines m ON u.machine_id=m.id
        WHERE u.item_id=?
    """, (item_id,)).fetchall():
        detail = f"Used on {row['machine_name']}"
        if row["used_by"]:
            detail += f" by {row['used_by']}"
        events.append({"date": row["date"], "type": "Usage", "qty": -row["qty"], "detail": detail})

    for row in conn.execute("""
        SELECT l.loan_date as date, li.qty, mi.name as mill_name
        FROM loan_items li JOIN loans l ON li.loan_id=l.id JOIN mills mi ON l.mill_id=mi.id
        WHERE li.item_id=?
    """, (item_id,)).fetchall():
        events.append({"date": row["date"], "type": "Lent Out", "qty": -row["qty"], "detail": f"To {row['mill_name']}"})

    for row in conn.execute("""
        SELECT lr.resolution_date as date, lr.resolution_type, lr.qty, lr.amount, mi.name as mill_name
        FROM loan_resolutions lr
        JOIN loan_items li ON lr.loan_item_id=li.id
        JOIN loans l ON li.loan_id=l.id
        JOIN mills mi ON l.mill_id=mi.id
        WHERE li.item_id=?
    """, (item_id,)).fetchall():
        if row["resolution_type"] == "returned":
            events.append({"date": row["date"], "type": "Returned", "qty": row["qty"], "detail": f"From {row['mill_name']}"})
        elif row["resolution_type"] == "paid":
            events.append({"date": row["date"], "type": "Paid Off", "qty": 0, "detail": f"{row['mill_name']} paid instead of returning (Rs. {row['amount']})"})
        elif row["resolution_type"] == "replaced":
            events.append({"date": row["date"], "type": "Replaced (out)", "qty": 0, "detail": f"{row['mill_name']} replaced with a different item"})

    for row in conn.execute("""
        SELECT lr.resolution_date as date, lr.replacement_qty as qty, mi.name as mill_name
        FROM loan_resolutions lr
        JOIN loan_items li ON lr.loan_item_id=li.id
        JOIN loans l ON li.loan_id=l.id
        JOIN mills mi ON l.mill_id=mi.id
        WHERE lr.replacement_item_id=?
    """, (item_id,)).fetchall():
        events.append({"date": row["date"], "type": "Replaced In", "qty": row["qty"], "detail": f"Received from {row['mill_name']} as replacement"})

    events.sort(key=lambda e: e["date"])
    conn.close()

    stock = compute_stock(get_connection(), item_id=item_id)
    return {
        "item": row_to_dict(item),
        "stock": stock[0] if stock else None,
        "events": events
    }


@app.get("/api/reports/machines")
def report_by_machine(date_from: Optional[str] = None, date_to: Optional[str] = None):
    conn = get_connection()
    q = """
        SELECT m.id as machine_id, m.name as machine_name, i.id as item_id, i.name as item_name,
               g.name as group_name, i.unit, SUM(u.qty) as total_qty
        FROM usage_entries u
        JOIN machines m ON u.machine_id = m.id
        JOIN items i ON u.item_id = i.id
        JOIN groups g ON i.group_id = g.id
        WHERE 1=1
    """
    params = []
    if date_from:
        q += " AND u.usage_date >= ?"
        params.append(date_from)
    if date_to:
        q += " AND u.usage_date <= ?"
        params.append(date_to)
    q += " GROUP BY m.id, i.id ORDER BY m.name, g.name, i.name"
    rows = rows_to_list(conn.execute(q, params).fetchall())
    conn.close()

    machines = {}
    for r in rows:
        m = machines.setdefault(r["machine_name"], {"machine_id": r["machine_id"], "machine_name": r["machine_name"], "items": [], "total_lines": 0})
        m["items"].append(r)
        m["total_lines"] += r["total_qty"]
    return list(machines.values())


@app.get("/api/reports/loans")
def report_loans(status: Optional[str] = None, mill_id: Optional[int] = None):
    loans = list_loans(status=status)
    if mill_id:
        loans = [l for l in loans if l["mill_id"] == mill_id]
    return loans


@app.get("/api/dashboard")
def dashboard():
    conn = get_connection()
    stock = compute_stock(conn)
    low_stock = [s for s in stock if s["low_stock"]]

    outstanding_loans = 0
    outstanding_value_qty = 0
    for l in list_loans():
        if l["status"] != "Closed":
            outstanding_loans += 1
            for it in l["items"]:
                outstanding_value_qty += it["outstanding_qty"]

    recent_bills = rows_to_list(conn.execute("""
        SELECT b.id, b.bill_date, b.bill_no, s.name as shop_name,
        (SELECT COALESCE(SUM(qty*unit_price),0) FROM bill_items WHERE bill_id=b.id) as total_amount
        FROM bills b JOIN shops s ON b.shop_id=s.id ORDER BY b.id DESC LIMIT 5
    """).fetchall())

    recent_usage = rows_to_list(conn.execute("""
        SELECT u.id, u.usage_date, u.qty, i.name as item_name, i.unit, m.name as machine_name
        FROM usage_entries u JOIN items i ON u.item_id=i.id JOIN machines m ON u.machine_id=m.id
        ORDER BY u.id DESC LIMIT 5
    """).fetchall())

    totals = conn.execute("""
        SELECT
          (SELECT COUNT(*) FROM items WHERE is_active=1) as item_count,
          (SELECT COUNT(*) FROM groups) as group_count,
          (SELECT COUNT(*) FROM machines WHERE is_active=1) as machine_count,
          (SELECT COUNT(*) FROM mills WHERE is_active=1) as mill_count
    """).fetchone()

    conn.close()
    return {
        "totals": dict(totals),
        "low_stock": low_stock,
        "outstanding_loans_count": outstanding_loans,
        "outstanding_loan_qty": outstanding_value_qty,
        "recent_bills": recent_bills,
        "recent_usage": recent_usage,
    }


# ---------------------------------------------------------------------------
# Frontend static file serving (must be last so /api routes take priority)
# ---------------------------------------------------------------------------

app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
