"""Build docs/curriculum_template.xlsx from docs/curriculum_template.json, and copy both templates to
frontend/public/templates/ (the upload page's download links).

Run from backend/:  uv run python scripts/make_excel_template.py
The Excel template is generated (never edited by hand) so it always matches the JSON template;
tests/unit/test_curriculum_xlsx.py checks that both templates give the same curriculum.
"""

import io
import json
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
FRONTEND_TEMPLATES = ROOT / "frontend" / "public" / "templates"
HEADER = ["Code", "Title", "Credits", "Type", "Prerequisites", "Section", "Meetings", "Seats", "Instructor"]


def _prereq(p) -> str:
    return p if isinstance(p, str) else p["code"]


def curriculum_to_xlsx(doc: dict) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Courses"
    ws.append(["Program", doc.get("program") or ""])
    ws.append(HEADER)
    for cell in ws[2]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="24489B")
    for c in doc["courses"]:
        kind = "elective" if c.get("is_elective") else "core"
        if c.get("category") and c["category"] != kind:  # bare "core" already means category "core"
            kind += f":{c['category']}"
        prereqs = ", ".join(_prereq(p) for p in c.get("prerequisites") or []) or "-"
        for s in c.get("sections") or [{"section": "01"}]:
            meetings = "; ".join(f"{m['day']} {m['start']}-{m['end']}" for m in s.get("meetings") or []) or "-"
            ws.append(
                [
                    c["code"],
                    c["title"],
                    c.get("credits"),
                    kind,
                    prereqs,
                    s["section"],
                    meetings,
                    s.get("seats"),
                    s.get("instructor"),
                ]
            )
    for i, width in enumerate([10, 34, 8, 18, 22, 8, 44, 7, 16], start=1):
        ws.column_dimensions[get_column_letter(i)].width = width
    ws.freeze_panes = "A3"
    if doc.get("completed_courses"):
        cs = wb.create_sheet("Completed")
        cs.append(["Code", "Grade"])
        for cc in doc["completed_courses"]:
            cs.append([cc["code"], cc["grade"]])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def main() -> int:
    doc = json.loads((DOCS / "curriculum_template.json").read_text(encoding="utf-8"))
    out = DOCS / "curriculum_template.xlsx"
    out.write_bytes(curriculum_to_xlsx(doc))
    print(f"Wrote {out}")
    for name in ("curriculum_template.json", "curriculum_template.xlsx"):
        (FRONTEND_TEMPLATES / name).write_bytes((DOCS / name).read_bytes())
        print(f"Copied {name} to {FRONTEND_TEMPLATES}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
