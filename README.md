# The Knock — chapter two, as a diorama

Chapter two of the story, built as a Three.js diorama film: **one shot for every
one of the chapter's seventy-one lines**, with spoken voices, a score made in
code, the dialogue painted into the picture, and a chapter transcript that
carries every line of the chapter as text.

Everything on screen is built from code. No model is downloaded, no texture is
fetched, no remote module is loaded — the film renders with the network off.

The code here is MIT licensed ([LICENSE](LICENSE)); the chapter text belongs to
its author, and the third-party pieces are named in [CREDITS](CREDITS).

## What this is, and what it is not

- It is **chapter two only**, one shot for each of its seventy-one lines.
- Out of scope: the rest of the novel and its other chapters.
- Out of scope: any interactive or orbit control — the diorama is the renderer,
  not the product, and the page does not let the viewer move the room.
- Out of scope: any educational UI. There is no commentary, no glossary, no
  questions — the chapter is played as a film.

## What is here

```
source/chapter_2.txt   the chapter — the film's cut list, read only
src/chapter.js         GENERATED from it: the lines and the clock
src/voices.js          GENERATED from the voices: when each voice is heard
src/story.js           the shot table — one entry per line
src/scene/set.js       the room, the corridor, the door
src/scene/cast.js      the ten people and their poses: Chen Ping, his mother,
                       Bald Head, four men at his back, three neighbours
src/scene/staging.js   the stage rule: a shot changes only what it names
src/main.js            the page: window.render(t) draws the frame for t
tools/                 build, render, check, speak, mix, mux, sheet
verify/                the property checks and their failing runs
out/                   the film, the soundtrack, the transcript, the contact sheets
```

## Running it

```bash
npm install
npm run build        # bundle the diorama
npm run serve        # then open http://127.0.0.1:4180/ — the film plays itself
npm run lint         # every line has a shot
npm test             # the story is whole and the film is the length of the chapter
npm run verify       # the film's properties, and whether the checks can fail
npm run render       # render the film and mux the sound into it (four workers, ~15 min)
```

The film is drawn on GitHub Actions too, here: the `chapter` workflow
dispatches, never pushes — a chapter is a release, and releases are started
by hand. `npm run render` is what to run while changing a shot; CI is what
draws the film that ships.

## What a shot can and cannot show

Each of the chapter's seventy-one lines is one shot, and the shot shows what
the line shows. What a shot **cannot** show is what the chapter says rather
than shows: a thought, a decision, a feeling stated in the narration, and
narration written in the contrary mode. Line 57 is a thought about Chen Ping's
own legal risk, and line 70 is a decision he takes in his head; line 51 says
the punch *would have* knocked him down, which is why he is still standing.
The picture carries those lines, and `out/shot-table.md` marks each one for
what it is rather than for a failure: a mind-state is the medium's limit, not
a defect in the frame.

The voice needs Python with kokoro:

```bash
python -m venv --system-site-packages .venv-voice
.venv-voice/Scripts/python.exe -m pip install "numpy<2"
npm run voices       # 28 speeches, one voice per character
npm run mix          # the score, the foley and the voices, mixed
```

The Python tools find their interpreter themselves: `tools/py.mjs` uses
`.venv-voice` when it is there and falls back to `python3` or `python` from the
PATH, so the same commands work on another machine.

## The review

The project is a [100x](https://github.com/DeadInternetStudios/100x-engineer-skill)
run. The judge is a second model (Fable) that reads the brief in
`.100x/project.md`, runs the checks, and looks at the contact sheet:

```bash
100x brief            # write the reviewer's brief
100x review-run       # start the judge; it writes to .100x/review/
```

## The vision judge

One command runs the whole thing:

```bash
tools/autonomous.sh                # the smoke pass on the Colab T4, both CUDA seats
tools/autonomous.sh --pass owed    # lines 44-71 and the end card
```

The text judges could never open the film's pictures, and the claude judge
route on this machine cannot either: asked about one still of the room it
described "a large grid of small colored thumbnails on a white background" —
the still is a diorama room with figures and painted words (opened and
checked). This run gives the review a second pair of eyes that actually see:
the film's stills go to real vision models through Ollama, and what the model
said is written where triage applies, in `.100x/vision/`.

Four lanes share one runner, split by what each machine's silicon will run:

- **GitHub Actions, the CPU seats** — `gemma4:12b` and `mimo-v2.6:latest` on
  the `ubuntu-latest` runner (`.github/workflows/vision-judge.yml`, started by
  hand: Actions → vision judge → Run workflow). This repo is public, so the
  runner has 4 cores and 16 GB and no GPU: enough to carry a 12B and a 9B,
  and slow — minutes per answer is normal, which is why a job may ask for 360
  minutes. The two named MLX tags (`molmo3:8b`, `pplx-decider-flash:4b`)
  answered "this model requires MLX support" everywhere but Apple silicon, so
  they run in `.github/workflows/vision-judge-mlx.yml` on `macos-latest`
  instead. Both dispatches read the tag and run the right tool: the decision
  model's closed questions go through `/v1/systemone`, the chat model's
  through `/api/chat`.
- **Colab, in the owner's Chrome** — `tools/colab_vision_judge.ipynb` on a
  free T4: the fast lane, for the CUDA seats (`mimo-v2.6:latest` and
  `gemma4:12b`, both chat shape). **Google blocks sign-ins from automated
  browsers** ("this browser or app may not be secure" — tried), so the Colab
  session can only live in your own Chrome. Quit Chrome fully once, then start
  it with the debugging port:

```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
```

  With that port open, the MCP's browser tools drive the notebook: upload,
  connect, Run all, collect. `tools/colab_autonomous.mjs` keeps the lane's
  scripted shape (staging, gist, notebook patch, sentinel polling,
  collection); its browser step needs that port.

- **Kaggle** — the unattended GPU: `tools/kaggle/run.sh` pushes a kernel, the
  Kaggle API runs it on a free T4, and the findings come back as kernel output.
  Needs your Kaggle account's auth once (`pip install kaggle; kaggle
  configure`) and the kernel's id set to your account.
- **This laptop** — CPU-only, so minutes per still; `qwen3-vl:4b` carries the
  proof cases here when the machine is on mains and a round trip to a GPU is
  not worth it.

The A/B between the two macOS seats is the point: `node tools/ab_compare.mjs`
blinds their answers, keeps the key in `.100x/vision/ab/key.md`, and the
machine-comparable part is answer status alone — which answer matches the still
is the adjudicator's call on the blinded file, and ground truth is the owner's.

Running a pass, wherever a model can run it:

```bash
node tools/vision_judge.mjs  --pass owed --model mimo-v2.6:latest        # the chat shape (any CUDA seat)
node tools/decider_judge.mjs --pass owed --model pplx-decider-flash:4b   # the decision shape (macOS only — MLX)
```

`--pass` is `owed` (lines 44-71 and the end card — what the film is still owed
a look at), `full` (all 71), or `smoke` (one still). A pass writes
`.100x/vision/findings-<model>.md` and one raw answer per (still, question)
under `.100x/vision/raw/`, each naming the still it saw, the byte length it
read, and the seconds the call took.

The pass has two knobs, both defaulting to the historical shape:
`KNOCK_VISION_CONCURRENCY` keeps N calls in flight against the one loaded
model (default 1 — one call at a time; a box bakes one, maybe two calls of a
12B in its 16 GB), and `KNOCK_VISION_TRANSPORT` picks the server shape:
`ollama` (`/api/chat`) or `llamacpp` (llama-server, `/v1/chat/completions`).
`--shard i/n` splits the still list by sorted filename — the same split
every runner computes — so a seat's pass runs on several machines at once.

What the judge cannot do, on purpose: a still cannot show motion, sound, or
anything off-frame, so nothing is asked about those and a model that says
"cannot tell" is recorded rather than smoothed over. The proof cases are two
copies of one still in `.100x/vision/work/`: a clean control, and the same
frame with the type band boxed out — the bytes outside the box are identical
to the film's still and the box measures black — and a pass that cannot tell
the two apart is a pass that saw nothing.

## The chapter pipeline

One dispatch, one whole chapter. Give it the chapter number and it builds the
film, checks it, puts both vision seats on it, and uploads it to YouTube —
private until you say otherwise:

```
Actions → chapter → Run workflow → chapter 2
```

`.github/workflows/chapter.yml` runs, in order: the bundle and the voices'
places on the clock, the mix, the picture — drawn in software, a quarter of
the film on each of four runners, joined back into one file — the ten
properties and their red twins, the stills pulled from the finished film,
both vision seats (each split across two runners, `smoke` by default — set
`judge-pass: owed` for lines 44-71 and the end card, at CPU-seat speed), the
blind A/B of their raw answers, and then the upload.

The one human gate is the credential, and it is yours: `YT_AUTH_JSON` — the
OAuth JSON you downloaded from Google Cloud — as a repository secret, plus
`YT_REFRESH_TOKEN` if that JSON carries no refresh token. Until those exist
the upload step fails and leaves the film in the artifacts, which is the
honest failure: a built film is not a published one.

The soundtrack is levelled to -13.5 LUFS and capped at a -1.5 dB true peak,
and the cap is measured on the file that ships, not asked of the encoder:
the mix is measured once, loudnormed in one linear pass, and trimmed by
straight gain until the delivered true peak is inside the ceiling. The mux
says the figure and fails the job rather than shipping quietly over it.

A quarter of the picture takes a runner about seventy minutes at best; the
film's masters are not in git (a render is 473 MB), so everything travels as
one-day artifacts.

## The runners, and what each is for

Every lane exists because silicon is not interchangeable. What each one is
for:

- **The four render slices** — the picture, drawn in software, a quarter of
  the film per runner, joined back into one file at the end. A frame is a
  function of the clock, so a quarter draws on its own and agrees with every
  other quarter. Equal quarters are not equal minutes, though: the picture
  costs per scene, so the slice holding the expensive seconds draws slowest,
  and the film waits for it.
- **The two judge shards per seat** — each vision seat judges on two
  runners, each its own 16 GB and its own pulled model. A 12B costs ~8 GB of
  that 16, so one box bakes one or two calls at a time: depth in judging
  comes from machines, not from one server's queue. Two calls in flight is
  the pool's default, and the blind A/B is untouched — both shards of a seat
  are the same model, and the compare happens between seats. The shard
  findings join back into one file per seat before the verdict reads them.
- **The batch bench** — ask for `bench: true` on a chapter dispatch and
  llama-server runs beside Ollama over the same smoke stills, two calls deep,
  with per-call seconds in the raw records. Ollama wraps llama.cpp and makes
  continuous batching an env knob; llama-server is the batcher itself. On
  four cores the slots share the same cores (depth is overlap, not
  multiples — the multiples are the judge shards' runners), so the bench,
  not a preference, names the lane default.
- **The ten property jobs** — the verify workflow's matrix: one job per
  property, each with the failing twin that proves it can fail. It replaced
  a single job that died at thirty minutes with the twins never reached.
- **The macOS MLX lane** — `molmo3:8b` and `pplx-decider-flash:4b` are
  MLX-gated: everywhere but Apple silicon they answer "this model requires
  MLX support". A `macos-latest` runner is their only lane.
- **The Colab T4 and the Kaggle T4** — free GPUs for the blind A/B. Colab
  runs in your own Chrome (Google blocks automated sign-ins); Kaggle needs
  no browser at all once its auth is set.
- **This laptop** — CPU-only and parked: it carries proof cases when on
  mains, and nothing by default.

## How the film is put together

- **The clock is the chapter.** `tools/build_story.mjs` reads the chapter, gives
  every line the time it needs to be read, and writes the clock. The film is as
  long as the chapter takes to say.
- **A frame is a function of the clock.** `window.render(t)` draws the frame for
  `t` and nothing else, so twenty workers can render the film at once and every
  worker agrees. `verify/check.mjs` draws the same times fresh and swept and
  compares the pixels; `verify/red.mjs` seeds a defect back in to show the
  check can fail.
- **A shot changes only what it names.** The stage rule lives in
  `src/scene/staging.js`, apart from the renderer: an actor that a shot does
  not name keeps the place and the pose the last shot gave it.
- **The type is in the picture.** A spoken line is painted into the shot, low
  and to the left, in the film's own face, with the name of the speaker above
  it, and it holds the words only while the voice is speaking them. The type
  is laid out to fit the band it sits in, so no line runs off the bottom of
  the frame.
- **The chapter is also text.** `out/chapter-transcript.md` carries every one of
  the seventy-one lines: the words a character says, timed to the voice that
  says them, and the narration around them, timed to the shot that shows it.
  It is a document rather than a subtitle track — it is not a `.srt`, and it
  does not sit under a name a player picks up on its own, because a player that
  loaded one would print a second copy of the words in its own font on top of
  the ones painted into the picture.
- **The camera is measured, not asserted.** `tools/shot_view.mjs` draws each
  shot, hides one actor at a time and draws it again; the actors whose frame
  changes are the ones the camera can see. The shot table the judge reads is
  built from that, so it cannot claim a two-shot is empty.
