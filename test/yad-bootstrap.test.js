const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { apply, merge, pick, name } = require("../app/yad/bootstrap");

const handed = {
  provider: "ollama",
  models: { ollama: "qwen3-vl:2b-instruct" },
  language: "ar",
  shareControls: true,
  voice: true,
  reviewMode: "matters",
};

test("the installer's settings arrive once", () => {
  const merged = merge({}, handed);
  assert.equal(merged.provider, "ollama");
  assert.equal(merged.models.ollama, "qwen3-vl:2b-instruct");
  assert.equal(merged.onboarded, true);
});

test("a person's own settings are never overwritten", () => {
  const merged = merge({ onboarded: true, provider: "openai" }, handed);
  assert.equal(merged.provider, "openai");
});

test("only the listed settings can arrive", () => {
  const chosen = pick({
    ...handed,
    key: "sk-secret",
    customBaseUrl: "http://x",
    run: "calc",
  });
  assert.equal("key" in chosen, false);
  assert.equal("customBaseUrl" in chosen, false);
  assert.equal("run" in chosen, false);
});

test("a broken value is dropped, not passed on", () => {
  const chosen = pick({
    language: "arabic!",
    shareControls: "yes",
    provider: "x".repeat(40),
  });
  assert.deepEqual(chosen, {});
});

test("the file is read and then removed", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "yad-"));
  fs.writeFileSync(path.join(folder, name), JSON.stringify(handed));
  const config = apply({ language: "en" }, { folder });
  assert.equal(config.provider, "ollama");
  assert.equal(config.language, "ar");
  assert.equal(fs.existsSync(path.join(folder, name)), false);
});

test("no file changes nothing", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "yad-"));
  assert.deepEqual(apply({ language: "en" }, { folder }), { language: "en" });
});
