#!/usr/bin/env python3
"""Rebuild the data behind the charts of this site from the study repositories.

Every number drawn on the page is copied from a result file published in one of
four public repositories. This script reads those files from local clones,
checks them against figures the repositories state elsewhere, and writes

    assets/data.js       (loaded by the page)
    data/site-data.json  (the same content, for reading)

Run it again whenever a study is re-run, so that the page never shows a number
its source no longer carries.

Usage:
    python3 tools/build_data.py --repos /path/to/clones

where /path/to/clones holds electricite-france, encheres-carbone, regime-lab and
ecart-oat-bund, each checked out at the commit to publish. Standard library only.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# NBER recessions inside the out-of-sample window, as monthly FRED USREC dates them
# (month after the peak to the trough). The script checks that this convention
# reproduces the 435 recession days and the accuracies regime-lab publishes.
RECESSIONS = [("2008-01-01", "2009-06-30"), ("2020-03-01", "2020-04-30")]

MODELS = [
    ("A_prime_sparse_jump", "A' sparse jump", "Sparse Jump Model"),
    ("A_jump", "A  jump", "Jump Model"),
    ("B_hmm_filtre", "B  filtered HMM", "Filtered HMM"),
    ("C_gradient_boosting", "C  gradient boost", "Gradient boosting"),
    ("C_prime_har_rv", "C' HAR-RV", "HAR-RV"),
]
RULES = [
    ("rule: vol above expanding 80th pct", "Volatility above its expanding 80th percentile"),
    ("rule: vol above expanding median", "Volatility above its expanding median"),
]


def commit(repo: Path) -> dict:
    out = subprocess.run(
        ["git", "-C", str(repo), "log", "-1", "--format=%h %cs"],
        check=True, capture_output=True, text=True,
    ).stdout.split()
    return {"commit": out[0], "date": out[1]}


def check(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(f"check failed: {message}")


def electricity(repo: Path) -> dict:
    conso = json.loads((repo / "resultats/consommation.json").read_text(encoding="utf-8"))
    bat = json.loads((repo / "resultats/batterie.json").read_text(encoding="utf-8"))
    coef = conso["modele_2013_2021"]["coefficients_gw"]
    walk = [
        {"y": int(y), "bias": v["ecart_moyen_pct"], "mae": v["erreur_absolue_moyenne_pct"],
         "train": v["apprentissage"]}
        for y, v in sorted(conso["walk_forward"].items())
    ]
    years = [
        {"y": int(y), "days": int(v["jours"]),
         "s7": round(100 * v["part_captee_moyenne_7_jours"], 1),
         "s1": round(100 * v["part_captee_veille"], 1),
         "rev": round(v["revenu_parfait_eur"] / 1000, 1)}
        for y, v in sorted(bat["par_annee"].items())
    ]
    whole = bat["ensemble_des_annees"]
    spec = bat["batterie"]
    check(spec["puissance_mw"] == 1.0 and spec["energie_mwh"] == 2.0, "battery is 1 MW / 2 MWh")
    return {
        "model": {
            "r2": conso["modele_2013_2021"]["r2"],
            "intercept": coef["Intercept"],
            "heat": coef["dj_chauffage"],
            "cool": coef["dj_clim"],
            # Degree-day bases, stated in the README (15 °C heating, 22 °C cooling).
            "heat_base": 15, "cool_base": 22,
            "weekday": [0.0] + [coef[f"C(jour)[T.{i}]"] for i in range(1, 7)],
        },
        "walk": walk,
        "battery": {
            "period": bat["periode"],
            "efficiency": spec["rendement_aller_retour"],
            "all": {"days": whole["jours_compares"],
                    "s7": round(100 * whole["part_captee_moyenne_7_jours"], 1),
                    "s1": round(100 * whole["part_captee_veille"], 1)},
            "years": years,
        },
    }


def carbon(repo: Path) -> dict:
    demand = json.loads((repo / "results/demand.json").read_text(encoding="utf-8"))
    signal = json.loads((repo / "results/cover_signal.json").read_text(encoding="utf-8"))
    years = [
        {"y": int(y), "med": round(v["cover_median"], 2), "q25": round(v["cover_q25"], 2),
         "q75": round(v["cover_q75"], 2), "n": int(v["auctions"]),
         "bidders": round(v["bidders_mean"], 1)}
        for y, v in sorted(demand["yearly"].items())
    ]
    total = sum(row["n"] for row in years)
    check(total == 2876, f"auctions sum to 2,876 (found {total})")
    test = signal["test_chosen"]
    return {
        "auctions": total,
        "years": years,
        "test": {"t": round(test["t_hac"], 2), "p": round(test["p_hac"], 2), "n": test["n"],
                 "train": signal["design"]["train"], "test": signal["design"]["test"]},
    }


def regimes(repo: Path) -> dict:
    with (repo / "docs/artifacts/etats_hors_echantillon.csv").open(encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    dates = [row["date"] for row in rows]
    first = dt.date.fromisoformat(dates[0])
    # The page rebuilds a date from a day index, so the file must hold every weekday.
    expected, day = [], first
    while len(expected) < len(dates):
        if day.weekday() < 5:
            expected.append(day.isoformat())
        day += dt.timedelta(days=1)
    check(first.weekday() == 0 and expected == dates, "states file holds every weekday from a Monday")

    def in_recession(date: str) -> bool:
        return any(start <= date <= end for start, end in RECESSIONS)

    flags = [in_recession(date) for date in dates]
    rec_days = sum(flags)

    published = {}
    pattern = re.compile(
        r"^(.+?)\s+(\d+\.\d)%\s+(-?\d\.\d+)\s+(\d+\.\d)%\s+(\d+\.\d)%\s+(\d+\.\d)%\s+(\d+\.\d+)\s+(\d+\.\d)%\s+(\d+)\s*$"
    )
    text = (repo / "docs/artifacts/temoin_nber.txt").read_text(encoding="utf-8")
    for line in text.splitlines():
        match = pattern.match(line)
        if match:
            published[match.group(1).strip()] = {
                "bal": float(match.group(2)), "recall": float(match.group(4)),
                "spec": float(match.group(5)), "stress": float(match.group(6)),
                "switch": float(match.group(7)),
            }
    header = re.search(r"(\d+) days, (\d+) recession days", text)
    check(header is not None, "temoin_nber.txt states its day counts")
    check(int(header.group(1)) == len(dates), "day count matches temoin_nber.txt")
    check(int(header.group(2)) == rec_days, f"recession days match temoin_nber.txt ({rec_days})")

    models = []
    for column, label, name in MODELS:
        states = [row[column] for row in rows]  # 1 = calm, 0 = stress (scripts/export_states.py)
        runs, start = [], None
        for index, state in enumerate(states):
            if state == "0" and start is None:
                start = index
            if state != "0" and start is not None:
                runs.append([start, index - start])
                start = None
        if start is not None:
            runs.append([start, len(states) - start])
        hit = sum(1 for state, flag in zip(states, flags) if flag and state == "0")
        calm = sum(1 for state, flag in zip(states, flags) if not flag and state == "1")
        balanced = 50 * (hit / rec_days + calm / (len(states) - rec_days))
        stats = published[label.strip()] if label.strip() in published else published[" ".join(label.split())]
        check(abs(balanced - stats["bal"]) < 0.06, f"{name}: balanced accuracy recomputed {balanced:.2f}")
        models.append({"key": column, "name": name, "runs": runs, **stats})

    rules = [{"name": name, **published[label]} for label, name in RULES]

    def span(start: str, end: str) -> list:
        inside = [i for i, date in enumerate(dates) if start <= date <= end]
        return [inside[0], inside[-1] - inside[0] + 1]

    return {
        "first": dates[0], "last": dates[-1], "days": len(dates), "rec_days": rec_days,
        "recessions": [{"from": a, "to": b, "run": span(a, b)} for a, b in RECESSIONS],
        "models": models, "rules": rules,
    }


def spread(repo: Path) -> dict:
    data = json.loads((repo / "resultats/decomposition.json").read_text(encoding="utf-8"))
    main = data["modele_principal"]
    path = [{"m": main["base"], "o": 0.0, "p": 0.0, "lo": 0.0, "hi": 0.0}] + [
        {"m": month, "o": round(v["observe"], 1), "p": round(v["propre"], 1),
         "lo": round(v["bas"], 1), "hi": round(v["haut"], 1)}
        for month, v in sorted(main["chemin"].items())
    ]
    check(path[-1]["m"] == main["fin"], "path ends on the final month")
    check(abs(path[-1]["o"] - main["variation_observee_pb"]) < 0.05, "path ends on the observed change")
    return {
        "base_month": main["base"], "end_month": main["fin"],
        "base": main["ecart_base_pb"], "end": main["ecart_fin_pb"],
        "rise": round(main["variation_observee_pb"], 1),
        "own": round(main["part_propre_pb"], 1), "common": round(main["part_commune_pb"], 1),
        "ci": [round(v, 1) for v in main["ic95_pb"]],
        "path": path,
    }


def prose(out: dict) -> list[str]:
    """Sentences of index.html that repeat a number: each must still match the data."""
    elec, carbon_, regime, oat = out["elec"], out["carbon"], out["regime"], out["oat"]
    whole = elec["battery"]["all"]
    peak = max(carbon_["years"], key=lambda row: row["med"])
    last = carbon_["years"][-1]
    test = carbon_["test"]
    return [
        f"R² of {elec['model']['r2']:.2f}",
        f"adds {elec['model']['heat']:.2f} GW",
        f"captures {round(whole['s7'])}% of the perfect-foresight revenue",
        f"previous day's prices, {round(whole['s1'])}%",
        f"All years: {round(whole['s7'])}%",
        f"{carbon_['auctions']:,} auctions",
        f"peaks at {peak['med']:.2f} in {peak['y']}",
        f"falls to {last['med']:.2f} in {last['y']}",
        f"t = {test['t']:.2f}, p = {test['p']:.2f}",
        f"{regime['days']:,} out-of-sample days",
        f"{regime['models'][0]['bal']}% balanced accuracy",
        f"against {regime['rules'][0]['bal']}%",
        f"{round(oat['rise'])} bp rise",
        f"from {round(oat['base'])} to {round(oat['end'])} bp",
        f"{round(oat['own'])} bp [{round(oat['ci'][0])}; {round(oat['ci'][1])}]",
        f"fallen by {round(-oat['common'])} bp",
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--repos", required=True, type=Path, help="folder holding the four clones")
    args = parser.parse_args()

    readers = {
        "electricite-france": ("elec", electricity,
                               ["resultats/consommation.json", "resultats/batterie.json"]),
        "encheres-carbone": ("carbon", carbon, ["results/demand.json", "results/cover_signal.json"]),
        "regime-lab": ("regime", regimes,
                       ["docs/artifacts/etats_hors_echantillon.csv", "docs/artifacts/temoin_nber.txt"]),
        "ecart-oat-bund": ("oat", spread, ["resultats/decomposition.json"]),
    }
    out = {"built": dt.date.today().isoformat(), "sources": {}}
    for name, (key, reader, files) in readers.items():
        repo = args.repos / name
        out[key] = reader(repo)
        out["sources"][name] = {**commit(repo), "files": files}

    page = (ROOT / "index.html").read_text(encoding="utf-8")
    stale = [sentence for sentence in prose(out) if sentence not in page]
    if stale:
        raise SystemExit(
            "index.html no longer matches the data. Rewrite the sentences that should now read:\n  "
            + "\n  ".join(stale) + "\nNothing was written.")

    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data/site-data.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (ROOT / "assets").mkdir(exist_ok=True)
    (ROOT / "assets/data.js").write_text(
        "/* Generated by tools/build_data.py. Do not edit by hand. */\n"
        f"window.SITE_DATA={text};\n", encoding="utf-8")
    for name, source in out["sources"].items():
        print(f"{name}: {source['commit']} ({source['date']})")
    print(f"assets/data.js: {len(text)} characters")


if __name__ == "__main__":
    main()
