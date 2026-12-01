(function () {   // everything is wrapped in a function so this file's variables do not clash with tab2_first_time.js

/* =====================================================================
   HOW THIS FILE WORKS (tab 1: the main chart)

   1) The data comes from tab1_generations_data.js, which defines window.ENSSEX_DATA.
      (That file is built by data_prep/export_site_data.py.)
   2) The object S (the "state") remembers what the user selected:
      which indicator, sex, region and age.
   3) When the user touches a control, we change S and call render().
      render() erases the chart and draws it again from scratch using S.
   ===================================================================== */


// =====================================================================
// 1. DATA
// =====================================================================

// IND  = list of indicators (the questions we can show)
// DATA = one row per estimate. Each row is a list of 9 numbers:
//   row[0] = indicator (its position in the IND list: 0, 1, 2...)
//   row[1] = reference age (only for the "hito" milestones, 0 otherwise)
//   row[2] = generation (0 = all, 1 = born up to 1959, 2 = 1960s, ... 6 = 2000s)
//   row[3] = sex (0 = total, 1 = men, 2 = women)
//   row[4] = region (0 = all urban Chile, 1-16 = region code, see REGIONS)
//   row[5] = percent
//   row[6] = lower end of the 95 % confidence interval
//   row[7] = upper end of the 95 % confidence interval
//   row[8] = n = number of people surveyed behind the estimate
// Each indicator has a "kind":
//   "hito"        = milestone: % who had done something by a given age
//   "primera_vez" = how the first sexual intercourse was
//   "actitud"     = opinions and experiences
const IND = window.ENSSEX_DATA.ind;
const DATA = window.ENSSEX_DATA.rows;

// Names of the regions (the number is the region code used in the data)
const REGIONS = {
  1: "Tarapacá", 2: "Antofagasta", 3: "Atacama", 4: "Coquimbo", 5: "Valparaíso",
  6: "O'Higgins", 7: "Maule", 8: "Biobío", 9: "La Araucanía", 10: "Los Lagos",
  11: "Aysén", 12: "Magallanes", 13: "Metropolitana", 14: "Los Ríos",
  15: "Arica y Parinacota", 16: "Ñuble"
};

// Generation names (position 0 is not used) and their colors
const GENERATION_NAMES = ["All", "≤1959", "1960s", "1970s", "1980s", "1990s", "2000s"];
const GENERATION_COLORS = [null, "var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)"];

// Sex names and colors (0 = total, 1 = men, 2 = women)
const SEX_NAMES = ["Total", "Men", "Women"];
const SEX_COLORS = ["#44546a", "#2a9fd6", "#e86ea2"];

// Groups with fewer than MIN_N respondents are unreliable, so we do not draw them
const MIN_N = 30;

// Indicators that were asked of women only
const WOMEN_ONLY = ["hito_menarquia", "hito_primer_embarazo"];


// =====================================================================
// 2. LOOKING UP DATA
// =====================================================================

// Give each indicator its position (0, 1, 2...) so we can find it later
for (let i = 0; i < IND.length; i++) {
  IND[i].i = i;
}

// A "key" is a piece of text that identifies one estimate, for example "hito_primera_relacion|18|5|0|0"
function makeKey(indicatorId, age, generation, sex, region) {
  return indicatorId + "|" + age + "|" + generation + "|" + sex + "|" + region;
}

// lookup = a dictionary: key -> {pct, lo, hi, n}
// agesByIndicator = for each indicator, the list of reference ages that exist (the age slider uses it)
const lookup = new Map();
const agesByIndicator = {};

for (let i = 0; i < DATA.length; i++) {
  const row = DATA[i];
  const indicatorPosition = row[0];
  const age = row[1];
  const indicatorId = IND[indicatorPosition].id;

  const key = makeKey(indicatorId, age, row[2], row[3], row[4]);
  lookup.set(key, { pct: row[5], lo: row[6], hi: row[7], n: row[8] });

  if (age !== 0) {
    if (agesByIndicator[indicatorPosition] === undefined) {
      agesByIndicator[indicatorPosition] = [];
    }
    if (!agesByIndicator[indicatorPosition].includes(age)) {
      agesByIndicator[indicatorPosition].push(age);
    }
  }
}
for (const position in agesByIndicator) {
  agesByIndicator[position].sort(function (a, b) { return a - b; });
}

// getEstimate(...) returns {pct, lo, hi, n}, or undefined if that estimate does not exist
function getEstimate(indicatorId, age, generation, sex, region) {
  return lookup.get(makeKey(indicatorId, age || 0, generation, sex, region));
}


// =====================================================================
// 3. STATE (what the user has selected)
// =====================================================================

const S = {
  ind: 0,            // selected indicator (position in IND)
  sex: 0,            // 0 = total, 1 = men, 2 = women
  reg: 0,            // region (0 = all Chile)
  age: 18,           // reference age (only used by "hito" indicators)
  compare: false,    // true when men and women are shown side by side
  sel: [5, 6],       // the (up to two) highlighted generations
  only: false        // true = draw only the highlighted generations
};

function currentIndicator() {
  return IND[S.ind];
}

function isMilestone() {
  return currentIndicator().kind === "hito";
}

function isSelected(generation) {
  return S.sel.includes(generation);
}

// Reference ages available for the current indicator, from smallest to largest
function ageList() {
  return agesByIndicator[S.ind];
}

// Called when a generation is clicked. We keep at most 2 selected:
// clicking a selected one removes it (but never the last one);
// clicking a new one adds it, and if there are now 3 we drop the oldest pick.
function pickGeneration(generation) {
  if (isSelected(generation)) {
    if (S.sel.length > 1) {
      S.sel = S.sel.filter(function (g) { return g !== generation; });
    }
  } else {
    S.sel.push(generation);
    if (S.sel.length > 2) {
      S.sel.shift();
    }
  }
  render();
}


// =====================================================================
// 4. SMALL HELPERS
// =====================================================================

// $("id") is a shortcut for document.getElementById("id")
function $(id) {
  return document.getElementById(id);
}

// Number formatting: 1 decimal (12.3) and 0 decimals (12)
function oneDecimal(x) {
  return x.toFixed(1);
}
function noDecimals(x) {
  return Math.round(x).toString();
}

// el(tag, attributes, parent) creates an SVG element, sets its attributes and puts it inside the parent.
// All the charts (lines, circles, texts) are drawn with this function.
const SVG_NS = "http://www.w3.org/2000/svg";
function el(tag, attributes, parent) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const name in attributes) {
    element.setAttribute(name, attributes[name]);
  }
  if (parent) {
    parent.appendChild(element);
  }
  return element;
}

// Width of the chart: the width of its container (never less than 260)
function chartWidth(host) {
  return Math.max(host.clientWidth, 260);
}

// The tooltip is the dark box that follows the mouse
const tooltip = $("tip");

function showTip(mouseEvent, html) {
  tooltip.innerHTML = html;
  tooltip.style.opacity = 1;
  const left = Math.min(mouseEvent.clientX + 14, innerWidth - 270);   // keep it inside the window
  tooltip.style.left = left + "px";
  tooltip.style.top = (mouseEvent.clientY + 14) + "px";
}

function hideTip() {
  tooltip.style.opacity = 0;
}

// Text of the tooltip for one point: percentage, confidence interval and n
function pointTipHtml(label, estimate, color) {
  let html = "<b>" + label + "</b><br>";
  html += '<span class="sw" style="background:' + color + '"></span>';
  html += oneDecimal(estimate.pct) + " % ";
  html += '<span style="opacity:.7">(95 % CI: ' + oneDecimal(estimate.lo) + "–" + oneDecimal(estimate.hi) + ")</span><br>";
  html += '<span style="opacity:.7">n = ' + estimate.n.toLocaleString("en-US");
  if (estimate.n < MIN_N) {
    html += " · unreliable";
  }
  html += "</span>";
  return html;
}


// =====================================================================
// 5. TITLES
// =====================================================================

// What each milestone is about (used to write the chart title)
const MILESTONE_TEXT = {
  hito_primera_relacion: "had their first sexual intercourse",
  hito_primer_beso: "had their first romantic kiss",
  hito_menarquia: "had their first period",
  hito_primer_embarazo: "had their first pregnancy"
};

// The question number is the text in parentheses at the end of the label, for example "(Q60)".
// This function returns "Q60", or "" if there is none.
function questionNumber(label) {
  const open = label.lastIndexOf("(");
  const close = label.lastIndexOf(")");
  if (open === -1 || close < open) {
    return "";
  }
  return label.slice(open + 1, close);
}

function getTitle() {
  const d = currentIndicator();
  if (d.kind === "hito") {
    let title = "% of each generation that " + MILESTONE_TEXT[d.id] + " by age " + S.age;
    const q = questionNumber(d.label);
    if (q !== "") {
      title += " (" + q + ")";
    }
    return title;
  }
  return d.label;
}

function getSubtitle() {
  const d = currentIndicator();
  if (d.kind === "hito") {
    const olderThan = "(aged " + (S.age + 1) + " or more) are included.";
    if (d.id === "hito_primer_embarazo") {
      return "Asked of women only. Includes pregnancies that did not reach term; women who have never had sex count as not pregnant. Only women who have already completed that age " + olderThan;
    }
    return "Each line is a generation. Only people who have already completed that age " + olderThan;
  }
  if (d.kind === "primera_vez") {
    return "Asked about their first sexual intercourse. % by generation among people who have already had sex.";
  }
  return "% by generation, among people who answered the question.";
}


// =====================================================================
// 6. CONTROLS (menus, buttons, slider)
// =====================================================================

// buildControls() runs once when the page loads. It fills the menus and
// connects each control to a function that changes S and calls render().
function buildControls() {
  // Indicator menu: indicators are grouped (<optgroup>) by their "group" name
  const groups = {};
  for (let i = 0; i < IND.length; i++) {
    const d = IND[i];
    if (groups[d.group] === undefined) {
      groups[d.group] = [];
    }
    groups[d.group].push(d);
  }
  let indicatorHtml = "";
  for (const groupName in groups) {
    indicatorHtml += '<optgroup label="' + groupName + '">';
    for (let i = 0; i < groups[groupName].length; i++) {
      const d = groups[groupName][i];
      indicatorHtml += '<option value="' + d.i + '">' + d.label + "</option>";
    }
    indicatorHtml += "</optgroup>";
  }
  $("ind").innerHTML = indicatorHtml;
  $("ind").value = S.ind;

  // Region menu
  let regionHtml = '<option value="0">All urban Chile</option>';
  for (const code in REGIONS) {
    regionHtml += '<option value="' + code + '">' + REGIONS[code] + "</option>";
  }
  $("reg").innerHTML = regionHtml;

  // Sex buttons: Total, Men, Women, Compare (the number is data-i)
  const sexButtons = ["Total", "Men", "Women", "Compare"];
  let sexHtml = "";
  for (let i = 0; i < sexButtons.length; i++) {
    sexHtml += '<button data-i="' + i + '">' + sexButtons[i] + "</button>";
  }
  $("sexSeg").innerHTML = sexHtml;

  // Generation buttons ("chips"): one per generation, with a colored dot
  let chipsHtml = "";
  for (let g = 1; g < GENERATION_NAMES.length; g++) {
    chipsHtml += '<button class="chip" data-c="' + g + '"><i style="background:' + GENERATION_COLORS[g] + '"></i>' + GENERATION_NAMES[g] + "</button>";
  }
  $("chips").innerHTML = chipsHtml;

  // What happens when the user touches each control
  $("ind").onchange = function (event) {
    S.ind = Number(event.target.value);
    fixAgeRange();
    render();
  };

  $("reg").onchange = function (event) {
    S.reg = Number(event.target.value);
    render();
  };

  $("sexSeg").onclick = function (event) {
    const button = event.target.closest("button");
    if (!button || button.disabled) {
      return;
    }
    const i = Number(button.dataset.i);
    if (i === 3) {
      S.compare = true;
      S.sex = 0;
    } else {
      S.compare = false;
      S.sex = i;
    }
    render();
  };

  $("age").oninput = function (event) {
    S.age = Number(event.target.value);
    render();
  };

  $("chips").onclick = function (event) {
    const chip = event.target.closest(".chip");
    if (chip) {
      pickGeneration(Number(chip.dataset.c));
    }
  };

  $("only").onchange = function (event) {
    S.only = event.target.checked;
    render();
  };
}

// Sets the age slider range for the selected indicator
// (for example, first pregnancy goes from 14 to 30 years).
function fixAgeRange() {
  if (!isMilestone()) {
    return;
  }
  const ages = ageList();
  const lowest = ages[0];
  const highest = ages[ages.length - 1];

  $("age").min = lowest;
  $("age").max = highest;
  $("age").step = 1;

  // If the current age is outside the new range, go back to 18 (or the closest allowed age)
  if (S.age < lowest || S.age > highest) {
    S.age = Math.min(Math.max(18, lowest), highest);
  }
}

// Makes the controls on the screen match the state S. It also applies two rules:
//  - women-only indicators: sex is fixed to "Women" and the sex buttons are disabled
//  - when a region is selected: only the total is shown (too few cases to split further)
// The age slider is hidden when the indicator is not a milestone.
function syncControls() {
  const womenOnly = WOMEN_ONLY.includes(currentIndicator().id);
  const regionSelected = S.reg !== 0;

  $("ageCtl").style.display = isMilestone() ? "" : "none";
  $("ageVal").textContent = S.age + " years";
  $("age").value = S.age;

  let hint = "";
  if (womenOnly) {
    S.sex = 2;
    S.compare = false;
    hint = "Asked of women only";
  } else if (regionSelected) {
    S.sex = 0;
    S.compare = false;
    hint = "Regional view shows Total only";
  }
  $("sexHint").textContent = hint;

  // Highlight the active sex button and disable the ones that are not allowed
  const sexButtons = $("sexSeg").children;
  for (let i = 0; i < sexButtons.length; i++) {
    const isActive = S.compare ? (i === 3) : (i === S.sex);
    sexButtons[i].classList.toggle("on", isActive);
    if (womenOnly) {
      sexButtons[i].disabled = true;
    } else {
      sexButtons[i].disabled = regionSelected && i > 0;
    }
  }

  // Highlight the selected generation buttons
  const chips = $("chips").children;
  for (let i = 0; i < chips.length; i++) {
    chips[i].classList.toggle("on", isSelected(Number(chips[i].dataset.c)));
  }

  $("only").checked = S.only;
}


// =====================================================================
// 7. DRAWING
// =====================================================================

// render() is the main function. It updates the controls and the titles,
// erases the previous chart and draws the new one:
//  - milestones     -> drawMilestoneChart (one line per generation across ages)
//                      with "Compare" it draws two charts, one for men and one for women
//  - everything else -> drawDotChart (one dot per generation with its confidence interval)
function render() {
  syncControls();

  $("mainTitle").textContent = getTitle();
  $("mainSub").textContent = getSubtitle();
  $("legend").innerHTML = "";

  const box = $("mainChart");
  box.innerHTML = "";

  if (isMilestone()) {
    if (S.compare) {
      // Two boxes side by side: #p1 for men and #p2 for women
      let html = '<div class="multi">';
      for (let sex = 1; sex <= 2; sex++) {
        html += "<div><h3>" + SEX_NAMES[sex] + '</h3><div id="p' + sex + '"></div></div>';
      }
      html += "</div>";
      box.innerHTML = html;
      drawMilestoneChart($("p1"), 1);
      drawMilestoneChart($("p2"), 2);
    } else {
      drawMilestoneChart(box, S.sex);
    }
  } else {
    drawDotChart(box);
  }
}

// Small text used for the axis numbers
const AXIS_STYLE = "font-size:11.5px;fill:#8a93a3";

// ---------------------------------------------------------------------
// Line chart for milestones.
//   X axis = age. Y axis = % who had reached the milestone by that age.
//   One line per generation.
// Only people who have completed that age are counted (this is done earlier, in Python).
// ---------------------------------------------------------------------
function drawMilestoneChart(host, sex) {
  const ages = ageList();
  const firstAge = ages[0];
  const lastAge = ages[ages.length - 1];

  // Size of the chart and margins (left, right, top, bottom)
  const width = chartWidth(host);
  const height = S.compare ? 300 : 380;
  const marginLeft = 40;
  const marginRight = S.compare ? 10 : 62;
  const marginTop = 12;
  const marginBottom = 34;
  const innerWidth = width - marginLeft - marginRight;
  const innerHeight = height - marginTop - marginBottom;

  // Two "scales": they turn an age or a percentage into a position on the screen
  function xOf(age) {
    return marginLeft + (age - firstAge) / (lastAge - firstAge) * innerWidth;
  }
  function yOf(percent) {
    return marginTop + (1 - percent / 100) * innerHeight;
  }

  const svg = el("svg", { viewBox: "0 0 " + width + " " + height, height: height });
  host.appendChild(svg);

  // Horizontal grid lines and the % numbers on the left
  const percents = [0, 25, 50, 75, 100];
  for (let i = 0; i < percents.length; i++) {
    const p = percents[i];
    el("line", { x1: marginLeft, x2: width - marginRight, y1: yOf(p), y2: yOf(p), class: "gridline" }, svg);
    const label = el("text", { x: marginLeft - 8, y: yOf(p) + 4, "text-anchor": "end", class: "axis" }, svg);
    label.textContent = p + "%";
    label.setAttribute("style", AXIS_STYLE);
  }

  // Ages along the bottom (every second age when two charts are side by side, to save space)
  const step = S.compare ? 2 : 1;
  for (let i = 0; i < ages.length; i += step) {
    const label = el("text", { x: xOf(ages[i]), y: height - 12, "text-anchor": "middle" }, svg);
    label.textContent = ages[i];
    label.setAttribute("style", AXIS_STYLE);
  }

  // Dashed vertical line at the reference age chosen with the slider
  el("line", {
    x1: xOf(S.age), x2: xOf(S.age), y1: marginTop, y2: marginTop + innerHeight,
    stroke: "#44546a", "stroke-dasharray": "3 3", "stroke-width": 1
  }, svg);

  // One line per generation. Highlighted generations are thicker and have a dot at the end.
  const endLabels = [];   // the names written at the end of each line
  for (let generation = 1; generation <= 6; generation++) {

    // points = one point per age, skipping the ones with fewer than MIN_N people
    const points = [];
    for (let i = 0; i < ages.length; i++) {
      const estimate = getEstimate(currentIndicator().id, ages[i], generation, sex, S.reg);
      if (estimate && estimate.n >= MIN_N) {
        points.push({ age: ages[i], estimate: estimate });
      }
    }
    if (points.length === 0) {
      continue;   // nothing to draw for this generation
    }
    if (S.only && !isSelected(generation)) {
      continue;   // the user asked to see only the highlighted generations
    }

    const highlighted = isSelected(generation);

    // The path is a list of commands: "M x y" = move to the start, "L x y" = draw a line to this point
    let path = "";
    for (let i = 0; i < points.length; i++) {
      const command = (i === 0) ? "M" : "L";
      path += command + xOf(points[i].age) + " " + yOf(points[i].estimate.pct);
    }
    el("path", {
      d: path, fill: "none", stroke: GENERATION_COLORS[generation],
      "stroke-width": highlighted ? 3.5 : 2, opacity: highlighted ? 1 : 0.8,
      "stroke-linejoin": "round", "stroke-linecap": "round"
    }, svg);

    const lastPoint = points[points.length - 1];
    if (highlighted) {
      el("circle", {
        cx: xOf(lastPoint.age), cy: yOf(lastPoint.estimate.pct), r: 4.5,
        fill: GENERATION_COLORS[generation], stroke: "#fff", "stroke-width": 2
      }, svg);
    }
    endLabels.push({ generation: generation, y: yOf(lastPoint.estimate.pct) });
  }

  // Names at the end of each line (instead of a legend).
  // We sort them from top to bottom and push down the ones that would overlap.
  if (!S.compare) {
    endLabels.sort(function (a, b) { return a.y - b.y; });
    for (let i = 1; i < endLabels.length; i++) {
      if (endLabels[i].y - endLabels[i - 1].y < 14) {
        endLabels[i].y = endLabels[i - 1].y + 14;
      }
    }
    for (let i = 0; i < endLabels.length; i++) {
      const g = endLabels[i].generation;
      const text = el("text", { x: width - marginRight + 8, y: endLabels[i].y + 4 }, svg);
      text.textContent = GENERATION_NAMES[g];
      text.setAttribute("style", "font-size:12px;fill:#44546a;font-weight:" + (isSelected(g) ? 700 : 400));
      text.style.cursor = "pointer";
      text.onclick = function () { pickGeneration(g); };
    }
  }

  // Invisible vertical strips over each age.
  // Hovering a strip shows a tooltip with all generations; clicking it sets that age.
  const stripWidth = innerWidth / (ages.length - 1);
  for (let i = 0; i < ages.length; i++) {
    const age = ages[i];
    const strip = el("rect", {
      x: xOf(age) - stripWidth / 2, y: marginTop, width: stripWidth, height: innerHeight, fill: "transparent"
    }, svg);
    strip.style.cursor = "pointer";

    strip.onmousemove = function (event) {
      let html = "<b>At age " + age + "</b>";
      for (let generation = 1; generation <= 6; generation++) {
        const estimate = getEstimate(currentIndicator().id, age, generation, sex, S.reg);
        if (estimate && estimate.n >= MIN_N) {
          html += '<br><span class="sw" style="background:' + GENERATION_COLORS[generation] + '"></span>';
          html += GENERATION_NAMES[generation] + ": <b>" + oneDecimal(estimate.pct) + " %</b>";
        }
      }
      showTip(event, html);
    };
    strip.onmouseleave = hideTip;
    strip.onclick = function () {
      S.age = age;
      render();
    };
  }
}

// ---------------------------------------------------------------------
// Dot chart for indicators that do not have an age.
//   X axis = generation. Y axis = %.
//   Each dot has a bar with its 95 % confidence interval
//   (a longer bar = more uncertainty, usually because fewer people were surveyed).
// ---------------------------------------------------------------------
function drawDotChart(host) {
  // Which sexes to draw: one (the selected one) or two (men and women, when Compare is on)
  const sexes = S.compare ? [1, 2] : [S.sex];

  const width = chartWidth(host);
  const height = 360;
  const marginLeft = 40;
  const marginRight = 20;
  const marginTop = 14;
  const marginBottom = 50;
  const innerWidth = width - marginLeft - marginRight;
  const innerHeight = height - marginTop - marginBottom;

  // The chart has 6 columns (one per generation). columnWidth = width of one column.
  const columnWidth = innerWidth / 6;
  function xOf(generation) {   // center of the column of this generation
    return marginLeft + columnWidth * (generation - 0.5);
  }
  function yOf(percent) {
    return marginTop + (1 - percent / 100) * innerHeight;
  }

  // With Compare, a small legend tells which color is men and which is women
  if (S.compare) {
    let legend = '<div class="legend">';
    for (let sex = 1; sex <= 2; sex++) {
      legend += '<span><i style="background:' + SEX_COLORS[sex] + '"></i>' + SEX_NAMES[sex] + "</span>";
    }
    legend += "</div>";
    $("legend").innerHTML = legend;
  }

  const svg = el("svg", { viewBox: "0 0 " + width + " " + height, height: height });
  host.appendChild(svg);

  // Lilac background behind the highlighted generations
  for (let i = 0; i < S.sel.length; i++) {
    el("rect", {
      x: marginLeft + columnWidth * (S.sel[i] - 1), y: marginTop,
      width: columnWidth, height: innerHeight, fill: "#f1e6f9", rx: 8
    }, svg);
  }

  // Horizontal grid lines and the % numbers on the left
  const percents = [0, 25, 50, 75, 100];
  for (let i = 0; i < percents.length; i++) {
    const p = percents[i];
    el("line", { x1: marginLeft, x2: width - marginRight, y1: yOf(p), y2: yOf(p), class: "gridline" }, svg);
    const label = el("text", { x: marginLeft - 8, y: yOf(p) + 4, "text-anchor": "end" }, svg);
    label.textContent = p + "%";
    label.setAttribute("style", AXIS_STYLE);
  }

  // Generation names along the bottom (click one to highlight it)
  for (let g = 1; g <= 6; g++) {
    const label = el("text", { x: xOf(g), y: height - 28, "text-anchor": "middle" }, svg);
    label.textContent = GENERATION_NAMES[g];
    const weight = isSelected(g) ? 700 : 400;
    const opacity = (S.only && !isSelected(g)) ? 0.35 : 1;
    label.setAttribute("style", "font-size:12.5px;fill:#44546a;font-weight:" + weight + ";opacity:" + opacity + ";cursor:pointer");
    label.onclick = function () { pickGeneration(g); };
  }
  const axisTitle = el("text", { x: marginLeft + innerWidth / 2, y: height - 4, "text-anchor": "middle" }, svg);
  axisTitle.textContent = "Generation (decade of birth)";
  axisTitle.setAttribute("style", "font-size:11px;fill:#8a93a3");

  // Draw one line of dots for each sex
  for (let s = 0; s < sexes.length; s++) {
    const sex = sexes[s];
    const color = SEX_COLORS[sex];

    // With Compare, men are shifted a little to the left and women to the right so they do not overlap
    let shift = 0;
    if (S.compare) {
      shift = (s === 0) ? -9 : 9;
    }

    // points = one point per generation (skipping n < MIN_N and, if requested, the non-highlighted generations)
    const points = [];
    for (let generation = 1; generation <= 6; generation++) {
      const estimate = getEstimate(currentIndicator().id, 0, generation, sex, S.reg);
      const reliable = estimate && estimate.n >= MIN_N;
      const wanted = !S.only || isSelected(generation);
      if (reliable && wanted) {
        points.push({ generation: generation, estimate: estimate });
      }
    }

    // The line that joins the dots
    let path = "";
    for (let i = 0; i < points.length; i++) {
      const command = (i === 0) ? "M" : "L";
      path += command + (xOf(points[i].generation) + shift) + " " + yOf(points[i].estimate.pct);
    }
    const lineAttributes = {
      d: path, fill: "none", stroke: color, "stroke-width": 2.25, "stroke-linejoin": "round"
    };
    if (S.compare && sex === 1) {
      lineAttributes["stroke-dasharray"] = "6 4";   // men get a dashed line
    }
    el("path", lineAttributes, svg);

    // For each point: the confidence interval bar, the dot, and an invisible bigger circle for the mouse
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      const generation = point.generation;
      const estimate = point.estimate;
      const cx = xOf(generation) + shift;

      el("line", {
        x1: cx, x2: cx, y1: yOf(estimate.lo), y2: yOf(estimate.hi),
        stroke: color, "stroke-width": 1.5, opacity: 0.6
      }, svg);
      el("circle", {
        cx: cx, cy: yOf(estimate.pct), r: isSelected(generation) ? 6 : 4.5,
        fill: color, stroke: "#fff", "stroke-width": 2
      }, svg);

      const hitArea = el("circle", { cx: cx, cy: yOf(estimate.pct), r: 14, fill: "transparent" }, svg);
      hitArea.style.cursor = "pointer";

      let tipLabel = GENERATION_NAMES[generation];
      if (S.compare) {
        tipLabel += " · " + SEX_NAMES[sex];
      }
      hitArea.onmousemove = function (event) {
        showTip(event, pointTipHtml(tipLabel, estimate, color));
      };
      hitArea.onmouseleave = hideTip;
      hitArea.onclick = function () { pickGeneration(generation); };
    }

    // Write the percentage above the last dot of the line
    if (points.length > 0) {
      const lastPoint = points[points.length - 1];
      const text = el("text", {
        x: xOf(lastPoint.generation) + shift, y: yOf(lastPoint.estimate.pct) - 12, "text-anchor": "middle"
      }, svg);
      text.textContent = noDecimals(lastPoint.estimate.pct) + " %";
      text.setAttribute("style", "font-size:12px;font-weight:600;fill:#44546a");
    }
  }
}


// =====================================================================
// 8. START THE PAGE
// =====================================================================

buildControls();
fixAgeRange();
render();

// Redraw when the window is resized. The timer waits until the user stops resizing
// (otherwise it would redraw on every single pixel).
let resizeTimer;
addEventListener("resize", function () {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(render, 120);
});


// =====================================================================
// 9. TABS
// =====================================================================

// Each button in #tabs has data-view="main" or "first".
// Clicking it shows that view (#view-main or #view-first) and hides the other one.
// A page address ending in #first opens the second tab.
function showView(viewName) {
  const buttons = document.querySelectorAll("#tabs button");
  for (let i = 0; i < buttons.length; i++) {
    buttons[i].classList.toggle("on", buttons[i].dataset.view === viewName);
  }
  $("view-main").hidden = (viewName !== "main");
  $("view-first").hidden = (viewName !== "first");
  hideTip();
  if (viewName === "main") {
    render();   // redraw when coming back, in case the window width changed
  }
}

$("tabs").onclick = function (event) {
  const button = event.target.closest("button");
  if (button) {
    showView(button.dataset.view);
  }
};

if (location.hash === "#first") {
  showView("first");
}

})();
