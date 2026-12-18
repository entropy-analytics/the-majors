// check.js — the data check that runs on every page load.
//
// checkData() looks for problems in the CSV data and returns a list of
// messages (strings). showProblems() puts those messages in a box at the top
// of the page. If there are no problems, the box stays hidden.
//
// Four checks:
//   1. Every Course + Tees pair in rounds.csv exists in courses.csv.
//   2. No score is blank or non-numeric.
//   3. No hole score is above the net double bogey cap.
//   4. Each course's Par equals the sum of its Par 1–18 (courses.csv).


// ---------------------------------------------------------------------------
// Helpers (findCourse and holeCap live in data.js, shared with the dashboard)
// ---------------------------------------------------------------------------

// A short label for a round row, used in messages,
// e.g. "Maroon Cup 2026 R1 N. Grayson"
function describeRow(row) {
  return `${row["Competition"]} ${row["Year"]} R${row["Round"]} ${row["Player"]}`;
}

// Is this value a usable number? false for blanks, missing values and text.
// Careful: in JS, Number("") is 0, not an error, so blanks must be caught first.
function isNumeric(value) {
  if (value === undefined) {        // the row had fewer values than headers
    return false;
  }
  if (value.trim() === "") {        // blank cell
    return false;
  }
  return !Number.isNaN(Number(value));   // Number("abc") gives NaN ("not a number"); ! means "not"
}


// ---------------------------------------------------------------------------
// The checks
// ---------------------------------------------------------------------------

function checkData(rounds, courses) {
  const problems = [];

  // The columns in rounds.csv that must hold numbers, built from the data's shape:
  // ["GA Handicap", "Daily Handicap", "Hole 1", ..., "Hole 18", "Out", "In", "Gross", "Net"]
  const numericColumns = ["GA Handicap", "Daily Handicap"];
  for (let hole = 1; hole <= 18; hole++) {
    numericColumns.push("Hole " + hole);
  }
  numericColumns.push("Out", "In", "Gross", "Net");

  for (const row of rounds) {

    // --- Check 1: Course + Tees exists in courses.csv ----------------------
    // findCourse gives back the matching course row, or null if there isn't one.
    // We keep "course" because check 3 needs its pars and stroke indexes.
    const course = findCourse(courses, row["Course"], row["Tees"]);
    if (course === null) {
      // problems.push(...) adds a message to the list, like Python list.append.
      // The backtick string `...` with ${...} works like a Python f-string.
      problems.push(`${describeRow(row)}: course "${row["Course"]}" with tees "${row["Tees"]}" is not in courses.csv`);
    }

    // --- Check 2: blank or non-numeric scores -------------------------------
    // Look at every column that should hold a number.
    for (const column of numericColumns) {
      // row[column] reads this row's value for that column, e.g. row["Hole 7"].
      const value = row[column];

      // ! means "not": this reads "if the value is NOT numeric".
      if (!isNumeric(value)) {
        problems.push(`${describeRow(row)}: ${column} is blank or not a number ("${value}")`);
      }
    }

    // --- Check 3: hole score above the net double bogey cap -----------------
    // The rule (from CLAUDE.md):
    //   strokes received = floor(Daily Handicap / 18) + (1 if SI <= Daily Handicap mod 18, else 0)
    //   max gross on a hole = Par + 2 + strokes received

    // Without a course we have no pars or stroke indexes, so we can't check this row.
    // "continue" jumps straight to the next row (check 1 has already reported it).
    if (course === null) {
      continue;
    }

    // Likewise, without a usable Daily Handicap we can't work out the cap
    // (check 2 has already reported it).
    if (!isNumeric(row["Daily Handicap"])) {
      continue;
    }

    // CSV values are text, so turn the handicap into a number we can do maths with.
    // e.g. "21" becomes 21.
    const handicap = Number(row["Daily Handicap"]);

    // Check each hole, 1 to 18. "<=" makes sure 18 is included.
    for (let hole = 1; hole <= 18; hole++) {
      // Skip holes whose score isn't a number (check 2 has already reported them).
      if (!isNumeric(row["Hole " + hole])) {
        continue;
      }

      // Read this hole's score, par and stroke index (SI) as numbers.
      // "Hole " + hole joins text and a number, e.g. "Hole 7".
      const score = Number(row["Hole " + hole]);
      const par = Number(course["Par " + hole]);
      const si = Number(course["SI " + hole]);

      // The most a player can score here (net double bogey); see holeCap in data.js.
      const maxGross = holeCap(par, si, handicap);

      if (score > maxGross) {
        problems.push(`${describeRow(row)}: Hole ${hole} is ${score}, above the cap of ${maxGross}`);
      }
    }
  }

  // --- Check 4: each course's Par equals the sum of its hole pars -----------
  // The site uses the Par column for net to par, so a typo there would quietly
  // shift every score on that course. This loop is over courses.csv, not rounds.
  for (const course of courses) {
    const label = `${course["Course"]} (${course["Tees"]} tees)`;

    // Add up Par 1 to Par 18, noting if any of them isn't a number.
    let holeParTotal = 0;
    let allHoleParsNumeric = true;
    for (let hole = 1; hole <= 18; hole++) {
      if (isNumeric(course["Par " + hole])) {
        holeParTotal += Number(course["Par " + hole]);
      } else {
        allHoleParsNumeric = false;
        problems.push(`${label}: Par ${hole} is blank or not a number ("${course["Par " + hole]}")`);
      }
    }

    if (!isNumeric(course["Par"])) {
      problems.push(`${label}: Par is blank or not a number ("${course["Par"]}")`);
    } else if (allHoleParsNumeric && Number(course["Par"]) !== holeParTotal) {
      // "else if" is Python's "elif". !== is "not equal" (Python's !=).
      problems.push(`${label}: Par is ${course["Par"]} but Par 1–18 add up to ${holeParTotal}`);
    }
  }

  return problems;
}


// ---------------------------------------------------------------------------
// Show the problems at the top of the page (already written)
// ---------------------------------------------------------------------------

function showProblems(problems) {
  const box = document.getElementById("problems");

  if (problems.length === 0) {
    box.hidden = true;     // nothing to show
    return;
  }

  let html = `<strong>Data check: ${problems.length} problem(s) found</strong><ul>`;
  for (const problem of problems) {
    html += `<li>${problem}</li>`;
  }
  html += `</ul>`;

  box.innerHTML = html;
  box.hidden = false;
}
