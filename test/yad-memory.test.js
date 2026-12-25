const test = require("node:test");
const assert = require("node:assert");
const {
  empty,
  load,
  learn,
  recall,
  place,
  limit,
} = require("../app/yad/memory");

const used = {
  window: "Notepad",
  name: "حفظ",
  role: "button",
  action: "click",
};

test("one use is not enough to skip the model", () => {
  const data = learn(empty(), used);
  assert.equal(recall(data, { window: "Notepad", request: "احفظ" }), null);
});

test("twice is enough, and a different window is not", () => {
  let data = learn(empty(), used);
  data = learn(data, used);
  assert.ok(recall(data, { window: "notepad", request: "احفظ" }));
  assert.equal(recall(data, { window: "Calculator", request: "احفظ" }), null);
});

test("a broken file is dropped, not trusted", () => {
  const data = load({
    entries: [
      { name: "حفظ", action: "click", count: 0, window: "" },
      { name: "حفظ", action: "delete-everything", count: 5, window: "x" },
      { name: "حفظ", action: "click", count: 3, window: "Notepad" },
      null,
    ],
  });
  assert.equal(data.entries.length, 1);
});

test("the same control used again is one entry with a bigger count", () => {
  let data = learn(empty(), used);
  data = learn(data, used);
  data = learn(data, { ...used, name: "إحفظ" });
  assert.equal(data.entries.length, 1);
  assert.equal(data.entries[0].count, 3);
});

test("the list stays bounded", () => {
  let data = empty();
  for (let i = 0; i < limit + 40; i++)
    data = learn(data, { ...used, name: "زر " + i }, 1000 + i);
  assert.equal(data.entries.length, limit);
  assert.equal(data.entries[0].name, "زر " + (limit + 39));
});

test("a remembered control is only used where exactly one carries that name", () => {
  const entry = { name: "حفظ", role: "button", action: "click", count: 3 };
  const bounds = { width: 1000, height: 500 };
  const one = {
    bounds,
    controls: [
      { name: "حفظ", role: "button", x: 10, y: 10, width: 100, height: 40 },
    ],
  };
  const step = place(one, entry, bounds);
  assert.deepEqual(step.step, {
    action: "click",
    effect: "none",
    x: 60,
    y: 60,
  });
  const two = { bounds, controls: [...one.controls, ...one.controls] };
  assert.equal(place(two, entry, bounds), null);
  const renamed = {
    bounds,
    controls: [{ ...one.controls[0], name: "حفظ باسم" }],
  };
  assert.equal(place(renamed, entry, bounds), null);
});
