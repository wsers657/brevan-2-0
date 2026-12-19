"""Recompute the published cutoff from source rows without importing the app.

Run after the build with python tests/evidence.py [--live].
The optional comparison reads a fresh guest workspace. It never invokes AI.
"""
import csv
import json
import re
import secrets
import sys
import urllib.request
from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data"
CUTOFF = date(2026, 11, 30)
HOST = "https://brevane-kaoly.vercel.app"


def rows(code):
    with (DATA / (code + ".csv")).open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, delimiter=";" if code in ("l", "y") else ",")
        next(reader)
        yield from filter(bool, reader)


def euros(raw):
    return int(Decimal("".join(raw.split()).replace(",", ".")) * 100)


def day(raw):
    token = raw.split()[0]
    if "/" in token:
        d, m, y = map(int, token.split("/"))
        return date(2000 + y % 100, m, d)
    return date.fromisoformat(token[:10])


def visits_and_debt():
    overdue = []
    invoices = defaultdict(list)
    billed = set()
    for code, job_index, gross_index in (("y", 4, 6), ("f", 5, 9)):
        for row in rows(code):
            issued = day(row[1])
            invoices[row[2]].append(issued)
            billed.add(row[job_index])
            if issued <= CUTOFF and day(row[-3]) < CUTOFF:
                if not row[-2] or day(row[-2]) > CUTOFF:
                    overdue.append(euros(row[gross_index]))

    covered = {r[1] for r in rows("c")}
    covered.update(r[1] for r in rows("e") if r[11])
    parts = {r[0] for r in rows("p")}
    jobs = list(rows("l"))
    frequencies = Counter(r[0] for r in jobs)
    fees = []
    for r in jobs:
        ref, client = r[0], r[3]
        if frequencies[ref] != 1 or ref in billed or ref in parts or client in covered:
            continue
        if r[6] != "DEP" or r[12].lower() != "terminee" or r[13] != "resolu" or not r[15]:
            continue
        completed = day(r[10])
        if not date(2026, 1, 1) <= completed <= date(2026, 10, 19) or completed.weekday() > 4:
            continue
        if not 0 <= (day(r[15]) - completed).days <= 42:
            continue
        if any(0 <= (issued - completed).days <= 42 for issued in invoices[client]):
            continue
        hours, _, minutes = r[11].rpartition("h")
        length = int(hours or 0) * 60 + int(minutes)
        if length > 0:
            # Travel plus half-hour blocks, one hour minimum, before tax.
            fees.append(6900 + 4300 * max(2, (length + 29) // 30))
    return fees, overdue


def unmatched_renewals():
    offered = set()
    with (DATA / "courriels.jsonl").open(encoding="utf-8-sig") as stream:
        for line in stream:
            mail = json.loads(line)
            if mail["date"][:10] > CUTOFF.isoformat():
                continue
            if mail["boite"].startswith("contrats@") and mail["de"] == mail["boite"]:
                match = re.fullmatch(r"Renouvellement de votre contrat (CT-[A-Z]+-\d+)", mail["objet"])
                if match:
                    offered.add(match[1])
    return [euros(r[5]) for r in rows("c")
            if r[4] == "expresse" and r[8] == "échu non renouvelé"
            and "2025-12-01" <= r[7] <= CUTOFF.isoformat() and r[0] not in offered]


def live():
    request = urllib.request.Request(
        HOST + "/api/cycle",
        data=json.dumps({"action": "read", "site": "Ensemble", "flow": 0}).encode(),
        headers={"Origin": HOST, "Content-Type": "application/json", "x-workspace": secrets.token_hex(32)},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def main():
    fees, debt = visits_and_debt()
    runs = [("Bons ciblés", fees, "indicative fees excl. VAT"),
            ("Impayés", debt, "overdue incl. VAT"),
            ("Sans proposition", unmatched_renewals(), "previous annual fees excl. VAT")]
    website = live() if "--live" in sys.argv else None
    for group, values, label in runs:
        result = len(values), sum(values)
        print(f"{label}: {result[0]:,} records, EUR {result[1] / 100:,.2f}")
        if website is not None:
            reported = website["counts"][group], website["totals"][group]
            if result != reported:
                raise ValueError(f"{label}: source {result} differs from live {reported} in cents")
    if website is not None:
        print("All three counts and totals agree with the live queues.")


if __name__ == "__main__":
    main()
