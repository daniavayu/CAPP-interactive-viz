"""Export the indicators in data/processed/ to app/tab1_generations_data.js, which the web app (app/tab1_generations.js) reads.

Run it after build_indicators.py:  python3 data_prep/export_site_data.py
It only needs the standard library. If you add an indicator in build_indicators.py, also add it to the
EN dictionary below (English label and group).

Output: a JavaScript file that defines `window.ENSSEX_DATA = {"ind": [{id, label, group, kind}, ...], "rows": [[ind, ref_age, generation, sex, region, pct, ci_low, ci_high, n], ...]}
(see the comment at the top of app/tab1_generations.js for what each column means).
It is a .js file (not .json) on purpose: scripts can be loaded straight from disk, so the page works when opened
by double-clicking it, without a local web server (browsers block `fetch` of local files).
"""
import csv, json, pathlib

root = pathlib.Path(__file__).resolve().parent.parent  # project root, independent of where the script is run from
with open(root / "data/processed/indicators.csv", encoding="utf-8") as f:
    d = list(csv.DictReader(f))
with open(root / "data/processed/indicators_meta.csv", encoding="utf-8") as f:
    m = list(csv.DictReader(f))

EN = {
    "hito_primera_relacion": ("Had first sexual intercourse (Q46, Q49)", "Fixed-age milestones"),
    "hito_primer_beso": ("Had first romantic kiss (Q45)", "Fixed-age milestones"),
    "hito_menarquia": ("Had first period (Q42)", "Fixed-age milestones"),
    "hito_primer_embarazo": ("Had first pregnancy (Q167)", "Fixed-age milestones"),
    "primera_queria_ese_momento": ("Wanted it to happen at that moment (Q53)", "First sexual intercourse"),
    "primera_prefiere_mas_tarde": ("Would have preferred it later (Q53)", "First sexual intercourse"),
    "primera_prefiere_antes": ("Would have preferred it earlier (Q53)", "First sexual intercourse"),
    "primera_indiferente": ("Did not mind when it happened (Q53)", "First sexual intercourse"),
    "primera_uso_metodo": ("Used any contraceptive method (Q56)", "First sexual intercourse"),
    "primera_hablo_embarazo": ("Talked beforehand about avoiding pregnancy (Q54)", "First sexual intercourse"),
    "primera_hablo_its": ("Talked beforehand about avoiding STIs (Q55)", "First sexual intercourse"),
    "primera_condon": ("Used a condom (Q56, Q57)", "First sexual intercourse"),
    "primera_pareja_5mas": ("Partner was 5+ years older (Q49, Q52)", "First sexual intercourse"),
    "educ_sexual_basica": ("Received sex education in primary school (Q36)", "Experiences and attitudes"),
    "educ_sexual_media": ("Received sex education in secondary school (Q36)", "Experiences and attitudes"),
    "hijo_lgb_acepta": ("Would accept a child who is gay, lesbian, bisexual or other orientation (Q31)", "Experiences and attitudes"),
    "hijo_lgb_no_acepta": ("Would NOT accept a child who is gay, lesbian, bisexual or other orientation (Q31)", "Experiences and attitudes"),
    "hijo_trans_acepta": ("Would accept a trans child (Q32)", "Experiences and attitudes"),
    "hijo_trans_no_acepta": ("Would NOT accept a trans child (Q32)", "Experiences and attitudes"),
    "aborto_acuerdo": ("Agree: a woman should have the right to end a pregnancy if she does not want to be a mother (Q28, item 5)", "Experiences and attitudes"),
}

WOMEN = ("hito_menarquia", "hito_primer_embarazo")  # indicators asked of women only
ids = [r["indicador"] for r in m]
missing = [i for i in ids if i not in EN]
assert not missing, missing
ix = {k: i for i, k in enumerate(ids)}
coh = ["Todas", "≤1959", "1960s", "1970s", "1980s", "1990s", "2000s"]
sx = ["Total", "Hombre", "Mujer"]

rows = []
for r in d:
    if int(r["n"]) < 10:  # estimates with fewer than 10 respondents are not worth shipping
        continue
    reg0 = r["region_cod"] == "0"
    only_women = r["indicador"] in WOMEN
    # Keep: all sex splits for the national estimate; for regions keep only the "Total" row
    # (or the women row for women-only indicators), because the app shows regions without a sex split.
    if not (reg0 or (r["sexo"] == "Total" and not only_women) or (r["sexo"] == "Mujer" and only_women)):
        continue
    age = int(float(r["edad_ref"])) if r["edad_ref"] else 0
    rows.append([ix[r["indicador"]], age, coh.index(r["cohorte"]), sx.index(r["sexo"]), int(r["region_cod"]),
                 round(float(r["pct"]), 1), round(float(r["ic_inf"]), 1), round(float(r["ic_sup"]), 1), int(r["n"])])
ind = [{"id": r["indicador"], "label": EN[r["indicador"]][0], "group": EN[r["indicador"]][1], "kind": r["kind"]} for r in m]

out = root / "app" / "tab1_generations_data.js"
payload = json.dumps({"ind": ind, "rows": rows}, separators=(",", ":"), ensure_ascii=False)
out.write_text("window.ENSSEX_DATA = " + payload + ";\n", encoding="utf-8")
print(len(rows), "rows ->", out, f"({out.stat().st_size // 1024} KB)")
