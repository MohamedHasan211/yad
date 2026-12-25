const test = require("node:test");
const assert = require("node:assert");
const {
  normalize,
  stem,
  tokens,
  score,
  direction,
  screenDirection,
  rows,
} = require("../app/yad/arabic");

test("diacritics, tatweel and alef forms are the same word", () => {
  assert.equal(normalize("إِرْسَـال"), "ارسال");
  assert.equal(normalize("أحمد"), normalize("احمد"));
  assert.equal(normalize("مصطفى"), normalize("مصطفي"));
  assert.equal(normalize("مدرسة"), normalize("مدرسه"));
});

test("Arabic-Indic digits become the digits on a keyboard", () => {
  assert.equal(normalize("٣٤"), "34");
  assert.equal(normalize("۹۸"), "98");
});

test("bidi marks never reach a comparison", () => {
  assert.equal(normalize("\u200fحفظ\u200e"), "حفظ");
});

test("an imperative matches the noun the system reports", () => {
  assert.equal(stem("احفظ"), stem("حفظ"));
  assert.equal(stem("الارسال"), stem("ارسال"));
  assert.ok(score("احفظ", "حفظ") >= 0.9);
  assert.ok(score("اضغط ارسال", "إرسال") >= 0.6);
});

test("an unrelated word scores nothing", () => {
  assert.equal(score("حفظ", "إلغاء"), 0);
  assert.equal(score("", "إرسال"), 0);
});

test("empty input is empty, not a crash", () => {
  assert.equal(normalize(null), "");
  assert.deepEqual(tokens("  "), []);
});

test("direction follows the letters, not the digits", () => {
  assert.equal(direction("حفظ 12"), "rtl");
  assert.equal(direction("Save 12"), "ltr");
  assert.equal(direction("123"), null);
});

test("a screen of Arabic reads right to left", () => {
  assert.equal(
    screenDirection([{ name: "إرسال" }, { name: "بحث" }, { name: "OK" }]),
    "rtl",
  );
  assert.equal(screenDirection([{ name: "Send" }, { name: "حفظ" }]), null);
});

test("a row is read from the side the language starts on", () => {
  const items = [
    { name: "label", x: 10, y: 10, width: 40, height: 20 },
    { name: "field", x: 200, y: 12, width: 100, height: 20 },
    { name: "next", x: 10, y: 200, width: 40, height: 20 },
  ];
  assert.deepEqual(
    rows(items, { rtl: true }).map((row) => row.map((item) => item.name)),
    [
      ["field", "label"],
      ["next"],
    ],
  );
  assert.deepEqual(
    rows(items).map((row) => row.map((item) => item.name)),
    [
      ["label", "field"],
      ["next"],
    ],
  );
});
