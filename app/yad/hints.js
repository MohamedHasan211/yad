// The text that goes with the picture: the window's controls, in the order a
// person reads them.
//
// The same safety as the smaller list: a control that overlaps another, or that
// appears twice with the same name in the same place, is left out so a ref can
// never mean two things. A pinned window only offers buttons.

const { rows, screenDirection } = require("./arabic");
const { hit } = require("../controls/map");
const { label, rules, fallback } = require("./tree");

const refPrefix = "y";
const most = 60;

function treeHints(items, refs = new Map(), { buttonsOnly = false } = {}) {
  const kept = [];
  for (const item of items) {
    if ((buttonsOnly || item.target?.at) && item.role !== "button") continue;
    const x = item.left + item.w / 2;
    const y = item.top + item.h / 2;
    if (hit(items, x, y) !== item) continue;
    if (
      items.some(
        (other) =>
          other !== item &&
          (other.target?.control?.id === item.target?.control?.id ||
            (other.role === item.role &&
              other.name === item.name &&
              other.x === item.x &&
              other.y === item.y)),
      )
    )
      continue;
    kept.push(item);
    if (kept.length >= most) break;
  }
  const rtl = screenDirection(kept) === "rtl";
  const lines = [];
  let count = 0;
  for (const row of rows(kept, { rtl })) {
    const written = [];
    for (const item of row) {
      const ref = refPrefix + ++count;
      refs.set(ref, item);
      written.push("[" + ref + "] " + label(item));
    }
    if (written.length) lines.push(written.join(" | "));
  }
  if (!lines.length) return fallback;
  return rules + "\n" + lines.join("\n");
}

module.exports = { treeHints, refPrefix, most };
