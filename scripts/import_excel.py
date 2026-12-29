"""Đọc 2 file Excel (PKD1, KD2) và tạo data/seed.sql để nạp lần đầu vào D1.

    python3 scripts/import_excel.py <file PKD1.xlsx> <file KD2.xlsx>

data/ nằm trong .gitignore: file tạo ra chứa thông tin khách hàng, không commit.
"""
import re
import sys
from collections import Counter
from pathlib import Path

import openpyxl

KD2_OPENING_DATE = "2026-12-22"  # ngày lưu cuối của file KD2; sheet không ghi ngày chốt số

# Tên cột máy trong file KD2 -> mã loại máy của PKD1. Giá trị là tuple khi KD2 ghi chung, không tách màu/bản.
KD2_TYPES = {
    "AM50PRO": "AM50PRO", "MY68-W": "TD-MY68W", "MY68-B": "TD-MY68B", "OV2": "OV2", "OV2-PRO": "OV2PRO",
    "LK100-PRO": "LK100PRO", "K287": "MK287", "OV10": "OV10", "LK800": "LK800", "F80-B": "F80B", "F300": "F300",
    "XS-105": "XS-105", "A-5000": ("A5000", "Máy phun tinh dầu MIYAKO HOME A5000"), "RA-S12": "RA-S12",
    "200F": "200F", "RA-S12D": "RA-S12D", "ND200": "ND200", "LK10000": "LK10000", "OY8": "OY-8",
    "OV8": ("OV8", "Máy phun tinh dầu MIYAKO HOME OV-8"), "MKS0683": "MKS0683", "ND130": "ND130", "AF11": "AF-11",
    "U2": "U2", "OV5": "TD-OV5", "I-O": ("I0", "Máy phun tinh dầu ô tô MIYAKO HOME i-0"), "ZAIR BẠC": "ZAIRSILVER",
    "GAS ĐEN": "GAS-40NDEN", "X091": "X091", "X-AIR": "X-AIR", "i-1": "I1",
    "H2": ("H2", "Máy phun tinh dầu MIYAKO HOME H2"), "AM150": ("AM150", "Máy phun tinh dầu MIYAKO HOME AM150"),
    "RAD8": ("RAD8", "Máy phun tinh dầu MIYAKO HOME Rad-8"),
}
KD2_ALIASES = {"MY68": "MY68-B", "L287": "K287"}

PROJECT_COLS = ["id", "dept", "stt", "code", "name", "address", "contract_no", "contract_date", "end_date", "manager",
                "status", "contract_machines", "doc_note", "note", "acct_note", "sort"]
TYPE_COLS = ["id", "dept", "code", "name", "note", "sort"]
JOURNAL_COLS = ["id", "dept", "date", "project_id", "place", "type_id", "action", "qty", "note"]

projects, types, journal = [], [], []


def text(v):
    """0 và ô trống trong file gốc đều nghĩa là chưa có."""
    return "" if v in (None, 0) else str(v).strip()


def norm(s):
    return re.sub(r"[^A-Z0-9]", "", s.upper())


def unique(code, taken):
    out, n = code, 2
    while out in taken:
        out, n = f"{code}_{n}", n + 1
    taken.add(out)
    return out


def add_project(dept, code, **fields):
    row = {c: "" for c in PROJECT_COLS} | fields | {"id": len(projects) + 1, "dept": dept, "code": code}
    row["sort"] = row["id"]
    projects.append(row)
    return row["id"]


def add_type(dept, code, name, note=""):
    i = len(types) + 1
    types.append({"id": i, "dept": dept, "code": code, "name": name, "note": note, "sort": i})
    return i


def add_entry(dept, date, type_id, action, qty, project_id=None, place="", note=""):
    journal.append({"id": len(journal) + 1, "dept": dept, "date": date, "project_id": project_id, "place": place,
                    "type_id": type_id, "action": action, "qty": int(qty), "note": note})


def load_pkd1(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    names, ids = {}, {}
    for code, name, note in wb["LOAI_MAY"].iter_rows(min_row=5, max_col=3, values_only=True):
        if code:
            names[str(code)] = text(name)
            ids[str(code)] = add_type("pkd1", str(code), text(name), text(note))

    taken, by_code = set(), {}
    for r in wb["DU_AN"].iter_rows(min_row=5, max_col=9, values_only=True):
        if not any(r):
            continue
        stt, raw, name, _, address, contract, date, end, note = r
        code = unique(text(raw) or f"TAM-{stt}", taken)
        pid = add_project("pkd1", code, stt=stt, name=text(name), address=text(address), contract_no=text(contract),
                          contract_date=text(date), end_date=text(end), note=text(note))
        by_code.setdefault(text(raw), pid)  # mã trùng: nhật ký trỏ về dòng đầu, đúng như VLOOKUP

    for r in wb["NHAT_KY"].iter_rows(min_row=5, max_col=12, values_only=True):
        date, _, project, _, code, _, action, qty, *_rest, note = r
        if date and project and code:
            add_entry("pkd1", date.strftime("%Y-%m-%d"), ids[str(code)], action, qty, by_code[project], note=text(note))
    return names


def load_kd2(path, names):
    wb = openpyxl.load_workbook(path, data_only=True)
    hd, ct = wb["Tong hop HD"], wb["Chi tiet may"]
    columns = {c: ct.cell(2, c).value for c in range(10, 44)}
    ids = {}
    for col in columns.values():
        target = KD2_TYPES[col]
        code, name = target if isinstance(target, tuple) else (target, names[target])
        ids[col] = add_type("pkd2", code, name)
    lookup = {norm(v): v for v in columns.values()} | KD2_ALIASES

    # Mã KH chỉ có ở sheet "Chi tiet may"; ô gộp thì mọi dòng trong ô dùng chung mã.
    ma_kh = {r: text(ct.cell(r, 2).value) for r in range(3, 84)}
    for rng in ct.merged_cells.ranges:
        if rng.min_col == 2 and rng.max_col == 2:
            for r in range(rng.min_row, rng.max_row + 1):
                ma_kh[r] = ma_kh.get(rng.min_row, "")

    # "Tong hop HD" có thêm 1 dòng ở vị trí 73 và 2 dòng cuối so với "Chi tiet may".
    def ct_row(r):
        return r if r < 73 else (r - 1 if 73 < r < 85 else None)

    taken, stt, mismatches = set(), "", []
    for r in range(3, hd.max_row + 1):
        stt = text(hd.cell(r, 1).value) or stt
        g = lambda c: text(hd.cell(r, c).value)
        if not g(3):
            continue
        cr, notes = ct_row(r), [g(12)] if g(12) else []

        machines = Counter()
        current = g(10)
        for part in re.split(r"[,\n]", re.sub(r"\(.*?\)", "", current)):
            m = re.fullmatch(r"(\d+)\s*(?:máy\s*)?([A-Za-z0-9][A-Za-z0-9 \-]*)", part.strip())
            if m and norm(m[2]) in lookup:
                machines[lookup[norm(m[2])]] += int(m[1])
            elif part.strip():
                notes.append(f"Số máy hiện tại (file Excel): {current}")
        if cr:
            detail = Counter({n: int(ct.cell(cr, c).value) for c, n in columns.items() if ct.cell(cr, c).value})
            if detail != machines:
                mismatches.append(r)
                notes.append("Cần kiểm tra: sheet Chi tiet may ghi "
                             + (", ".join(f"{q} {n}" for n, q in detail.items()) or "0 máy"))
            if text(ct.cell(cr, 2).value).startswith("CN "):  # ô Mã KH ghi tên chi nhánh, có thể kéo sang dòng dưới
                branches = [text(ct.cell(x, 2).value)[3:] for x in (cr, cr + 1) if text(ct.cell(x, 2).value).startswith("CN ")]
                notes.append("Chi nhánh: " + ", ".join(branches))

        kh = ma_kh.get(cr, "") if cr else ""
        code = unique(kh if kh.startswith("KH") else f"KD2-{int(stt):02d}", taken)
        pid = add_project("pkd2", code, stt=int(stt), name=g(3), address=g(4), manager=g(5), contract_no=g(2), contract_date=g(6),
                          end_date=g(7), contract_machines=g(8), doc_note=g(11), note="\n".join(notes),
                          acct_note=g(13), status=g(14))
        for col, qty in machines.items():
            add_entry("pkd2", KD2_OPENING_DATE, ids[col], "Tồn đầu kỳ hợp đồng", qty, pid, note="Nhập từ file Excel KD2")

    for c, col in columns.items():
        qty = ct.cell(85, c).value
        if qty:
            add_entry("pkd2", KD2_OPENING_DATE, ids[col], "Lắp trưng bày", qty, place="Chưa ghi vị trí",
                      note="Nhập từ dòng MÁY TRƯNG BÀY, file Excel KD2")
    return mismatches


def sql(v):
    if v is None:
        return "NULL"
    return str(v) if isinstance(v, int) else "'" + v.replace("'", "''") + "'"


def insert(table, cols, rows):
    for i in range(0, len(rows), 40):
        values = ",\n".join("(" + ", ".join(sql(r[c]) for c in cols) + ")" for r in rows[i:i + 40])
        yield f"INSERT INTO {table} ({', '.join(cols)}) VALUES\n{values};\n"


if __name__ == "__main__":
    names = load_pkd1(sys.argv[1])
    mismatches = load_kd2(sys.argv[2], names)
    out = Path(__file__).resolve().parent.parent / "data" / "seed.sql"
    out.parent.mkdir(exist_ok=True)
    out.write_text("".join([*insert("projects", PROJECT_COLS, projects), *insert("machine_types", TYPE_COLS, types),
                            *insert("journal", JOURNAL_COLS, journal)]), encoding="utf-8")
    for dept in ("pkd1", "pkd2"):
        rows = [e for e in journal if e["dept"] == dept]
        print(dept, sum(p["dept"] == dept for p in projects), "dự án,", sum(t["dept"] == dept for t in types),
              "loại máy,", len(rows), "dòng nhật ký,", dict(Counter({a: sum(e["qty"] for e in rows if e["action"] == a)
                                                                 for a in {e["action"] for e in rows}})))
    print("Dòng KD2 lệch giữa 2 sheet:", mismatches)
