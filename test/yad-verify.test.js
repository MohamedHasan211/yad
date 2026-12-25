const test = require("node:test");
const assert = require("node:assert");
const { judge, report } = require("../app/yad/verify");

function frame(width, height, fill = 10) {
  return { width, height, bytes: Buffer.alloc(width * height * 4, fill) };
}
function paint(target, left, top, right, bottom) {
  const copy = { ...target, bytes: Buffer.from(target.bytes) };
  for (let y = top; y < bottom; y++)
    for (let x = left; x < right; x++) {
      const at = (y * target.width + x) * 4;
      copy.bytes[at] = copy.bytes[at + 1] = copy.bytes[at + 2] = 240;
    }
  return copy;
}
const click = { action: "click", x: 500, y: 500, effect: "none" };

test("a click that changed the screen is confirmed", () => {
  const before = { frame: frame(200, 200) };
  const after = { frame: paint(before.frame, 90, 90, 110, 110) };
  assert.deepEqual(judge({ step: click, before, after }), {
    ok: true,
    reason: "screen-changed",
    evidence: undefined,
  });
});

test("a click that changed nothing is not confirmed", () => {
  const before = { frame: frame(200, 200) };
  const after = { frame: frame(200, 200) };
  assert.equal(judge({ step: click, before, after }).ok, false);
  assert.equal(judge({ step: click, before, after }).reason, "no-change");
});

test("without a picture the answer is unknown, never failed", () => {
  assert.equal(
    judge({ step: click, before: {}, after: {} }).reason,
    "cannot-tell",
  );
});

test("typed text must appear in the tree", () => {
  const tree = (value) => ({
    controls: [{ role: "edit", name: "الاسم", value }],
  });
  const before = { frame: frame(50, 50), tree: tree("") };
  const after = {
    frame: paint(before.frame, 0, 0, 50, 50),
    tree: tree("محمد"),
  };
  assert.equal(
    judge({
      step: { action: "type", text: "محمد", x: 500, y: 500 },
      before,
      after,
    }).reason,
    "text-appeared",
  );
});

test("text that never arrived stops the run", () => {
  const tree = (value) => ({
    controls: [{ role: "edit", name: "الاسم", value }],
  });
  const before = { frame: frame(50, 50), tree: tree("") };
  const after = { frame: frame(50, 50), tree: tree("") };
  const result = judge({
    step: { action: "type", text: "محمد", x: 500, y: 500 },
    before,
    after,
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "text-missing");
});

test("a field that hides its text is judged by the picture alone", () => {
  const before = { frame: frame(50, 50), tree: { controls: [] } };
  const after = {
    frame: paint(before.frame, 0, 0, 50, 50),
    tree: { controls: [] },
  };
  const result = judge({
    step: { action: "type", text: "secret", x: 500, y: 500 },
    before,
    after,
    secret: true,
  });
  assert.equal(result.ok, true);
});

test("drawing and waiting are never failures", () => {
  for (const action of ["label", "line", "box", "wait", "move"])
    assert.equal(judge({ step: { action }, before: {}, after: {} }).ok, true);
});

test("the report to the person is in their language", () => {
  assert.match(
    report({ ok: false, reason: "no-change" }, { arabic: true }),
    /الشاشة/,
  );
  assert.match(report({ ok: false, reason: "no-change" }), /screen/);
  assert.equal(report({ ok: true }), "");
});
