// dashboard.js — the results dashboard for one edition of one major.
//
// Which edition is chosen by the URL, e.g.
//   dashboard.html?competition=Maroon%20Cup&year=2026
//
// Sections, in page order (CLAUDE.md):
//   1. Leaderboard: each player's net score to par for every round, plus the total.
//   2. Running score: a line chart of each player's net score to par after every hole.
//   3. Round by round: one table per round with each player's handicaps and scores.
//   4. Par 3 / 4 / 5: each player's net scoring on each hole type.
//   5. Hole-by-hole scorecards: one fold-out scorecard per round.


// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

// Adjusted gross for one rounds.csv row (one player, one round): the 18 hole
// scores added up, with the net double bogey cap applied as a safety net
// (CLAUDE.md): any hole above its cap counts as the cap.
// Returns a number, or NaN ("not a number") if the row can't be scored
// (the data check at the top of the page shows why).
function roundAdjustedGross(row, courses) {
  const course = findCourse(courses, row["Course"], row["Tees"]);
  if (course === null || !isNumeric(row["Daily Handicap"])) {
    return NaN;
  }

  const handicap = Number(row["Daily Handicap"]);

  let adjustedGross = 0;      // "let" because we add to it in the loop
  for (let hole = 1; hole <= 18; hole++) {
    if (!isNumeric(row["Hole " + hole])) {
      return NaN;             // a blank or text score: can't total this round
    }
    const score = Number(row["Hole " + hole]);
    const par = Number(course["Par " + hole]);
    const si = Number(course["SI " + hole]);

    // Math.min gives the smaller of two numbers, like Python min().
    adjustedGross += Math.min(score, holeCap(par, si, handicap));   // += is "add to", as in Python
  }

  return adjustedGross;
}

// Net score for one row: adjusted gross minus the Daily Handicap.
// (If adjusted gross is NaN, the result is NaN too: maths with NaN always gives NaN.)
function roundNet(row, courses) {
  return roundAdjustedGross(row, courses) - Number(row["Daily Handicap"]);
}

// Net score to par for one row: e.g. 4 (4 over), -1 (1 under), 0 (level), or NaN.
function roundNetToPar(row, courses) {
  const course = findCourse(courses, row["Course"], row["Tees"]);
  if (course === null) {
    return NaN;
  }
  return roundNet(row, courses) - Number(course["Par"]);
}

// Show a score to par the way golfers write it: "+4", "-1", or "E" for level.
function formatToPar(value) {
  if (Number.isNaN(value)) {
    return "?";               // couldn't be worked out (see the data check)
  }
  if (value === 0) {
    return "E";
  }
  if (value > 0) {
    return "+" + value;
  }
  return String(value);       // negative numbers already have their "-"
}

// Show a plain number, or "?" if it couldn't be worked out.
function formatNumber(value) {
  if (Number.isNaN(value)) {
    return "?";
  }
  return String(value);
}

// The position label for a score, given everyone's scores (lowest is best).
// Position = 1 + the number of scores strictly lower. If anyone else has the
// same score it's a tie, shown with a "T", e.g. "T2".
//   positionLabel([3, 5, 5, 9], 5)  ->  "T2"
function positionLabel(allScores, score) {
  let lower = 0;
  let same = 0;
  for (const other of allScores) {
    if (other < score) {
      lower += 1;
    }
    if (other === score) {
      same += 1;              // counts this score itself too
    }
  }
  const position = lower + 1;
  if (same > 1) {
    return "T" + position;
  }
  return String(position);
}


// ---------------------------------------------------------------------------
// Section 1: Leaderboard
// ---------------------------------------------------------------------------

// Returns the leaderboard's HTML as a string.
function buildLeaderboard(editionRows, roundNumbers, roundCourses, players, courses) {
  // --- Score every player ----------------------------------------------------
  // One object per player, e.g.
  //   { player: "N. Grayson", byRound: { 1: 4, 2: 4, 3: 13, 4: 9 }, total: 30 }
  const leaderboard = [];
  for (const player of players) {
    const entry = { player: player, byRound: {}, total: 0 };

    for (const row of editionRows) {
      if (row["Player"] === player) {
        const toPar = roundNetToPar(row, courses);
        entry.byRound[Number(row["Round"])] = toPar;
        entry.total += toPar;
      }
    }

    leaderboard.push(entry);
  }

  // Lowest total first (net stroke play: lowest wins).
  leaderboard.sort((a, b) => a.total - b.total);

  // Everyone's totals in one list, for working out positions.
  const allTotals = [];
  for (const entry of leaderboard) {
    allTotals.push(entry.total);
  }

  // --- Build the table -------------------------------------------------------
  // class="..." names hook the HTML up to styles in css/style.css.
  // The table sits inside a "table-wrap" div so it can scroll sideways on a phone.
  let html = `<h2>Leaderboard</h2>
    <p class="note">Net score to par. Scores use adjusted gross (capped at net double bogey).</p>
    <div class="table-wrap">
    <table>
      <thead><tr><th>Pos</th><th class="player">Player</th>`;

  // One column per round, labelled with the round number and course.
  for (const round of roundNumbers) {
    html += `<th>R${round}<small>${roundCourses[round]}</small></th>`;
  }
  html += `<th>Total</th></tr></thead><tbody>`;

  // One table row per player.
  for (const entry of leaderboard) {
    html += `<tr>
      <td>${positionLabel(allTotals, entry.total)}</td>
      <td class="player">${entry.player}</td>`;

    for (const round of roundNumbers) {
      // "in" checks whether an object has a key, like Python "in" on a dict.
      // A player who missed a round gets a dash.
      if (round in entry.byRound) {
        html += `<td>${formatToPar(entry.byRound[round])}</td>`;
      } else {
        html += `<td>–</td>`;
      }
    }
    html += `<td class="total">${formatToPar(entry.total)}</td></tr>`;
  }

  html += `</tbody></table></div>`;
  return html;
}


// ---------------------------------------------------------------------------
// Section 2: Running net score to par, hole by hole (chart, drawn with Chart.js from lib/)
// ---------------------------------------------------------------------------
//
// A chart is drawn in two steps:
//   1. buildRunningChartHtml() returns the heading and an empty <canvas>
//      (a blank drawing area) that goes on the page with the other sections.
//   2. drawRunningChart() runs once that canvas is on the page, and asks
//      Chart.js to draw into it.
//
// The x-axis is every hole of the edition in order: Start, then R1 holes 1-18,
// R2 holes 1-18, and so on. Each line is a player's running net score to par
// after every hole, so you can see where the lead changes mid-round.

function buildRunningChartHtml() {
  // The chart sits in a div with a fixed height; Chart.js fills it.
  return `<h2>Running score</h2>
    <p class="note">Net score to par after every hole. Under par is at the top; dots mark the end of each round. Hover for each player's score.</p>
    <div class="chart-box">
      <canvas id="running-chart"></canvas>
    </div>`;
}

// A small Chart.js "plugin": extra drawing that Chart.js runs at set moments.
// This one draws three things the library doesn't do by itself:
//   - light grey bands behind every second round, with each round's name on top,
//   - a thin vertical line under the mouse (the "crosshair"), and
//   - each player's name and final score at the end of their line.
// The round details it needs are passed in through the chart's options,
// under options.plugins.runningChartExtras (see drawRunningChart).
const runningChartExtras = {
  id: "runningChartExtras",

  // Runs before the lines are drawn, so bands and crosshair sit underneath them.
  beforeDatasetsDraw(chart, args, settings) {
    const ctx = chart.ctx;              // the canvas "pen" we draw with
    const area = chart.chartArea;       // the plotting area's edges, in pixels
    const xScale = chart.scales.x;      // turns a point's index into a pixel position

    ctx.save();                         // remember the pen's settings, restore them at the end

    // --- Round bands and labels ---------------------------------------------
    // settings.rounds is a list like
    //   [{ label: "R1", course: "Eagle Ridge", firstIndex: 1, lastIndex: 18 }, ...]
    settings.rounds.forEach((round, roundIndex) => {
      // .forEach runs this once per round, with its position (0, 1, 2, ...),
      // like Python "for roundIndex, round in enumerate(rounds):".

      // A round's band runs from the point before its first hole
      // (the end of the previous round, or Start) to its last hole.
      const left = xScale.getPixelForValue(round.firstIndex - 1);
      const right = xScale.getPixelForValue(round.lastIndex);

      // Shade every second round (R2, R4, ...): % 2 is 1 for odd positions.
      if (roundIndex % 2 === 1) {
        ctx.fillStyle = "#F4F5F7";
        ctx.fillRect(left, area.top, right - left, area.bottom - area.top);
      }

      // The round's name just above the plotting area, centred on the band.
      // Use "R1 · Eagle Ridge" if it fits, otherwise just "R1".
      ctx.font = `500 11px ${Chart.defaults.font.family}`;
      ctx.fillStyle = "#6B7280";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      let text = `${round.label} · ${round.course}`;
      if (ctx.measureText(text).width > right - left - 8) {
        text = round.label;
      }
      ctx.fillText(text, (left + right) / 2, area.top - 6);
    });

    // --- Crosshair ----------------------------------------------------------
    const active = chart.tooltip.getActiveElements();
    if (active.length > 0) {
      const x = active[0].element.x;
      ctx.strokeStyle = "#C9CDD3";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, area.top);
      ctx.lineTo(x, area.bottom);
      ctx.stroke();
    }

    ctx.restore();
  },

  // Runs after the lines are drawn: the end-of-line labels.
  afterDatasetsDraw(chart) {
    const ctx = chart.ctx;

    // Find where each line ends (its last point with a value).
    const labels = [];
    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const points = chart.getDatasetMeta(datasetIndex).data;   // the drawn points
      for (let i = dataset.data.length - 1; i >= 0; i--) {     // count backwards from the end
        if (dataset.data[i] !== null) {
          labels.push({
            text: `${dataset.label} ${formatToPar(dataset.data[i])}`,
            x: points[i].x,
            y: points[i].y,
          });
          break;              // found the last point: stop looking
        }
      }
    });

    // If two labels would overlap (players on the same score), nudge them apart
    // so each sits at least 16 pixels below the one above it.
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) {
      if (labels[i].y - labels[i - 1].y < 16) {
        labels[i].y = labels[i - 1].y + 16;
      }
    }

    // Draw them just right of the line ends, in the normal text colour.
    ctx.save();
    ctx.font = `500 12px ${Chart.defaults.font.family}`;
    ctx.fillStyle = "#1C1F23";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (const label of labels) {
      ctx.fillText(label.text, label.x + 10, label.y);
    }
    ctx.restore();
  },
};

function drawRunningChart(editionRows, roundNumbers, roundCourses, players, courses, allPlayers) {
  // --- The x-axis: one point per hole ------------------------------------------
  // "points" describes each position along the x-axis, e.g.
  //   index 0:  { label: "Start" }
  //   index 1:  { label: "R1 H1", round: 1, hole: 1, course: "Eagle Ridge" }
  //   ...
  //   index 18: { label: "R1 H18", round: 1, hole: 18, ... }
  //   index 19: { label: "R2 H1", round: 2, hole: 1, ... }
  const points = [{ label: "Start" }];

  // "rounds" is for the grey bands: where each round starts and ends on the x-axis.
  const rounds = [];

  for (const round of roundNumbers) {
    const firstIndex = points.length;   // the index the round's hole 1 will get
    for (let hole = 1; hole <= 18; hole++) {
      points.push({ label: `R${round} H${hole}`, round: round, hole: hole, course: roundCourses[round] });
    }
    rounds.push({
      label: "R" + round,
      course: roundCourses[round],
      firstIndex: firstIndex,
      lastIndex: points.length - 1,
    });
  }

  // --- Each player's running total after every hole ---------------------------
  // e.g. N. Grayson: [0, 1, 1, 2, ...]: level at the start, then after each hole.
  // Holes that can't be scored (a missed round, a blank score) get null: no point,
  // and the line joins across the gap.
  const datasets = [];
  for (const player of players) {
    const runningTotals = [0];
    let running = 0;

    for (const round of roundNumbers) {
      // Find this player's row for this round, if there is one.
      let playerRow = null;
      for (const row of editionRows) {
        if (row["Player"] === player && Number(row["Round"]) === round) {
          playerRow = row;
        }
      }

      // Can this round be scored? Needs the row, its course and a numeric handicap.
      let course = null;
      if (playerRow !== null) {
        course = findCourse(courses, playerRow["Course"], playerRow["Tees"]);
      }
      if (playerRow === null || course === null || !isNumeric(playerRow["Daily Handicap"])) {
        for (let hole = 1; hole <= 18; hole++) {
          runningTotals.push(null);
        }
        continue;               // on to the next round
      }

      const handicap = Number(playerRow["Daily Handicap"]);

      for (let hole = 1; hole <= 18; hole++) {
        if (!isNumeric(playerRow["Hole " + hole])) {
          runningTotals.push(null);   // blank or text score (the data check reports it)
          continue;
        }
        const score = Number(playerRow["Hole " + hole]);
        const par = Number(course["Par " + hole]);
        const si = Number(course["SI " + hole]);

        // Net score to par on this hole: capped score − strokes received − par.
        // e.g. a 6 on a par 4 with 1 stroke received is +1 (a net bogey).
        const adjusted = Math.min(score, holeCap(par, si, handicap));
        running += adjusted - strokesReceived(si, handicap) - par;
        runningTotals.push(running);
      }
    }

    const colour = playerColour(player, allPlayers);

    // One "dataset" (one line) per player, in the shape Chart.js expects.
    datasets.push({
      label: player,
      data: runningTotals,
      finalTotal: running,          // our own extra field, used for sorting below
      borderColor: colour,
      backgroundColor: colour,
      borderWidth: 2,               // thin 2px lines
      // Dots only at Start and at the end of each round (hole 18); none on other holes.
      // A function here is called once per point; context.dataIndex is the point's index.
      pointRadius: (context) => {
        const point = points[context.dataIndex];
        return point.hole === undefined || point.hole === 18 ? 4 : 0;
      },
      pointHoverRadius: 5,
      pointBorderColor: "#FFFFFF",  // a white ring so overlapping dots stay visible
      pointBorderWidth: 2,
      spanGaps: true,               // join the line across holes with no score
      tension: 0,                   // straight lines between holes
    });
  }

  // Same order as the leaderboard (best total first), so the legend matches it.
  datasets.sort((a, b) => a.finalTotal - b.finalTotal);

  // The labels along the x-axis, one per point ("Start", "R1 H1", ...).
  const xLabels = [];
  for (const point of points) {
    xLabels.push(point.label);
  }

  // --- Chart-wide look: system font and grey text, to match the site ----------
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = "#6B7280";

  // --- Draw it ----------------------------------------------------------------
  // new Chart(canvas, settings) draws the chart. The settings are one big object:
  // "type" is the kind of chart, "data" the lines, "options" how it looks.
  const canvas = document.getElementById("running-chart");
  new Chart(canvas, {
    type: "line",
    data: {
      labels: xLabels,
      datasets: datasets,
    },
    plugins: [runningChartExtras],
    options: {
      maintainAspectRatio: false,   // fill the chart-box height set in style.css
      layout: {
        // Room on the right for the end-of-line names, and at the top for round names.
        padding: { right: 120, top: 22 },
      },
      // Hovering anywhere in a column shows every player's score at that hole.
      interaction: {
        mode: "index",
        intersect: false,
      },
      scales: {
        x: {
          grid: { display: false },          // no vertical grid lines
          border: { color: "#E5E7EB" },
          ticks: {
            autoSkip: false,                 // we choose which labels show, below
            maxRotation: 0,
            // Label only holes 9 and 18 of each round, so the axis stays uncluttered
            // (a round's 18 and the next round's 1 would sit side by side and collide).
            callback: (value, index) => {
              const point = points[index];
              if (point.hole === 9 || point.hole === 18) {
                return String(point.hole);
              }
              return null;                   // null = no label for this point
            },
          },
        },
        y: {
          reverse: true,                     // lower (better) scores at the top
          grace: 1,                          // a little space above and below the lines
          border: { display: false },
          ticks: {
            precision: 0,                    // whole numbers only
            callback: (value) => formatToPar(value),   // show +4, E, -1
          },
          grid: {
            // Faint lines, with level par (0) drawn darker as the reference line.
            color: (context) => (context.tick.value === 0 ? "#9CA3AF" : "#EDEEF1"),
          },
        },
      },
      plugins: {
        // Settings for our own plugin: the round bands it should draw.
        runningChartExtras: {
          rounds: rounds,
        },
        legend: {
          position: "bottom",                // below the chart, clear of the round names
          align: "start",
          labels: {
            usePointStyle: true,             // round dots in the legend
            pointStyle: "circle",
            boxWidth: 8,
            boxHeight: 8,
            padding: 16,
            color: "#1C1F23",
          },
        },
        tooltip: {
          backgroundColor: "#FFFFFF",
          titleColor: "#1C1F23",
          bodyColor: "#1C1F23",
          borderColor: "#E5E7EB",
          borderWidth: 1,
          padding: 10,
          boxPadding: 4,
          usePointStyle: true,
          // Best score first in the tooltip.
          itemSort: (a, b) => a.parsed.y - b.parsed.y,
          callbacks: {
            // Tooltip heading, e.g. "R2 · The Valley · Hole 7".
            title: (items) => {
              const point = points[items[0].dataIndex];
              if (point.hole === undefined) {
                return "Start";
              }
              return `R${point.round} · ${point.course} · Hole ${point.hole}`;
            },
            // One line per player, e.g. "N. Grayson  +8".
            label: (item) => `${item.dataset.label}  ${formatToPar(item.parsed.y)}`,
          },
        },
      },
    },
  });
}


// ---------------------------------------------------------------------------
// Section 3: Round by round
// ---------------------------------------------------------------------------

// Returns the round-by-round section's HTML as a string: one card per round.
function buildRoundSummaries(editionRows, roundNumbers, courses) {
  let html = `<h2>Round by round</h2>
    <p class="note">Each round's result. Adjusted gross is capped at net double bogey; net = adjusted gross − daily handicap.</p>`;

  for (const round of roundNumbers) {
    // --- This round's rows, scored ------------------------------------------
    // One object per player, e.g.
    //   { row: {...the CSV row...}, gross: 97, net: 76, toPar: 4 }
    const results = [];
    for (const row of editionRows) {
      if (Number(row["Round"]) === round) {
        results.push({
          row: row,
          gross: roundAdjustedGross(row, courses),
          net: roundNet(row, courses),
          toPar: roundNetToPar(row, courses),
        });
      }
    }

    // Best net score first.
    results.sort((a, b) => a.toPar - b.toPar);

    const allToPar = [];
    for (const result of results) {
      allToPar.push(result.toPar);
    }

    // --- Card heading: course details ---------------------------------------
    // Take the course from the round's first row (everyone in a round plays the same course).
    const firstRow = results[0].row;
    const course = findCourse(courses, firstRow["Course"], firstRow["Tees"]);

    let details;
    if (course === null) {
      details = `${firstRow["Tees"]} tees · course details missing from courses.csv`;
    } else {
      // Slope and Scratch Rating are for display only (CLAUDE.md).
      details = `${course["Tees"]} tees · Par ${course["Par"]} · Slope ${course["Slope"]} · Rating ${course["Scratch Rating"]}`;
    }

    html += `<section class="round-card">
      <h3>Round ${round} <span class="round-course">${firstRow["Course"]}</span></h3>
      <p class="note">${details}</p>
      <div class="table-wrap">
      <table>
        <thead><tr>
          <th>Pos</th>
          <th class="player">Player</th>
          <th>GA hcp</th>
          <th>Daily hcp</th>
          <th>Adj. gross</th>
          <th>Net</th>
          <th>To par</th>
        </tr></thead>
        <tbody>`;

    // --- One table row per player -------------------------------------------
    for (const result of results) {
      html += `<tr>
        <td>${positionLabel(allToPar, result.toPar)}</td>
        <td class="player">${result.row["Player"]}</td>
        <td>${result.row["GA Handicap"]}</td>
        <td>${result.row["Daily Handicap"]}</td>
        <td>${formatNumber(result.gross)}</td>
        <td>${formatNumber(result.net)}</td>
        <td class="total">${formatToPar(result.toPar)}</td>
      </tr>`;
    }

    html += `</tbody></table></div></section>`;
  }

  return html;
}


// ---------------------------------------------------------------------------
// Section 4: Par 3 / 4 / 5 summary
// ---------------------------------------------------------------------------

// Returns the par 3 / 4 / 5 section's HTML as a string.
//
// For each player and each hole type (par 3s, par 4s, par 5s), over every round
// of this edition:
//   - To par:  the net score to par added up over all those holes,
//              e.g. +6 means 6 over par in total on par 3s.
//   - Average: the average net score per hole, e.g. 3.38 on par 3s.
// Net score on a hole = adjusted gross (capped) − strokes received on that hole.
function buildParTypeStats(editionRows, players, courses) {
  const parTypes = [3, 4, 5];

  // --- Add up every player's holes -------------------------------------------
  // One object per player. "byPar" holds running totals for each hole type, e.g.
  //   { player: "N. Grayson",
  //     byPar: { 3: { holes: 16, toPar: 6, net: 54 }, 4: {...}, 5: {...} },
  //     overall: 30 }
  const stats = [];
  for (const player of players) {
    const entry = { player: player, byPar: {}, overall: 0 };
    for (const parType of parTypes) {
      entry.byPar[parType] = { holes: 0, toPar: 0, net: 0 };
    }

    for (const row of editionRows) {
      if (row["Player"] !== player) {
        continue;               // someone else's round
      }

      const course = findCourse(courses, row["Course"], row["Tees"]);
      if (course === null || !isNumeric(row["Daily Handicap"])) {
        continue;               // can't score this round (the data check reports it)
      }
      const handicap = Number(row["Daily Handicap"]);

      for (let hole = 1; hole <= 18; hole++) {
        if (!isNumeric(row["Hole " + hole])) {
          continue;             // blank or text score (the data check reports it)
        }
        const score = Number(row["Hole " + hole]);
        const par = Number(course["Par " + hole]);
        const si = Number(course["SI " + hole]);

        // Skip anything that isn't a par 3, 4 or 5 (e.g. a rare par 6).
        if (!parTypes.includes(par)) {
          continue;
        }

        // Net score on this hole: capped gross minus the strokes received here.
        const adjusted = Math.min(score, holeCap(par, si, handicap));
        const net = adjusted - strokesReceived(si, handicap);

        // Add this hole to the running totals for its par type.
        const totals = entry.byPar[par];
        totals.holes += 1;
        totals.net += net;
        totals.toPar += net - par;
        entry.overall += net - par;
      }
    }

    stats.push(entry);
  }

  // Same order as the leaderboard: the three to-par figures add up to the
  // player's total net to par, so sorting by that matches it.
  stats.sort((a, b) => a.overall - b.overall);

  // --- Find the best (lowest) to-par on each hole type, to highlight it ------
  const best = {};
  for (const parType of parTypes) {
    best[parType] = Infinity;   // Infinity is bigger than any number, so anything beats it
    for (const entry of stats) {
      if (entry.byPar[parType].holes > 0 && entry.byPar[parType].toPar < best[parType]) {
        best[parType] = entry.byPar[parType].toPar;
      }
    }
  }

  // --- Build the table -------------------------------------------------------
  // Two header rows: the first groups the columns by hole type
  // (colspan="2" makes a cell stretch over two columns), the second names them.
  let html = `<h2>Par 3s, 4s and 5s</h2>
    <p class="note">Net scoring by hole type over every round. To par is the total; average is net strokes per hole. Best on each hole type is highlighted.</p>
    <div class="table-wrap">
    <table class="par-stats">
      <thead>
        <tr>
          <th class="player" rowspan="2">Player</th>`;
  for (const parType of parTypes) {
    html += `<th colspan="2" class="group">Par ${parType}s</th>`;
  }
  html += `</tr><tr>`;
  for (const parType of parTypes) {
    html += `<th class="group-start">To par</th><th>Average</th>`;
  }
  html += `</tr></thead><tbody>`;

  for (const entry of stats) {
    html += `<tr><td class="player">${entry.player}</td>`;

    for (const parType of parTypes) {
      const totals = entry.byPar[parType];

      if (totals.holes === 0) {
        // No holes of this type (e.g. no par 5s played): show dashes.
        html += `<td class="group-start">–</td><td>–</td>`;
        continue;
      }

      // .toFixed(2) shows a number with 2 decimal places, as text: 3.375 -> "3.38".
      // Like Python's f"{x:.2f}".
      const average = (totals.net / totals.holes).toFixed(2);

      // Add the "best" class to the best to-par on this hole type.
      const bestClass = totals.toPar === best[parType] ? " best" : "";

      html += `<td class="group-start${bestClass}">${formatToPar(totals.toPar)}</td>
               <td>${average}</td>`;
    }

    html += `</tr>`;
  }

  html += `</tbody></table></div>`;
  return html;
}


// ---------------------------------------------------------------------------
// Section 5: Hole-by-hole scorecards
// ---------------------------------------------------------------------------

// The CSS class for one hole's net result, which draws a shape around the score:
//   net eagle or better -> filled circle    net birdie -> circle
//   net par             -> nothing          net bogey  -> square
//   net double or worse -> filled square
// netToPar is the net score on the hole minus par, e.g. -1 for a net birdie.
function netResultClass(netToPar) {
  if (netToPar <= -2) {
    return "net-eagle";
  }
  if (netToPar === -1) {
    return "net-birdie";
  }
  if (netToPar === 0) {
    return "net-par";
  }
  if (netToPar === 1) {
    return "net-bogey";
  }
  return "net-double";
}

// Returns the scorecards section's HTML: one scorecard per round.
function buildScorecards(editionRows, roundNumbers, courses) {
  let html = `<h2>Scorecards</h2>
    <p class="note">Adjusted gross per hole. Dots show handicap strokes received on the hole.</p>
    <p class="note legend">
      <span class="score net-eagle">3</span> net eagle or better
      <span class="score net-birdie">3</span> net birdie
      <span class="score net-bogey">5</span> net bogey
      <span class="score net-double">6</span> net double bogey
    </p>`;

  // The last round number, so its scorecard can start open.
  const latestRound = roundNumbers[roundNumbers.length - 1];   // [length - 1] is the last item, like Python [-1]

  for (const round of roundNumbers) {
    // --- This round's rows, best net first ------------------------------------
    const roundRows = [];
    for (const row of editionRows) {
      if (Number(row["Round"]) === round) {
        roundRows.push(row);
      }
    }
    roundRows.sort((a, b) => roundNet(a, courses) - roundNet(b, courses));

    const firstRow = roundRows[0];
    const course = findCourse(courses, firstRow["Course"], firstRow["Tees"]);

    // <details> is a built-in fold-out box: the <summary> is the clickable heading.
    // Adding the word "open" makes it start unfolded.
    const openAttribute = round === latestRound ? " open" : "";
    html += `<details class="scorecard"${openAttribute}>
      <summary>Round ${round} <span class="round-course">${firstRow["Course"]}</span></summary>`;

    if (course === null) {
      html += `<p class="note">Course details are missing from courses.csv, so this scorecard can't be shown.</p></details>`;
      continue;
    }

    // --- Header row: hole numbers ---------------------------------------------
    // Holes 1-9, then "Out", holes 10-18, then "In", then the totals.
    html += `<div class="table-wrap"><table>
      <thead><tr><th class="player">Hole</th>`;
    for (let hole = 1; hole <= 18; hole++) {
      html += `<th>${hole}</th>`;
      if (hole === 9) {
        html += `<th class="subtotal">Out</th>`;
      }
    }
    html += `<th class="subtotal">In</th><th class="subtotal">Gross</th><th>Hcp</th><th class="subtotal">Net</th></tr></thead><tbody>`;

    // --- Par row --------------------------------------------------------------
    let parOut = 0;
    let parIn = 0;
    html += `<tr class="course-row"><td class="player">Par</td>`;
    for (let hole = 1; hole <= 18; hole++) {
      const par = Number(course["Par " + hole]);
      html += `<td>${par}</td>`;
      if (hole <= 9) {
        parOut += par;
      } else {
        parIn += par;
      }
      if (hole === 9) {
        html += `<td class="subtotal">${parOut}</td>`;
      }
    }
    html += `<td class="subtotal">${parIn}</td><td class="subtotal">${parOut + parIn}</td><td></td><td></td></tr>`;

    // --- SI row ---------------------------------------------------------------
    html += `<tr class="course-row"><td class="player">SI</td>`;
    for (let hole = 1; hole <= 18; hole++) {
      html += `<td>${course["SI " + hole]}</td>`;
      if (hole === 9) {
        html += `<td class="subtotal"></td>`;
      }
    }
    html += `<td class="subtotal"></td><td class="subtotal"></td><td></td><td></td></tr>`;

    // --- One row per player ---------------------------------------------------
    for (const row of roundRows) {
      html += `<tr><td class="player">${row["Player"]}</td>`;

      // Without a usable handicap the strokes can't be worked out: show the
      // raw scores only, without shapes or dots (the data check reports it).
      const handicapOk = isNumeric(row["Daily Handicap"]);
      const handicap = Number(row["Daily Handicap"]);

      let out = 0;
      let inn = 0;          // "in" is a JS keyword, so this one is spelled "inn"
      let complete = true;  // becomes false if any hole is blank or text

      for (let hole = 1; hole <= 18; hole++) {
        const value = row["Hole " + hole];

        if (!isNumeric(value) || !handicapOk) {
          // Can't score this hole properly: show what's there, or "?" if blank.
          complete = false;
          html += `<td>${isNumeric(value) ? value : "?"}</td>`;
        } else {
          const par = Number(course["Par " + hole]);
          const si = Number(course["SI " + hole]);
          const strokes = strokesReceived(si, handicap);

          // The capped (adjusted) score, and the net result on this hole.
          const adjusted = Math.min(Number(value), holeCap(par, si, handicap));
          const netToPar = adjusted - strokes - par;

          // "•".repeat(2) gives "••", like Python "•" * 2.
          const dots = "•".repeat(strokes);

          html += `<td><span class="dots">${dots}</span><span class="score ${netResultClass(netToPar)}">${adjusted}</span></td>`;

          if (hole <= 9) {
            out += adjusted;
          } else {
            inn += adjusted;
          }
        }

        if (hole === 9) {
          html += `<td class="subtotal">${complete ? out : "?"}</td>`;
        }
      }

      // Totals at the end of the row.
      if (complete) {
        html += `<td class="subtotal">${inn}</td>
                 <td class="subtotal">${out + inn}</td>
                 <td>${handicap}</td>
                 <td class="subtotal net">${out + inn - handicap}</td>`;
      } else {
        html += `<td class="subtotal">?</td><td class="subtotal">?</td><td>${row["Daily Handicap"]}</td><td class="subtotal net">?</td>`;
      }
      html += `</tr>`;
    }

    html += `</tbody></table></div></details>`;
  }

  return html;
}


// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

async function showDashboard() {
  const content = document.getElementById("content");

  // --- Which edition? Read it from the URL ---------------------------------
  // window.location.search is the part of the URL after "?", e.g.
  // "?competition=Maroon%20Cup&year=2026". URLSearchParams reads it for us
  // and turns "%20" back into a space. .get() returns null if a name is missing.
  const params = new URLSearchParams(window.location.search);
  const competition = params.get("competition");
  const year = params.get("year");

  // Show the edition in the heading (year in grey) and the browser tab.
  document.getElementById("title").innerHTML =
    `${competition} <span class="title-year">${year}</span>`;
  document.title = `${competition} ${year} — The Majors`;

  // Use this major's colour for the whole page: setting the --accent CSS
  // variable on <body> recolours every heading, link and table line that uses it.
  document.body.style.setProperty("--accent", majorColour(competition));

  // --- Load the data and run the data check ---------------------------------
  let data;
  try {
    data = await loadData();
  } catch (error) {
    content.textContent = "Error: " + error.message;
    return;
  }

  const problems = checkData(data.rounds, data.courses);
  showProblems(problems);

  // --- Keep only this edition's rows ----------------------------------------
  // Both values in the CSV are text, so compare text with text ("2026" === "2026").
  const editionRows = [];
  for (const row of data.rounds) {
    if (row["Competition"] === competition && row["Year"] === year) {
      editionRows.push(row);
    }
  }

  if (editionRows.length === 0) {
    content.innerHTML = `<p>No results found for ${competition} ${year}.
      <a href="index.html">Back to all majors</a>.</p>`;
    return;
  }

  // --- Which rounds, and which players? -------------------------------------
  // Build both lists from the data, without repeats, so new rounds and players
  // appear automatically.
  const roundNumbers = [];    // e.g. [1, 2, 3, 4]
  const roundCourses = {};    // round number -> course name, e.g. { 1: "Eagle Ridge", ... }
  const players = [];         // e.g. ["N. Grayson", "Z. Ferlazzo", "D. Coker"]

  for (const row of editionRows) {
    const round = Number(row["Round"]);
    if (!roundNumbers.includes(round)) {
      roundNumbers.push(round);
      roundCourses[round] = row["Course"];
    }
    if (!players.includes(row["Player"])) {
      players.push(row["Player"]);
    }
  }

  // Put the rounds in order. JS's .sort() compares things as TEXT by default
  // (so 10 would come before 2), so we give it a rule for numbers:
  // (a, b) => a - b is a tiny function (an "arrow function", like a Python lambda)
  // that says "smaller numbers first".
  roundNumbers.sort((a, b) => a - b);

  // --- Build each section and put them on the page ---------------------------
  // In the page order from CLAUDE.md.
  let html = "";
  html += buildLeaderboard(editionRows, roundNumbers, roundCourses, players, data.courses);
  html += buildRunningChartHtml();
  html += buildRoundSummaries(editionRows, roundNumbers, data.courses);
  html += buildParTypeStats(editionRows, players, data.courses);
  html += buildScorecards(editionRows, roundNumbers, data.courses);

  content.innerHTML = html;

  // --- Draw the chart, now its <canvas> is on the page ------------------------
  // Every player name in the whole data set, A to Z, so each player keeps
  // the same chart colour on every page.
  const allPlayers = [];
  for (const row of data.rounds) {
    if (!allPlayers.includes(row["Player"])) {
      allPlayers.push(row["Player"]);
    }
  }
  allPlayers.sort();   // with no rule, .sort() puts text in A to Z order

  drawRunningChart(editionRows, roundNumbers, roundCourses, players, data.courses, allPlayers);
}

// Run it when the script loads.
showDashboard();
