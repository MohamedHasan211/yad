// Prove the packaged speech server hears Arabic on a real Windows machine.
//
// It starts the same whisper-server the app starts and sends a recorded command
// through the same request the app makes. It posts directly rather than through
// app/local-services, because that path gives up after 30 seconds — the app's
// own budget on a laptop — and a runner has no graphics card. The time it took
// is printed either way, so a slow machine is visible instead of hidden.
//
// The microphone is never opened: a runner has none, and this must not be flaky.
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { WhisperServer, programs } = require("../app/whisper");
const { usePackagedWhisper } = require("../app/local-services");

const spoken = "افتح المتصفح وابحث عن حالة الطقس في القاهرة";
const budget = 30000; // app/local-services.js whisperTimeout
const folder = path.resolve(
  process.argv[2] ||
    path.join(
      __dirname,
      "..",
      "vendor",
      "whisper",
      (process.platform === "win32" ? "win" : "mac") + "-" + process.arch,
    ),
);
const audio = readFileSync(
  path.join(__dirname, "..", "test", "fixtures", "arabic-command.wav"),
);

// Whisper writes its own spelling of the same sounds: bare alef, ta marbuta as
// ha, no diacritics, no punctuation. Compare the letters.
function normalize(text) {
  return text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function similarity(a, b) {
  const s = normalize(a);
  const t = normalize(b);
  if (!s.length && !t.length) return 1;
  const row = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const current = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        previous + (s[i - 1] === t[j - 1] ? 0 : 1),
      );
      previous = current;
    }
  }
  return 1 - row[t.length] / Math.max(s.length, t.length);
}

async function main() {
  const server = new WhisperServer(folder, {
    list: programs(process.platform),
  });
  if (!server.available()) throw Error("Incomplete speech files in " + folder);
  usePackagedWhisper(server);
  const started = performance.now();
  const url = await server.start();
  console.log(
    "server ready in " + Math.round(performance.now() - started) + " ms",
  );

  const form = new FormData();
  form.append("file", new Blob([audio], { type: "audio/wav" }), "command.wav");
  form.append("response_format", "json");
  form.append("temperature", "0");
  form.append("language", "ar");
  form.append("translate", "false");
  const asked = performance.now();
  const res = await fetch(url + "/inference", {
    method: "POST",
    body: form,
    redirect: "error",
    signal: AbortSignal.timeout(600000),
  });
  if (!res.ok) throw Error("Whisper returned " + res.status + ".");
  const { text } = await res.json();
  const took = Math.round(performance.now() - asked);
  const score = similarity(text ?? "", spoken);
  console.log("spoken:      " + spoken);
  console.log("transcribed: " + (text ?? ""));
  console.log("match: " + (score * 100).toFixed(1) + "%");
  console.log(
    "inference: " + took + " ms (the app's own budget is " + budget + " ms)",
  );
  server.close();
  if (score < 0.85)
    throw Error(
      "The transcript is " + (score * 100).toFixed(1) + "%, below 85%.",
    );
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
