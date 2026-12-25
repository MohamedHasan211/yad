// The rich snapshot as items on the screen, in the same shape the guard already
// uses for its own control map, so refs, hit tests and clicks work unchanged.
//
// This is the wider list Yad asks for: fields and their text, static labels,
// lists, sliders. Names still go through the same filter that keeps addresses,
// keys and passwords out of anything sent to a model.

const { cleanName } = require("../controls/map");

const roles = new Set([
  "button",
  "link",
  "tab",
  "radio",
  "checkbox",
  "menuitem",
  "switch",
  "listitem",
  "edit",
  "text",
  "combobox",
  "slider",
  "list",
  "group",
  "image",
]);

const most = 400;

function items(snapshot, bounds) {
  const out = [];
  if (
    !snapshot ||
    typeof snapshot.window !== "string" ||
    !snapshot.window ||
    !Array.isArray(snapshot.controls) ||
    !bounds?.width ||
    !bounds?.height
  )
    return out;
  for (const control of snapshot.controls.slice(0, most)) {
    if (
      !roles.has(control?.role) ||
      typeof control.id !== "string" ||
      !control.id
    )
      continue;
    const name = cleanName(control.name);
    const { x, y, width, height } = control;
    if (
      !name ||
      ![x, y, width, height].every(Number.isFinite) ||
      width < 3 ||
      height < 3 ||
      x < bounds.x ||
      y < bounds.y ||
      x + width > bounds.x + bounds.width ||
      y + height > bounds.y + bounds.height
    )
      continue;
    const left = ((x - bounds.x) * 1000) / bounds.width;
    const top = ((y - bounds.y) * 1000) / bounds.height;
    const w = (width * 1000) / bounds.width;
    const h = (height * 1000) / bounds.height;
    out.push({
      name,
      role: control.role,
      left,
      top,
      w,
      h,
      x: Math.round(left + w / 2),
      y: Math.round(top + h / 2),
      value: typeof control.value === "string" ? control.value : undefined,
      disabled: control.disabled === true,
      focused: control.focused === true,
      editable: control.editable === true,
      app: typeof snapshot.title === "string" ? snapshot.title : "",
      target: { window: snapshot.window, control },
    });
  }
  return out;
}

module.exports = { items, roles, most };
