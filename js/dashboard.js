// dashboard.js — the results dashboard for one edition of one major.
//
// Which edition is chosen by the URL, e.g.
//   dashboard.html?competition=Maroon%20Cup&year=2026
//
// Sections so far:
//   1. Leaderboard: each player's net score to par for every round, plus the total.
//   2. Round by round: one table per round with each player's handicaps and scores.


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
// Section 2: Round by round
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
  let html = "";
  html += buildLeaderboard(editionRows, roundNumbers, roundCourses, players, data.courses);
  html += buildRoundSummaries(editionRows, roundNumbers, data.courses);

  content.innerHTML = html;
}

// Run it when the script loads.
showDashboard();
