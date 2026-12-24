"""Speech-to-text: when each word of a recording is spoken. One model size for every style (see models.py).

  python aiquest/stt.py <recording> <out words.json> [--prompt "rare names, comma separated"]

  from aiquest.stt import words
  words(path_or_samples, prompt=None)  ->  [{"w": "word", "t": start s, "end": end s}, ...]

The settings are the ones every style was tested with: English, beam 5, no voice-activity filter, earlier text
not fed back (feeding it back makes the model skip ahead and drop words).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from aiquest import models  # noqa: E402
from aiquest.ffmpeg import samples  # noqa: E402


def words(audio, prompt=None, model=None, offset=0.0):
    """audio: a file path, or mono float samples at 16 kHz."""
    a = samples(audio, 16000) if isinstance(audio, str) else audio
    name = models.speech_model_name(model)
    lang = models.speech_language(name)
    segs, _ = models.whisper(model).transcribe(a, word_timestamps=True, language=lang, vad_filter=False, beam_size=5,
                                               condition_on_previous_text=False, initial_prompt=prompt or None)
    return [{'w': w.word.strip(), 't': round(w.start + offset, 3), 'end': round(w.end + offset, 3)}
            for s in segs for w in s.words if w.end > w.start]


if __name__ == '__main__':
    args = sys.argv[1:]
    prompt = None
    if '--prompt' in args:
        k = args.index('--prompt')
        prompt = args[k + 1]
        del args[k:k + 2]
    if len(args) != 2:
        sys.exit(__doc__)
    out = words(args[0], prompt)
    json.dump(out, open(args[1], 'w', encoding='utf-8'), indent=0, ensure_ascii=False)
    print(f'wrote {args[1]}: {len(out)} words, last one ends at {out[-1]["end"] if out else 0:.1f} s')
