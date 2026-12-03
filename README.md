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

The film is also drawn on GitHub Actions, in the `knock` repo on the branch
`diorama`: twenty runners each draw a slice, a job mixes the sound and the
subtitles, a join job muxes and checks the film, and the NVIDIA judge reads
the result. `npm run render` is what to run while changing a shot; CI is what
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
