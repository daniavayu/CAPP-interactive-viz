"""Compute, by year of birth, how the first sexual intercourse was, and save it to app/tab2_first_time_data.js
(read by the "How did the first time happen?" tab).

- p62: relationship with the first sexual partner.   - p63: main reason for the first sexual intercourse.
Each point pools the people born within a +-2 year window (to stabilise the estimates), among people who have had
sex and answered the question. Shares are weighted with the expansion factor w_personas_cal.
No confidence intervals are computed here (the chart does not draw them).

Run it from the project root:  uv run python data_prep/export_first_time.py
"""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "data_prep"))
import numpy as np
import build_indicators as b

df = b.load()
w = df["w_personas_cal"].to_numpy(float)             # survey expansion factor
by = (b.SURVEY_YEAR - df["edad"]).to_numpy()          # approximate birth year (can be off by one)
fs = b.had_first_sex(df).to_numpy()                   # people with a usable first-sex record

# Each question maps response codes (from the ENSSEX codebook) to the categories shown in the chart.
# p62 codes: 1 spouse, 2 boyfriend/girlfriend, 3 "andante"/friend with benefits, 4 friend, 5 someone just met,
#            6 sex worker, 7 other.   p63 codes: 1 curiosity, 2 attraction/desire, 3 love, 4 to stop being a virgin,
#            5 to please the partner, 6 because friends already had, 7 other.   9 = no answer (excluded).
Q = {
    "p62": {
        "title": "Relationship with the first sexual partner (Q62)",
        "groups": [("Boyfriend / girlfriend", [2]), ("Spouse", [1]), ("Friend or casual partner", [3, 4]),
                   ("Someone just met", [5]), ("Other", [6, 7])],
    },
    "p63": {
        "title": "Main reason for the first sexual intercourse (Q63)",
        "groups": [("Love", [3]), ("Attraction or desire", [2]), ("Curiosity", [1]),
                   ("Pleasing a partner, peers or losing virginity", [4, 5, 6]), ("Other", [7])],
    },
}
out = {}
for var, spec in Q.items():
    v = df[var].to_numpy()
    allcodes = [c for _, cs in spec["groups"] for c in cs]
    valid = fs & np.isin(v, allcodes)
    rows = []
    for c in range(1945, 2005):
        dom = valid & (by >= c - 2) & (by <= c + 2)   # 5-year moving window around birth year c
        if dom.sum() < 150:                           # skip windows with too few respondents
            continue
        tot = w[dom].sum()
        sh = [round(100 * w[dom & np.isin(v, cs)].sum() / tot, 2) for _, cs in spec["groups"]]
        rows.append([c, int(dom.sum())] + sh)
    out[var] = {"title": spec["title"], "cats": [g for g, _ in spec["groups"]], "rows": rows}
    print(var, len(rows), rows[0][:2], rows[-1][:2], flush=True)
    print(" overall:", [round(100 * w[valid & np.isin(v, cs)].sum() / w[valid].sum(), 1) for _, cs in spec["groups"]], flush=True)
    for yr in (1950, 1960, 1970, 1980, 1990, 2000):
        r = [x for x in rows if x[0] == yr]
        if r: print(" ", r[0], flush=True)
# Saved as a .js file defining a global variable, so the page works when opened straight from disk (no web server)
OUT = ROOT / "app" / "tab2_first_time_data.js"
OUT.write_text("window.FIRST_TIME_DATA = " + json.dumps(out, separators=(",", ":"), ensure_ascii=False) + ";\n", encoding="utf-8")
print("saved", OUT, flush=True)
