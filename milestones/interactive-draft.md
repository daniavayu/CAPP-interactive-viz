# Let’s talk about the things that make us uncomfortable

Daniela Avayú

## Goal

My current goal is to create a cohesive narrative that (1) invites the audience to engage and talk, and (2) tells a story that conveys how interesting this dataset is.

## Data Challenges

I have run into several data challenges.

**1. Finding the right data.** I could not find data on these topics through INE or CASEN. I then found the 2022-23 ENSSEX (Encuesta Nacional de Salud, Sexualidad y Género), a survey of about 20,000 adults in Chile that covers many of the topics I wanted to study: first sexual experience, condom use, sex education, abortion and attitudes toward sexual diversity. It is the first national survey of its kind since the 1998 COSECON study (Estudio Nacional de Comportamiento Sexual, part of the "Comportamiento Sexual en el Cono Sur" project). COSECON was promoted by the Ministry of Health (MINSAL) and run under the direction of the National AIDS Commission (CONASIDA) together with France's National Agency for Research on AIDS (ANRS), with the original goal of studying the spread and diagnosis of HIV.

**2. No access to the 1998 survey.** My original plan was to compare the two surveys, since they share some questions. However, the 1998 data is not publicly available: it has to be requested through the Transparency Portal, and I have not received it yet (the same goes for other Ministry of Health surveys). 

**3. A single moment in time.** My fallback is to use only ENSSEX and compare birth cohorts (people born before 1960, in the 1960s, 1970s, and so on). The limitation is that all respondents were interviewed in 2023. This changes what the project can claim:

- I am comparing *when people were born*, not *what Chile was like in each era*. Everything is seen through a 2023 lens.
- Differences between cohorts mix real generational change with age and with memory. For example, a 60-year-old remembers their first sexual experience from 40 years ago, and a 20-year-old from last year, and people may report it differently.
- Older cohorts only include people who are alive and living in urban areas in 2023.
- To avoid unfair comparisons, I only compare milestones at a fixed age (for example, "had first sex by age 18") and only among people who have already completed that age (for example, aged 19 or older for "by age 18"), not totals like "number of partners in a lifetime", which grow with age by definition.

The main challenge is that this no longer matches my original goal, which was to compare historical eras with two surveys 25 years apart. For now I am reframing the project as "how experiences changed across generations, according to what people tell us today". 

## Walk Through

The page opens with a short introduction and two tabs: **Generations over time** (the main chart) and **How did the first time happen?**.

**1. Compare two generations on a milestone.** The first tab opens on "Had first sexual intercourse". Each line is a generation (≤1959, 1960s, ... 2000s) and the x axis is age, so the chart answers: *by age X, what share of each generation had already done this?* The slider moves the reference age (the dashed line), and clicking the chart sets it too. At age 18, 79 % of people born in the 1990s had had sex, against 69 % of those born in the 2000s: the youngest generation starts later, which is the kind of finding I want people to stumble on and talk about. Clicking two generations highlights them, and the checkbox "Show only the selected generations" hides the rest. Hovering a point shows the exact percentages of all generations at that age.

![Main chart](../docs/screenshot-generations.png)

**2. Change the question.** The indicator menu has 20 indicators in three groups: milestones (first sex, first kiss, first period, first pregnancy), how the first time was (wanted it then, used contraception or a condom, talked about pregnancy and STIs beforehand, partner 5+ years older), and experiences and attitudes (sex education, accepting a gay, lesbian, bisexual or trans child, the right to end a pregnancy). For the last two groups the chart becomes one dot per generation with its 95 % confidence interval.

**3. Split by sex and region.** "Men / Women / Compare" shows the two sexes side by side. Questions asked only of women (first period, first pregnancy) lock the sex to women. Choosing a region shows the total for that region only, and any group with fewer than 30 respondents is not drawn. Example: women who had had their first pregnancy by age 18 fell from 28 % (born in the 1980s) to 9 % (born in the 2000s).

**4. See how the first time happened.** The second tab shows stacked areas by year of birth. Switch between *with whom* (Q62) and *why* (Q63). Hovering shows the values of every category for that birth year; clicking a band or a label highlights it. 

![How did the first time happen?](../docs/screenshot-first-time.png)

All figures are weighted with the survey expansion factor, so they describe the urban adult population of Chile and not only the sample.

## Questions

1. I want this project to spark conversation. The idea is that data can make us uncomfortable, and that this discomfort can lead to discussion and, eventually, to public policy, but I am not sure how to achieve that.
2. For the first part, should I include more questions or fewer? Should I also add some kind of insight for each one?
