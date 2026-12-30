#!/usr/bin/env python3
"""
Sync latest Malaysia 4D historical CSVs from deadboy18/malaysia-4d (MIT)
and rebuild compact offline JS bundles in data/.
Runs automatically via GitHub Actions on draw nights (Wed/Sat/Sun).
"""

import os
import re
import urllib.request

BASE_URL = "https://raw.githubusercontent.com/deadboy18/malaysia-4d/main/data"
OPERATORS = {
    "magnum": "magnum_draws.csv",
    "sportstoto": "sportstoto_draws.csv",
    "damacai": "damacai_draws.csv",
}


def norm4d(val: str) -> str:
    s = (val or "").strip()
    if not s or s.lower() in ("nan", "null", "none"):
        return ""
    if "." in s:
        s = s.split(".", 1)[0]
    if re.fullmatch(r"\d{1,4}", s):
        return s.zfill(4)
    return ""


def sync_all():
    os.makedirs("data", exist_ok=True)
    for key, filename in OPERATORS.items():
        url = f"{BASE_URL}/{filename}"
        print(f"Downloading {url}...")
        req = urllib.request.Request(url, headers={"User-Agent": "my4d-pulse-sync/1.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw_text = resp.read().decode("utf-8")

        lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
        if len(lines) < 2:
            raise RuntimeError(f"Empty CSV downloaded for {key}")

        csv_path = os.path.join("data", filename)
        with open(csv_path, "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(lines) + "\n")

        compact_rows = []
        for ln in lines[1:]:
            cols = ln.split(",")
            if len(cols) < 8:
                continue
            seq = cols[0].strip()
            dt = cols[1].strip()
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", dt):
                continue
            p1, p2, p3 = norm4d(cols[5]), norm4d(cols[6]), norm4d(cols[7])
            sp = [n for n in (norm4d(c) for c in cols[8:18]) if n]
            co = [n for n in (norm4d(c) for c in cols[18:28]) if n]
            compact_rows.append(f"{dt}|{seq}|{p1},{p2},{p3};{','.join(sp)};{','.join(co)}")

        js_path = os.path.join("data", f"{key}_draws.js")
        payload = "\\n".join(compact_rows)
        with open(js_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(f"window.__MY4D_BUNDLED__=window.__MY4D_BUNDLED__||{{}};window.__MY4D_BUNDLED__['{key}']='{payload}';")

        print(f"Synced {key}: {len(compact_rows)} draws ({compact_rows[0].split('|')[0]} -> {compact_rows[-1].split('|')[0]})")


if __name__ == "__main__":
    sync_all()
