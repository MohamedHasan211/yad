// What changed on the screen since the model last looked.
//
// Sending the whole screen at every step is most of the waiting in a slow
// local model: the picture is large and nearly all of it is the same. Yad
// compares the new frame with the last one on a coarse grid and, when the
// change is small and in one place, sends only that part with its place on the
// full screen. When too much changed, or the change is spread across the
// window, the whole screen goes instead: a diff that hides what the model needs
// costs more than the picture saves.
//
// Frames are { width, height, bytes } with 4 bytes per pixel, as Electron's
// native image gives them. Nothing here touches the disk or the network.

const grid = 24; // tiles across the shorter side
const quiet = 6; // mean difference inside a tile that still counts as the same
const busy = 0.02; // share of a tile's pixels that must change to matter
const spread = 0.35; // more of the screen than this changed: send all of it
const smallest = 0.004; // a change smaller than this share of the screen is noise
const margin = 6; // percent of the screen kept around a change

function frame(value) {
  if (
    !value ||
    !Number.isInteger(value.width) ||
    !Number.isInteger(value.height) ||
    value.width < 8 ||
    value.height < 8 ||
    !value.bytes ||
    value.bytes.length !== value.width * value.height * 4
  )
    return null;
  return value;
}

function tiles(size) {
  const side = Math.max(
    1,
    Math.floor(Math.min(size.width, size.height) / grid),
  );
  return {
    side,
    cols: Math.ceil(size.width / side),
    rows: Math.ceil(size.height / side),
  };
}

// Tiles that differ, and how much of the screen they cover.
function changed(before, after, { threshold = quiet } = {}) {
  const a = frame(before);
  const b = frame(after);
  if (!a || !b || a.width !== b.width || a.height !== b.height) return null;
  const { side, cols, rows: lines } = tiles(a);
  const out = [];
  for (let row = 0; row < lines; row++)
    for (let col = 0; col < cols; col++) {
      const left = col * side;
      const top = row * side;
      const right = Math.min(a.width, left + side);
      const bottom = Math.min(a.height, top + side);
      let sum = 0;
      let moved = 0;
      let pixels = 0;
      for (let y = top; y < bottom; y++) {
        let at = (y * a.width + left) * 4;
        for (let x = left; x < right; x++, at += 4) {
          const delta =
            Math.abs(a.bytes[at] - b.bytes[at]) +
            Math.abs(a.bytes[at + 1] - b.bytes[at + 1]) +
            Math.abs(a.bytes[at + 2] - b.bytes[at + 2]);
          sum += delta;
          if (delta > 24) moved++;
          pixels++;
        }
      }
      if (!pixels) continue;
      if (sum / pixels > threshold * 3 || moved / pixels > busy)
        out.push({ row, col, left, top, right, bottom });
    }
  return {
    size: { width: a.width, height: a.height },
    tiles: out,
    ratio: out.length / (cols * lines),
  };
}

function union(list) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const tile of list) {
    left = Math.min(left, tile.left);
    top = Math.min(top, tile.top);
    right = Math.max(right, tile.right);
    bottom = Math.max(bottom, tile.bottom);
  }
  return Number.isFinite(left) ? { left, top, right, bottom } : null;
}

// The change as a place on the 0–1000 screen, with a little room around it so a
// tooltip or a label next to the change is not cut off.
function place(box, size, { around = margin } = {}) {
  if (!box || !size?.width || !size?.height) return null;
  const pad = (Math.max(size.width, size.height) * around) / 1000;
  const left = Math.max(0, box.left - pad);
  const top = Math.max(0, box.top - pad);
  const right = Math.min(size.width, box.right + pad);
  const bottom = Math.min(size.height, box.bottom + pad);
  const x = Math.round((left * 1000) / size.width);
  const y = Math.round((top * 1000) / size.height);
  const w = Math.max(1, Math.round(((right - left) * 1000) / size.width));
  const h = Math.max(1, Math.round(((bottom - top) * 1000) / size.height));
  return { x, y, w: Math.min(w, 1000 - x), h: Math.min(h, 1000 - y) };
}

// Whether a smaller picture is enough, or the whole screen must go.
function choose(before, after, options = {}) {
  const difference = changed(before, after, options);
  if (!difference)
    return { mode: "full", reason: "different-shape", region: null };
  if (!difference.tiles.length)
    return { mode: "same", reason: "no-change", region: null };
  if (difference.ratio > (options.spread ?? spread))
    return {
      mode: "full",
      reason: "widespread",
      region: null,
      ratio: difference.ratio,
    };
  const box = union(difference.tiles);
  const share =
    ((box.right - box.left) * (box.bottom - box.top)) /
    (difference.size.width * difference.size.height);
  if (share < (options.smallest ?? smallest))
    return { mode: "same", reason: "too-small", region: null, ratio: share };
  return {
    mode: "diff",
    reason: "local-change",
    region: place(box, difference.size, options),
    ratio: difference.ratio,
    box,
  };
}

module.exports = { choose, changed, place, union, tiles, frame };
