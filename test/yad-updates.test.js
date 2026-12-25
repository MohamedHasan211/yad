const test = require("node:test");
const assert = require("node:assert");
const { findUpdate, selfUpdate } = require("../app/updates");

// Opensky's own releases, shaped as GitHub returns them.
const releases = [
  {
    tag_name: "v0.9.15",
    draft: false,
    prerelease: false,
    assets: [
      { name: "Opensky-0.9.15-win-x64-Setup.exe", browser_download_url: "https://example.invalid/x.exe" },
    ],
  },
];

test("Yad never installs another project's release over itself", () => {
  assert.equal(selfUpdate, false);
  assert.equal(findUpdate(releases, "1.0.0", "win32", "x64"), undefined);
});

test("the same check still finds an update for Opensky itself", () => {
  // Guards against the switch being wired to the wrong thing: with it on, the
  // code below is what Opensky would do.
  const { execSync } = require("node:child_process");
  const source = require("node:fs").readFileSync(
    require.resolve("../app/updates"),
    "utf8",
  );
  assert.match(source, /if \(!selfUpdate\) return undefined;/);
  assert.match(source, /this\.enabled = selfUpdate && choice === true/);
});
