const test = require("node:test");
const assert = require("node:assert");
const { choose, changed, place } = require("../app/yad/diff");

function frame(width, height, fill = 10) {
  return { width, height, bytes: Buffer.alloc(width * height * 4, fill) };
}
function paint(target, left, top, right, bottom, value = 200) {
  const copy = { ...target, bytes: Buffer.from(target.bytes) };
  for (let y = top; y < bottom; y++)
    for (let x = left; x < right; x++) {
      const at = (y * target.width + x) * 4;
      copy.bytes[at] = copy.bytes[at + 1] = copy.bytes[at + 2] = value;
    }
  return copy;
}

test("an unchanged screen sends nothing", () => {
  const a = frame(120, 80);
  assert.equal(choose(a, frame(120, 80)).mode, "same");
});

test("a small change is sent as that part alone", () => {
  const a = frame(400, 300);
  const b = paint(a, 100, 100, 140, 130);
  const choice = choose(a, b);
  assert.equal(choice.mode, "diff");
  assert.ok(choice.region.x < 260 && choice.region.x > 200);
  assert.ok(choice.region.w < 200);
  assert.ok(choice.region.x + choice.region.w <= 1000);
});

test("a change all over the screen sends the whole screen", () => {
  const a = frame(200, 200);
  const b = paint(a, 0, 0, 200, 200, 250);
  assert.equal(choose(a, b).mode, "full");
});

test("a different size is not a diff", () => {
  assert.equal(choose(frame(100, 100), frame(120, 100)).mode, "full");
  assert.equal(changed(frame(100, 100), frame(100, 100, 10)).tiles.length, 0);
});

test("a frame that is not a frame is refused, not compared", () => {
  assert.equal(changed(null, frame(10, 10)), null);
  assert.equal(
    changed({ width: 10, height: 10, bytes: Buffer.alloc(4) }, frame(10, 10)),
    null,
  );
});

test("a place on the screen stays inside it", () => {
  const size = { width: 100, height: 100 };
  assert.deepEqual(
    place({ left: 0, top: 0, right: 100, bottom: 100 }, size, { around: 0 }),
    {
      x: 0,
      y: 0,
      w: 1000,
      h: 1000,
    },
  );
  const edge = place({ left: 90, top: 90, right: 100, bottom: 100 }, size);
  assert.ok(edge.x + edge.w <= 1000);
  assert.ok(edge.y + edge.h <= 1000);
});
