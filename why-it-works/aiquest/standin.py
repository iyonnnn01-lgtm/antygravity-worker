"""The stand-in voice: one computer voice, the same in every style and on every system. FOR TESTS AND DRAFTS ONLY.

  python aiquest/standin.py <lines file> <out.wav> [--json times.json] [--speed 1.0] [--pause 0.3]
                            [--lead 0.25] [--tail 0.4] [--rate 24000]

  lines file   .txt: one spoken line per row (empty rows and rows starting with # are skipped), or
               .json: a list of strings, or of {"text": ..., "say": ..., "pause": seconds, "id": ...}
               ("say" is the spoken form when "text" is the caption form, such as "fifteen eighty-eight" for "1588")
  out.wav      16-bit mono
  --json       when each line and each word is spoken:
               {"source": "standin", "voice": ..., "duration": s,
                "lines": [{"i": 0, "id": ..., "text": ..., "t": s, "end": s, "words": [{"w": ..., "t": s, "end": s}]}]}
               A line's times are exact. Word times inside a line are spread by word length: good for a draft.

The voice is Kokoro-82M v1.0 (Apache-2.0 licence), voice "am_michael", run on this computer with onnxruntime.
No account and no key. It downloads once (338 MB). The way the model is called follows the kokoro-onnx project
(MIT licence, github.com/thewh1teagle/kokoro-onnx).
"""
import json
import os
import re
import shutil
import sys
import tempfile
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from aiquest import models  # noqa: E402

SR = 24000
MAX_PHONEMES = 510
NOTE = 'STAND-IN VOICE: for drafts and tests only. Replace it with a real voice before publishing.'
# The model's alphabet (phoneme -> token number), from Kokoro-82M's config.json.
VOCAB = {";": 1, ":": 2, ",": 3, ".": 4, "!": 5, "?": 6, "—": 9, "…": 10, "\"": 11, "(": 12, ")": 13,
         "“": 14, "”": 15, " ": 16, "̃": 17, "ʣ": 18, "ʥ": 19, "ʦ": 20, "ʨ": 21,
         "ᵝ": 22, "ꭧ": 23, "A": 24, "I": 25, "O": 31, "Q": 33, "S": 35, "T": 36, "W": 39, "Y": 41,
         "ᵊ": 42, "a": 43, "b": 44, "c": 45, "d": 46, "e": 47, "f": 48, "h": 50, "i": 51, "j": 52, "k": 53,
         "l": 54, "m": 55, "n": 56, "o": 57, "p": 58, "q": 59, "r": 60, "s": 61, "t": 62, "u": 63, "v": 64, "w": 65,
         "x": 66, "y": 67, "z": 68, "ɑ": 69, "ɐ": 70, "ɒ": 71, "æ": 72, "β": 75,
         "ɔ": 76, "ɕ": 77, "ç": 78, "ɖ": 80, "ð": 81, "ʤ": 82, "ə": 83,
         "ɚ": 85, "ɛ": 86, "ɜ": 87, "ɟ": 90, "ɡ": 92, "ɥ": 99, "ɨ": 101,
         "ɪ": 102, "ʝ": 103, "ɯ": 110, "ɰ": 111, "ŋ": 112, "ɳ": 113, "ɲ": 114,
         "ɴ": 115, "ø": 116, "ɸ": 118, "θ": 119, "œ": 120, "ɹ": 123, "ɾ": 125,
         "ɻ": 126, "ʁ": 128, "ɽ": 129, "ʂ": 130, "ʃ": 131, "ʈ": 132, "ʧ": 133,
         "ʊ": 135, "ʋ": 136, "ʌ": 138, "ɣ": 139, "ɤ": 140, "χ": 142, "ʎ": 143,
         "ʒ": 147, "ʔ": 148, "ˈ": 156, "ˌ": 157, "ː": 158, "ʰ": 162, "ʲ": 164,
         "↓": 169, "→": 171, "↗": 172, "↘": 173, "ᵻ": 177}


def _espeak():
    """Point the phonemizer at the espeak-ng that came with the espeakng-loader package."""
    try:
        import espeakng_loader
        from phonemizer.backend.espeak.wrapper import EspeakWrapper
    except Exception:
        sys.exit('The stand-in voice packages are not installed. Run: node run.mjs setup')
    data = espeakng_loader.get_data_path()
    # On Windows espeak-ng opens its data with narrow-character calls: a long path, or one with letters
    # outside ASCII (a user name with an accent), fails. Use a short copy in the temp folder then.
    if os.name == 'nt' and (len(data) > 180 or not data.isascii()):
        short = os.path.join(tempfile.gettempdir(), 'aiquest-espeak-ng-data')
        if not short.isascii():
            short = os.path.join(os.environ.get('SystemDrive', 'C:') + os.sep, 'ProgramData', 'aiquest-espeak-ng-data')
        if not os.path.isdir(short):
            staging = f'{short}.{os.getpid()}'
            shutil.copytree(data, staging)
            try:
                os.rename(staging, short)
            except OSError:
                shutil.rmtree(staging, ignore_errors=True)
        data = short
    EspeakWrapper.set_data_path(data)
    EspeakWrapper.set_library(espeakng_loader.get_library_path())


class Voice:
    def __init__(self, voice=models.STANDIN_VOICE):
        try:
            import onnxruntime as rt
        except Exception:
            sys.exit('The stand-in voice packages are not installed. Run: node run.mjs setup')
        folder = models.fetch_kokoro()
        _espeak()
        opts = rt.SessionOptions()
        opts.log_severity_level = 3
        self.sess = rt.InferenceSession(os.path.join(folder, 'kokoro-v1.0.onnx'), sess_options=opts,
                                        providers=['CPUExecutionProvider'])
        voices = np.load(os.path.join(folder, 'voices-v1.0.bin'))
        if voice not in voices:
            sys.exit(f'The voice "{voice}" is not in the voice file.')
        self.style = voices[voice]
        self.name = voice

    def phonemes(self, text):
        import phonemizer
        ph = phonemizer.phonemize(text.strip(), 'en-us', preserve_punctuation=True, with_stress=True)
        return ' '.join(''.join(c for c in ph if c in VOCAB).split())

    def _infer(self, ph, speed):
        tokens = [VOCAB[c] for c in ph]
        style = self.style[min(len(tokens), len(self.style)) - 1]
        audio = self.sess.run(None, {'tokens': np.array([[0, *tokens, 0]], dtype=np.int64),
                                     'style': np.asarray(style, dtype=np.float32),
                                     'speed': np.array([speed], dtype=np.float32)})[0]
        return np.asarray(audio, dtype=np.float32).ravel()

    def say(self, text, speed=1.0):
        """One line of text as samples at 24 kHz, without silence before or after it."""
        parts = []
        for piece in _pieces(text):
            ph = self.phonemes(piece)
            if not ph:
                continue
            if len(ph) > MAX_PHONEMES:  # a single run with no place to split: cut it at spaces
                cut, cur = [], ''
                for word in ph.split(' '):
                    if cur and len(cur) + 1 + len(word) > MAX_PHONEMES:
                        cut.append(cur)
                        cur = word
                    else:
                        cur = f'{cur} {word}'.strip()
                chunks = cut + [cur]
            else:
                chunks = [ph]
            for c in chunks:
                a = _trim(self._infer(c[:MAX_PHONEMES], speed))
                if len(a):
                    parts.append(a)
                    parts.append(np.zeros(int(0.12 * SR), np.float32))
        if not parts:
            return np.zeros(0, np.float32)
        return np.concatenate(parts[:-1])


def _pieces(text):
    """A line as pieces the model can speak in one pass (it takes about 500 sounds, roughly 60 words)."""
    text = ' '.join(text.replace('|', ' ').split())
    if len(text) <= 300:
        return [text] if text else []
    out, cur = [], ''
    for sent in re.split(r'(?<=[.!?…;:])\s+', text):
        if cur and len(cur) + 1 + len(sent) > 300:
            out.append(cur)
            cur = sent
        else:
            cur = f'{cur} {sent}'.strip()
    return out + ([cur] if cur else [])


def _trim(a):
    """Cut the model's own silence at both ends, keeping a little air."""
    if not len(a):
        return a
    n = SR // 100
    k = len(a) // n
    if k < 3:
        return a
    level = np.sqrt((a[:k * n].reshape(k, n) ** 2).mean(1))
    loud = np.where(level > max(0.004, level.max() * 0.03))[0]
    if not len(loud):
        return a[:0]
    s = max(0, loud[0] * n - int(0.02 * SR))
    e = min(len(a), (loud[-1] + 1) * n + int(0.06 * SR))
    out = a[s:e].copy()
    f = min(len(out) // 2, int(0.005 * SR))
    if f:
        out[:f] *= np.linspace(0, 1, f)
        out[-f:] *= np.linspace(1, 0, f)
    return out


def read_lines(path):
    if path.lower().endswith('.json'):
        data = json.load(open(path, encoding='utf-8'))
        if isinstance(data, dict):
            data = data.get('lines') or data.get('phrases') or []
        return [{'text': x} if isinstance(x, str) else dict(x) for x in data]
    rows = [r.strip() for r in open(path, encoding='utf-8-sig').read().splitlines()]
    return [{'text': r} for r in rows if r and not r.startswith('#')]


def word_times(text, t, end):
    """Spread a line's words over its exact span by their length. An estimate, good enough for a draft."""
    words = text.replace('|', ' ').split()
    if not words:
        return []
    weight = [len(re.sub(r'[^A-Za-z0-9]', '', w)) + 1.5 for w in words]
    total, out, cur = sum(weight), [], t
    for w, k in zip(words, weight):
        d = (end - t) * k / total
        out.append({'w': w, 't': round(cur, 3), 'end': round(cur + d, 3)})
        cur += d
    return out


def make(lines, out_wav, speed=1.0, pause=0.3, lead=0.25, tail=0.4, rate=SR, voice=models.STANDIN_VOICE):
    """Speak the lines into out_wav. Returns the timing data (see the top of this file)."""
    v = Voice(voice)
    chunks, timed, t = [np.zeros(int(lead * SR), np.float32)], [], lead
    for i, line in enumerate(lines):
        text = line['text']
        a = v.say(line.get('say') or text, speed)
        if not len(a):
            print(f'  WARNING: nothing to say in line {i + 1}: {text!r}')
        dur = len(a) / SR
        gap = float(line.get('pause', line.get('gap', pause)))
        row = {'i': i, 'text': text, 't': round(t, 3), 'end': round(t + dur, 3),
               'words': word_times(text, t, t + dur)}
        if 'id' in line:
            row['id'] = line['id']
        timed.append(row)
        chunks += [a, np.zeros(int(gap * SR), np.float32)]
        t += dur + int(gap * SR) / SR
        print(f'  line {i + 1}/{len(lines)}  {dur:5.2f} s', flush=True)
    chunks[-1] = np.zeros(int(tail * SR), np.float32)
    audio = np.concatenate(chunks)
    peak = float(np.abs(audio).max()) or 1.0
    audio = audio * min(1.0, 0.89 / peak) if peak > 0.89 else audio
    os.makedirs(os.path.dirname(os.path.abspath(out_wav)) or '.', exist_ok=True)
    tmp = out_wav if rate == SR else out_wav + '.24k.wav'
    w = wave.open(tmp, 'wb')
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())
    w.close()
    if rate != SR:
        import subprocess
        from aiquest.ffmpeg import need
        subprocess.run([need(), '-y', '-v', 'error', '-i', tmp, '-ac', '1', '-ar', str(rate), '-c:a', 'pcm_s16le',
                        out_wav], check=True)
        os.remove(tmp)
    return {'source': 'standin', 'engine': 'Kokoro-82M v1.0', 'voice': v.name, 'speed': speed, 'sample_rate': rate,
            'duration': round(len(audio) / SR, 3), 'note': NOTE, 'lines': timed}


if __name__ == '__main__':
    args = sys.argv[1:]
    opt = {'--speed': 1.0, '--pause': 0.3, '--lead': 0.25, '--tail': 0.4, '--rate': SR, '--json': None}
    pos = []
    while args:
        a = args.pop(0)
        if a in opt:
            if not args:
                sys.exit(__doc__)
            val = args.pop(0)
            opt[a] = val if a == '--json' else (int(val) if a == '--rate' else float(val))
        else:
            pos.append(a)
    if len(pos) != 2:
        sys.exit(__doc__)
    data = make(read_lines(pos[0]), pos[1], opt['--speed'], opt['--pause'], opt['--lead'], opt['--tail'], opt['--rate'])
    if opt['--json']:
        json.dump(data, open(opt['--json'], 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f"wrote {pos[1]}: {data['duration']:.1f} s, {len(data['lines'])} lines, voice {data['voice']}")
    print(NOTE)
