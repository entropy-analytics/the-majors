# The Majors — golf results site (repo: the-majors)

Published under my GitHub profile, Entropy Analytics. The site itself is about the golf majors;
Entropy Analytics appears only as credit: footer text "Results provided by Entropy Analytics",
linking to the GitHub profile.

## What we're building
A website where the players in our golf majors can follow results, navigable:
**majors → editions (by year) → results dashboard for that edition.**

- Players are shared the site via a link. Player names come from the data — never hard-code them;
  players may be added, removed or renamed.
- Majors (4 planned, each played once a year, editions labelled by year):
  - **Maroon Cup** — prize is the Maroon Jacket. 2026 edition completed (4 rounds).
  - **Yarra Valley Masters**
  - Two more, names TBC.
  Majors and editions also come from the data, so new ones appear without code changes.
- Format: net stroke play over multiple rounds on different courses. No match play.
- Scores are entered after each round is completed (not live).
- Results views wanted: leaderboard by round, running net score to par, round-by-round summary,
  net scoring on par 3s / 4s / 5s (cumulative over par and average), hole-by-hole scorecards.
- **Dashboard section order** (top to bottom): 1. Leaderboard, 2. Running net score to par chart,
  3. Round by round, 4. Par 3 / 4 / 5 summary stats, 5. Hole-by-hole scorecards.

## Decisions made
- **Front end:** plain HTML, CSS and JavaScript only. No framework, no Python, no venv,
  no npm/Node packages or build step.
- **Libraries:** any library is loaded with a single `<script>` tag, either from a CDN link or a copy of the
  file kept in the repo (e.g. `lib/`). Nothing is ever installed.
- **Hosting:** static site on GitHub Pages, repo `the-majors` → https://entropy-analytics.github.io/the-majors/
- **Data:** entered in a local Excel workbook (`data/database.xlsx`), then I want to extract the sheets rounds and courses as CSV for the site:
  - **`data/rounds.csv`** (from the Rounds tab) — one row per player per round:
    Competition, Year, Round, Course, Tees, Player, GA Handicap, Daily Handicap, Hole 1–18, Out, In, Gross, Net
  - **`data/courses.csv`** (from the Courses tab) — one row per course per set of tees:
    Course, Tees, Slope, Scratch Rating, Par, Par 1–18, SI 1–18
    (Slope and Scratch Rating are for display only — not used in any calculation.)
  - CSVs are exported from Excel as "CSV UTF-8": they start with a BOM and use CRLF line endings.
    We parse them with our own small `parseCsv` (no library), so values must not contain commas or quotes.
  - After each round I re-export rounds.csv (and courses.csv only when a course or tees is added), then commit and push.
  - The site reads only the two CSVs. Players and Competitions tabs exist only to drive data-validation dropdowns.
  - Keys are names (no ID columns): **Course + Tees** together link Rounds to Courses (composite key).
  - If a course is re-rated, add a new Tees row (e.g. "White 2027") rather than editing the old one,
    so past rounds don't recalculate.
  - **Daily Handicap is entered manually from the GA website** for each player each round
    (no formula) so results match GA exactly.
  - **Hole scores are GA adjusted gross**, capped at net double bogey (the score that earns 0 Stableford points):
    max gross on a hole = Par + 2 + strokes received.
    Strokes received = floor(Daily Handicap / 18) + (1 if SI <= Daily Handicap mod 18, else 0).
    The site applies this cap as a safety net and the data check flags any hole that exceeded it.
    Label gross scores as "Adjusted gross" on the site.
- **Pages and folders:** `index.html` (majors → editions list) and `dashboard.html`
  (one edition, chosen by URL query string, e.g. `dashboard.html?competition=Maroon%20Cup&year=2026`).
  Styles in `css/`, scripts in `js/` (`data.js` loads and parses the CSVs and is shared by both pages;
  `check.js` is the data check; `home.js` and `dashboard.js` build each page).
- **Design** (colours, fonts, layout) is decided in the front-end code as we go, not stored in the data.
  - Look: modern, neat and minimal. System font, white background, thin grey lines, all styles in `css/style.css`.
  - Each major has its own accent colour, set in `js/theme.js` (`MAJOR_COLOURS`):
    Maroon Cup `#721422`, Yarra Valley Masters `#2C4D3E`. Majors without a colour yet use a slate grey.
    The colour is applied through the CSS variable `--accent`.
  - Player colours in charts come from `PLAYER_COLOURS` in `js/theme.js` (a tested 8-colour palette),
    assigned by alphabetical order of all players so a player keeps the same colour everywhere.
- **Charts: Chart.js** (v4.6.3), a copy kept at `lib/chart.umd.min.js` (no CDN). Chosen because the site
  is lean and the charts simple: small file, clean look, built-in tooltips and legend.
  Charts stay simple and neat, like the theme.

## Still to decide
- Names and colours of the other two majors.

## How we work
- I'm learning JavaScript through this project, starting with no JS experience.
  **Claude writes the code**, with thorough comments on what each line does, and I learn by reading it.
  Don't leave pieces for me to write unless I ask.
  Explain new JS concepts as they come up, in plain terms, and relate them to Python where it helps.
- Keep it simple: no installs or build steps. Preview locally with the VS Code Live Server extension.
- Build iteratively: one small piece at a time, run it, check it, then move on.
- Explain what each step does and why before writing code.
- Code should be flat and readable with plenty of comments — no clever abstractions.
- Every page load runs a data check first and shows any problems at the top of the page:
  Rounds Course + Tees pairs missing from Courses, blank or non-numeric scores,
  hole scores above the net double bogey cap, and courses whose Par doesn't equal the sum of Par 1–18.
  (Net to par uses the courses.csv Par column; the check keeps it honest.)
- Ask before adding a library, tool or new file type.
- Keep this file up to date when we make a new decision.
