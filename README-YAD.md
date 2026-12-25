# يد (Yad)

A copy of [Opensky](https://github.com/saadkamal/opensky) made for one person,
to be installed beside the original so the two can be compared on the same
machine. Arabic first. MIT, same as the original: see `LICENSE` and `NOTICE`.

Yad installs into its own folder (`%LOCALAPPDATA%\Programs\Yad`), keeps its own
settings (`%APPDATA%\Yad`), and its window and files say **Yad**. OpenSky is not
touched, and both can run at the same time.

## Install

One line in PowerShell:

```powershell
$ErrorActionPreference='Stop'; irm 'https://raw.githubusercontent.com/MohamedHasan211/yad/main/install/install-yad.ps1' | iex
```

It downloads the installer, checks its SHA-256 against the release's
`SHA256SUMS.txt`, installs it silently, checks the speech model is in place,
makes sure Ollama is running with the vision model, writes Yad's first settings,
adds a desktop shortcut and starts it. Nothing to click, nothing to choose, and
OpenSky is left alone.

## What is different from Opensky

### 1. Arabic on the screen comes from Windows, not from a picture

Opensky reads buttons through Windows UI Automation, but only eight kinds, and
never a field or a label. Everything else it reads by looking at a picture of the
screen, and reading Arabic letters out of a picture is where its mistakes come
from.

Yad asks the same helper for a richer tree (`app/controls/windows-helper.cs`,
`app/yad/screen.js`): fields with what they hold, static labels, lists, sliders,
whether a control is greyed out, and which one has the keyboard. `app/yad/tree.js`
writes that as text for the model, and `app/yad/hints.js` puts the controls in the
order a person reads them: in an Arabic window a row starts on the right. The
model clicks a listed control by its ref, and the picture is only for what the
tree does not describe.

Arabic also has to survive comparison: `app/yad/arabic.js` removes diacritics,
tatweel and bidi marks, folds the alef and yeh forms, turns Arabic-Indic digits
into ordinary ones, and compares word stems, so "احفظ" matches the button Windows
calls "حفظ".

### 2. The speech model

`base-q5_1` (about 57 MB) is what Opensky ships. Yad carries
`ggml-large-v3-q5_0.bin` (1,081,140,203 bytes, sha256 `d75795ec…`), from the same
pinned commit of `ggerganov/whisper.cpp`, and adds `--suppress-nst` and explicit
threads to the server (`app/whisper.js`). `app/local-services.js` sends an
Egyptian Arabic vocabulary prompt with each Arabic clip: nouns only, so an echoed
hint can never be run as a command.

1.08 GB is the size that still fits a 4 GB card or runs on the processor with
32 GB of memory.

### 3. Speed: only what changed

`app/yad/diff.js` compares the new frame with the last one on a coarse grid. When
the change is in one place it sends that part alone, with its place on the full
screen, and the model's coordinates are translated back by the same path a
close-up uses (`app/zoom.js`). When too much changed, or the change is spread out,
the whole screen goes: a diff that hides what the model needs costs more than the
picture saves.

### 4. Did it actually happen

`app/yad/verify.js` checks the screen and the tree after a click or a typing:
did the control change, did the text appear in the field. `app/controls/guard.js`
already re-reads the screen and waits for it to settle; Yad adds the check against
the field itself, and stops the request and says so instead of typing a second
time on top of the first. A field that hides its text is judged by the picture
alone and never read back.

### 5. What this person uses every day

`app/yad/memory.js` keeps one small file (`%APPDATA%\Yad\yad-elements.json`): a
control's name, its window, and how often. It keeps no picture, no typed text and
no password. A request that is exactly a control's name, used at least twice,
with exactly one matching control on screen, is clicked without asking a model.
Anything less certain goes to the model as usual.

### The self-update is off

Opensky updates itself from `saadkamal/opensky`. Left alone, Yad would replace
itself with OpenSky without anybody asking. `app/updates.js` returns no update and
never schedules a check; `test/yad-updates.test.js` holds that in place. Yad is
updated by running the installer line again, which keeps its settings.

## Settings the installer hands over

`%APPDATA%\Yad\yad-setup.json` is read once, on the first start, and removed.
`app/yad/bootstrap.js` accepts only the settings in its own list, checks each one
the way the Settings window does, and never touches a person's own settings once
they exist.

## What is not in this copy

Opensky's demo videos, wallpapers, screenshots and the design screen pictures
(`docs/demo`, `docs/wallpapers`, `docs/screenshots`, `docs/benchmarks`,
`design/screens`) are left out to keep this repository small enough to hand over.
The code, the tests and the build are complete; the documentation that links to
those pictures fails its own link test because of it.

## Build it

```powershell
npm ci
npm run servers          # whisper-server, llama-server, the Windows helper
npx electron-builder --win nsis --publish never
```

`.github/workflows/yad-windows.yml` does exactly this on a real Windows machine,
installs the result, starts it, checks that it read the settings and wrote its own,
takes a picture of the screen, and keeps the installer and its hash.

## What has been tested, and where

Honest list, because a tool that says "done" before it is done is worse than no
tool:

- **Tested here, on Linux:** the seven new unit-test files (`test/yad-*.test.js`,
  45 tests) — Arabic folding and stems, right-to-left row order, the tree as text,
  the screen diff and its limits, the four answers a check can give, the memory
  file and its refusals, the installer's settings, and the update lock. Syntax of
  every changed file.
- **Not tested here:** anything that needs Windows — the C# helper's new fields,
  the tree reaching a model, a real click, the installer line, Ollama, the
  speech model on real speech. There is no Windows machine in this environment.
- **Not measured:** whether large-v3 reads this person's Egyptian Arabic better
  than base. It is the model that read his own speech correctly in Sheen on the
  same laptop, which is why it was chosen, but that is evidence about a different
  tool, not a measurement here.
