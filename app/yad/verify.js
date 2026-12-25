// Did the thing Yad just did actually happen?
//
// A small model sometimes says it clicked and nothing was clicked, or types
// into a field that never took the focus. Yad looks at what changed after the
// action and answers one question: did the screen do what this step promised?
// When it cannot tell, it says so. When the screen plainly did nothing, the
// request stops and the person is asked, instead of Yad guessing a second
// click on top of the first.
//
// Everything here is decided from two frames and two trees. Nothing is read
// from the disk or the network, and nothing here presses anything.

const { normalize } = require("./arabic");

const roles = ["none", "change", "read", "send", "delete", "buy"];

function step(value) {
  if (!value || typeof value !== "object" || typeof value.action !== "string")
    return null;
  return value;
}

// The smallest box around a point that is worth comparing. A click on a small
// button changes a small area; a click that opens a window changes all of it,
// and both are a change.
function around(step, size) {
  if (!size?.width || !size?.height) return null;
  const x = Number.isFinite(step.x) ? step.x : null;
  const y = Number.isFinite(step.y) ? step.y : null;
  if (x === null || y === null) return null;
  const cx = Math.round((x * size.width) / 1000);
  const cy = Math.round((y * size.height) / 1000);
  const wide = Math.max(24, Math.round(size.width * 0.09));
  const tall = Math.max(24, Math.round(size.height * 0.09));
  return {
    left: Math.max(0, cx - wide),
    top: Math.max(0, cy - tall),
    right: Math.min(size.width, cx + wide),
    bottom: Math.min(size.height, cy + tall),
  };
}

function differs(before, after, box) {
  if (!before?.bytes || !after?.bytes) return null;
  if (
    before.width !== after.width ||
    before.height !== after.height ||
    before.bytes.length !== after.bytes.length
  )
    return true;
  const { width, height } = before;
  const left = box ? box.left : 0;
  const top = box ? box.top : 0;
  const right = box ? box.right : width;
  const bottom = box ? box.bottom : height;
  for (let y = top; y < bottom; y++) {
    let at = (y * width + left) * 4;
    for (let x = left; x < right; x++, at += 4) {
      if (
        Math.abs(before.bytes[at] - after.bytes[at]) > 8 ||
        Math.abs(before.bytes[at + 1] - after.bytes[at + 1]) > 8 ||
        Math.abs(before.bytes[at + 2] - after.bytes[at + 2]) > 8
      )
        return true;
    }
  }
  return false;
}

function names(tree) {
  const out = [];
  for (const control of tree?.controls ?? []) {
    if (typeof control?.name === "string") out.push(control.name);
    if (typeof control?.value === "string") out.push(control.value);
  }
  return out;
}

function appeared(before, after, text) {
  const wanted = normalize(text);
  if (!wanted) return null;
  const had = names(before).map(normalize).join("\n");
  const has = names(after).map(normalize).join("\n");
  if (has.includes(wanted) && !had.includes(wanted)) return true;
  if (has.includes(wanted)) return "still-there";
  return false;
}

function judged(ok, reason, evidence) {
  return { ok, reason, evidence };
}

// `before` and `after` are { frame, tree }. A missing tree means the window
// publishes nothing, so only the picture can answer. A missing frame means the
// picture was not taken, and the answer is "cannot tell", never "failed".
function judge({ step: raw, before, after, secret = false } = {}) {
  const action = step(raw);
  if (!action) return judged(false, "invalid-step");
  const a = after?.frame ?? null;
  const b = before?.frame ?? null;
  switch (action.action) {
    case "label":
    case "line":
    case "box":
    case "wait":
      return judged(true, "draw-only");
    case "move":
      return judged(true, "move-only");
    case "click":
    case "double_click":
    case "right_click":
    case "press":
    case "scroll":
    case "open":
    case "drag": {
      if (!a || !b) return judged(true, "cannot-tell");
      const box = around(action, a);
      const near = differs(b, a, box);
      const anywhere = near ? true : differs(b, a, null);
      if (anywhere) return judged(true, "screen-changed");
      return judged(false, "no-change");
    }
    case "type":
    case "paste": {
      const text = typeof action.text === "string" ? action.text : "";
      if (!text) return judged(false, "nothing-to-type");
      // A field that hides what it holds cannot be read back, and must not be.
      if (secret) {
        if (!a || !b) return judged(true, "cannot-tell");
        return differs(b, a, around(action, a))
          ? judged(true, "screen-changed")
          : judged(false, "no-change");
      }
      if (after?.tree) {
        const found = appeared(before?.tree, after.tree, text);
        if (found === true) return judged(true, "text-appeared");
        if (found === "still-there") return judged(true, "text-present");
        // The field may still hold it while the tree is stale for a moment.
        if (a && b && differs(b, a, around(action, a)))
          return judged(true, "screen-changed");
        return judged(false, "text-missing");
      }
      if (!a || !b) return judged(true, "cannot-tell");
      return differs(b, a, around(action, a))
        ? judged(true, "screen-changed")
        : judged(false, "no-change");
    }
    case "click_control": {
      if (!after?.tree) return judged(true, "cannot-tell");
      if (!before?.tree) return judged(true, "cannot-tell");
      const same =
        JSON.stringify(before.tree.controls ?? []) ===
        JSON.stringify(after.tree.controls ?? []);
      if (!same) return judged(true, "tree-changed");
      if (a && b && differs(b, a, null)) return judged(true, "screen-changed");
      return judged(false, "no-change");
    }
    default:
      return judged(true, "not-checked");
  }
}

// What to say to the person when it did not happen, and whether the request can
// go on. A second attempt is never made by Yad itself.
const messages = {
  "no-change":
    "The screen did not change after that step, so I stopped instead of trying again.",
  "text-missing":
    "The text did not appear in the field, so I stopped instead of typing it again.",
  "nothing-to-type": "That step had no text to type, so I stopped.",
  "invalid-step": "That step could not be checked, so I stopped.",
};

function report(result, { arabic = false } = {}) {
  if (!result || result.ok) return "";
  if (!arabic)
    return (
      messages[result.reason] ?? "That step did not go through, so I stopped."
    );
  return (
    {
      "no-change": "الشاشة ما اتغيرتش بعد الخطوة دي، فوقفت بدل ما أكررها.",
      "text-missing": "النص ما ظهرش في الخانة، فوقفت بدل ما أكتبه تاني.",
      "nothing-to-type": "الخطوة دي مفيهاش نص أكتبه، فوقفت.",
      "invalid-step": "الخطوة دي ما ينفعش أتأكد منها، فوقفت.",
    }[result.reason] ?? "الخطوة ما تمتش، فوقفت."
  );
}

module.exports = { judge, report, differs, appeared, around, roles };
