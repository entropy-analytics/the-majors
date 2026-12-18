// theme.js — colours for each major, and for players in charts.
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

// Line colours for players in charts. These eight, in this order, are a tested
// palette whose neighbours stay distinguishable, including for colour-blind readers.
// Use them in order; never invent extra colours.
const PLAYER_COLOURS = [
  "#257DE0",   // blue
  "#F47230",   // orange
  "#00B894",   // aqua
  "#F2A600",   // yellow
  "#EE7FAC",   // magenta
  "#008A17",   // green
  "#6A4CE2",   // violet
  "#EC4647",   // red
];

// For a 9th player and beyond (unlikely): a neutral grey rather than a new colour.
const EXTRA_PLAYER_COLOUR = "#9CA3AF";

// playerColour(player, allPlayers) -> that player's chart colour.
//
// allPlayers is every player name in the whole data set, sorted A to Z, so each
// player keeps the same colour on every page, whatever their position.
function playerColour(player, allPlayers) {
  const index = allPlayers.indexOf(player);   // position in the list, like Python list.index
  if (index >= 0 && index < PLAYER_COLOURS.length) {
    return PLAYER_COLOURS[index];
  }
  return EXTRA_PLAYER_COLOUR;
}

// majorColour(name) -> the colour for that major, or the default.
function majorColour(competition) {
  // "in" checks whether the object has that key, like Python "in" on a dict.
  if (competition in MAJOR_COLOURS) {
    return MAJOR_COLOURS[competition];
  }
  return DEFAULT_COLOUR;
}
