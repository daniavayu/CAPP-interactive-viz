(function () {   // wrapped in a function so this file's variables do not clash with generations.js

/* ======================================================================
   "How did the first time happen?" (part of the section "Learn more")  (stacked area chart, built with D3)

   For each year of birth, it shows the % of people in each category of two questions:
     - Q62: relationship with the first sexual partner
     - Q63: main reason for the first sexual intercourse
   The colored bands add up to 100 %.

   The data is in first_time_data.js (made by data_prep/export_first_time.py).
   It looks like this:
     { p62: { title: "...", cats: ["category 1", "category 2", ...], rows: [[year, n, %cat1, %cat2, ...], ...] },
       p63: { ... } }
   D3 is loaded as a global library (d3) from index.html.
   ====================================================================== */


// =====================================================================
// 1. SETTINGS AND STATE
// =====================================================================

const QUESTIONS = window.FIRST_TIME_DATA;       // defined by first_time_data.js (loaded before this file)
const questionKeys = Object.keys(QUESTIONS);    // ["p62", "p63"]

const COLORS = ["#8878b7", "#e86ea2", "#5bb8c0", "#f2b84b", "#cbc4d6"];   // one color per category, in order
const GREY = "#e4dfeb";                                                     // color of the bands that are not highlighted

// Size of the chart (in SVG units) and margins
const WIDTH = 1000;
const HEIGHT = 440;
const margin = { left: 46, right: 230, top: 14, bottom: 36 };
const chartWidth = WIDTH - margin.left - margin.right;
const chartHeight = HEIGHT - margin.top - margin.bottom;

// The state of this section:
let currentKey = questionKeys[0];   // which question is shown ("p62" or "p63")
let focus = null;                   // which band is highlighted (its position, or null = none)


// =====================================================================
// 2. SCALES AND AXES
// =====================================================================

const svg = d3.select("#firstChart");

// A "scale" turns a data value into a position on the screen.
// x: year of birth (1945 to 2004) -> horizontal position
// y: percentage (0 to 100)        -> vertical position
const x = d3.scaleLinear([1945, 2004], [margin.left, margin.left + chartWidth]);
const y = d3.scaleLinear([0, 100], [HEIGHT - margin.bottom, margin.top]);

// Bottom axis (years, one tick every 5 years)
svg.append("g")
  .attr("class", "axis")
  .attr("transform", "translate(0," + (HEIGHT - margin.bottom) + ")")
  .call(d3.axisBottom(x)
    .tickFormat(d3.format("d"))
    .tickValues(d3.range(1945, 2005, 5))
    .tickSizeOuter(0));

// Left axis (percentages). We remove its vertical line to keep the chart clean.
svg.append("g")
  .attr("class", "axis")
  .attr("transform", "translate(" + margin.left + ",0)")
  .call(d3.axisLeft(y).ticks(5).tickFormat(function (d) { return d + "%"; }).tickSize(0))
  .call(function (g) { g.select(".domain").remove(); });

// Title of the bottom axis
svg.append("text")
  .attr("x", margin.left + chartWidth / 2)
  .attr("y", HEIGHT - 2)
  .attr("text-anchor", "middle")
  .attr("font-size", 11.5)
  .attr("fill", "#6b7385")
  .text("Year of birth");

// Two drawing layers. The order matters: the areas go below the labels.
const areasLayer = svg.append("g");
const labelsLayer = svg.append("g");

// Dashed vertical line that follows the mouse (invisible until the mouse moves over the chart)
const crossLine = svg.append("line")
  .attr("y1", margin.top)
  .attr("y2", HEIGHT - margin.bottom)
  .attr("stroke", "#44546a")
  .attr("stroke-width", 1)
  .attr("stroke-dasharray", "3 3")
  .attr("opacity", 0);

// The same tooltip box used by generations.js
const tooltip = d3.select("#tip");


// =====================================================================
// 3. BUTTONS TO CHOOSE THE QUESTION
// =====================================================================

// One button per question. Its text is the title without the "(Q62)" part.
d3.select("#firstSeg").selectAll("button")
  .data(questionKeys)
  .join("button")
  .text(function (key) { return QUESTIONS[key].title.replace(/ \(Q\d+\)/, ""); })
  .on("click", function (event, key) {
    currentKey = key;
    focus = null;
    draw(true);   // true = animate the change
  });


// =====================================================================
// 4. HELPER FUNCTIONS
// =====================================================================

// Turns the rows of one question into what d3.stack needs:
// a list with one object per year, like {yr: 1945, n: 575, "Spouse": 25.5, ...}
function prepareData(key) {
  const question = QUESTIONS[key];
  const rows = [];
  for (let i = 0; i < question.rows.length; i++) {
    const row = question.rows[i];
    const item = { yr: row[0], n: row[1] };
    for (let c = 0; c < question.cats.length; c++) {
      item[question.cats[c]] = row[2 + c];   // the percentages start at position 2
    }
    rows.push(item);
  }
  // d3.stack makes one "layer" per category. Each layer has, for each year, [bottom, top] of its band.
  const stack = d3.stack().keys(question.cats)(rows);
  return { rows: rows, cats: question.cats, stack: stack };
}

// Draws each band between its lower edge (d[0]) and its upper edge (d[1]).
// curveMonotoneX makes the edges smooth.
const areaShape = d3.area()
  .x(function (d) { return x(d.data.yr); })
  .y0(function (d) { return y(d[0]); })
  .y1(function (d) { return y(d[1]); })
  .curve(d3.curveMonotoneX);

// Highlight a band, or remove the highlight if it was already the highlighted one
function toggleFocus(bandIndex) {
  if (focus === bandIndex) {
    focus = null;
  } else {
    focus = bandIndex;
  }
  draw(false);   // false = redraw without animation
}

// Color of a band: its own color, or grey if another band is highlighted
function bandColor(bandIndex) {
  if (focus === null || focus === bandIndex) {
    return COLORS[bandIndex];
  }
  return GREY;
}

// Splits a long category name into lines of at most `maxChars` characters
function splitIntoLines(name, maxChars) {
  const words = name.split(" ");
  const lines = [];
  let currentLine = "";
  for (let i = 0; i < words.length; i++) {
    const withWord = (currentLine + " " + words[i]).trim();
    if (withWord.length > maxChars) {
      lines.push(currentLine);
      currentLine = words[i];
    } else {
      currentLine = withWord;
    }
  }
  lines.push(currentLine);
  return lines;
}

// Which band is at the mouse position? Returns its position (0, 1, 2...) or -1 if none.
function bandAt(rows, stack, mouseX, mouseY) {
  // year under the mouse -> position of that year in the list of rows
  const rowIndex = Math.round(x.invert(mouseX)) - rows[0].yr;
  const safeIndex = Math.max(0, Math.min(rows.length - 1, rowIndex));
  // height under the mouse -> percentage
  const percent = y.invert(mouseY);
  // the band whose [bottom, top] contains that percentage
  for (let b = 0; b < stack.length; b++) {
    const bottom = stack[b][safeIndex][0];
    const top = stack[b][safeIndex][1];
    if (percent >= bottom && percent < top) {
      return b;
    }
  }
  return -1;
}


// =====================================================================
// 5. DRAW THE CHART
// =====================================================================

// draw(animate) draws (or redraws) the chart of the current question.
// If animate is true, the bands morph smoothly (800 ms) from the previous question.
function draw(animate) {
  const data = prepareData(currentKey);
  const rows = data.rows;
  const cats = data.cats;
  const stack = data.stack;

  const transition = d3.transition()
    .duration(animate ? 800 : 0)
    .ease(d3.easeCubicInOut);

  // Mark the active question button and write the chart title
  d3.selectAll("#firstSeg button").classed("on", function (key) { return key === currentKey; });
  d3.select("#firstTitle").text(QUESTIONS[currentKey].title);

  // ---- The bands: one <path> per category.
  // .data(...).join("path") creates, updates or removes paths so there is exactly one per category.
  areasLayer.selectAll("path")
    .data(stack, function (d, i) { return i; })
    .join("path")
    .attr("class", "area")
    .attr("stroke", "#fff")
    .attr("stroke-width", 1.2)
    .transition(transition)
    .attr("d", areaShape)
    .attr("fill", function (d, i) { return bandColor(i); });

  // ---- Labels on the right: the name of each category, at the height of its band in the last year
  const labels = [];
  for (let i = 0; i < stack.length; i++) {
    const lastYear = stack[i][stack[i].length - 1];   // [bottom, top] of the band in the last year
    labels.push({ i: i, name: cats[i], yy: y((lastYear[0] + lastYear[1]) / 2) });
  }
  // Sort from top to bottom and push down the labels that would overlap (44 px apart at least)
  labels.sort(function (a, b) { return a.yy - b.yy; });
  for (let j = 1; j < labels.length; j++) {
    if (labels[j].yy - labels[j - 1].yy < 44) {
      labels[j].yy = labels[j - 1].yy + 44;
    }
  }

  // Each label is a group <g> with a small colored square and the text. The first time, we create them.
  const labelGroups = labelsLayer.selectAll("g")
    .data(labels, function (d) { return d.i; })
    .join(function (enter) {
      const group = enter.append("g").attr("class", "lab");
      group.append("rect")
        .attr("width", 11).attr("height", 11).attr("rx", 2)
        .attr("x", x(2004) + 10).attr("y", -6);
      group.append("text")
        .attr("x", x(2004) + 27).attr("font-size", 12.5);
      return group;
    });

  labelGroups
    .on("click", function (event, d) { toggleFocus(d.i); })
    .transition(transition)
    .attr("transform", function (d) { return "translate(0," + d.yy + ")"; });

  labelGroups.select("rect")
    .attr("fill", function (d) { return COLORS[d.i]; })
    .attr("opacity", function (d) { return (focus === null || focus === d.i) ? 1 : 0.35; });

  // The text: long names are split into up to 3 lines (each line is a <tspan>)
  labelGroups.select("text")
    .each(function (d) {
      const textElement = d3.select(this);   // "this" is the <text> element of this label
      textElement.text(null);                // erase the old lines
      const lines = splitIntoLines(d.name, 28);
      for (let li = 0; li < lines.length && li < 3; li++) {
        let lineText = lines[li];
        if (li === 2 && lines.length > 3) {
          lineText += "…";                   // there were more than 3 lines
        }
        textElement.append("tspan")
          .attr("x", x(2004) + 27)
          .attr("dy", li === 0 ? 4 : 14)
          .text(lineText);
      }
    })
    .attr("fill", function (d) { return (focus === null || focus === d.i) ? "#44546a" : "#a8a2b5"; });

  // ---- Hover layer: a transparent rectangle over the chart.
  // It sits on top of the bands, so it also receives the clicks.
  svg.selectAll(".hov").remove();
  svg.append("rect")
    .attr("class", "hov")
    .attr("x", margin.left).attr("y", margin.top)
    .attr("width", chartWidth).attr("height", chartHeight)
    .attr("fill", "transparent")
    .on("mousemove", function (event) {
      const mouseX = d3.pointer(event)[0];
      // x.invert goes the other way: from a position to a year (we keep it between the first and last year)
      const year = Math.max(rows[0].yr, Math.min(rows[rows.length - 1].yr, Math.round(x.invert(mouseX))));
      let row = null;
      for (let i = 0; i < rows.length; i++) {
        if (rows[i].yr === year) {
          row = rows[i];
        }
      }

      // Move the dashed line to that year
      crossLine.attr("x1", x(year)).attr("x2", x(year)).attr("opacity", 1);

      // Tooltip: the year, n, and the % of each category (the top band is listed first)
      let html = "<b>Born around " + year + "</b> ";
      html += '<span style="opacity:.7">(n = ' + row.n.toLocaleString("en-US") + ")</span>";
      for (let c = cats.length - 1; c >= 0; c--) {
        let name = cats[c];
        if (name.length > 34) {
          name = name.slice(0, 32) + "…";   // shorten very long names
        }
        html += '<br><i style="background:' + COLORS[c] + '"></i>' + name + ": <b>" + row[cats[c]].toFixed(0) + "%</b>";
      }
      tooltip
        .style("opacity", 1)
        .style("left", Math.min(event.clientX + 16, window.innerWidth - 320) + "px")   // keep it inside the window
        .style("top", (event.clientY + 16) + "px")
        .html(html);
    })
    .on("mouseleave", function () {
      crossLine.attr("opacity", 0);
      tooltip.style("opacity", 0);
    })
    .on("click", function (event) {
      const position = d3.pointer(event);
      const band = bandAt(rows, stack, position[0], position[1]);
      if (band >= 0) {
        toggleFocus(band);
      }
    });

  // Hint text under the question buttons
  if (focus === null) {
    d3.select("#firstHint").text("Click a band to highlight it. Click again to go back.");
  } else {
    d3.select("#firstHint").text("Highlighting “" + cats[focus] + "”. Click it again to go back.");
  }
}

// =====================================================================
// 6. START
// =====================================================================

draw(false);

})();
