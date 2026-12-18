// check.js — the data check that runs on every page load.
//
// checkData() looks for problems in the CSV data and returns a list of
// messages (strings). showProblems() puts those messages in a box at the top
// of the page. If there are no problems, the box stays hidden.
//
// Three checks:
//   1. Every Course + Tees pair in rounds.csv exists in courses.csv.
//   2. No score is blank or non-numeric.
//   3. No hole score is above the net double bogey cap.


// ---------------------------------------------------------------------------
// Helpers (already written)
// ---------------------------------------------------------------------------

// A short label for a round row, used in messages,
// e.g. "Maroon Cup 2026 R1 N. Grayson"
function describeRow(row) {
  return `${row["Competition"]} ${row["Year"]} R${row["Round"]} ${row["Player"]}`;
}

// Find the courses.csv row for a Course + Tees pair.
// Returns the course object, or null if there isn't one.
// (null is JS's "nothing", like Python None.)
function findCourse(courses, courseName, tees) {
  for (const course of courses) {
    if (course["Course"] === courseName && course["Tees"] === tees) {
      return course;
    }
  }
  return null;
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

    // Every hole gets at least this many strokes: e.g. handicap 21 -> floor(21 / 18) = 1.
    // Math.floor rounds down, like Python math.floor.
    const baseStrokes = Math.floor(handicap / 18);

    // The strokes left over after that: e.g. 21 % 18 = 3.
    // They go to the hardest holes, the ones with SI 1, 2 and 3.
    // % is "remainder" (mod), same as Python.
    const extraStrokes = handicap % 18;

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

      // This hole gets one extra stroke if its SI is within the leftover strokes.
      // (condition ? 1 : 0) is JS's one-line if/else, like Python (1 if condition else 0).
      const strokesReceived = baseStrokes + (si <= extraStrokes ? 1 : 0);

      // The most a player can score here: net double bogey.
      const maxGross = par + 2 + strokesReceived;

      if (score > maxGross) {
        problems.push(`${describeRow(row)}: Hole ${hole} is ${score}, above the cap of ${maxGross}`);
      }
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
