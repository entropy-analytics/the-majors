// dashboard.js — the results dashboard for one edition of one major.
//
// Which edition is chosen by the URL, e.g.
//   dashboard.html?competition=Maroon%20Cup&year=2026
//
// Sections so far:
//   1. Leaderboard: each player's net score to par for every round, plus the total.


// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

// Net score to par for one rounds.csv row (one player, one round).
// Returns a number like 4 (4 over), -1 (1 under) or 0 (level),
// or NaN ("not a number") if the row can't be scored (the data check shows why).
function roundNetToPar(row, courses) {
  const course = findCourse(courses, row["Course"], row["Tees"]);
  if (course === null || !isNumeric(row["Daily Handicap"])) {
    return NaN;
  }

  const handicap = Number(row["Daily Handicap"]);

  // Add up the adjusted gross, hole by hole, applying the net double bogey cap
  // as a safety net (CLAUDE.md): any hole above its cap counts as the cap.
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

  const net = adjustedGross - handicap;
  return net - Number(course["Par"]);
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

  // --- Score every player ----------------------------------------------------
  // One object per player, e.g.
  //   { player: "N. Grayson", byRound: { 1: 4, 2: 4, 3: 13, 4: 9 }, total: 30 }
  const leaderboard = [];
  for (const player of players) {
    const entry = { player: player, byRound: {}, total: 0 };

    for (const row of editionRows) {
      if (row["Player"] === player) {
        const toPar = roundNetToPar(row, data.courses);
        entry.byRound[Number(row["Round"])] = toPar;
        entry.total += toPar;
      }
    }

    leaderboard.push(entry);
  }

  // Lowest total first (net stroke play: lowest wins).
  leaderboard.sort((a, b) => a.total - b.total);

  // --- Build the table -------------------------------------------------------
  // class="..." names hook the HTML up to styles in css/style.css.
  // The table sits inside a "table-wrap" div so it can scroll sideways on a phone.
  let html = `<h2>Leaderboard</h2>
    <p class="note">Net score to par. Scores use adjusted gross (capped at net double bogey).</p>
    <div class="table-wrap">
    <table class="leaderboard">
      <thead><tr><th>Pos</th><th class="player">Player</th>`;

  // One column per round, labelled with the round number and course.
  for (const round of roundNumbers) {
    html += `<th>R${round}<br><small>${roundCourses[round]}</small></th>`;
  }
  html += `<th>Total</th></tr></thead><tbody>`;

  // One table row per player.
  for (let i = 0; i < leaderboard.length; i++) {
    const entry = leaderboard[i];

    // Position: players on the same total share a position, shown as "T2".
    // The position is 1 + the number of players with a strictly lower total.
    let position = 1;
    let tied = false;
    for (const other of leaderboard) {
      if (other.total < entry.total) {
        position += 1;
      }
      if (other !== entry && other.total === entry.total) {
        tied = true;
      }
    }
    const positionText = (tied ? "T" : "") + position;

    html += `<tr><td>${positionText}</td><td class="player">${entry.player}</td>`;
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

  content.innerHTML = html;
}

// Run it when the script loads.
showDashboard();
