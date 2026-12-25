// The window in front, written as text for the model.
//
// Yad reads the controls Windows itself knows about (the accessibility tree)
// and sends that first. A picture of the screen is a fallback for what the tree
// does not describe: a drawing, a video, a canvas, or an app that publishes
// nothing. Reading Arabic letters out of a picture is where most of the errors
// come from, and names from the tree never go through that.
//
// A control keeps the same ref for as long as the snapshot is used, so the
// model can answer "click_control ref e7" and Yad clicks the same element it
// described. Nothing here reads the screen.

const {
  normalize,
  score,
  hasArabic,
  screenDirection,
  rows,
} = require("./arabic");

const roles = {
  button: "button",
  link: "link",
  edit: "edit",
  text: "text",
  checkbox: "checkbox",
  radio: "radio",
  tab: "tab",
  menuitem: "menuitem",
  listitem: "item",
  combobox: "list",
  switch: "switch",
  slider: "slider",
  window: "window",
  image: "image",
  group: "group",
  list: "list",
  treeitem: "item",
};

const maxItems = 220;
const maxChars = 7000;

function clean(value, limit = 120) {
  if (typeof value !== "string") return "";
  // One line each, so a control can never look like a new instruction.
  const line = value
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return line.length > limit ? line.slice(0, limit - 1) + "…" : line;
}

function label(item) {
  const role = roles[item.role] ?? "control";
  const name = clean(item.name);
  const parts = [role, name ? JSON.stringify(name) : '""'];
  if (item.state === true) parts.push("on");
  if (item.state === false) parts.push("off");
  if (item.disabled) parts.push("disabled");
  if (item.value !== undefined && item.value !== null) {
    const value = clean(String(item.value), 80);
    parts.push("value=" + JSON.stringify(value));
  }
  if (item.focused) parts.push("focused");
  if (item.editable) parts.push("editable");
  return parts.join(" ");
}

// A short, stable ref. The helper already gives each element an opaque id; the
// number in front of the model is its place in this list, and the two are kept
// together here so a ref can never point at a different control later.
function build(snapshot, { rtl, max = maxItems, chars = maxChars } = {}) {
  const controls = Array.isArray(snapshot?.controls) ? snapshot.controls : [];
  const rightToLeft =
    rtl === undefined ? screenDirection(controls) === "rtl" : !!rtl;
  const lines = [];
  const refs = new Map();
  let count = 0;
  let used = 0;
  const rowList = rows(controls, { rtl: rightToLeft });
  for (const row of rowList) {
    const written = [];
    for (const item of row) {
      if (count >= max) break;
      const ref = "e" + ++count;
      refs.set(ref, item);
      written.push("[" + ref + "] " + label(item));
    }
    if (!written.length) continue;
    const line = written.join(" | ");
    if (used + line.length > chars) return finish(lines, refs, true);
    lines.push(line);
    used += line.length + 1;
  }
  return finish(lines, refs, controls.length > count);

  function finish(list, map, truncated) {
    const title = clean(snapshot?.title ?? "", 80);
    const head =
      "WINDOW " +
      JSON.stringify(title) +
      (rightToLeft ? " · reads right to left" : "");
    const body = list.join("\n");
    const text = [head, body].filter(Boolean).join("\n");
    return {
      text,
      refs: map,
      rtl: rightToLeft,
      count: map.size,
      truncated: !!truncated || snapshot?.truncated === true,
    };
  }
}

// The instruction that goes with the tree. Kept short: a small model follows
// two or three sentences better than a page.
const rules =
  'The list below is the accessibility tree of the window in front: what Windows itself reports about each control. Trust it over the picture for names, text and states, and prefer it for anything in Arabic. Click a listed control with {"action":"click_control","ref":"eN"}. Use coordinates only for what the list does not describe. In a window that reads right to left, the first control of a row is the rightmost.';

const fallback =
  "No controls were reported for this window. Read the picture instead, and be careful with Arabic letters: copy a word only when it is clear.";

// Which listed control a person most likely means.
function find(snapshot, query, { role, min = 0.6, limit = 5 } = {}) {
  const controls = Array.isArray(snapshot?.controls) ? snapshot.controls : [];
  const scored = [];
  for (const item of controls) {
    if (role && item.role !== role) continue;
    const name = score(query, item.name);
    const value = item.value ? score(query, String(item.value)) : 0;
    const best = Math.max(name, value * 0.8);
    if (best >= min) scored.push({ item, score: best });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

// A person naming something that is on the screen in more than one place needs
// to choose. The same word twice with the same role is ambiguous on purpose.
function ambiguous(matches) {
  if (matches.length < 2) return false;
  const [first, second] = matches;
  return (
    first.score === second.score &&
    normalize(first.item.name) === normalize(second.item.name) &&
    first.item.role === second.item.role
  );
}

module.exports = {
  build,
  find,
  ambiguous,
  label,
  rules,
  fallback,
  roles,
  hasArabic,
  maxItems,
  maxChars,
};
