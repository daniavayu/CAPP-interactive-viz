"""Build cohort indicators from ENSSEX 2022-23 for the interactive.

Input : data/20241205_enssex_data.rdata  (object `enssex4`)
Output: data/processed/indicators.csv       (long format, one row per estimate)
        data/processed/indicators_meta.csv  (one row per indicator)

Every estimate is a weighted share (%) using `w_personas_cal`, with a design-based
standard error (Taylor linearisation, strata = varstrat, PSU = varunit, as in the
survey manual's Stata specification). The population is people aged 18+ living in
urban communes of Chile.

Run from the project root:  uv run python data_prep/build_indicators.py
"""
from pathlib import Path

import numpy as np
import pandas as pd
import pyreadr

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "20241205_enssex_data.rdata"
OUT = ROOT / "data" / "processed"

# Fieldwork was Aug-Dec 2022 (see the interview date `fecha`). The survey gives each person's exact year of birth
# (`fecha_nacimiento_ano`), which is used for the generations, so no approximation like "year - age" is needed.
COHORTS = ["≤1959", "1960s", "1970s", "1980s", "1990s", "2000s"]
COHORT_EDGES = [1800, 1959, 1969, 1979, 1989, 1999, 2010]
MIN_N = 30  # below this number of respondents, rows are flagged `n_bajo` ("low n")

REGIONS = {
    1: "Tarapacá", 2: "Antofagasta", 3: "Atacama", 4: "Coquimbo", 5: "Valparaíso",
    6: "O'Higgins", 7: "Maule", 8: "Biobío", 9: "La Araucanía", 10: "Los Lagos",
    11: "Aysén", 12: "Magallanes", 13: "Metropolitana", 14: "Los Ríos",
    15: "Arica y Parinacota", 16: "Ñuble",
}


# --------------------------------------------------------------------------- data
def load() -> pd.DataFrame:
    df = pyreadr.read_r(SRC)["enssex4"].reset_index(drop=True)
    df["birth_year"] = df["fecha_nacimiento_ano"].astype(int)   # exact year of birth, given by the survey
    df["cohorte"] = pd.cut(df["birth_year"], COHORT_EDGES, labels=COHORTS).astype(str)
    df["sexo"] = df["p1"].map({1: "Hombre", 2: "Mujer"})  # sex assigned at birth
    return df


# --------------------------------------------------------------------- estimation
class Design:
    """Survey design: weights, strata and clusters (PSU) of the full sample."""

    def __init__(self, df: pd.DataFrame):
        self.w = df["w_personas_cal"].to_numpy(float)
        key = df["varstrat"].astype(int).astype(str) + "_" + df["varunit"].astype(int).astype(str)
        self.cluster = pd.factorize(key)[0]
        n_cl = self.cluster.max() + 1
        strat_of_cl = np.zeros(n_cl, dtype=int)
        strat_of_cl[self.cluster] = pd.factorize(df["varstrat"])[0]
        self.strat_of_cl = strat_of_cl
        self.n_cl_in_strat = np.bincount(strat_of_cl)  # PSUs per stratum
        self.n_strat = len(self.n_cl_in_strat)

    def share(self, y: np.ndarray, in_dom: np.ndarray):
        """Weighted mean of y over rows where in_dom (y may be NaN outside) + SE.

        Rows outside the domain stay in the design with zero contribution, so
        clusters/strata are those of the full sample (subpopulation estimation).
        """
        w = self.w * in_dom
        W = w.sum()
        if W == 0:
            return np.nan, np.nan
        y0 = np.where(in_dom, y, 0.0)
        p = (w * y0).sum() / W
        z = w * (y0 - p) / W
        cl_tot = np.bincount(self.cluster, weights=z, minlength=len(self.strat_of_cl))
        s_sum = np.bincount(self.strat_of_cl, weights=cl_tot, minlength=self.n_strat)
        s_sq = np.bincount(self.strat_of_cl, weights=cl_tot**2, minlength=self.n_strat)
        n = self.n_cl_in_strat
        ok = n > 1  # singleunit(certainty): single-PSU strata add no variance
        ss = s_sq - s_sum**2 / n
        var = (n[ok] / (n[ok] - 1) * ss[ok]).sum()
        return p, np.sqrt(max(var, 0.0))


# ----------------------------------------------------------------- indicator specs
def had_first_sex(df):
    """True where first-sex info is usable (ever had sex and age at first sex known)."""
    return (df["p46_rec"] == 1) & df["p49"].between(10, 90)


def build_specs(df: pd.DataFrame):
    """Return a list of indicator specs (dicts): id, label, group, kind, y, desc, edad_ref, sexo_only, vars.

    y is a 0/1 array over all respondents; NaN means "not in the base of this indicator".
    Labels and descriptions are kept in Spanish (they come from the survey); the English labels shown
    in the web app live in data_prep/export_site_data.py.
    """
    specs = []
    nan = np.nan

    def add(id_, label, group, kind, y, desc, edad_ref=None, sexo_only=None, vars_=""):
        specs.append(dict(id=id_, label=label, group=group, kind=kind, y=np.asarray(y, float),
                          desc=desc, edad_ref=edad_ref, sexo_only=sexo_only, vars=vars_))

    # --- Type A: age milestones ("had X by age a"). The base is people who have COMPLETED age a, i.e. are at
    # least a+1 years old. Someone who is exactly `a` years old can still live the event during that year, so
    # counting them as "no" would bias the share downwards (right-censoring), most of all for the youngest cohort.
    never_sex = df["p46_rec"] == 2
    for a in range(13, 26):
        y = np.full(len(df), nan)
        y[never_sex] = 0
        k = had_first_sex(df)
        y[k] = (df.loc[k, "p49"] <= a).astype(float)
        y[df["edad"] < a + 1] = nan  # keep only people who completed age a
        add("hito_primera_relacion", "Había tenido su primera relación sexual", "Hitos a edad fija",
            "hito", y,
            "% con primera relación sexual voluntaria a los X años o antes; personas de edad ≥ X+1 "
            "(p46_rec, p49)", edad_ref=a, vars_="p46_rec, p49")
    for a in range(10, 26):
        y = np.full(len(df), nan)
        # p45 = age at first romantic kiss. The codebook gives no labels for the special codes, so they were
        # inferred from the data: 88 is almost only found among people who never had sex (249 of its 350 cases,
        # vs 0.2% of people who did) => "has never kissed", counted as "not yet" (0). 99 is spread over everyone
        # (916 of 1,088 have had sex) => "no answer / doesn't remember", excluded.
        ok = df["p45"].between(3, 80)
        y[ok] = (df.loc[ok, "p45"] <= a).astype(float)
        y[df["p45"] == 88] = 0.0
        y[df["edad"] < a + 1] = nan
        add("hito_primer_beso", "Había dado su primer beso romántico", "Hitos a edad fija", "hito", y,
            "% con primer beso en la boca con connotación romántica a los X años o antes (p45 = 88, nunca ha besado, cuenta como no); "
            "personas de edad ≥ X+1 (p45)", edad_ref=a, vars_="p45")
    for a in range(9, 17):
        y = np.full(len(df), nan)
        ok = df["p42"].between(6, 42)
        y[ok] = (df.loc[ok, "p42"] <= a).astype(float)
        y[df["edad"] < a + 1] = nan
        add("hito_menarquia", "Había tenido su primera menstruación", "Hitos a edad fija", "hito", y,
            "% de mujeres con primera menstruación a los X años o antes; mujeres de edad ≥ X+1 (p42)",
            edad_ref=a, sexo_only="Mujer", vars_="p42")

    # p167: age at first pregnancy (includes pregnancies that did not reach term). Women only.
    # p158 ("have you ever been pregnant?") is asked of women who have had sex; women who never had sex
    # (p46_rec == 2) are not asked and are counted as "never pregnant".
    # Excluded: p158 unanswered / don't know, and p167 without a valid age (-99).
    mujer = (df["sexo"] == "Mujer").to_numpy()
    sin_emb = mujer & ((df["p158"] == 2) | (df["p46_rec"] == 2)).to_numpy()
    con_emb = mujer & (df["p158"] == 1).to_numpy() & df["p167"].between(10, 50).to_numpy()
    for a in range(14, 31):
        y = np.full(len(df), nan)
        y[sin_emb] = 0
        y[con_emb] = (df.loc[con_emb, "p167"] <= a).astype(float)
        y[df["edad"] < a + 1] = nan
        add("hito_primer_embarazo", "Había tenido su primer embarazo", "Hitos a edad fija", "hito", y,
            "% de mujeres con primer embarazo (incluye los que no llegaron a término) a los X años o antes; "
            "mujeres de edad ≥ X+1; las que nunca tuvieron relaciones cuentan como sin embarazo (p158, p167, p46_rec)",
            edad_ref=a, sexo_only="Mujer", vars_="p158, p167, p46_rec")

    # --- Type B: how the first sexual intercourse was. Base: people who have had sex (and know the age).
    fs = had_first_sex(df).to_numpy()

    def cat(var, code, id_, label, desc):
        y = np.full(len(df), nan)
        ok = fs & df[var].isin([1, 2, 3, 4]).to_numpy() if var == "p53" else fs & df[var].isin([1, 2]).to_numpy()
        y[ok] = (df.loc[ok, var] == code).astype(float)
        add(id_, label, "Primera relación sexual", "primera_vez", y, desc, vars_=var)

    for code, id_, label in [(1, "primera_queria_ese_momento", "Quería que ocurriera en ese momento"),
                             (2, "primera_prefiere_mas_tarde", "Prefería que ocurriera más tarde"),
                             (3, "primera_prefiere_antes", "Prefería que ocurriera antes"),
                             (4, "primera_indiferente", "Le era indiferente el momento")]:
        cat("p53", code, id_, label, f"{label} (p53). Base: personas con primera relación, sin NS/NR")
    cat("p56", 1, "primera_uso_metodo", "Usaron algún método anticonceptivo",
        "Usaron algún método en la primera relación (p56). Base: personas con primera relación, sin NS/NR")
    cat("p54", 1, "primera_hablo_embarazo", "Hablaron de cómo evitar un embarazo",
        "Antes de la primera relación hablaron de evitar embarazo (p54). Base: personas con primera relación")
    cat("p55", 1, "primera_hablo_its", "Hablaron de cómo evitar infecciones de transmisión sexual",
        "Antes de la primera relación hablaron de evitar ITS (p55). Base: personas con primera relación")

    # condom at first intercourse (p57 codes 1 and 2 = male / female condom; p57_o1..o14 hold multiple answers)
    p57 = df[[c for c in df.columns if c.startswith("p57_o")]]
    condom = p57.isin([1, 2]).any(axis=1).to_numpy()
    y = np.full(len(df), nan)
    ok = fs & df["p56"].isin([1, 2]).to_numpy()
    y[ok] = (condom & (df["p56"] == 1).to_numpy())[ok].astype(float)
    add("primera_condon", "Usaron condón", "Primera relación sexual", "primera_vez", y,
        "Usaron condón (masculino o femenino) en la primera relación (p56, p57). "
        "Base: personas con primera relación, sin NS/NR en p56", vars_="p56, p57_o1-o14")

    # older partner: the other person was 5+ years older than the respondent at first intercourse
    gap = df["p52"] - df["p49"]
    y = np.full(len(df), nan)
    ok = fs & df["p52"].between(10, 80).to_numpy()
    y[ok] = (gap[ok] >= 5).astype(float)
    add("primera_pareja_5mas", "Su pareja tenía 5 años o más que ella/él", "Primera relación sexual",
        "primera_vez", y, "La otra persona era ≥5 años mayor (p49, p52). "
        "Base: personas con primera relación y edad de la pareja conocida", vars_="p49, p52")

    # --- Type C: experiences and attitudes
    for v, id_, label in [("t_p36_1", "educ_sexual_basica", "Recibió educación sexual en enseñanza básica"),
                          ("t_p36_2", "educ_sexual_media", "Recibió educación sexual en enseñanza media")]:
        y = np.full(len(df), nan)
        ok = df[v].isin([1, 2])
        y[ok] = (df.loc[ok, v] == 1).astype(float)
        add(id_, label, "Experiencias y actitudes", "actitud", y,
            f"{label} (sin NS/NR) ({v})", vars_=v)
    for v, id_pre, who in [("p31", "hijo_lgb", "es homosexual, lesbiana, bisexual u otra orientación"),
                           ("p32", "hijo_trans", "es trans")]:
        ok = df[v].isin([1, 2, 3])
        for code, suf, lab in [(1, "acepta", "lo/a aceptaría"), (2, "no_acepta", "no lo/a aceptaría")]:
            y = np.full(len(df), nan)
            y[ok] = (df.loc[ok, v] == code).astype(float)
            add(f"{id_pre}_{suf}", f"Si un hijo/a dijera que {who}: {lab}", "Experiencias y actitudes",
                "actitud", y, f"Si un hijo/a dijera que {who}: {lab} (sin NS/NR) ({v})", vars_=v)
    # Right to end a pregnancy (i_5_p28; 4-point scale: 1-2 disagree, 3-4 agree, 8 don't know, 9 no answer;
    # matches the derived variable `interrumpir_embarazo`)
    y = np.full(len(df), nan)
    ok = df["i_5_p28"].isin([1, 2, 3, 4])
    y[ok] = df.loc[ok, "i_5_p28"].isin([3, 4]).astype(float)
    add("aborto_acuerdo", "De acuerdo: una mujer debe tener derecho a interrumpir un embarazo si no desea ser madre",
        "Experiencias y actitudes", "actitud", y,
        "% de acuerdo o muy de acuerdo con que una mujer debe tener derecho a interrumpir un embarazo "
        "si no desea ser madre (i_5_p28). Excluye NS/NR", vars_="i_5_p28")
    return specs


# ----------------------------------------------------------------------- main
def main():
    df = load()
    design = Design(df)
    specs = build_specs(df)

    coh = df["cohorte"].to_numpy()
    sex = df["sexo"].to_numpy()
    reg = df["region"].to_numpy()
    cohort_opts = [("Todas", np.ones(len(df), bool))] + [(c, coh == c) for c in COHORTS]
    sex_opts = [("Total", np.ones(len(df), bool)), ("Hombre", sex == "Hombre"), ("Mujer", sex == "Mujer")]
    reg_opts = [(0, "Todas", np.ones(len(df), bool))] + [(k, v, reg == k) for k, v in REGIONS.items()]

    rows = []
    for sp in specs:
        valid = ~np.isnan(sp["y"])
        for cname, cm in cohort_opts:
            for sname, sm in sex_opts:
                if sp["sexo_only"] and sname not in (sp["sexo_only"],):
                    continue
                for rcode, rname, rm in reg_opts:
                    dom = valid & cm & sm & rm
                    n = int(dom.sum())
                    if n == 0:
                        continue
                    p, se = design.share(sp["y"], dom)
                    rows.append((sp["id"], sp["edad_ref"], cname, sname, rcode, rname,
                                 100 * p, 100 * se, n))
    out = pd.DataFrame(rows, columns=["indicador", "edad_ref", "cohorte", "sexo", "region_cod",
                                      "region", "pct", "se", "n"])
    out["ic_inf"] = (out["pct"] - 1.96 * out["se"]).clip(lower=0)
    out["ic_sup"] = (out["pct"] + 1.96 * out["se"]).clip(upper=100)
    out["n_bajo"] = out["n"] < MIN_N
    out[["pct", "se", "ic_inf", "ic_sup"]] = out[["pct", "se", "ic_inf", "ic_sup"]].round(2)

    meta = (pd.DataFrame([{k: s[k] for k in ("id", "label", "group", "kind", "desc", "vars", "sexo_only")}
                          for s in specs])
            .drop_duplicates("id").rename(columns={"id": "indicador", "desc": "descripcion", "vars": "variables"}))

    OUT.mkdir(parents=True, exist_ok=True)
    out.to_csv(OUT / "indicators.csv", index=False)
    meta.to_csv(OUT / "indicators_meta.csv", index=False)
    print(f"{len(out):,} estimates, {meta.shape[0]} indicators -> {OUT}")


if __name__ == "__main__":
    main()
