// home.js — builds the home page: a list of majors, each with its editions (years).

async function showHome() {
  // Find the <main id="content"> element so we can put things inside it.
  const content = document.getElementById("content");

  // Load the data. try/catch is like Python's try/except.
  let data;
  try {
    data = await loadData();
  } catch (error) {
    content.textContent = "Error: " + error.message;
    return;
  }

  // Run the data check first and show any problems at the top of the page.
  const problems = checkData(data.rounds, data.courses);
  showProblems(problems);

  // Temporary: lets you inspect the data in the browser's devtools console,
  // e.g. type  console.table(data.rounds)
  window.data = data;

  // Group years by competition, from the data (nothing hard-coded).
  // "editions" will look like { "Maroon Cup": ["2026"], "Yarra Valley Masters": ["2026"] }
  const editions = {};
  for (const row of data.rounds) {
    const competition = row["Competition"];
    const year = row["Year"];
    if (!(competition in editions)) {
      editions[competition] = [];
    }
    if (!editions[competition].includes(year)) {   // .includes is like Python "in" for lists
      editions[competition].push(year);
    }
  }

  // Build the HTML as one string. Backticks `...` are template strings:
  // ${...} inserts a value, like a Python f-string {...}.
  let html = "";

  for (const competition in editions) {   // "for ... in" over an object loops over its keys
    // One card per major. style="--accent: ..." sets the CSS colour variable for
    // just this card, so its stripe, heading and year buttons use the major's colour.
    html += `<section class="major" style="--accent: ${majorColour(competition)}">`;
    html += `<h2>${competition}</h2><ul class="editions">`;

    // Newest year first. Years are text like "2026"; sort them as numbers
    // with an arrow function (b - a means "bigger first").
    editions[competition].sort((a, b) => Number(b) - Number(a));

    for (const year of editions[competition]) {
      // encodeURIComponent makes "Maroon Cup" safe for a URL ("Maroon%20Cup").
      const link = `dashboard.html?competition=${encodeURIComponent(competition)}&year=${year}`;
      html += `<li><a href="${link}">${year}</a></li>`;
    }
    html += `</ul></section>`;
  }

  content.innerHTML = html;
}

// Run it when the script loads.
showHome();
