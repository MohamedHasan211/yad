const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { language, translate, tables } = require("../app/i18n");

const arabic = tables.ar;
const arabicLetter = /[\u0600-\u06FF]/;

// Every string the app can put in front of a person: what it asks for with
// tr() or translate(), and what sits in the shipped HTML.
function spoken() {
  const keys = new Set();
  const root = path.join(__dirname, "../app");
  const files = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(js|html)$/.test(entry.name)) files.push(file);
    }
  };
  walk(root);
  for (const file of files) {
    const name = path.basename(file);
    const source = fs.readFileSync(file, "utf8");
    if (name.endsWith(".js")) {
      for (const match of source.matchAll(/\btr\(\s*"((?:[^"\\]|\\.)*)"/g))
        if (match[1].length > 1) keys.add(match[1]);
      for (const match of source.matchAll(
        /\btranslate\(\s*[a-zA-Z_.]+,\s*"((?:[^"\\]|\\.)*)"/g,
      ))
        if (match[1].length > 1) keys.add(match[1]);
    } else if (name.endsWith(".html")) {
      const body = source
        .replace(/<script[\s\S]*?<\/script>/g, " ")
        .replace(/<style[\s\S]*?<\/style>/g, " ")
        .replace(/<!--[\s\S]*?-->/g, " ");
      for (const match of body.matchAll(/>([^<>{}]+)</g)) {
        const text = match[1].replace(/\s+/g, " ").trim();
        if (/[A-Za-z]{2}/.test(text) && text.length > 1 && text.length < 200)
          keys.add(text);
      }
      for (const match of body.matchAll(
        /(?:placeholder|aria-label|title)="([^"]{2,200})"/g,
      ))
        keys.add(match[1]);
    }
  }
  return [...keys].sort();
}

test("Arabic is an interface language, not a dialect of English", () => {
  assert.equal(language("ar"), "ar");
  assert.equal(language("ar-EG"), "ar");
  assert.equal(language("ar_SA"), "ar");
  assert.equal(language("en"), "en");
});

test("every string the app can show is translated", () => {
  const missing = spoken().filter((key) => !Object.hasOwn(arabic, key));
  assert.deepEqual(missing, [], "untranslated: " + missing.join(" | "));
});

test("no Arabic entry is left as its English source", () => {
  const same = Object.entries(arabic)
    .filter(([key, value]) => key === value)
    .map(([key]) => key);
  assert.deepEqual(same, []);
});

test("a translated string keeps every value it fills in", () => {
  const holders = (text) => (text.match(/\{[a-z]+\}/g) || []).sort();
  for (const [key, value] of Object.entries(arabic)) {
    assert.deepEqual(
      holders(value),
      holders(key),
      "placeholders differ in: " + key,
    );
  }
});

test("the table is Arabic, not transliterated", () => {
  const wrong = Object.values(arabic).filter(
    (value) => !arabicLetter.test(value),
  );
  assert.deepEqual(wrong, []);
});

test("translating a filled-in sentence fills it in", () => {
  assert.equal(translate("ar", "Cancel"), "إلغاء");
  assert.equal(
    translate("ar", "Say {phrase}", { phrase: "اسأل يد" }),
    "قول اسأل يد",
  );
  assert.equal(translate("ar", "Not in the table"), "Not in the table");
});
