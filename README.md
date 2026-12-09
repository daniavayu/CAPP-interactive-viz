# Let's talk about the things that make us uncomfortable

Daniela Avayu · Data Visualization for Public Policy (CAPP, University of Chicago)

## Description

Chile is a conservative country, many topics are taboo, and it is hard to put some of them on the table. In 2022-23 the Ministry of Health ran the first national survey of its kind since 1998, the
**National Survey of Health, Sexuality and Gender (ENSSEX)**, with 20,392 adults. This project uses it to make
topics that are hard or embarrassing to talk about (first sexual experience, condoms, abortion, sex education,
attitudes toward sexual diversity) easy to explore, by comparing **generations** (birth cohorts).

The interactive is a single page that is read from top to bottom, with two sections:

1. **Start here**: a journey, one window at a time. The person tells us the year they were born and their sex,
   chooses the age at which they had sex for the first time (and only then sees how it compares with their
   generation in a histogram), travels in time with a slider to see other generations, says why it happened and
   compares with people born around the same year, and ends with an overview of their generation (typical age of
   the first kiss and the first time, sex education, condom use and talking about STIs). Everything is computed from the
   survey data, and the answers are not saved anywhere. The code is in `app/journey.js`.
2. **Learn more**: the full explorer. Pick an indicator, a sex and a reference age, and compare how each
   generation (≤1959, 1960s, ... 2000s) answered. Milestones ("had first sex / first kiss / first period /
   first pregnancy by age X") are drawn as lines across ages; opinions and experiences as dots with 95 %
   confidence intervals. Hover for exact values, click a generation to highlight it.
   Below the explorer, **How did the first time happen?** shows stacked areas, by year of birth, of *with whom* (Q62)
   and *why* (Q63) people had their first sexual intercourse. Hover for values, click a band to highlight it.

To open it, double-click `app/index.html` (no server or installation needed; the root `index.html` simply redirects there, so the repository can also be served with GitHub Pages).

![Start here: the journey](docs/screenshot-journey.png)

![Learn more: generations over time](docs/screenshot-generations.png)

![How did the first time happen?](docs/screenshot-first-time.png)

## Data Sources

- Ministerio de Salud de Chile, Departamento de Epidemiología. **Encuesta Nacional de Salud, Sexualidad y Género
  (ENSSEX) 2022-2023**: microdata, user manual and codebook.
  <https://epi.minsal.cl/bases-de-datos> (the codebook is in `literature/`).
- Context only (no figures from it are used): CONASIDA / MINSAL / ANRS, **COSECON, Estudio Nacional de
  Comportamiento Sexual (1998)**, synthesis in `literature/`. The 1998 microdata could not be obtained, so the
  project does not compare the two surveys.

## Method

- **Population**: people aged 18+ living in urban communes of Chile (n = 20,392).
- **Weights and uncertainty**: every percentage is weighted with the expansion factor `w_personas_cal`, so it
  describes the population, not only the sample. Standard errors use the complex survey design (strata
  `varstrat`, clusters `varunit`, Taylor linearisation, single-PSU strata treated as certainty units, subpopulation
  estimation). Confidence intervals are `estimate ± 1.96 SE`, clipped to 0-100.
  Independent check: with the Ministry's convention
  (NS/NR in the denominator) the same data reproduce the Ministry's published figures exactly: 62.3 % (men) and 65.8 %
  (women) aged 18-29 who used a contraceptive method at first sex (Ministry of Health, *Primeros resultados*, October 2023),
  and 80.8 % agreement that homosexuality is as valid as any other way of living sexuality and 44.7 % rating school sex
  education as bad or very bad (headline figures of the Ministry's results, as reported in the press).
- **Generations**: decade of birth, using the exact year of birth reported in the survey (`fecha_nacimiento_ano`). Fieldwork was August to December 2022 (the interview date `fecha` in the data; the user manual's table says 2023, which contradicts the data and the Ministry's own presentation of results in October 2023). Decades of birth:
  ≤1959, 1960s, 1970s, 1980s, 1990s, 2000s.
- **Age milestones** ("by age X"): the base is people who have *completed* age X (aged X+1 or more), because
  someone aged exactly X may still live the event during that year. People who never had the event count as "no"
  (e.g. never had sex, never kissed, women never pregnant).
- **"Don't know" and "no answer"** (NS/NR) are excluded from each percentage. The Ministry's published tables keep them in the denominator, so the figures here can be 1-4 points higher (for example, agreement with "homosexuality is as valid a way of living sexuality as any other" is 84.4 % without NS/NR and 80.8 % with them, which is the official figure). For the question about accepting a child who is gay, lesbian or bisexual, "don't know how I would react" is kept in the base.
- **First kiss, code 88**: the codebook gives no label for the special codes of Q45. Code 88 is interpreted as "has never kissed" (counted as not yet), which is an inference from the data; the Ministry's own derived variable (`edad_primer_beso`) sets it to missing.
- **Small groups**: groups with fewer than 30 respondents are not drawn in the main chart (flagged
  "unreliable" in tooltips).
- **Coding decisions** are documented next to the code in `data_prep/build_indicators.py`.

## Limitations (read before interpreting)

- **One survey, one moment (2022).** Differences between generations mix real generational change with
  age and with memory (older people recall events from decades ago) and with who is still alive and living in urban Chile
  in 2022. This is a *generational* view, not a historical time series.
- **The youngest generation is incomplete.** Respondents are 18+, so the 2000s generation only goes up to
  age ~22. In the last section, the last birth years only include people who already had sex, which may over-represent early
  starters.

## Reproducing the data

The page already contains its data (`app/generations_data.js`, `app/first_time_data.js`), so nothing needs to be run to view it.
To rebuild the data from the raw survey (Python 3.13 with [uv](https://docs.astral.sh/uv/)), from the project root:

```
uv sync
uv run python data_prep/build_indicators.py     # estimates -> data/processed/*.csv
uv run python data_prep/export_site_data.py     # -> app/generations_data.js
uv run python data_prep/export_first_time.py    # -> app/first_time_data.js
```

## Repository structure

```
app/                  the interactive (index.html, style.css, journey.js = "Start here", generations*.js and first_time*.js = code and data of "Learn more", D3)
data/                 raw survey (.rdata) and data/processed/ (indicators.csv, indicators_meta.csv)
data_prep/            Python: build_indicators.py (estimation) and the two export scripts
docs/                 screenshots used in this README
literature/           ENSSEX codebook / manual and the 1998 COSECON synthesis
milestones/           course milestone documents
mockup/               early mockups from the first milestone
enssex_exploration.ipynb   first exploration of the survey
```