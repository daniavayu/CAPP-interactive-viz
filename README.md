# Let's talk about the things that make us uncomfortable

Daniela Avayu · Data Visualization for Public Policy (CAPP, University of Chicago)

## Description

Chile is a conservative country: most people are Christian and abortion is legal only under three circumstances.
In 2022-23 the Ministry of Health ran the first national survey of its kind in decades, the
**National Survey of Health, Sexuality and Gender (ENSSEX)**, with 20,392 adults. This project uses it to make
topics that are hard or embarrassing to talk about (first sexual experience, condoms, abortion, sex education,
attitudes toward sexual diversity) easy to explore, by comparing **generations** (birth cohorts).

The interactive is a single page that is read from top to bottom, with two sections:

1. **Start here**: five conversation starters (sex education, condom at the first time, first sex by age 18,
   accepting a gay, lesbian or bisexual child, the right to end a pregnancy). Each one shows a question, what the
   data says, a chart, a box to write an anonymous answer, and a wall of post-its with the answers. The answers
   are saved in the browser of the computer where the page is open (no server). Add `?admin` to the page address
   to delete answers or download a backup.
2. **Learn more**: the full explorer. Pick an indicator, a sex, a region and a reference age, and compare how each
   generation (≤1959, 1960s, ... 2000s) answered. Milestones ("had first sex / first kiss / first period /
   first pregnancy by age X") are drawn as lines across ages; opinions and experiences as dots with 95 %
   confidence intervals. Hover for exact values, click a generation to highlight it.
   Below the explorer, **How did the first time happen?** shows stacked areas, by year of birth, of *with whom* (Q62)
   and *why* (Q63) people had their first sexual intercourse. Hover for values, click a band to highlight it.

To open it, double-click `app/index.html`.

![Generations over time](docs/screenshot-generations.png)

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
  Independent check: delete-one-PSU jackknife standard errors for 10 estimates match the code to within 0.01 percentage points.
- **Generations**: birth year is approximated as `2023 - age`, so it can be off by one year. Decades of birth:
  ≤1959, 1960s, 1970s, 1980s, 1990s, 2000s.
- **Age milestones** ("by age X"): the base is people who have *completed* age X (aged X+1 or more), because
  someone aged exactly X may still live the event during that year. People who never had the event count as "no"
  (e.g. never had sex, never kissed, women never pregnant).
- **Small groups**: groups with fewer than 30 respondents are not drawn in the main chart (flagged
  "unreliable" in tooltips).
- **Coding decisions** are documented next to the code in `data_prep/build_indicators.py`.

## Limitations (read before interpreting)

- **One survey, one moment (2023).** Differences between generations mix real generational change with
  age and with memory (older people recall events from decades ago) and with who is still alive and living in urban Chile
  in 2023. This is a *generational* view, not a historical time series.
- **The youngest generation is incomplete.** Respondents are 18+, so the 2000s generation only goes up to
  age ~23. In the last section, the last birth years only include people who already had sex, which may over-represent early
  starters.

## Repository structure

```
app/                  the interactive (index.html, style.css, generations*.js and first_time*.js = code and data for each section, D3)
data/                 raw survey (.rdata) and data/processed/ (indicators.csv, indicators_meta.csv)
data_prep/            Python: build_indicators.py (estimation) and the two export scripts
docs/                 screenshots used in this README
literature/           ENSSEX codebook / manual and the 1998 COSECON synthesis
milestones/           course milestone documents
mockup/               early mockups from the first milestone
figures/              exploratory figure
enssex_exploration.ipynb   first exploration of the survey
```