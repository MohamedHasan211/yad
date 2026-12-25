// Arabic-first helpers for Yad.
//
// Two jobs. First, comparing what a person said with what Windows reports about
// a control: Arabic is written with optional diacritics, with several forms of
// alef and yeh, with tatweel, and with Arabic-Indic digits. Two spellings that
// look the same to a reader must score as the same word. Second, laying out a
// screen: an Arabic window reads right to left, so the row that holds a label
// and its field starts on the right.
//
// Nothing here reads the screen, the network or the disk.

const marks = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const bidi = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const numerals = /[\u0660-\u0669\u06F0-\u06F9]/g;
const rtlLetters =
  /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const ltrLetters = /[A-Za-z\u00C0-\u024F\u0370-\u058F]/;

function digit(ch) {
  const point = ch.codePointAt(0);
  return String(point - (point >= 0x06f0 ? 0x06f0 : 0x0660));
}

// The form a reader would call the same word.
function normalize(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFKC")
    .replace(marks, "")
    .replace(bidi, "")
    .replace(numerals, digit)
    .replace(/[\u0622\u0623\u0625\u0627\u0671]/g, "\u0627") // alef forms
    .replace(/\u0649/g, "\u064A") // alef maqsura
    .replace(/\u0626/g, "\u064A") // yeh with hamza
    .replace(/\u0624/g, "\u0648") // waw with hamza
    .replace(/\u0629/g, "\u0647") // teh marbuta
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// Arabic builds words from a root with prefixes and suffixes: a person says
// "احفظ" for the button Windows calls "حفظ". Comparing the bare stem makes the
// two the same word without a dictionary.
const prefixes = [
  "ال",
  "وال",
  "بال",
  "كال",
  "فال",
  "لل",
  "و",
  "ف",
  "ب",
  "ك",
  "ل",
  "ا",
  "ي",
  "ت",
  "ن",
  "م",
];
const suffixes = ["ه", "ها", "هم", "كم", "نا", "ين", "ون", "ات", "ان", "يه"];

function stem(word) {
  let out = word;
  for (let pass = 0; pass < 2; pass++)
    for (const prefix of prefixes)
      if (out.length - prefix.length >= 3 && out.startsWith(prefix)) {
        out = out.slice(prefix.length);
        break;
      }
  for (const suffix of suffixes)
    if (out.length - suffix.length >= 3 && out.endsWith(suffix)) {
      out = out.slice(0, -suffix.length);
      break;
    }
  return out;
}

function tokens(value) {
  const seen = new Set();
  for (const word of normalize(value).split(" ")) if (word) seen.add(word);
  return [...seen];
}

// How much of what was asked appears in a name, from 0 to 1. A word counts when
// it is the whole word or a run inside it, because people name a button
// "إرسال" and the system calls it "إرسال الآن".
// Words that say what to do with a control rather than which control it is.
// They are dropped before counting, so "اضغط إرسال" is a request for "إرسال".
const fillers = new Set([
  "اضغط",
  "دوس",
  "اكتب",
  "افتح",
  "اختار",
  "روح",
  "خد",
  "عايز",
  "عاوز",
  "click",
  "press",
  "open",
  "type",
  "select",
  "the",
  "on",
]);

function score(query, candidate) {
  const all = tokens(query);
  const asked = all.filter((word) => !fillers.has(word));
  if (!asked.length) return all.length ? 0 : 0;
  if (!asked.length) return 0;
  const name = normalize(candidate);
  if (!name) return 0;
  const words = name.split(" ");
  const stems = words.map(stem);
  let hits = 0;
  for (const word of asked) {
    const root = stem(word);
    if (words.includes(word) || stems.includes(root)) hits += 1;
    else if (word.length >= 2 && name.includes(word)) hits += 0.75;
  }
  return hits / asked.length;
}

function hasArabic(value) {
  return typeof value === "string" && rtlLetters.test(value);
}

// Which way this text reads, by the letters in it. Digits, punctuation and
// emoji say nothing either way.
function direction(value) {
  let rtl = 0;
  let ltr = 0;
  for (const ch of String(value ?? "")) {
    if (rtlLetters.test(ch)) rtl++;
    else if (ltrLetters.test(ch)) ltr++;
  }
  if (!rtl && !ltr) return null;
  return rtl > ltr ? "rtl" : "ltr";
}

// A screen is right to left when most of the words on it read that way.
function screenDirection(items, { names = (item) => item?.name } = {}) {
  let rtl = 0;
  let ltr = 0;
  for (const item of items ?? []) {
    const way = direction(names(item));
    if (way === "rtl") rtl++;
    else if (way === "ltr") ltr++;
  }
  if (!rtl && !ltr) return null;
  // An even split says nothing about the window, so it is left unknown.
  if (rtl === ltr) return null;
  return rtl > ltr ? "rtl" : "ltr";
}

// Controls that share a row on the screen, top to bottom, and inside a row from
// the side the language starts on. Two controls belong to one row when their
// vertical centers are closer than half the smaller one.
function rows(items, { rtl = false } = {}) {
  const placed = (items ?? [])
    .filter(
      (item) =>
        item &&
        [item.x, item.y, item.width, item.height].every(Number.isFinite) &&
        item.width > 0 &&
        item.height > 0,
    )
    .map((item) => ({ item, center: item.y + item.height / 2 }));
  placed.sort((a, b) => a.center - b.center || a.item.x - b.item.x);
  const out = [];
  for (const { item, center } of placed) {
    const row = out.at(-1);
    const limit = row ? Math.min(row.height, item.height) / 2 : 0;
    if (row && Math.abs(center - row.center) <= limit) {
      row.items.push(item);
      row.height = Math.min(row.height, item.height);
    } else out.push({ center, height: item.height, items: [item] });
  }
  for (const row of out)
    row.items.sort((a, b) => (rtl ? b.x - a.x : a.x - b.x));
  return out.map((row) => row.items);
}

module.exports = {
  normalize,
  stem,
  tokens,
  score,
  hasArabic,
  direction,
  screenDirection,
  rows,
};
