// What Yad learns about the controls a person uses every day.
//
// Asking a model about the same button every morning is slow and it is where
// wrong clicks come from. Yad keeps a small local list: the window, the name of
// the control, what it did with it, and how often. Next time the request names
// that control, Yad answers from the list without a model, and checks the
// control is still there before touching it.
//
// Only names and counts. Never a screenshot, never what was typed into a field
// unless the person asked for it to be remembered, never a password.
//
// The file lives in the app's own folder. Every read and write goes through the
// two functions handed in, so this module can be tested without a disk.

const { normalize, stem, score } = require("./arabic");

const version = 1;
const limit = 500;
const enough = 2; // used at least this often
const sure = 0.9; // and named this closely

function empty() {
  return { version, entries: [] };
}

// The same control named two ways ("حفظ" and "إحفظ") is one entry.
function key(entry) {
  return [
    normalize(entry.window ?? ""),
    normalize(entry.name ?? "")
      .split(" ")
      .map(stem)
      .join(" "),
    entry.role ?? "",
    entry.action ?? "click",
  ].join("\u0000");
}

function sane(entry) {
  if (!entry || typeof entry !== "object") return false;
  if (typeof entry.name !== "string" || !entry.name.trim()) return false;
  if (entry.name.length > 200) return false;
  if (
    !["click", "double_click", "right_click", "type", "open"].includes(
      entry.action,
    )
  )
    return false;
  if (!Number.isFinite(entry.count) || entry.count < 1) return false;
  if (typeof entry.window !== "string") return false;
  return true;
}

// A saved list, cleaned. Anything unrecognised is dropped rather than trusted:
// the file can be edited, and a broken entry must never become a click.
function load(value) {
  const data = empty();
  if (!value || typeof value !== "object" || !Array.isArray(value.entries))
    return data;
  const seen = new Set();
  for (const entry of value.entries) {
    if (!sane(entry)) continue;
    const copy = {
      window: String(entry.window).slice(0, 200),
      name: String(entry.name).slice(0, 200),
      role: typeof entry.role === "string" ? entry.role.slice(0, 32) : "",
      action: entry.action,
      count: Math.min(1_000_000, Math.floor(entry.count)),
      lastUsed: Number.isFinite(entry.lastUsed) ? entry.lastUsed : 0,
      ...(typeof entry.text === "string" && entry.text.length <= 200
        ? { text: entry.text }
        : {}),
    };
    const id = key(copy);
    if (seen.has(id)) continue;
    seen.add(id);
    data.entries.push(copy);
  }
  return data;
}

// The list, newest first, without the oldest entries beyond the limit.
function trim(entries) {
  return entries
    .slice()
    .sort((a, b) => b.lastUsed - a.lastUsed || b.count - a.count)
    .slice(0, limit);
}

function learn(data, entry, now = Date.now()) {
  if (!sane({ ...entry, count: entry?.count ?? 1 })) return data;
  const next = { ...data, entries: data.entries.slice() };
  const wanted = {
    window: entry.window ?? "",
    name: entry.name,
    role: entry.role ?? "",
    action: entry.action,
    text: entry.text,
    count: Math.floor(entry.count ?? 1),
    lastUsed: now,
  };
  const id = key(wanted);
  const found = next.entries.find((item) => key(item) === id);
  if (found) {
    found.count += 1;
    found.lastUsed = now;
    if (wanted.text) found.text = wanted.text;
  } else next.entries.push({ ...wanted });
  next.entries = trim(next.entries);
  return next;
}

// A remembered control for this window and this request, if Yad is sure. The
// caller still checks the control is on the screen before using it.
function recall(data, { window, request, action = "click", exact = false }) {
  const wanted = normalize(request);
  if (!wanted) return null;
  let best = null;
  for (const entry of data.entries) {
    if (entry.action !== action) continue;
    if (normalize(entry.window) !== normalize(window ?? "")) continue;
    if (entry.count < enough) continue;
    const how = score(wanted, entry.name);
    if (how < sure) continue;
    // Clicking without asking a model is only for the control's own name, said
    // on its own: "حفظ", never "احفظ المستند باسم تاني".
    if (exact && normalize(entry.name) !== wanted) continue;
    if (
      !best ||
      how > best.score ||
      (how === best.score && entry.count > best.entry.count)
    )
      best = { entry, score: how };
  }
  return best;
}

// Where the remembered name sits on the screen now. A remembered control is
// only used when exactly one listed control carries that name, so a renamed or
// duplicated button falls back to the model instead of being guessed at.
function place(tree, entry, bounds) {
  const wanted = normalize(entry.name);
  const matches = (tree?.controls ?? []).filter(
    (control) =>
      normalize(control.name) === wanted &&
      (!entry.role || control.role === entry.role),
  );
  if (matches.length !== 1) return null;
  const control = matches[0];
  // An item already placed on the 0–1000 screen needs no bounds.
  const point =
    Number.isFinite(control.left) && Number.isFinite(control.top)
      ? { x: Math.round(control.x), y: Math.round(control.y) }
      : center(control, bounds ?? tree?.bounds);
  if (!point) return null;
  return { control, step: { action: "click", effect: "none", ...point } };
}

function center(control, bounds) {
  if (!bounds?.width || !bounds?.height) return null;
  return {
    x: Math.round(((control.x + control.width / 2) * 1000) / bounds.width),
    y: Math.round(((control.y + control.height / 2) * 1000) / bounds.height),
  };
}

module.exports = {
  version,
  limit,
  empty,
  load,
  learn,
  recall,
  place,
  key,
  sane,
  trim,
};
