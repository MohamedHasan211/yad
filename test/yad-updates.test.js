const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { selfUpdate } = require("../app/yad/update-policy");

// Opensky's own releases, shaped as GitHub returns them.
const releases = [
  {
    tag_name: "v0.9.15",
    draft: false,
    prerelease: false,
    assets: [
      {
        name: "Opensky-0.9.15-win-x64-Setup.exe",
        browser_download_url: "https://example.invalid/x.exe",
        size: 1024,
        digest: "sha512:" + "A".repeat(88),
      },
    ],
  },
];

test("Yad does not update itself from Opensky's releases", () => {
  assert.equal(selfUpdate, false);
});

test("the update code itself is untouched, so Opensky still updates", () => {
  // The lock lives outside the updater. Editing the updater is what would
  // break Opensky's own behaviour and its own tests.
  const source = fs.readFileSync(
    path.join(__dirname, "../app/updates.js"),
    "utf8",
  );
  assert.equal(/selfUpdate/.test(source), false);
});

test("the app never starts a check, offers a page, or schedules one", () => {
  // The lock is only real if the app asks for it at every door: the startup
  // schedule, the setting, and both menu entries.
  const source = fs.readFileSync(
    path.join(__dirname, "../app/main.js"),
    "utf8",
  );
  assert.match(source, /require\("\.\/yad\/update-policy"\)/);
  assert.match(source, /if \(!waylandOnly && yadUpdates\.selfUpdate\)/);
  assert.match(
    source,
    /updates\.schedule\(yadUpdates\.selfUpdate \? value : false\)/,
  );
  assert.match(
    source,
    /async function checkForUpdates\(\) \{\n  if \(!yadUpdates\.selfUpdate\)/,
  );
  assert.match(
    source,
    /if \(act === "update:page"\) return end\("note", yadUpdateNote\(\)\)/,
  );
});
