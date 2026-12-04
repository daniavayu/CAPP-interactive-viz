(function () {   // everything is wrapped in a function so this file's variables do not clash with first_time.js

/* =====================================================================
   HOW THIS FILE WORKS (sections "Start here" and "Learn more")

   1) The data comes from generations_data.js, which defines window.ENSSEX_DATA.
      (That file is built by data_prep/export_site_data.py.)
   2) There are TWO charts on the page, and both are drawn with the same functions:
        - the story chart  (section "Start here"): fixed, with no menus
        - the explorer     (section "Learn more"): the user chooses everything
      Each chart has its own "state" (what is selected) and its own "view"
      (where to draw it and whether the user can click on it).
   3) When something changes, we update the state and draw the chart again from scratch.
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
// 3. STATE AND VIEWS
// =====================================================================

// A "state" says what a chart shows. Every chart has its own state:
//   ind     = selected indicator (position in IND)
//   sex     = 0 = total, 1 = men, 2 = women
//   reg     = region (0 = all Chile)
//   age     = reference age (only used by "hito" indicators)
//   compare = true when men and women are shown side by side
//   sel     = the (up to two) highlighted generations
//   only    = true = draw only the highlighted generations
function newState() {
  return { ind: 0, sex: 0, reg: 0, age: 18, compare: false, sel: [5, 6], only: false };
}

// A "view" says where and how a chart is drawn:
//   st          = the state of that chart
//   legend      = the element where the small legend (men / women) goes
//   interactive = true if the user can click on the chart to change it
//   redraw      = the function that draws the chart again
// The functions below receive a view, so they work for both charts.
const explorerState = newState();
const explorerView = {
  st: explorerState,
  legend: document.getElementById("legend"),
  interactive: true,
  redraw: function () { renderExplorer(); }
};
const storyView = {
  st: newState(),
  legend: document.getElementById("storyLegend"),
  interactive: false,
  redraw: function () { renderStoryChart(); }
};

// Small questions about a state
function currentIndicator(st) {
  return IND[st.ind];
}
function isMilestone(st) {
  return currentIndicator(st).kind === "hito";
}
function isSelected(st, generation) {
  return st.sel.includes(generation);
}
// Reference ages available for the indicator of this state, from smallest to largest
function ageList(st) {
  return agesByIndicator[st.ind];
}

// Called when a generation is clicked (only in interactive charts). We keep at most 2 selected:
// clicking a selected one removes it (but never the last one);
// clicking a new one adds it, and if there are now 3 we drop the oldest pick.
function pickGeneration(view, generation) {
  const st = view.st;
  if (isSelected(st, generation)) {
    if (st.sel.length > 1) {
      st.sel = st.sel.filter(function (g) { return g !== generation; });
    }
  } else {
    st.sel.push(generation);
    if (st.sel.length > 2) {
      st.sel.shift();
    }
  }
  view.redraw();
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

function getTitle(st) {
  const d = currentIndicator(st);
  if (d.kind === "hito") {
    let title = "% of each generation that " + MILESTONE_TEXT[d.id] + " by age " + st.age;
    const q = questionNumber(d.label);
    if (q !== "") {
      title += " (" + q + ")";
    }
    return title;
  }
  return d.label;
}

function getSubtitle(st) {
  const d = currentIndicator(st);
  if (d.kind === "hito") {
    const olderThan = "(aged " + (st.age + 1) + " or more) are included.";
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
// 6. DRAWING (used by both charts)
// =====================================================================

// Small text used for the axis numbers
const AXIS_STYLE = "font-size:11.5px;fill:#8a93a3";

// drawChart(view, box) erases the box and draws the chart of the view inside it:
//  - milestones      -> drawMilestoneChart (one line per generation across ages)
//                       with "Compare" it draws two charts, one for men and one for women
//  - everything else -> drawDotChart (one dot per generation with its confidence interval)
function drawChart(view, box) {
  const st = view.st;
  view.legend.innerHTML = "";
  box.innerHTML = "";

  if (isMilestone(st)) {
    if (st.compare) {
      // Two boxes side by side: one for men and one for women
      const wrapper = document.createElement("div");
      wrapper.className = "multi";
      box.appendChild(wrapper);
      const hosts = [];
      for (let sex = 1; sex <= 2; sex++) {
        const column = document.createElement("div");
        const heading = document.createElement("h3");
        heading.textContent = SEX_NAMES[sex];
        const host = document.createElement("div");
        column.appendChild(heading);
        column.appendChild(host);
        wrapper.appendChild(column);
        hosts.push(host);
      }
      drawMilestoneChart(hosts[0], view, 1);
      drawMilestoneChart(hosts[1], view, 2);
    } else {
      drawMilestoneChart(box, view, st.sex);
    }
  } else {
    drawDotChart(box, view);
  }
}

// ---------------------------------------------------------------------
// Line chart for milestones.
//   X axis = age. Y axis = % who had reached the milestone by that age.
//   One line per generation.
// Only people who have completed that age are counted (this is done earlier, in Python).
// ---------------------------------------------------------------------
function drawMilestoneChart(host, view, sex) {
  const st = view.st;
  const ages = ageList(st);
  const firstAge = ages[0];
  const lastAge = ages[ages.length - 1];

  // Size of the chart and margins (left, right, top, bottom)
  const width = chartWidth(host);
  const height = st.compare ? 300 : 380;
  const marginLeft = 40;
  const marginRight = st.compare ? 10 : 62;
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
  const step = st.compare ? 2 : 1;
  for (let i = 0; i < ages.length; i += step) {
    const label = el("text", { x: xOf(ages[i]), y: height - 12, "text-anchor": "middle" }, svg);
    label.textContent = ages[i];
    label.setAttribute("style", AXIS_STYLE);
  }

  // Dashed vertical line at the reference age
  el("line", {
    x1: xOf(st.age), x2: xOf(st.age), y1: marginTop, y2: marginTop + innerHeight,
    stroke: "#44546a", "stroke-dasharray": "3 3", "stroke-width": 1
  }, svg);

  // One line per generation. Highlighted generations are thicker and have a dot at the end.
  const endLabels = [];   // the names written at the end of each line
  for (let generation = 1; generation <= 6; generation++) {

    // points = one point per age, skipping the ones with fewer than MIN_N people
    const points = [];
    for (let i = 0; i < ages.length; i++) {
      const estimate = getEstimate(currentIndicator(st).id, ages[i], generation, sex, st.reg);
      if (estimate && estimate.n >= MIN_N) {
        points.push({ age: ages[i], estimate: estimate });
      }
    }
    if (points.length === 0) {
      continue;   // nothing to draw for this generation
    }
    if (st.only && !isSelected(st, generation)) {
      continue;   // the user asked to see only the highlighted generations
    }

    const highlighted = isSelected(st, generation);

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
  if (!st.compare) {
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
      text.setAttribute("style", "font-size:12px;fill:#44546a;font-weight:" + (isSelected(st, g) ? 700 : 400));
      if (view.interactive) {
        text.style.cursor = "pointer";
        text.onclick = function () { pickGeneration(view, g); };
      }
    }
  }

  // Invisible vertical strips over each age.
  // Hovering a strip shows a tooltip with all generations; clicking it sets that age (interactive charts only).
  const stripWidth = innerWidth / (ages.length - 1);
  for (let i = 0; i < ages.length; i++) {
    const age = ages[i];
    const strip = el("rect", {
      x: xOf(age) - stripWidth / 2, y: marginTop, width: stripWidth, height: innerHeight, fill: "transparent"
    }, svg);

    strip.onmousemove = function (event) {
      let html = "<b>At age " + age + "</b>";
      for (let generation = 1; generation <= 6; generation++) {
        const estimate = getEstimate(currentIndicator(st).id, age, generation, sex, st.reg);
        if (estimate && estimate.n >= MIN_N) {
          html += '<br><span class="sw" style="background:' + GENERATION_COLORS[generation] + '"></span>';
          html += GENERATION_NAMES[generation] + ": <b>" + oneDecimal(estimate.pct) + " %</b>";
        }
      }
      showTip(event, html);
    };
    strip.onmouseleave = hideTip;
    if (view.interactive) {
      strip.style.cursor = "pointer";
      strip.onclick = function () {
        st.age = age;
        view.redraw();
      };
    }
  }
}

// ---------------------------------------------------------------------
// Dot chart for indicators that do not have an age.
//   X axis = generation. Y axis = %.
//   Each dot has a bar with its 95 % confidence interval
//   (a longer bar = more uncertainty, usually because fewer people were surveyed).
// ---------------------------------------------------------------------
function drawDotChart(host, view) {
  const st = view.st;

  // Which sexes to draw: one (the selected one) or two (men and women, when Compare is on)
  const sexes = st.compare ? [1, 2] : [st.sex];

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
  if (st.compare) {
    let legend = '<div class="legend">';
    for (let sex = 1; sex <= 2; sex++) {
      legend += '<span><i style="background:' + SEX_COLORS[sex] + '"></i>' + SEX_NAMES[sex] + "</span>";
    }
    legend += "</div>";
    view.legend.innerHTML = legend;
  }

  const svg = el("svg", { viewBox: "0 0 " + width + " " + height, height: height });
  host.appendChild(svg);

  // Lilac background behind the highlighted generations
  for (let i = 0; i < st.sel.length; i++) {
    el("rect", {
      x: marginLeft + columnWidth * (st.sel[i] - 1), y: marginTop,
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

  // Generation names along the bottom (in interactive charts, click one to highlight it)
  for (let g = 1; g <= 6; g++) {
    const label = el("text", { x: xOf(g), y: height - 28, "text-anchor": "middle" }, svg);
    label.textContent = GENERATION_NAMES[g];
    const weight = isSelected(st, g) ? 700 : 400;
    const opacity = (st.only && !isSelected(st, g)) ? 0.35 : 1;
    let style = "font-size:12.5px;fill:#44546a;font-weight:" + weight + ";opacity:" + opacity;
    if (view.interactive) {
      style += ";cursor:pointer";
      label.onclick = function () { pickGeneration(view, g); };
    }
    label.setAttribute("style", style);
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
    if (st.compare) {
      shift = (s === 0) ? -9 : 9;
    }

    // points = one point per generation (skipping n < MIN_N and, if requested, the non-highlighted generations)
    const points = [];
    for (let generation = 1; generation <= 6; generation++) {
      const estimate = getEstimate(currentIndicator(st).id, 0, generation, sex, st.reg);
      const reliable = estimate && estimate.n >= MIN_N;
      const wanted = !st.only || isSelected(st, generation);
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
    if (st.compare && sex === 1) {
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
        cx: cx, cy: yOf(estimate.pct), r: isSelected(st, generation) ? 6 : 4.5,
        fill: color, stroke: "#fff", "stroke-width": 2
      }, svg);

      const hitArea = el("circle", { cx: cx, cy: yOf(estimate.pct), r: 14, fill: "transparent" }, svg);

      let tipLabel = GENERATION_NAMES[generation];
      if (st.compare) {
        tipLabel += " · " + SEX_NAMES[sex];
      }
      hitArea.onmousemove = function (event) {
        showTip(event, pointTipHtml(tipLabel, estimate, color));
      };
      hitArea.onmouseleave = hideTip;
      if (view.interactive) {
        hitArea.style.cursor = "pointer";
        hitArea.onclick = function () { pickGeneration(view, generation); };
      }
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
// 7. SECTION "LEARN MORE" (the explorer)
// =====================================================================

// buildControls() runs once when the page loads. It fills the menus and
// connects each control to a function that changes the explorer state and draws it again.
function buildControls() {
  const st = explorerState;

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
  $("ind").value = st.ind;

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
    st.ind = Number(event.target.value);
    fixAgeRange();
    renderExplorer();
  };

  $("reg").onchange = function (event) {
    st.reg = Number(event.target.value);
    renderExplorer();
  };

  $("sexSeg").onclick = function (event) {
    const button = event.target.closest("button");
    if (!button || button.disabled) {
      return;
    }
    const i = Number(button.dataset.i);
    if (i === 3) {
      st.compare = true;
      st.sex = 0;
    } else {
      st.compare = false;
      st.sex = i;
    }
    renderExplorer();
  };

  $("age").oninput = function (event) {
    st.age = Number(event.target.value);
    renderExplorer();
  };

  $("chips").onclick = function (event) {
    const chip = event.target.closest(".chip");
    if (chip) {
      pickGeneration(explorerView, Number(chip.dataset.c));
    }
  };

  $("only").onchange = function (event) {
    st.only = event.target.checked;
    renderExplorer();
  };
}

// Sets the age slider range for the selected indicator
// (for example, first pregnancy goes from 14 to 30 years).
function fixAgeRange() {
  const st = explorerState;
  if (!isMilestone(st)) {
    return;
  }
  const ages = ageList(st);
  const lowest = ages[0];
  const highest = ages[ages.length - 1];

  $("age").min = lowest;
  $("age").max = highest;
  $("age").step = 1;

  // If the current age is outside the new range, go back to 18 (or the closest allowed age)
  if (st.age < lowest || st.age > highest) {
    st.age = Math.min(Math.max(18, lowest), highest);
  }
}

// Makes the controls on the screen match the explorer state. It also applies two rules:
//  - women-only indicators: sex is fixed to "Women" and the sex buttons are disabled
//  - when a region is selected: only the total is shown (too few cases to split further)
// The age slider is hidden when the indicator is not a milestone.
function syncControls() {
  const st = explorerState;
  const womenOnly = WOMEN_ONLY.includes(currentIndicator(st).id);
  const regionSelected = st.reg !== 0;

  $("ageCtl").style.display = isMilestone(st) ? "" : "none";
  $("ageVal").textContent = st.age + " years";
  $("age").value = st.age;

  let hint = "";
  if (womenOnly) {
    st.sex = 2;
    st.compare = false;
    hint = "Asked of women only";
  } else if (regionSelected) {
    st.sex = 0;
    st.compare = false;
    hint = "Regional view shows Total only";
  }
  $("sexHint").textContent = hint;

  // Highlight the active sex button and disable the ones that are not allowed
  const sexButtons = $("sexSeg").children;
  for (let i = 0; i < sexButtons.length; i++) {
    const isActive = st.compare ? (i === 3) : (i === st.sex);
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
    chips[i].classList.toggle("on", isSelected(st, Number(chips[i].dataset.c)));
  }

  $("only").checked = st.only;
}

// Draws the explorer: updates the controls and the titles, and draws the chart
function renderExplorer() {
  syncControls();
  $("mainTitle").textContent = getTitle(explorerState);
  $("mainSub").textContent = getSubtitle(explorerState);
  drawChart(explorerView, $("mainChart"));
}


// =====================================================================
// 8. SECTION "START HERE" (the stories)
// =====================================================================

// Each story is a ready-made chart plus a short text:
//   act       = the group it belongs to (the stories go from "what we were taught" to "what we think today")
//   title     = text of the button
//   indicator = id of the indicator to show
//   compare   = true to show men and women side by side
//   age       = reference age (only for milestones)
//   text()    = a sentence that describes what the chart shows. The numbers are read from the data,
//               so they always match the chart.
//   question  = a question to start a conversation
// The generations 1 and 6 (born up to 1959, and born in the 2000s) are highlighted in every story.
const STORY_GENERATIONS = [1, 6];

// Percentage (rounded) of one estimate for all of urban Chile
function roundedPercent(indicatorId, age, generation, sex) {
  return Math.round(getEstimate(indicatorId, age, generation, sex, 0).pct);
}

const STORIES = [
  {
    act: "What we were taught",
    title: "Sex education at school",
    indicator: "educ_sexual_media",
    compare: false,
    age: 0,
    text: function () {
      const id = "educ_sexual_media";
      return "Among people born up to 1959, " + roundedPercent(id, 0, 1, 0) + " % say they received sex education in secondary school. " +
        "Among those born in the 2000s, " + roundedPercent(id, 0, 6, 0) + " %.";
    },
    question: "Did anyone talk to you about sex, at school or at home? What would you have liked to hear?"
  },
  {
    act: "What we were taught",
    title: "Condom at the first time",
    indicator: "primera_condon",
    compare: false,
    age: 0,
    text: function () {
      const id = "primera_condon";
      return "Among people born up to 1959, " + roundedPercent(id, 0, 1, 0) + " % used a condom the first time they had sex. " +
        "Among those born in the 2000s, " + roundedPercent(id, 0, 6, 0) + " %.";
    },
    question: "Is it easier to talk about protection today than it was for your parents?"
  },
  {
    act: "What we lived",
    title: "First sex by age 18, men and women",
    indicator: "hito_primera_relacion",
    compare: true,
    age: 18,
    text: function () {
      const id = "hito_primera_relacion";
      return "By age 18, among people born up to 1959, " + roundedPercent(id, 18, 1, 1) + " % of men and " + roundedPercent(id, 18, 1, 2) + " % of women had already had sex. " +
        "Among those born in the 2000s: " + roundedPercent(id, 18, 6, 1) + " % of men and " + roundedPercent(id, 18, 6, 2) + " % of women.";
    },
    question: "Were boys and girls expected to live their first time differently in your family?"
  },
  {
    act: "What we think today",
    title: "Accepting a gay, lesbian or bisexual child",
    indicator: "hijo_lgb_acepta",
    compare: false,
    age: 0,
    text: function () {
      const id = "hijo_lgb_acepta";
      const transId = "hijo_trans_acepta";
      return "Among people born up to 1959, " + roundedPercent(id, 0, 1, 0) + " % say they would accept a gay, lesbian or bisexual child. " +
        "Among those born in the 2000s, " + roundedPercent(id, 0, 6, 0) + " %. " +
        "For a trans child (another indicator in \"Learn more\"): " + roundedPercent(transId, 0, 1, 0) + " % and " + roundedPercent(transId, 0, 6, 0) + " %.";
    },
    question: "What would make this conversation easier at home?"
  },
  {
    act: "What we think today",
    title: "The right to end a pregnancy, men and women",
    indicator: "aborto_acuerdo",
    compare: true,
    age: 0,
    text: function () {
      const id = "aborto_acuerdo";
      return "% who agree that a woman should have the right to end a pregnancy if she does not want to be a mother. " +
        "Among people born up to 1959: " + roundedPercent(id, 0, 1, 1) + " % of men and " + roundedPercent(id, 0, 1, 2) + " % of women. " +
        "Among those born in the 2000s: " + roundedPercent(id, 0, 6, 1) + " % of men and " + roundedPercent(id, 0, 6, 2) + " % of women.";
    },
    question: "Do you talk about this topic with people who think differently from you?"
  }
];

// Position of the selected story in STORIES
let activeStory = 0;

// Position of an indicator in IND, from its id
function indicatorPosition(indicatorId) {
  for (let i = 0; i < IND.length; i++) {
    if (IND[i].id === indicatorId) {
      return i;
    }
  }
  return 0;
}

// Creates the story buttons, grouped by act
function buildStories() {
  let html = "";
  let lastAct = null;
  for (let i = 0; i < STORIES.length; i++) {
    if (STORIES[i].act !== lastAct) {
      if (lastAct !== null) {
        html += "</div></div>";   // close the previous act
      }
      html += '<div class="act"><div class="act-name">' + STORIES[i].act + '</div><div class="act-buttons">';
      lastAct = STORIES[i].act;
    }
    html += '<button class="story-btn" data-story="' + i + '">' + STORIES[i].title + "</button>";
  }
  html += "</div></div>";
  $("storyButtons").innerHTML = html;

  $("storyButtons").onclick = function (event) {
    const button = event.target.closest(".story-btn");
    if (button) {
      showStory(Number(button.dataset.story));
    }
  };
}

// Shows a story: the question, the sentence, the chart and the wall
function showStory(storyIndex) {
  const story = STORIES[storyIndex];
  activeStory = storyIndex;

  // The state of the story chart: fixed by the story
  const st = storyView.st;
  st.ind = indicatorPosition(story.indicator);
  st.sex = 0;
  st.compare = story.compare;
  st.reg = 0;
  st.only = false;
  st.sel = STORY_GENERATIONS.slice();   // a copy of the list
  if (story.age !== 0) {
    st.age = story.age;
  }

  // Mark the active button
  const buttons = document.querySelectorAll(".story-btn");
  for (let i = 0; i < buttons.length; i++) {
    buttons[i].classList.toggle("on", Number(buttons[i].dataset.story) === storyIndex);
  }

  $("storyQuestion").textContent = story.question;
  $("storyText").textContent = story.text();
  renderStoryChart();

  $("wallText").value = "";          // start with an empty box for the new question
  $("wallCount").textContent = "0 / 200";
  renderWall();
}

// Draws the chart of the selected story
function renderStoryChart() {
  $("storyChartTitle").textContent = getTitle(storyView.st);
  $("storyChartSub").textContent = getSubtitle(storyView.st);
  drawChart(storyView, $("storyChart"));
}


// =====================================================================
// 9. THE WALL OF POST-ITS
// =====================================================================

// Visitors write an anonymous answer to the question of the selected story, and it appears as a post-it.
// The answers are saved with localStorage, a small storage that every browser has.
// They stay on THIS computer and THIS browser, and they are still there after reloading the page.
// There is no server: nobody can write from another computer.
const WALL_KEY = "enssex_wall";
const NOTE_COLORS = ["#fff3b0", "#ffd6e8", "#d4eef0", "#e8defa", "#ffe3c2"];   // yellow, pink, teal, lilac, orange
const NOTE_TILTS = [-2, 1.5, -1, 2, 0.5];                                      // small rotations (degrees)

// If the page address ends in ?admin, the wall also shows the buttons to download a backup and delete all the answers
const ADMIN = location.search.indexOf("admin") !== -1;

// Reads all the saved answers (a list of {id, story, text, color, time})
function loadNotes() {
  try {
    const saved = localStorage.getItem(WALL_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (error) {
    // the browser does not allow storage: we behave as if the wall were empty
  }
  return [];
}

function saveNotes(notes) {
  try {
    localStorage.setItem(WALL_KEY, JSON.stringify(notes));
  } catch (error) {
    alert("This browser could not save the answer.");
  }
}

// Each answer belongs to a story. We use the indicator id as the name of the story.
function currentStoryKey() {
  return STORIES[activeStory].indicator;
}

// Draws the wall for the selected story
function renderWall() {
  $("wallAdmin").hidden = !ADMIN;

  // Take the answers of this story, newest first
  const all = loadNotes();
  const notes = [];
  for (let i = 0; i < all.length; i++) {
    if (all[i].story === currentStoryKey()) {
      notes.push(all[i]);
    }
  }
  notes.sort(function (a, b) { return b.time - a.time; });

  const container = $("wallNotes");
  container.innerHTML = "";
  if (notes.length === 0) {
    const empty = document.createElement("p");
    empty.className = "notes-empty";
    empty.textContent = "No answers yet. Be the first to write one.";
    container.appendChild(empty);
  }
  for (let i = 0; i < notes.length; i++) {
    const note = document.createElement("div");
    note.className = "note";
    note.style.background = NOTE_COLORS[notes[i].color];
    note.style.transform = "rotate(" + NOTE_TILTS[notes[i].color] + "deg)";
    // textContent (and not innerHTML) so that what people type is never run as code
    note.textContent = notes[i].text;
    // Every post-it has an × button to delete it
    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.title = "Delete this answer";
    remove.dataset.id = notes[i].id;
    note.appendChild(remove);
    container.appendChild(note);
  }
}

// Saves the text of the box as a new answer
function postNote() {
  const text = $("wallText").value.trim();
  if (text === "") {
    return;
  }
  const notes = loadNotes();
  notes.push({
    id: Date.now() + "-" + Math.floor(Math.random() * 100000),
    story: currentStoryKey(),
    text: text,
    color: Math.floor(Math.random() * NOTE_COLORS.length),
    time: Date.now()
  });
  saveNotes(notes);
  $("wallText").value = "";
  $("wallCount").textContent = "0 / 200";
  renderWall();
}

// Connects the wall buttons (runs once when the page loads)
function buildWall() {
  $("wallPost").onclick = postNote;

  $("wallText").oninput = function () {
    $("wallCount").textContent = $("wallText").value.length + " / 200";
  };

  // Delete one answer (the × button of a post-it). We ask first, in case it was a mis-click.
  $("wallNotes").onclick = function (event) {
    const button = event.target.closest("button");
    if (!button) {
      return;
    }
    if (!confirm("Delete this answer?")) {
      return;
    }
    const notes = loadNotes();
    const kept = [];
    for (let i = 0; i < notes.length; i++) {
      if (notes[i].id !== button.dataset.id) {
        kept.push(notes[i]);
      }
    }
    saveNotes(kept);
    renderWall();
  };

  // Download all the answers as a file, as a backup
  $("wallExport").onclick = function () {
    const blob = new Blob([JSON.stringify(loadNotes(), null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "wall_backup.json";
    link.click();
  };

  $("wallClear").onclick = function () {
    if (confirm("Delete ALL the answers of ALL the stories? This cannot be undone.")) {
      saveNotes([]);
      renderWall();
    }
  };
}


// =====================================================================
// 10. START THE PAGE
// =====================================================================

buildControls();
fixAgeRange();
renderExplorer();

buildStories();
buildWall();
showStory(0);   // the page opens with the first story

// Redraw both charts when the window is resized. The timer waits until the user stops resizing
// (otherwise it would redraw on every single pixel).
let resizeTimer;
addEventListener("resize", function () {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(function () {
    renderExplorer();
    renderStoryChart();
  }, 120);
});

})();
