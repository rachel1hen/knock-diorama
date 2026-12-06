# The parallel lanes — design

Date: 2026-12-06
Status: approved in conversation, waiting on implementation
Scope: the chapter pipeline's runners, the judge pass, the verify workflow, and the README that explains them

## Why this design, in measured numbers

The chapter run in flight (47594444623) tells the whole story of where the
four hours go: setup, clock, voices and mix together cost **60 seconds**;
"the picture, rendered in software" then ran **3 h 12 m** and counting, and
the judges had seen nothing at all. One runner has 4 cores and the render
already asks for all of them (`--workers 4`), so no per-job timeout change
makes it faster — only more machines can.

The verify side is measured too (run 47600789828 and its six siblings): the
30-minute job ceiling has killed every one of the last seven pushes at
~30:02, of which the framings draw costs ~11.5 min and the ten properties
were killed at 18.7 min mid-run. **The red twins have never executed on CI.**
A check nobody runs cannot fail at anyone.

And the RAM math that shapes the judge design: one loaded `gemma4:12b` costs
~8 GB of a free runner's 16 GB, so one box bakes one, maybe two vision calls
at once. Depth in batch must come from machines, not from one server's queue.

## The six changes

### 1. Render shards — the 4 h becomes ~50 min

`chapter.yml`'s film job stops rendering its own picture. A dispatch matrix
of **4 render jobs** each: checkout, deps, bundle, clock and voices, then

```
node tools/render.mjs --swiftshader --workers 4 --from S0 --to S1 --out out/segment-N.mp4
```

with the segment uploaded as an artifact. The tool already takes spans —
"frame is a function of the clock, so a slice can be drawn on its own"
(tools/render.mjs:88) — and the `render-is-pure` property is the standing
proof that slices stitch. Shard bounds are **whole seconds** (frame-aligned
at 24 fps). The mux gains one concat step before the soundtrack mixes in,
and the existing frame-count gate ("the whole video gets its frame-count")
must pass on the concat output — the stitches have a check they can fail.

Four shards because 3.2 h / 4 ≈ 48 min per shard against ~2 min of per-job
setup; the free tier has 20 concurrent jobs, so raising the count later is a
one-number change when the measured numbers ask for it.

### 2. Judge shards — two runners per seat, each with its own 16 GB

The judges job's existing seat matrix becomes **seat × 2 shards** (four
jobs). Each job pulls its own model and takes a deterministic fraction of the
stills by sorted filename. Findings come back as slices merged **in filename
order** into the same shape the verdict and triage read today, so neither
gate changes. The blind A/B stays intact: both shards of a seat are the same
model; the compare happens between seats exactly as now.

### 3. The pool inside every runner

`tools/vision_judge.mjs` gains `KNOCK_VISION_CONCURRENCY` (default **1 =
byte-identical to today**): the pass sends the next (still × question) call
as each one returns, at most N in flight against the one loaded model. Stills
walk in filename order and questions in list order, so findings entries keep
their order regardless of completion. Two honesty rules carry over unchanged:

- a dead server stops the pass loudly, with nothing written for the frames it
  did not see;
- a single call that fails (a model that cannot take images) is recorded
  unanswered with its own error, and the pass continues.

New: every raw record carries **per-call wall seconds** — the artifact the
batch bench and every later tuning argument reads.

### 4. The verify matrix — red twins finally run

`diorama-verify.yml` splits three ways:

- a **framings job** that draws the camera frames once (~11.5 min) and
  uploads them as an artifact, instead of redrawing them per property;
- a **matrix over the ten properties** (`node verify/check.mjs <name>` — the
  switch already exists), one job per name, `fail-fast: false`, each with its
  own 30-minute ceiling so a hang names its property;
- the matching **red twin in the same job** (`node verify/red.mjs <name>`),
  which needs the same argv filter `check.mjs` already has.

A green verify finally means: all ten properties ran, and all ten proved they
can fail.

### 5. The llama.cpp lane, and the batch bench that decides it

`vision_judge.mjs` gains a second transport behind one env:
`KNOCK_VISION_TRANSPORT=ollama|llamacpp` (default ollama). The llama.cpp
transport runs `llama-server` over the same GGUF files with `--parallel`
slots and speaks `/v1/chat/completions` with base64 images.

Why llama.cpp belongs in this build and not on a shelf: continuous batching
is its primary design, not an env knob; it has finer controls (ubatch,
`--cache-reuse`, KV limits); it carries no daemon; and Ollama is a wrapper
over it that often lags upstream. The honest ceiling: these runners have 4
cores, and batch depth shares cores — parallel depth overlaps one call's
prompt processing with another's decode (tens of percent), while the
multiples come from the machine shards of §2.

The **batch bench** rides the first chapter run's judge shards: one extra job
per transport, each reading the same small still set (the smoke pass's line
011 and its siblings) on the same box class, per-call seconds recorded.
Whichever stack wins on its own numbers becomes the lane default — the win
stays proven rather than assumed.

### 6. The README's runner section

A new section, **"The runners, and what each is for"**, in the repo's own
voice: what each runner exists for — the four render shards, the judge seats
and their two shards each (what one 16 GB holds, why a seat never shares a
box), the ten verify property jobs, the macOS MLX lane (molmo3 and the
decider, Apple-only), the Colab T4, the Kaggle lane, and the parked laptop.

The stale paragraph that describes the old `knock` repo's CI ("twenty
runners each draw a slice...") is rewritten to point here. That paragraph is
also the precedent: the historical CI already shattered the render across
runners, and worked.

## Failure behavior, unchanged

Everything in the current design's honesty section carries over: unseen
frames get nothing, unanswered models get their own error, findings wear
dates from the build they judged, and a green workflow is not a verdict —
the findings artifact is.

## Non-goals

- Judging every 24 fps frame (rejected: thousands of images per chapter on
  free seats; the per-shot stills are the pass).
- Paralleling `decider_judge.mjs` this round (later, same pattern once the
  chat seat proves the shape).
- A paid GPU runtime (the bench may one day ask; nothing waits on it today).

## What the plan must build, in order

1. The pool + per-call seconds in `vision_judge.mjs` (§3) — smallest, and the
   bench data depends on it.
2. The verify matrix + `red.mjs` argv filter + framings artifact (§4) —
   independent of everything else, and stops a two-day-old blind spot.
3. The judge Shard matrix + findings merge (§2).
4. The transport adapter + batch bench (§5) — rides on 1.
5. The render shards + concat gate (§1) — the biggest wall-clock win; carries
   its own provenance check.
6. The README section (§6) — last, so it describes what actually exists.
