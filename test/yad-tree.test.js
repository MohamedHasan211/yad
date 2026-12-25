const test = require("node:test");
const assert = require("node:assert");
const { build, find, ambiguous, rules } = require("../app/yad/tree");

const snapshot = {
  title: "مستند بلا عنوان",
  controls: [
    {
      id: "a".repeat(64),
      role: "edit",
      name: "بحث",
      x: 200,
      y: 10,
      width: 120,
      height: 24,
      value: "",
      focused: true,
      editable: true,
    },
    {
      id: "b".repeat(64),
      role: "button",
      name: "إرسال",
      x: 10,
      y: 10,
      width: 60,
      height: 24,
    },
    {
      id: "c".repeat(64),
      role: "text",
      name: "جاهز",
      x: 10,
      y: 100,
      width: 60,
      height: 20,
    },
  ],
};

test("the tree is text, with one ref for each control", () => {
  const tree = build(snapshot);
  assert.match(tree.text, /WINDOW "مستند بلا عنوان" · reads right to left/);
  assert.equal(tree.count, 3);
  assert.equal(tree.rtl, true);
  assert.deepEqual([...tree.refs.keys()], ["e1", "e2", "e3"]);
  // In an Arabic window the field on the right of the row comes first.
  assert.match(tree.text.split("\n")[1], /^\[e1\] edit "بحث"/);
});

test("a value and a state are said in words", () => {
  const tree = build({
    controls: [
      {
        id: "a".repeat(64),
        role: "edit",
        name: "الاسم",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
        value: "محمد",
      },
      {
        id: "b".repeat(64),
        role: "checkbox",
        name: "تذكرني",
        x: 0,
        y: 40,
        width: 10,
        height: 10,
        state: true,
      },
      {
        id: "c".repeat(64),
        role: "button",
        name: "موافق",
        x: 0,
        y: 80,
        width: 10,
        height: 10,
        disabled: true,
      },
    ],
  });
  assert.match(tree.text, /value="محمد"/);
  assert.match(tree.text, /checkbox "تذكرني" on/);
  assert.match(tree.text, /button "موافق" disabled/);
});

test("a control name can never look like a new line of instructions", () => {
  const tree = build({
    controls: [
      {
        id: "a".repeat(64),
        role: "button",
        name: "اضغط\nهنا\r\n\u0007",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
      },
    ],
  });
  assert.equal(tree.text.split("\n").length, 2);
});

test("an empty window says so instead of pretending", () => {
  const tree = build({ controls: [] });
  assert.equal(tree.count, 0);
  assert.equal(tree.text.startsWith("WINDOW"), true);
});

test("a long tree is cut, and says that it was", () => {
  const controls = Array.from({ length: 400 }, (_, i) => ({
    id: String(i).padStart(64, "0"),
    role: "button",
    name: "زر " + i,
    x: 0,
    y: i * 4,
    width: 40,
    height: 20,
  }));
  const tree = build({ controls });
  assert.equal(tree.truncated, true);
  assert.ok(tree.count <= 220);
});

test("finding a control by what the person said", () => {
  const matches = find(snapshot, "ارسال");
  assert.equal(matches.length, 1);
  assert.equal(matches[0].item.name, "إرسال");
  assert.equal(find(snapshot, "حذف").length, 0);
});

test("the same word twice is ambiguous on purpose", () => {
  const two = {
    controls: [
      {
        id: "a".repeat(64),
        role: "button",
        name: "موافق",
        x: 0,
        y: 0,
        width: 10,
        height: 10,
      },
      {
        id: "b".repeat(64),
        role: "button",
        name: "موافق",
        x: 0,
        y: 40,
        width: 10,
        height: 10,
      },
    ],
  };
  assert.equal(ambiguous(find(two, "موافق")), true);
});

test("the rules say which side the row starts on", () => {
  assert.match(rules, /right to left/);
  assert.match(rules, /click_control/);
});
