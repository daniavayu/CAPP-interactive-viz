(function () {   // everything is wrapped in a function so this file's variables do not clash with the other files

/* =====================================================================
   SECTION "START HERE": A JOURNEY, ONE WINDOW AT A TIME

   The person answers a few questions (year of birth, sex, age at the first time, ...) and each answer
   opens the next window. At the end there is an overview of their generation.
   Everything is drawn from the real data (generations_data.js and first_time_data.js).

   The windows ("steps") are in the list `steps` (section 5). Each step has:
     render(host)  = draws the window inside `host`
     canNext()     = true when the person can go on (for example, after choosing an answer)
   ===================================================================== */

// ---------------------------------------------------------------------
// 1. DATA
// ---------------------------------------------------------------------
const IND = window.ENSSEX_DATA.ind;
const DATA = window.ENSSEX_DATA.rows;   // each row: [indicator, age, generation, sex, pct, ci_low, ci_high, n]
const GENERATION_NAMES = ["", "≤1959", "1960s", "1970s", "1980s", "1990s", "2000s"];
const GENERATION_RANGE = ["", "up to 1959", "in 1960-1969", "in 1970-1979", "in 1980-1989", "in 1990-1999", "in 2000-2004"];   // read as "born ..."
const GENERATION_START = [0, 1950, 1960, 1970, 1980, 1990, 2000];   // used for "about N years earlier"
const GENERATION_COLORS = ["", "#3fa9b5", "#4f86d9", "#7a63c9", "#b657c2", "#ee6aa0", "#7a1450"];
const SEX_WORD = ["people", "men", "women"];   // 0 = everyone, 1 = men, 2 = women

// A dictionary to find an estimate quickly: "indicator|age|generation|sex" -> {pct, n}
const lookup = new Map();
for (let i = 0; i < DATA.length; i++) {
  const r = DATA[i];
  lookup.set(IND[r[0]].id + "|" + r[1] + "|" + r[2] + "|" + r[3], { pct: r[4], n: r[7] });
}

// Returns the percentage, or null if it does not exist or it is based on fewer than 30 people
function get(id, age, generation, sex) {
  const e = lookup.get(id + "|" + age + "|" + generation + "|" + sex);
  return (e && e.n >= 30) ? e.pct : null;
}


// ---------------------------------------------------------------------
// 2. WHAT THE PERSON ANSWERED
// ---------------------------------------------------------------------
const answers = {
  birthYear: null,     // for example 1995
  sex: null,           // 0 = prefer not to say (everyone), 1 = man, 2 = woman
  firstTime: null,     // age (13-25), or "late" (26 or later), "notyet" or "skip"
  compareGen: null,    // generation chosen in the time machine
  reason: null         // 0 love, 1 attraction, 2 curiosity, 3 something else, or "skip"
};

// Generation (1 = up to 1959, 2 = 1960s, ... 6 = 2000s) of a year of birth
function generationOf(year) {
  if (year <= 1959) { return 1; }
  if (year >= 2000) { return 6; }
  return Math.floor((year - 1960) / 10) + 2;
}
function myGeneration() {
  return generationOf(answers.birthYear);
}


// ---------------------------------------------------------------------
// 3. NUMBERS WE DERIVE FROM THE DATA
// ---------------------------------------------------------------------
// The data says "% of a generation that had done something BY age a" (cumulative).
// The histogram needs "% that did it exactly AT age a" = cumulative(a) - cumulative(a-1).
function density(id, generation, sex, firstAge, lastAge) {
  const result = [];
  for (let a = firstAge; a <= lastAge; a++) {
    const now = get(id, a, generation, sex);
    const before = (a === firstAge) ? 0 : get(id, a - 1, generation, sex);
    if (now === null || before === null) {
      result.push(null);
    } else {
      result.push(Math.max(0, now - before));
    }
  }
  return result;
}

// Median age: the first age where the cumulative reaches 50 % (with a small interpolation)
function medianAge(id, generation, sex, firstAge, lastAge) {
  let previous = 0;
  for (let a = firstAge; a <= lastAge; a++) {
    const now = get(id, a, generation, sex);
    if (now === null) { return null; }
    if (now >= 50) {
      if (a === firstAge) { return a; }
      return a - 1 + (50 - previous) / (now - previous);
    }
    previous = now;
  }
  return null;
}

function round1(x) {
  return Math.round(x * 10) / 10;
}


// ---------------------------------------------------------------------
// 4. THE HISTOGRAM (an SVG written by hand)
// ---------------------------------------------------------------------
// series = list of {generation, kind: "main" | "ghost"}; marker = age to mark with "you" (or null)
function histogramSvg(sex, series, marker) {
  const W = 680, H = 300, ml = 40, mr = 10, mt = 14, mb = 40;
  const iw = W - ml - mr, ih = H - mt - mb;
  const first = 13, last = 25, count = last - first + 1;
  const slot = iw / count;

  // the height of each bar, for each series
  const all = series.map(function (s) { return density("hito_primera_relacion", s.generation, sex, first, last); });
  let ymax = 0;
  all.forEach(function (d) { d.forEach(function (v) { if (v !== null && v > ymax) { ymax = v; } }); });
  ymax = Math.max(10, Math.ceil(ymax * 1.15 / 5) * 5);
  const yOf = function (v) { return mt + ih - (v / ymax) * ih; };

  const names = series.map(function (s) { return GENERATION_NAMES[s.generation]; }).join(" and ");
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Histogram of the age at which ' + SEX_WORD[sex] + ' of the ' + names +
    ' generation' + (series.length > 1 ? 's' : '') + ' had sex for the first time">';
  for (let t = 0; t <= ymax; t += (ymax > 30 ? 10 : 5)) {
    svg += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + yOf(t) + '" y2="' + yOf(t) + '" stroke="#f0e8f6"/>';
    svg += '<text x="' + (ml - 6) + '" y="' + (yOf(t) + 4) + '" text-anchor="end" font-size="11" fill="#6b7385">' + t + '%</text>';
  }
  for (let i = 0; i < count; i++) {
    const age = first + i;
    svg += '<text x="' + (ml + slot * (i + 0.5)) + '" y="' + (H - 20) + '" text-anchor="middle" font-size="12" fill="#5f6b7d">' + (age === first ? "≤13" : age) + '</text>';
  }
  svg += '<text x="' + (ml + iw / 2) + '" y="' + (H - 3) + '" text-anchor="middle" font-size="11" fill="#6b7385">Age at the first time</text>';

  // bars: the "ghost" series first (only an outline), the main series after (filled)
  series.forEach(function (s, k) {
    const d = all[k];
    for (let i = 0; i < count; i++) {
      if (d[i] === null) { continue; }
      const bw = slot * (s.kind === "ghost" ? 0.84 : 0.66);
      const x = ml + slot * i + (slot - bw) / 2;
      const y = yOf(d[i]);
      if (s.kind === "ghost") {
        svg += '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + (mt + ih - y) + '" rx="3" fill="none" stroke="#44546a" stroke-width="1.6" stroke-dasharray="4 3"/>';
      } else {
        const isMine = (marker === first + i);
        svg += '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + (mt + ih - y) + '" rx="3" fill="' + GENERATION_COLORS[s.generation] + '" opacity="' + (marker && !isMine ? 0.35 : 0.9) + '"/>';
      }
    }
  });

  // "you"
  if (marker) {
    const x = ml + slot * (marker - first + 0.5);
    svg += '<line x1="' + x + '" x2="' + x + '" y1="' + mt + '" y2="' + (mt + ih) + '" stroke="#e86ea2" stroke-width="2" stroke-dasharray="5 4"/>';
    svg += '<text x="' + x + '" y="' + (mt - 2) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#e86ea2">you</text>';
  }
  return svg + '</svg>';
}


// ---------------------------------------------------------------------
// 5. THE WINDOWS (STEPS)
// ---------------------------------------------------------------------
const steps = [];

// ---- Window 0: welcome
steps.push({
  canNext: function () { return true; },
  nextLabel: "Let’s begin",
  render: function (host) {
    host.innerHTML =
      '<h2 class="jtitle">If you had lived your life in Chile, what would your sexual tendencies and attitudes towards sex look like?</h2>' +
      '<p class="intro">Chile is a conservative country. Many topics are taboo, and it is hard to put some of them on the table. ' +
      'I love data and visualization, and I thought this was the perfect chance to <b>start talking</b> about the things that are hard for us to talk about. ' +
      'This survey, run by the Ministry of Health in 2022-23, is the first of its kind in Chile since 1998, so it gave me data we have rarely had. ' +
      'That is why I decided to start here.</p>' +
      '<p class="lead-in">Let’s begin by answering a few questions. We will show you where you stand among people of your generation, ' +
      'and how it would have looked if you had been born in a different time period.</p>' +
      '<p class="small privacy">Your answers stay on this screen. Nothing is saved or sent anywhere, and you can always choose “prefer not to say”.</p>';
  }
});

// ---- Window 1: about you
steps.push({
  canNext: function () { return answers.birthYear !== null && answers.sex !== null; },
  render: function (host) {
    host.innerHTML =
      '<h2>First, a little about you</h2>' +
      '<p class="sub">We only need two things to find the people most like you in the survey.</p>' +
      '<label class="k" for="jYear">Year you were born</label>' +
      '<input type="number" id="jYear" min="1920" max="2015" placeholder="1995">' +
      '<div id="jYearNote" class="small" style="margin-top:6px;min-height:20px"></div>' +
      '<label class="k" id="jSexLabel">Sex assigned at birth (the survey asked it this way)</label>' +
      '<div class="jseg" id="jSex" role="group" aria-labelledby="jSexLabel"><button data-s="1">Man</button><button data-s="2">Woman</button><button data-s="0">Prefer not to say</button></div>';
    const year = host.querySelector("#jYear");
    if (answers.birthYear) { year.value = answers.birthYear; }

    // A note that says which generation the person belongs to
    function showNote() {
      const note = host.querySelector("#jYearNote");
      if (answers.birthYear === null) {
        note.textContent = (year.value.length >= 4) ? "Please enter a whole year between 1920 and 2015." : "";
        return;
      }
      const g = myGeneration();
      note.textContent = answers.birthYear > 2004
        ? "You are younger than anyone in the survey (it asked people aged 18 or more in 2022), so we will use the youngest generation, " + GENERATION_NAMES[g] + "."
        : "You are part of the " + GENERATION_NAMES[g] + " generation (born " + GENERATION_RANGE[g].replace("in ", "") + ").";
    }

    // When the box is empty and the person presses the little arrows, the browser jumps to the minimum (1920)
    // or the maximum (2015). We want it to start from the example year that is shown (1995) instead.
    const EXAMPLE_YEAR = "1995";
    let previousValue = year.value;
    year.oninput = function (e) {
      const typed = e && (e.inputType === "insertText" || e.inputType === "insertFromPaste" || e.inputType === "deleteContentBackward");
      if (previousValue === "" && !typed && (year.value === year.min || year.value === year.max)) {
        year.value = EXAMPLE_YEAR;
      }
      previousValue = year.value;
      const v = Number(year.value);
      answers.birthYear = (year.value !== "" && Number.isInteger(v) && v >= 1920 && v <= 2015) ? v : null;
      answers.compareGen = null;   // a new year means a new generation, so the time machine starts again
      showNote();
      refreshNav();
    };

    // Sex buttons
    const seg = host.querySelector("#jSex");
    function markSex() {
      Array.prototype.forEach.call(seg.children, function (b) {
        const isOn = answers.sex !== null && Number(b.dataset.s) === answers.sex;
        b.classList.toggle("on", isOn);
        b.setAttribute("aria-pressed", String(isOn));
      });
    }
    seg.onclick = function (e) {
      const b = e.target.closest("button");
      if (!b) { return; }
      answers.sex = Number(b.dataset.s);
      answers.compareGen = null;
      markSex();
      refreshNav();
    };
    markSex();
    showNote();
  }
});

// ---- Window 2: first ask the age, THEN reveal the histogram
steps.push({
  canNext: function () { return answers.firstTime !== null; },
  render: function (host) {
    const g = myGeneration(), sex = answers.sex;
    host.innerHTML =
      '<h2>How old were you when you had sex for the first time?</h2>' +
      '<p class="sub">Pick your age. Then we will show you how it compares with other <b>' + SEX_WORD[sex] + ' of the ' + GENERATION_NAMES[g] + ' generation</b>.</p>' +
      '<div class="jchips" id="jAgeChips" role="group" aria-label="Age at the first time"></div>' +
      '<div id="jReveal"></div>';

    // The choices: 13 or younger, 14 ... 25, 26 or later, not yet, prefer not to say
    let chips = '';
    for (let age = 13; age <= 25; age++) {
      chips += '<button class="jchip age" data-v="' + age + '">' + (age === 13 ? "13 or younger" : age) + '</button>';
    }
    chips += '<button class="jchip age" data-v="late">26 or later</button>';
    chips += '<button class="jchip" data-v="notyet">Not yet</button><button class="jchip" data-v="skip">Prefer not to say</button>';
    const chipBox = host.querySelector("#jAgeChips");
    chipBox.innerHTML = chips;

    let alreadyShown = false;   // so the reveal animation only plays the first time
    function redraw() {
      Array.prototype.forEach.call(chipBox.children, function (c) {
        const isOn = String(answers.firstTime) === c.dataset.v;
        c.classList.toggle("on", isOn);
        c.setAttribute("aria-pressed", String(isOn));
      });
      const reveal = host.querySelector("#jReveal");
      if (answers.firstTime === null) { reveal.innerHTML = ""; return; }
      const marker = (typeof answers.firstTime === "number") ? answers.firstTime : null;
      reveal.className = alreadyShown ? "" : "reveal";
      alreadyShown = true;
      reveal.innerHTML =
        '<p class="small" style="margin:18px 0 0">Share of ' + SEX_WORD[sex] + ' of the ' + GENERATION_NAMES[g] + ' generation whose first time was at each age</p>' +
        histogramSvg(sex, [{ generation: g, kind: "main" }], marker) +
        '<div class="callout">' + describeFirstTime() + '</div>';
    }
    chipBox.onclick = function (e) {
      const c = e.target.closest(".jchip");
      if (!c) { return; }
      const v = c.dataset.v;
      answers.firstTime = (v === "notyet" || v === "skip" || v === "late") ? v : Number(v);
      redraw();
      refreshNav();
    };
    if (answers.firstTime !== null) { alreadyShown = true; }
    redraw();
  }
});

// The sentence under the histogram, depending on what the person chose
function describeFirstTime() {
  const g = myGeneration(), sex = answers.sex, who = SEX_WORD[sex];
  const a = answers.firstTime;
  if (a === null) { return "Choose your age to see where you would stand."; }
  if (a === "skip") { return "No problem. You can still see how your generation compares in the next window."; }
  if (a === "late") {
    const by25 = get("hito_primera_relacion", 25, g, sex);
    return by25 === null ? "That is completely normal too." : "That is completely normal. By age 25, " + Math.round(by25) + " % of " + who + " in your generation had already had their first time, so you are part of the " + Math.round(100 - by25) + " % who took longer.";
  }
  if (a === "notyet") {
    // the age the person has now, but never more than the last age for which the data exists
    let age = Math.min(25, Math.max(13, new Date().getFullYear() - answers.birthYear));
    while (age > 13 && get("hito_primera_relacion", age, g, sex) === null) { age--; }
    const had = get("hito_primera_relacion", age, g, sex);
    return had === null ? "That is completely normal too." : "That is completely normal. By age " + age + ", " + Math.round(had) + " % of " + who + " in your generation had already had their first time, and the rest had not.";
  }
  const by = get("hito_primera_relacion", a, g, sex);
  const before = (a === 13) ? 0 : get("hito_primera_relacion", a - 1, g, sex);
  if (by === null || before === null) { return "We do not have enough data for your generation at that age yet (the youngest people in the survey are still young)."; }
  return "If you had lived your life in Chile, at age <b>" + (a === 13 ? "13 or younger" : a) + "</b> you would be in the group of <b>" + Math.round(by - before) + " %</b> of " + who +
    " of your generation. <b>" + Math.round(before) + " %</b> had theirs earlier and <b>" + Math.round(100 - by) + " %</b> later.";
}

// ---- Window 3: the time machine
steps.push({
  canNext: function () { return true; },
  render: function (host) {
    const mine = myGeneration(), sex = answers.sex;
    // it starts two generations away: older if there is one, younger for the oldest generation
    if (answers.compareGen === null) { answers.compareGen = (mine >= 2) ? Math.max(1, mine - 2) : 3; }
    host.innerHTML =
      '<h2>And if you had been born in a different generation?</h2>' +
      '<p class="sub">Move the slider to travel in time. The <b>colored bars</b> are your generation, the <b>dashed bars</b> are the generation you travel to.</p>' +
      '<div class="jlegend"><span><i style="background:' + GENERATION_COLORS[mine] + '"></i>You: ' + GENERATION_NAMES[mine] + '</span><span><i style="border:2px dashed #44546a;background:#fff"></i><b id="jTravelName"></b></span></div>' +
      '<div id="jHist"></div>' +
      '<input type="range" id="jTravel" min="1" max="6" step="1" aria-label="Generation to travel to">' +
      '<div class="ticks" aria-hidden="true"><span>≤1959</span><span>1960s</span><span>1970s</span><span>1980s</span><span>1990s</span><span>2000s</span></div>' +
      '<div id="jTravelText" class="callout" style="margin-top:12px"></div>';
    const slider = host.querySelector("#jTravel");
    slider.value = answers.compareGen;
    function redraw() {
      const other = answers.compareGen;
      const series = (other === mine) ? [{ generation: mine, kind: "main" }] : [{ generation: other, kind: "ghost" }, { generation: mine, kind: "main" }];
      host.querySelector("#jHist").innerHTML = histogramSvg(sex, series, null);
      host.querySelector("#jTravelName").textContent = (other === mine ? "Same generation: " : "If you were born in the ") + GENERATION_NAMES[other] +
        (other === mine ? "" : " (about " + Math.abs(GENERATION_START[mine] - GENERATION_START[other]) + " years " + (other < mine ? "earlier" : "later") + ")");
      const m1 = medianAge("hito_primera_relacion", mine, sex, 13, 25);
      const m2 = medianAge("hito_primera_relacion", other, sex, 13, 25);
      let text;
      if (other === mine) {
        text = "This is you. Move the slider to see how it was in other generations.";
      } else if (m1 === null || m2 === null) {
        text = "We do not have enough data to compare the typical age.";
      } else {
        const diff = round1(m2 - m1);
        text = "The typical age of the first time (the median) was <b>" + round1(m2) + "</b> in that generation, against <b>" + round1(m1) + "</b> in yours. " +
          (Math.abs(diff) < 0.5 ? "Almost the same." : (diff > 0 ? "That is <b>" + diff + " years later</b>." : "That is <b>" + Math.abs(diff) + " years earlier</b>."));
      }
      host.querySelector("#jTravelText").innerHTML = text;
    }
    slider.oninput = function () { answers.compareGen = Number(slider.value); redraw(); };
    redraw();
  }
});

// ---- Window 4: why did it happen?
const REASONS = ["Love", "Attraction or desire", "Curiosity", "Something else"];
steps.push({
  canNext: function () { return answers.reason !== null; },
  render: function (host) {
    host.innerHTML =
      '<h2>Why did you have sex for the first time?</h2>' +
      '<p class="sub">The survey asked people: <i>what was the main reason you had sex for the first time?</i> What would you say?</p>' +
      '<div class="jchips" id="jReasonChips" role="group" aria-label="Main reason for the first time"></div>' +
      '<div id="jReasonResult"></div>';
    const chips = host.querySelector("#jReasonChips");
    chips.innerHTML = REASONS.map(function (r, i) { return '<button class="jchip" data-v="' + i + '">' + r + '</button>'; }).join("") +
      '<button class="jchip" data-v="skip">Prefer not to say</button>';
    function redraw() {
      Array.prototype.forEach.call(chips.children, function (c) {
        const isOn = String(answers.reason) === c.dataset.v;
        c.classList.toggle("on", isOn);
        c.setAttribute("aria-pressed", String(isOn));
      });
      host.querySelector("#jReasonResult").innerHTML = answers.reason === null ? "" : reasonBars();
    }
    chips.onclick = function (e) {
      const c = e.target.closest(".jchip");
      if (!c) { return; }
      answers.reason = (c.dataset.v === "skip") ? "skip" : Number(c.dataset.v);
      redraw();
      refreshNav();
    };
    redraw();
  }
});

// Bars with the answers of people born around the same year (from first_time_data.js)
function reasonBars() {
  const q = window.FIRST_TIME_DATA.p63;
  // the closest year that exists in the data
  let best = q.rows[0];
  q.rows.forEach(function (r) {
    if (Math.abs(r[0] - answers.birthYear) < Math.abs(best[0] - answers.birthYear)) { best = r; }
  });
  // each row is [year, n, %cat1, %cat2, ...]; the categories are: Love, Attraction or desire, Curiosity,
  // Pleasing a partner / peers / losing virginity, Other (the last two are shown together as "Something else")
  const values = [best[2], best[3], best[4], best[5] + best[6]];
  let html = '<p class="sub" style="margin-top:14px">For people born around <b>' + best[0] + '</b>, the main reason was:</p><div class="row-bars">';
  for (let i = 0; i < 4; i++) {
    const mine = (answers.reason === i);
    html += '<div class="r' + (mine ? " mine" : "") + '"><div class="name">' + REASONS[i] + (mine ? " (you)" : "") + '</div>' +
      '<div class="track"><div class="fill" style="width:' + values[i] + '%"></div></div><div class="val">' + Math.round(values[i]) + '%</div></div>';
  }
  html += '</div>';
  if (typeof answers.reason === "number") {
    html += '<div class="callout">' + Math.round(values[answers.reason]) + ' % of people born around your year gave the same reason as you.</div>';
  }
  return html;
}

// ---- Window 5: overview of the generation
steps.push({
  canNext: function () { return false; },
  render: function (host) {
    const g = myGeneration(), sex = answers.sex, name = GENERATION_NAMES[g], who = SEX_WORD[sex];

    // The numbers (all from the data, for the generation and the sex of the person)
    const mKiss = medianAge("hito_primer_beso", g, sex, 10, 25);
    const mFirst = medianAge("hito_primera_relacion", g, sex, 13, 25);
    const sexEd = get("educ_sexual_media", 0, g, sex);
    const condom = get("primera_condon", 0, g, sex);
    const talkedSti = get("primera_hablo_its", 0, g, sex);
    function age(x) { return x === null ? "?" : String(Math.round(x)); }
    function pct(x) { return x === null ? "?" : Math.round(x) + "%"; }

    // What the person said about the first time (shown next to the typical age)
    let you = "";
    if (typeof answers.firstTime === "number") { you = "You said: " + (answers.firstTime === 13 ? "13 or younger" : answers.firstTime); }
    else if (answers.firstTime === "late") { you = "You said: 26 or later"; }
    else if (answers.firstTime === "notyet") { you = "You said: not yet"; }

    host.innerHTML =
      '<p class="small">Your result</p>' +
      '<h2 style="font-size:30px">Overview of your generation</h2>' +
      '<p class="sub">What the survey says about all the ' + who + ' who were born ' + GENERATION_RANGE[g] + '.</p>' +
      '<div class="stats">' +
        statCard("Generation", '<span style="color:' + GENERATION_COLORS[g] + '">' + name + '</span>', "all the " + who + " born " + GENERATION_RANGE[g]) +
        statCard("First kiss", age(mKiss), "typical age") +
        statCard("First sexual intercourse", age(mFirst), "typical age" + (you ? " · " + you : "")) +
        statCard("Sex education", pct(sexEd), "received it in secondary school") +
        statCard("Condom", pct(condom), "used one the first time they had sex") +
        statCard("Talking about STIs", pct(talkedSti), "talked with their partner about avoiding STIs before the first time") +
      '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">' +
        '<a class="jbtn" id="jExplore" style="text-decoration:none" href="#learn">Explore more</a>' +
        '<button class="jbtn ghost" id="jAgain">Start again</button>' +
      '</div>';
    host.querySelector("#jExplore").onclick = function (e) {
      e.preventDefault();      // the section is hidden until now, so we open it and scroll to it ourselves
      openLearnMore();
    };
    host.querySelector("#jAgain").onclick = function () {
      answers.birthYear = answers.sex = answers.firstTime = answers.compareGen = answers.reason = null;
      journeyFinished = false;
      lockLearnMore();               // a new person: "Learn more" is locked again
      goTo(0, true);
      document.getElementById("start").scrollIntoView({ behavior: "smooth" });
    };
  }
});

// One card of the overview: a small title, a big number and a line of explanation
function statCard(title, big, small) {
  return '<div class="stat"><div class="stat-title">' + title + '</div><div class="stat-big">' + big + '</div><div class="stat-small">' + small + '</div></div>';
}


// ---------------------------------------------------------------------
// 5b. LOCK: "Learn more" opens only when the person has finished the journey AND presses "Explore more"
// ---------------------------------------------------------------------
const learnSection = document.getElementById("learn");
const learnLink = document.getElementById("navLearn");
let journeyFinished = false;   // true once the person has reached the last window

const LOCKED_TITLE = "Answer the questions in “Start here” to unlock this section";

const lockedNote = document.getElementById("lockedNote");

function unlockLearnMore() {
  learnSection.hidden = false;
  lockedNote.hidden = true;
  learnLink.classList.remove("locked");
  learnLink.title = "";
  // the explorer was drawn while it was hidden (with no width), so it has to be drawn again
  window.dispatchEvent(new Event("learn-unlocked"));
}

function lockLearnMore() {
  learnSection.hidden = true;
  lockedNote.hidden = false;
  learnLink.classList.add("locked");
  learnLink.title = LOCKED_TITLE;
}

// Opens "Learn more" and scrolls down to it
function openLearnMore() {
  unlockLearnMore();
  learnSection.scrollIntoView({ behavior: "smooth" });
}

// The link of the menu: while it is locked, it opens the section only if the journey is finished;
// if not, it takes the person back to the journey
learnLink.addEventListener("click", function (e) {
  if (learnLink.classList.contains("locked")) {
    e.preventDefault();
    if (journeyFinished) {
      openLearnMore();
    } else {
      document.getElementById("start").scrollIntoView({ behavior: "smooth" });
    }
  }
});


// ---------------------------------------------------------------------
// 6. NAVIGATION (Back / Next / progress dots)
// ---------------------------------------------------------------------
let current = 0;
const host = document.getElementById("jStep");

function refreshNav() {
  const step = steps[current];
  document.getElementById("jBack").style.visibility = (current === 0) ? "hidden" : "visible";
  const next = document.getElementById("jNext");
  next.style.visibility = (current === steps.length - 1) ? "hidden" : "visible";
  next.textContent = step.nextLabel || "Next";
  next.disabled = !step.canNext();
  let dots = "";
  for (let i = 0; i < steps.length; i++) {
    dots += '<i class="' + (i === current ? "on" : "") + '"></i>';
  }
  document.getElementById("jProgress").innerHTML = dots;
}

function goTo(n, moveFocus) {
  current = n;
  host.style.animation = "none";
  host.offsetHeight;                // (forces the browser to notice, so the slide animation starts again)
  host.style.animation = "";
  steps[current].render(host);
  refreshNav();
  if (moveFocus) {
    const title = host.querySelector("h2");
    if (title) { title.setAttribute("tabindex", "-1"); title.focus({ preventScroll: true }); }
  }
  if (current === steps.length - 1) {
    journeyFinished = true;
    if (learnSection.hidden) { learnLink.title = "Press “Explore more” (or click here) to open this section"; }
  }
}

// Somebody who has not had sex yet is not asked why: window 4 ("Why did you have sex for the first time?") is skipped
function nextIndex() {
  return (current === 3 && answers.firstTime === "notyet") ? 5 : current + 1;
}
function backIndex() {
  return (current === 5 && answers.firstTime === "notyet") ? 3 : current - 1;
}
document.getElementById("jNext").onclick = function () { if (steps[current].canNext()) { goTo(nextIndex(), true); } };
document.getElementById("jBack").onclick = function () { if (current > 0) { goTo(backIndex(), true); } };

goTo(0);

})();
