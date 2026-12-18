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
//
// TODO (you): write this function. Useful pieces:
//   text.replace("\uFEFF", "")   like Python str.replace
//   text.split(/\r?\n/)          split on "\r\n" or "\n" (a regex; /.../ is JS regex syntax)
//   line.split(",")              like Python str.split(",")
//   line.trim() === ""           true for a blank line ( === is JS's "equals")
//   const row = {};  row[header] = value;   build an object like a Python dict
//   rows.push(row)               like Python list.append
//   for (const line of lines) { ... }       like Python "for line in lines:"
//   for (let i = 0; i < headers.length; i++) { ... }   loop with an index
function parseCsv(text) {
  const rows = [];

  // Your code here.

  return rows;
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
