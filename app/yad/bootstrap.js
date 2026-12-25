// The first settings, handed over by the installer.
//
// Yad is installed on someone's laptop by a person who cannot then sit in front
// of it. The installer writes one small file; the app reads it once, on the
// first start, and takes the language, the model and the two switches that
// matter. After that the file is removed and the person's own choices win.
//
// Only the settings below can arrive this way, each checked the same way the
// Settings window checks it. A file cannot choose a key, a folder, or anything
// that runs.

const fs = require("node:fs");
const path = require("node:path");

const name = "yad-setup.json";

const flag = (value) => typeof value === "boolean";
const text = (limit) => (value) =>
  typeof value === "string" && value.length > 0 && value.length <= limit;

const checks = {
  provider: (value) =>
    typeof value === "string" && /^[a-z]{2,16}$/.test(value),
  models: (value) =>
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([id, model]) =>
        /^[a-z]{2,16}$/.test(id) &&
        typeof model === "string" &&
        model.length > 0 &&
        model.length <= 160 &&
        !/[\u0000-\u001F]/.test(model),
    ),
  language: (value) =>
    typeof value === "string" && /^[a-z]{2}(-[A-Za-z]{2,8})?$/.test(value),
  shareControls: flag,
  voice: flag,
  localVoice: flag,
  autoListen: flag,
  slow: flag,
  onboarded: flag,
  reviewMode: (value) => ["matters", "all", "never"].includes(value),
  preferences: text(3000),
};

// What the installer is allowed to say. Anything else in the file is dropped
// rather than merged, so an unexpected key can never reach the app.
function pick(incoming) {
  const out = {};
  if (!incoming || typeof incoming !== "object") return out;
  for (const [key, check] of Object.entries(checks))
    if (Object.hasOwn(incoming, key) && check(incoming[key]))
      out[key] = incoming[key];
  return out;
}

// The saved settings, with the installer's on top, only before setup is done.
function merge(saved, incoming) {
  const base = saved && typeof saved === "object" ? saved : {};
  if (base.onboarded === true) return base;
  const chosen = pick(incoming);
  if (!Object.keys(chosen).length) return base;
  return { ...base, ...chosen, onboarded: true };
}

function read(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

// Writes the settings where the app keeps its own, the same way it does: a
// private temporary file on the same volume, then one rename. Nothing is left
// half written if the power goes.
function save(config, folder) {
  const target = path.join(folder, "preferences.json");
  const staged = target + "." + process.pid + ".tmp";
  const fd = fs.openSync(staged, "wx", 0o600);
  try {
    try {
      fs.writeFileSync(fd, JSON.stringify(config));
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(staged, target);
  } catch (error) {
    fs.rmSync(staged, { force: true });
    throw error;
  }
  return target;
}

// Reads the file, if there is one, and removes it whatever happens: a half
// applied setup must not come back on the next start and undo a choice.
//
// It also saves the result. The app only writes its settings when somebody
// changes one, and the file it was handed is gone by then, so settings taken
// here would live in memory and be lost the moment the app closed.
function apply(config, { folder, remove = true } = {}) {
  if (!folder) return config;
  const file = path.join(folder, name);
  const incoming = read(file);
  if (incoming === null) return config;
  if (remove) fs.rmSync(file, { force: true });
  const next = merge(config, incoming);
  if (next === config) return config;
  save(next, folder);
  return next;
}

module.exports = { apply, merge, pick, save, checks, name };
