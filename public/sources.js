import { $, get, save, btn } from "./atom.js";
export const topics = [
    "Tesla & EVs",
    "Apple",
    "AI",
    "Cybersecurity",
    "Technology",
    "Gaming",
    "Film & entertainment",
    "Australia",
    "World",
    "Business",
  ],
  sources = ["The Guardian", "BBC News"];
export function preferences() {
  return (
    "<section><h2>Follow topics</h2>" +
    [
      ["topics", topics],
      ["sources", sources],
    ]
      .map(
        ([k, items]) =>
          '<div class="row">' +
          items
            .map((a) => btn(a, k + ":" + a, get(k, items).includes(a)))
            .join("") +
          "</div>",
      )
      .join("<h2>Publications</h2>") +
    "<small>BBC News covers Technology, World and Business here. The Guardian covers all ten topics.</small></section>"
  );
}
export function change(a) {
  let [k, v] = a.split(":");
  if (k !== "topics" && k !== "sources") return false;
  let items = get(k, k === "topics" ? topics : sources);
  save(k, items.includes(v) ? items.filter((t) => t !== v) : items.concat(v));
  return true;
}
