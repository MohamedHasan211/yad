// What the bar actually says, read from the running app.
//
// A picture of the screen proves the app opened. It does not prove the words in
// it are Arabic. This asks the app itself: Chrome's debugging protocol is on
// (the launcher passes --remote-debugging-port), so the bar's own rendered text
// and the page's direction can be read back and printed.
//
// It is evidence, not inference: the text below is what the window holds.
const port = Number(process.env.YAD_DEBUG_PORT || 9222);

async function targets() {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw Error("The app is not answering on port " + port + ".");
  return res.json();
}

function bar(pages) {
  const found = (pages || []).filter((page) =>
    /bar\.html|index\.html/i.test(page.url || ""),
  );
  if (found.length) return found[0];
  return (pages || []).filter((page) => page.type === "page")[0];
}

function evaluate(target, expression) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    const timer = setTimeout(() => {
      socket.close();
      reject(Error("The page did not answer."));
    }, 8000);
    const done = (value, error) => {
      clearTimeout(timer);
      try {
        socket.close();
      } catch {}
      if (error) reject(error);
      else resolve(value);
    };
    socket.addEventListener("open", () => {
      socket.send(
        JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: { expression, returnByValue: true },
        }),
      );
    });
    socket.addEventListener("message", (event) => {
      try {
        const reply = JSON.parse(event.data);
        if (reply.id !== 1) return;
        if (reply.error) return done(null, Error(reply.error.message));
        const result = reply.result?.result;
        if (result?.subtype === "error")
          return done(null, Error(result.description || "The page failed."));
        done(result?.value);
      } catch (error) {
        done(null, error);
      }
    });
    socket.addEventListener("error", () => done(null, Error("No connection.")));
  });
}

async function main() {
  const page = bar(await targets());
  if (!page) throw Error("No page is open in the app.");
  const seen = await evaluate(
    page,
    `JSON.stringify({
      dir: document.documentElement.dir,
      lang: document.documentElement.lang,
      placeholder: document.querySelector("input")?.placeholder || "",
      text: (document.body?.innerText || "").replace(/\\s+/g, " ").trim(),
      titles: [...document.querySelectorAll("[title],[aria-label]")]
        .map((e) => e.getAttribute("title") || e.getAttribute("aria-label"))
        .filter(Boolean)
    })`,
  );
  const state = JSON.parse(seen);
  const arabic = /[\u0600-\u06FF]/;
  const says = [state.placeholder, state.text, ...(state.titles || [])].filter(
    Boolean,
  );
  const inArabic = says.filter((line) => arabic.test(line));
  console.log(
    JSON.stringify(
      {
        dir: state.dir,
        lang: state.lang,
        placeholder: state.placeholder,
        lines: says.length,
        arabicLines: inArabic.length,
        sample: inArabic.slice(0, 5),
      },
      null,
      2,
    ),
  );
  const problems = [];
  if (state.dir !== "rtl") problems.push("the page is not right to left");
  if (!inArabic.length) problems.push("no Arabic text is drawn");
  if (problems.length) {
    console.error("The bar is not in Arabic: " + problems.join(", ") + ".");
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
