#!/usr/bin/env python3
"""Agreement between the instructor and a second rater.

Usage:
  python3 rater_agreement.py --rater R.doc --instructor HW.doc FMEA.doc SW.doc [--manual manual.json] [--tol 30]

  --rater       Word export of the combined grading page (tools/grading/Corectura_toate.html)
  --instructor  Word exports of the per-laboratory grading pages (Corectura_HW_TCA, Corectura_FMEA, Corectura_SW_TCA)
  --manual      optional JSON with instructor judgments for sampled reports that are not in the exports:
                [{"lab": "HW TCA", "variant": "H3", "generated": "26.11.2026 12:43:24",
                  "overall": "Incorectă", "criteria": {"Severitatea": 1, "Ocurența": 2, ...}}]
                criterion levels: 2 = correct or not needed, 1 = partly correct, 0 = wrong or missing
  --tol         seconds allowed between the generation times of the two copies of a report (default 30)

Reports are paired by laboratory, variant and the time the report was generated, which both grading
pages read from the report itself; no names are used. The overall judgment (correct / partly correct /
incorrect) is compared with exact agreement and the linearly weighted kappa (95% bootstrap interval);
each criterion is compared with exact agreement. Criterion levels are read from the sentences that the
grading pages generate, so both raters are classified by the same rules.
"""
import argparse, html, json, random, re
from datetime import datetime

OVERALL = {"Corectă": 2, "Parțial corectă": 1, "Incorectă": 0}
LABS = {"DFMEA": "FMEA", "FMEA": "FMEA", "HW TCA": "HW TCA", "SW TCA": "SW TCA"}


def lines(path):
    t = open(path, encoding="utf-8", errors="ignore").read()
    t = re.sub(r"(?is)<(script|style).*?</\1>", "", t)
    t = re.sub(r"(?i)</t[dh]>", " | ", t)
    t = re.sub(r"(?i)</tr>|<br\s*/?>|</p>|</h\d>|</li>|</div>", "\n", t)
    t = html.unescape(re.sub(r"<[^>]+>", "", t))
    return [l.strip() for l in t.split("\n") if l.strip()]


def summary(L):
    """Rows of the 'Pe scurt' table: report number, lab (rater only), variant, time, overall judgment."""
    k = [i for i, l in enumerate(L) if l.startswith("Pe scurt")][0] + 2
    rows = []
    while k < len(L) and L[k].startswith("Raport "):
        c = [x.strip() for x in L[k].split("|")]
        d = next((x for x in c if re.match(r"\d\d\.\d\d\.\d{4} \d\d:\d\d:\d\d", x)), None)
        v = next((x for x in c[1:] if re.fullmatch(r"[HVF]\d", x)), None)
        lab = next((LABS[x] for x in c[1:] if x in LABS), None)
        ev = next((OVERALL[x] for x in c if x in OVERALL), None)
        rows.append(dict(n=int(c[0].split()[1]), lab=lab, v=v, ev=ev,
                         t=datetime.strptime(d, "%d.%m.%Y %H:%M:%S") if d else None))
        k += 1
    return rows


def details(L):
    """Per-report criterion texts from the 'Pe rapoarte' part."""
    s = [i for i, l in enumerate(L) if l.startswith("Pe rapoarte")][0]
    out, cur, last = {}, None, None
    for l in L[s + 1:]:
        m = re.match(r"^Raport (\d+) · ", l)
        if m:
            cur = {}; out[int(m.group(1))] = cur; last = None; continue
        if cur is None or l.startswith("Criteriu |"):
            continue
        if " | " in l:
            a, b = l.split(" | ", 1)
            if a in cur or len(a) > 60:
                if last: cur[last] += " " + l
                continue
            cur[a] = b.rstrip(" |"); last = a
        elif last:
            cur[last] += " " + l
    return out


# --- criterion level from the generated sentences ---------------------------------------
NEG = (r"nu a fost completat|nu au fost completat|au fost omise|a fost omis|lipses|Lipsește|lipsește|"
       r"nu este corect|nu sunt corect|nu sunt formulate|setată greșit|nu a fost documentat|nu poate fi evaluat|"
       r"nu numesc|nu sunt numite|rezultatele nu sunt|nu este complet|propuse nu sunt|nu sunt alese|"
       r"nu a fost respectată|testul care ar fi trebuit să pice|nu e facut|nu a facut|Nu e documentat|incompletă")
PAR = r"parțial|cu excepția|dar sumare|sunt parțiale|în mare parte|dar generice"
POS = (r"corect|nu a fost necesar|nu au fost necesare|toate cerințele au|MC/DC este 100%|limitele sunt testate|"
       r"bine scrise|sunt concrete|au fost scrise din|numesc tehnicile|este complet|sunt 100%|a fost respectată")
START = ("Severitatea ", "Ocurența ", "Detecția ", "Explicațiile ", "Îmbunătățirile ", "Riscul rezidual ",
         "Funcțiile ", "Defectările ", "Legăturile ", "Ierarhia ", "Starea inițială ", "Starea revizuită ",
         "Acțiunile ", "Observațiile ", "Nivelurile ", "Raportul de incident ", "Codul neacoperit",
         "Justificarea codului", "La F1", "La F2", "La F3", "La integrare", "Nu au rămas avertismente",
         "A rămas", "Au rămas", "Testele au fost scrise", "Lipsește:", "Tehnicile de testare")


def sentence_level(s):
    s = s.strip()
    if not s.startswith(START): return None          # free comments are ignored
    if s.startswith("Nu au rămas avertismente"): return 2
    if s.startswith(("A rămas", "Au rămas")): return 1
    if s.startswith("Testele au fost scrise din cerințe"): return 2
    if re.search(NEG, s, re.I): return 0
    if re.search(PAR, s): return 1
    if re.search(POS, s): return 2
    return None


def criterion_level(name, text):
    text = re.sub(r"\s*\|\s*[\d,]+\s*/\s*[\d,]+\s*\|?\s*$", "", text)   # drop the points column
    if name.startswith("Pași"):
        if "A urmat toți pașii corect" in text: return 2
        if "A omis" in text: return 0
        if re.search(r"A greșit|parțial", text): return 1
        if "A făcut corect" in text: return 2
        return None
    lv = [x for x in (sentence_level(p) for p in re.split(r"(?<=[.:])\s+(?=[A-ZĂÎȘȚÂ])", text)) if x is not None]
    return min(lv) if lv else None


def levels(crit):
    return {("Pașii" if k.startswith("Pași") else k): criterion_level(k, v)
            for k, v in crit.items() if k != "Concluzie"}


# --- statistics ---------------------------------------------------------------------------
def weighted_kappa(a, b, k=3):
    n = len(a)
    O = [[0.0] * k for _ in range(k)]
    for x, y in zip(a, b): O[x][y] += 1 / n
    r = [sum(O[i]) for i in range(k)]; c = [sum(O[i][j] for i in range(k)) for j in range(k)]
    w = lambda i, j: abs(i - j) / (k - 1)
    do = sum(w(i, j) * O[i][j] for i in range(k) for j in range(k))
    de = sum(w(i, j) * r[i] * c[j] for i in range(k) for j in range(k))
    return 1 - do / de if de else float("nan")


def bootstrap(a, b, B=5000, seed=2026):
    rnd = random.Random(seed); n = len(a); v = []
    for _ in range(B):
        idx = [rnd.randrange(n) for _ in range(n)]
        x = weighted_kappa([a[i] for i in idx], [b[i] for i in idx])
        if x == x: v.append(x)
    v.sort()
    return v[int(0.025 * len(v))], v[int(0.975 * len(v)) - 1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rater", required=True)
    ap.add_argument("--instructor", nargs="+", required=True)
    ap.add_argument("--manual")
    ap.add_argument("--tol", type=float, default=30)
    a = ap.parse_args()

    L2 = lines(a.rater); R = summary(L2); RD = details(L2)
    inst = []
    for p in a.instructor:
        L = lines(p); D = details(L)
        lab = {"H": "HW TCA", "F": "FMEA", "V": "SW TCA"}[summary(L)[0]["v"][0]]
        for r in summary(L):
            r["lab"] = lab; r["crit"] = levels(D.get(r["n"], {})); inst.append(r)
    for m in (json.load(open(a.manual, encoding="utf-8")) if a.manual else []):
        inst.append(dict(lab=LABS[m["lab"]], v=m["variant"], ev=OVERALL[m["overall"]], crit=m.get("criteria", {}),
                         t=datetime.strptime(m["generated"], "%d.%m.%Y %H:%M:%S")))

    pairs, unpaired = [], []
    for r in R:
        c = sorted(((abs((i["t"] - r["t"]).total_seconds()), i) for i in inst
                    if i["lab"] == r["lab"] and i["v"] == r["v"] and i["t"]), key=lambda z: z[0])
        if c and c[0][0] <= a.tol:
            pairs.append((r["lab"], r["ev"], c[0][1]["ev"], levels(RD.get(r["n"], {})), c[0][1]["crit"]))
        else:
            unpaired.append((r["lab"], r["n"], r["v"], r["t"].strftime("%d.%m.%Y %H:%M:%S")))

    x = [p[2] for p in pairs]; y = [p[1] for p in pairs]          # instructor, rater
    same = sum(i == j for i, j in zip(x, y)); within = sum(abs(i - j) <= 1 for i, j in zip(x, y))
    lo, hi = bootstrap(x, y)
    print(f"Overall judgment: N = {len(pairs)}, same = {same} ({same / len(pairs):.0%}), within one level = {within}, "
          f"weighted kappa = {weighted_kappa(x, y):.2f} (95% CI {lo:.2f}-{hi:.2f})")
    print(f"  instructor higher: {sum(i > j for i, j in zip(x, y))}, rater higher: {sum(i < j for i, j in zip(x, y))}")
    for lab in ("HW TCA", "FMEA", "SW TCA"):
        q = [p for p in pairs if p[0] == lab]
        if q:
            xi = [p[2] for p in q]; yi = [p[1] for p in q]
            print(f"  {lab}: {sum(i == j for i, j in zip(xi, yi))} of {len(q)}, weighted kappa = {weighted_kappa(xi, yi):.2f}")
    allx, ally = [], []
    print("Criteria (exact agreement):")
    for lab in ("HW TCA", "FMEA", "SW TCA"):
        q = [p for p in pairs if p[0] == lab]
        if not q: continue
        for c in q[0][3]:
            pr = [(p[4].get(c), p[3].get(c)) for p in q if p[4].get(c) is not None and p[3].get(c) is not None]
            if len(pr) < len(q) // 2: continue
            allx += [u for u, _ in pr]; ally += [v for _, v in pr]
            print(f"  {lab:7s} {c[:45]:45s} {sum(u == v for u, v in pr):3d}/{len(pr):<3d} {sum(u == v for u, v in pr) / len(pr):.0%}")
    if allx:
        print(f"All criterion judgments: N = {len(allx)}, exact = {sum(u == v for u, v in zip(allx, ally)) / len(allx):.0%}, "
              f"weighted kappa = {weighted_kappa(allx, ally):.2f}")
    for u in unpaired:
        print("Not paired:", *u)


if __name__ == "__main__":
    main()
