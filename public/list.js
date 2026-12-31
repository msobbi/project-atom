import { esc, btn } from "./atom.js";
// One quiet look for reading screens: a line of words, then plain headlines.
// Anything used less often waits behind the three dots. Styles are in list.css.
// The heading is there for screen readers.
export const gate = (title) =>
  "<h1>" +
  title +
  '</h1><form id="access" class="row"><input type="password" required autocomplete="off" maxlength="50" placeholder="Access code"><button>Unlock</button></form><small id="info" role="status"></small>';
const day = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
});
export function ago(date) {
  const m = Math.max(1, Math.round((Date.now() - date) / 60000));
  return m < 60
    ? m + "m"
    : m < 1440
      ? Math.round(m / 60) + "h"
      : m < 10080
        ? Math.round(m / 1440) + "d"
        : day.format(date);
}
// names maps each label to its action.
export const bar = (names, active) =>
  '<a href="#home" aria-label="Home">‹</a><div>' +
  Object.keys(names)
    .map((n) => btn(n, names[n], n === active))
    .join("") +
  '</div><button data-act="wide" aria-label="More options">•••</button>';
export const back = '<button data-act="back">‹ Back</button>';
export const line = (act, title, note, read) =>
  '<button class="line' +
  (read ? " read" : "") +
  '" data-act="' +
  act +
  '"><b>' +
  esc(title) +
  "</b><small>" +
  esc(note) +
  "</small></button>";
export const pager = (offset, end, total) =>
  '<div class="quiet">' +
  (offset ? btn("Previous", "prev") : "") +
  (end < total ? btn("More", "more") : "") +
  "</div>";
export const story = (title, note, body, actions) =>
  '<div class="story"><h2>' +
  esc(title) +
  "</h2><small>" +
  esc(note) +
  "</small>" +
  body +
  '<div class="quiet">' +
  actions +
  "</div></div>";
