"""Speak the chapter.

    node tools/py.mjs tools/voices.py

Every spoken word in the chapter gets a voice, one per character, and nothing
else is voiced: the narration is carried by the picture, as in the chapter it
comes from. Two narration lines carry speech inside them ("said with a sneer
on his face, ..."), and those words are spoken too, because a character saying
them is not narration.

Writes:
    out/voices/NNN.wav      one file per speech event, 24 kHz mono
    out/voices/voices.json  line, speaker, file, length, text
"""

import json
import os
import re
import sys
import wave

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'source', 'chapter_2.txt')
OUT = os.path.join(ROOT, 'out', 'voices')

SR = 24000

# Who speaks on which line of the chapter.
#   chen    Chen Ping, out of prison, cold
#   mother  Tang Hongying, his mother
#   bald    Bald Head, the collector
#   n1..n3  the neighbours in the corridor
#   men     the men who laugh with him
VOICES = {
    1: ('chen', 'am_echo', 0.97),
    6: ('chen', 'am_echo', 0.97),
    8: ('mother', 'af_aoede', 1.0),
    11: ('bald', 'am_michael', 0.92),
    13: ('mother', 'af_aoede', 1.02),
    16: ('n1', 'am_puck', 1.04),
    17: ('n2', 'am_fenrir', 1.05),
    18: ('n3', 'am_eric', 1.0),
    21: ('bald', 'am_michael', 0.9),
    22: ('bald', 'am_michael', 0.92),
    24: ('mother', 'af_aoede', 1.04),
    26: ('bald', 'am_michael', 0.88),
    27: ('chen', 'am_echo', 1.08),
    30: ('mother', 'af_aoede', 1.06),
    32: ('chen', 'am_echo', 0.99),
    34: ('bald', 'am_michael', 0.95),
    35: ('bald', 'am_michael', 0.95),
    36: ('bald', 'am_michael', 0.9),
    37: ('bald', 'am_michael', 0.9),      # the laugh
    39: ('chen', 'am_echo', 0.95),
    41: ('bald', 'am_michael', 0.93),
    46: ('chen', 'am_echo', 0.95),
    49: ('bald', 'am_michael', 0.9),
    55: ('mother', 'af_aoede', 1.0),
    58: ('bald', 'am_michael', 0.88),
    64: ('chen', 'am_echo', 0.92),
    67: ('bald', 'am_michael', 0.88),
    69: ('chen', 'am_echo', 0.95),
}

# The laugh is three people at once.
CHORUS = {
    37: [('men', 'af_sky', 1.0, 0.45), ('men', 'am_fenrir', 1.03, 0.35)],
}

QUOTED = re.compile(r'[“"]([^”"]+)[”"]')


def spoken_text(line):
    """The words a character says in this line, narration stripped."""
    spans = QUOTED.findall(line)
    if not spans:
        return None
    if line.lstrip().startswith(('“', '"')):
        return ' '.join(s.strip() for s in spans)
    # a narration line with speech inside it
    return ' '.join(s.strip() for s in spans)


def clean(text):
    text = text.replace('’', "'").replace('‘', "'")
    text = text.replace('“', '"').replace('”', '"')
    text = text.replace('…', '...').replace('——', ', ')
    text = re.sub(r'\s+', ' ', text).strip()
    text = text.replace('*', '')
    return text


def write_wav(path, audio):
    a = np.asarray(audio, dtype='float32')
    if a.ndim > 1:
        a = a.mean(axis=1) if a.shape[0] < a.shape[1] else a.mean(axis=0)
    peak = float(np.max(np.abs(a))) or 1.0
    a = (a / peak * 0.92)
    pcm = (a * 32767.0).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return len(pcm) / SR


def main():
    from kokoro import KPipeline
    import torch

    os.makedirs(OUT, exist_ok=True)
    lines = [l.strip() for l in open(SRC, encoding='utf-8').read().replace('\r\n', '\n').split('\n') if l.strip()]

    if len(sys.argv) > 1 and sys.argv[1] == '--list':
        for n, (spk, voice, speed) in sorted(VOICES.items()):
            print(n, spk, voice, '|', clean(spoken_text(lines[n - 1]))[:90])
        return

    pipe = KPipeline(lang_code='a')
    events = []
    for n in sorted(VOICES):
        spk, voice, speed = VOICES[n]
        text = clean(spoken_text(lines[n - 1]))
        if not text:
            print(f'line {n}: no speech found, skipped', file=sys.stderr)
            continue
        path = os.path.join(OUT, f'{n:03d}.wav')

        chunks = []
        try:
            for _, _, audio in pipe(text, voice=voice, speed=speed):
                a = audio.detach().cpu().numpy() if hasattr(audio, 'detach') else np.asarray(audio)
                chunks.append(a.reshape(-1))
        except Exception as exc:
            print(f'line {n}: voice {voice} failed ({exc}); this line is left silent', file=sys.stderr)
            continue
        wave_audio = np.concatenate(chunks) if chunks else np.zeros(1, dtype='float32')

        # the room is small and the voices are close to it
        wave_audio = wave_audio * 0.55

        # the laugh gets its company
        for who, v, s, gain in CHORUS.get(n, []):
            other = []
            for _, _, audio in pipe(text, voice=v, speed=s):
                a = audio.detach().cpu().numpy() if hasattr(audio, 'detach') else np.asarray(audio)
                other.append(a.reshape(-1))
            if other:
                o = np.concatenate(other) * gain
                pad = int(0.04 * SR)
                wave_audio[:min(len(wave_audio), len(o))] += 0.45 * o[:min(len(wave_audio), len(o))]
                if len(o) > len(wave_audio):
                    wave_audio = np.concatenate([wave_audio, o[len(wave_audio):] * 0.45])

        dur = write_wav(path, wave_audio)
        events.append({'n': n, 'speaker': spk, 'voice': voice, 'file': f'{n:03d}.wav', 'dur': round(dur, 3), 'text': text})
        print(f'{n:3d} {spk:7s} {dur:5.2f}s  {text[:70]}', flush=True)

    with open(os.path.join(OUT, 'voices.json'), 'w', encoding='utf-8') as f:
        json.dump(events, f, indent=2, ensure_ascii=False)
    print(f'\n{len(events)} speech events -> out/voices/')


if __name__ == '__main__':
    main()
