// data.js — loads the two CSV files and turns them into lists of objects.
// Shared by every page.


// parseCsv(text) -> list of row objects
//
// Takes the whole CSV file as one string and returns a list (JS "array")
// with one object per data row, keyed by the header names, e.g.
//   { "Competition": "Maroon Cup", "Year": "2026", "Hole 1": "6", ... }
// This is what Python's csv.DictReader gives you.
//
// Things the files from Excel contain that you must handle:
//   - A BOM: an invisible character "\uFEFF" at the very start of the text.
//   - Line endings are "\r\n" (CRLF), not just "\n".
//   - There may be a blank line at the end. Skip blank lines.
// All values can stay as strings; we convert to numbers later where needed.
function parseCsv(text) {
  // Start with an empty list; each finished row object gets added to it.
  const rows = [];

  // 1. Remove the invisible BOM character from the start of the text.
  //    "text" is the function's parameter, so we can reassign it without const/let.
  text = text.replace("\uFEFF", "");

  // 2. Split the text into a list of lines.
  //    /\r?\n/ is a regex meaning "an optional \r followed by \n",
  //    so it works for both Windows (\r\n) and Mac/Linux (\n) line endings.
  const lines = text.split(/\r?\n/);

  // 3. The first line holds the column names. Split it on commas.
  //    e.g. ["Competition", "Year", "Round", ...]
  const headers = lines[0].split(",");

  // 4. Loop over every line except the first (the headers).
  //    lines.slice(1) is the list without its first item, like Python lines[1:].
  //    "for (const line of ...)" is like Python "for line in ...:".
  for (const line of lines.slice(1)) {

    // 4a. Skip blank lines (e.g. the empty line after the last row).
    //     .trim() removes spaces from both ends, like Python .strip().
    //     === means "equals" (always use === rather than == in JS).
    if (line.trim() === "") {
      continue;
    }

    // 4b. Split this line on commas to get its values.
    //     e.g. ["Maroon Cup", "2026", "1", ...]
    const values = line.split(",");

    // 4c. An empty object for this row, like a Python dict {}.
    const row = {};

    // 4d. Loop over positions 0, 1, 2, ... up to the number of headers.
    //     This is like Python "for i in range(len(headers)):".
    //     i++ adds 1 to i after each pass.
    for (let i = 0; i < headers.length; i++) {
      // 4e. Store the value under its column name,
      //     e.g. row["Competition"] = "Maroon Cup".
      row[headers[i]] = values[i];
    }

    // 4f. Add the finished row to the list, like Python rows.append(row).
    rows.push(row);
  }

  // 5. Hand back the finished list.
  return rows;
}


// findCourse(courses, courseName, tees) -> course object, or null
//
// Finds the courses.csv row for a Course + Tees pair (the two together are the "key").
// Returns null if there isn't one. (null is JS's "nothing", like Python None.)
function findCourse(courses, courseName, tees) {
  for (const course of courses) {
    // && means "and" (Python's and).
    if (course["Course"] === courseName && course["Tees"] === tees) {
      return course;
    }
  }
  return null;
}


// strokesReceived(si, handicap) -> handicap strokes a player gets on one hole
//
// The rule (from CLAUDE.md):
//   strokes received = floor(handicap / 18) + (1 if SI <= handicap mod 18, else 0)
// e.g. handicap 21: every hole gets floor(21 / 18) = 1 stroke, and the 21 % 18 = 3
// leftover strokes go to the hardest holes (SI 1, 2, 3), which get 2.
// Both inputs must already be numbers.
function strokesReceived(si, handicap) {
  // Math.floor rounds down, like Python math.floor. % is remainder (mod), as in Python.
  const baseStrokes = Math.floor(handicap / 18);
  const extraStrokes = handicap % 18;

  // (condition ? 1 : 0) is JS's one-line if/else, like Python (1 if condition else 0).
  return baseStrokes + (si <= extraStrokes ? 1 : 0);
}


// holeCap(par, si, handicap) -> the highest score allowed on a hole (net double bogey)
//
//   max gross = par + 2 + strokes received
// All three inputs must already be numbers.
function holeCap(par, si, handicap) {
  return par + 2 + strokesReceived(si, handicap);
}


// loadData() -> { rounds: [...], courses: [...] }
//
// "async" marks a function that waits for slow things (here, downloading files).
// Inside it, "await" pauses until that slow thing finishes, then hands back the result.
// Whoever calls loadData() must also "await" it.
async function loadData() {
  // fetch() asks the web server for a file. This only works over http
  // (Live Server or GitHub Pages), not when opening index.html directly from disk.
  const roundsResponse = await fetch("data/rounds.csv");
  const coursesResponse = await fetch("data/courses.csv");

  // If a file is missing the server answers 404. Stop with a clear message.
  if (!roundsResponse.ok) {
    throw new Error("Could not load data/rounds.csv (" + roundsResponse.status + ")");
  }
  if (!coursesResponse.ok) {
    throw new Error("Could not load data/courses.csv (" + coursesResponse.status + ")");
  }

  // .text() reads the whole file body as one string (also slow, so await it).
  const roundsText = await roundsResponse.text();
  const coursesText = await coursesResponse.text();

  // Return both lists together in one object.
  return {
    rounds: parseCsv(roundsText),
    courses: parseCsv(coursesText),
  };
}
