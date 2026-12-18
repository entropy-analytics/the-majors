// theme.js — colours for each major.
//
// Each major has its own accent colour, used for its headings, links and highlights.
// To give a new major a colour, add a line below. The name must match the
// Competition column in rounds.csv exactly.
const MAJOR_COLOURS = {
  "Maroon Cup": "#721422",
  "Yarra Valley Masters": "#2C4D3E",
};

// Used for any major that isn't in the list above yet (a neutral slate grey).
const DEFAULT_COLOUR = "#3F4A5A";

// majorColour(name) -> the colour for that major, or the default.
function majorColour(competition) {
  // "in" checks whether the object has that key, like Python "in" on a dict.
  if (competition in MAJOR_COLOURS) {
    return MAJOR_COLOURS[competition];
  }
  return DEFAULT_COLOUR;
}
