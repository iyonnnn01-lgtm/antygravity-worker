"""A raw recording with retakes becomes a clean read of the script: best take per line, no fillers, no dead air.

The narrator records straight through, without editing. Retakes, false starts, "um"s, long pauses and talk
between lines ("wait, again") are all fine. The same tool is in every style.

  python aiquest/retakes.py <lines file> <raw recording> <out voice.wav> [--edit edit.json] [--words raw_words.json]
                            [--names "rare names, comma separated"]

  lines file   .txt: one script line per row (empty rows and rows starting with # are skipped), or
               .json: a list of strings, or of {"id": ..., "text": ..., "pause": seconds, "take": N}
  out          the edited voice (48 kHz mono), which the style then times like any clean recording
  --edit       what was kept and cut, with the raw times of every take, so a choice can be checked or overridden

How it works:
  1. Splits the raw file at pauses and transcribes each piece. The prompt asks for fillers, so "um" and "uh"
     show up as words and can be cut.
  2. Finds every take of every script line: each stretch of the transcript that matches the line.
  3. Picks one take per line, in script order. A complete take beats a broken one; between equally complete
     takes, the LAST one wins, because a narrator redoes a line when the earlier one was worse.
     Lines read straight on, with nothing said in between, keep the narrator's own pause (unless it drags).
  4. Cuts each take at the real pauses around it (from the audio's energy, not the model's rough word times).
     Inside a take it cuts fillers, stutters and repeated words, and shortens long pauses.
  5. Joins the takes with set pauses (each line's "pause", else 0.3 s), filled with the recording's own room
     tone so the gaps don't sound dead.

Override a choice: give the line "take": N (1 = first take in the recording) and run again.
"""
import difflib
import json
import os
import re
import subprocess
import sys
import wave

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from aiquest import models  # noqa: E402
from aiquest.ffmpeg import need  # noqa: E402

SR = 48000
FRAME = 480  # 10 ms
FILLERS = {'um', 'umm', 'uh', 'uhh', 'uhm', 'er', 'erm', 'ah', 'ahh', 'hmm', 'hm', 'mm', 'mmm', 'eh', 'mhm',
           # Indonesian (a filler is only cut when the script does not contain it at that place)
           'em', 'emm', 'ehm', 'ee', 'eee', 'hem', 'anu'}
# What the model is asked to write out, so the fillers can be cut instead of silently skipped.
FILLER_PROMPT = {'en': 'Um, uh, so, the, uh, like.', 'id': 'Eh, em, anu, jadi, ya, gitu.'}
# Spoken and written forms that should count as the same word.
CANON = {'kilometers': 'km', 'kilometres': 'km', 'kilometer': 'km', 'centimeters': 'cm', 'centimetres': 'cm',
         'percent': '%', 'okay': 'ok', 'tenth': 'x', '10th': 'x',
         'sentimeter': 'cm', 'persen': '%', 'oke': 'ok'}
# The model writes numbers as digits ("130", "1588") where a script may spell them out ("one hundred and
# thirty", "fifteen eighty-eight"), so both sides are turned into digits before they are compared.
_UNITS = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen '
                                     'fourteen fifteen sixteen seventeen eighteen nineteen'.split())}
_TENS = {w: i for i, w in zip(range(20, 100, 10), 'twenty thirty forty fifty sixty seventy eighty ninety'.split())}
_BIG = {'thousand': 1000, 'million': 1000000}


def _number(toks, i):
    """Read number words from toks[i]. Returns (index after them, value), or (i, None) when there are none."""
    total = cur = 0
    last, j = None, i
    while j < len(toks):
        t = toks[j]
        if t in _UNITS and (last in (None, 'hundred', 'and', 'big') or (last == 'tens' and 0 < _UNITS[t] < 10)):
            cur, last = cur + _UNITS[t], 'unit'
        elif t in _TENS and last in (None, 'hundred', 'and', 'big'):
            cur, last = cur + _TENS[t], 'tens'
        elif t == 'hundred' and last in ('unit', 'tens') and 0 < cur < 100:
            cur, last = cur * 100, 'hundred'
        elif t in _BIG and last in ('unit', 'tens', 'hundred') and cur > 0:
            total, cur, last = total + cur * _BIG[t], 0, 'big'
        elif t == 'and' and last in ('hundred', 'big') and j + 1 < len(toks) and (toks[j + 1] in _UNITS or toks[j + 1] in _TENS):
            last = 'and'
        else:
            break
        j += 1
    return (j, total + cur) if j > i else (i, None)


_ID_UNITS = {w: i for i, w in enumerate('nol satu dua tiga empat lima enam tujuh delapan sembilan'.split())}


def _number_id(toks, i):
    """Indonesian number words from toks[i]: "sembilan puluh" 90, "seratus dua puluh tiga" 123, "lima belas" 15,
    "dua ribu dua puluh enam" 2026. Returns (index after them, value), or (i, None) when there are none."""
    total = grp = 0      # total: thousands and millions done; grp: the group below a thousand
    unit = None          # a single digit waiting for puluh / belas / ratus / ribu / juta
    j = i
    while j < len(toks):
        t = toks[j]
        if t in _ID_UNITS and unit is None:
            unit = _ID_UNITS[t]
        elif t == 'sepuluh' and unit is None:
            grp += 10
        elif t == 'sebelas' and unit is None:
            grp += 11
        elif t == 'belas' and unit is not None:
            grp, unit = grp + 10 + unit, None
        elif t == 'puluh' and unit is not None:
            grp, unit = grp + unit * 10, None
        elif t == 'seratus' and unit is None:
            grp += 100
        elif t == 'ratus' and unit is not None:
            grp, unit = grp + unit * 100, None
        elif t in ('ribu', 'juta') and (unit is not None or grp):
            grp, unit = grp + (unit or 0), None
            total, grp = total + grp * (1000 if t == 'ribu' else 1000000), 0
        elif t in ('seribu', 'sejuta') and unit is None:
            total += 1000 if t == 'seribu' else 1000000
        else:
            break
        j += 1
    if unit is not None:
        grp += unit
    return (j, total + grp) if j > i else (i, None)


def _digits(toks, reader=_number):
    out, spelled, i = [], [], 0
    while i < len(toks):
        j, val = reader(toks, i)
        if val is None:
            out.append(toks[i])
            spelled.append(False)
            i += 1
            continue
        # A year read as two numbers: "fifteen eighty-eight" is 1588, "ten sixty-six" is 1066 (English only).
        if reader is _number and out and spelled[-1] and 10 <= int(out[-1]) <= 20 and 10 <= val <= 99 and j - i <= 2:
            out[-1] += str(val)
            spelled[-1] = False
        else:
            out.append(str(val))
            spelled.append(True)
        i = j
    return out


DEFAULT_PAUSE = 0.3  # silence between two lines, in seconds; a natural read runs about 0.2-0.3
PAD = 0.17  # each take keeps 0.05 s before the voice and 0.12 s after it
LEAD, TAIL = 0.3, 0.6


def norm(s):
    reader = _number_id if models.language() == 'id' else _number
    return [CANON.get(t, t) for t in _digits(re.findall(r"[a-z0-9%]+", s.lower().replace(',', '').replace('-', ' ')), reader)]


def load(path, sr):
    raw = subprocess.run([need(), '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


class Energy:
    """10 ms frame loudness, and a speech/silence threshold set from this recording's own levels."""

    def __init__(self, a):
        n = len(a) // FRAME
        fr = a[:n * FRAME].reshape(n, FRAME)
        self.db = 20 * np.log10(np.sqrt((fr ** 2).mean(1)) + 1e-9)
        floor, speech = np.percentile(self.db, 10), np.percentile(self.db, 95)
        self.thr = max(floor + 12, speech - 35)
        self.silent = self.db < self.thr
        # Soft sounds at the edge of a word ("f", "s", "th", "h") sit well below speech level but above the
        # room. Cuts only move into true room tone, never into these.
        self.soft = self.db >= floor + 10
        self.n = n

    def f(self, t):
        return int(np.clip(round(t * SR / FRAME), 0, self.n - 1))

    def t(self, f):
        return f * FRAME / SR

    # A pause is 120 ms or more below speech level. Shorter dips happen inside words: the closure before
    # the "t" in "fifteen" is about 40 ms of near-silence, and cutting there clipped "Fif-" off.
    PAUSE_FRAMES = 12
    SOFT_FRAMES = 15  # an "f" or "s" lasts up to about 150 ms; anything longer is a breath

    def onset(self, t, back=0.9, fwd=0.6):
        """Where speech starts near time t: the end of a pause, picking the one closest to t, or None.
        Whisper's word start can be 0.7 s off either way, so it looks both before and after t. A click or
        lip smack doesn't count as speech: the voice must hold for most of the next 100 ms. From the pause's
        end it walks back over soft sounds, so a leading "f" or "s" is kept."""
        P = self.PAUSE_FRAMES
        best = None
        for f in range(max(P, self.f(t - back)), self.f(t + fwd)):
            if self.silent[f - P:f].all() and not self.silent[f] and (~self.silent[f:f + 10]).sum() >= 8:
                if best is None or abs(self.t(f) - t) < abs(self.t(best) - t):
                    best = f
        if best is None:
            return None
        f, lim = best, max(0, best - self.SOFT_FRAMES)  # a breath before the line is soft too: don't keep it
        while f > lim and self.soft[f - 1]:
            f -= 1
        return self.t(f)

    def speech_span(self, a, b):
        """First and last frame times between a and b with any voice in them, soft sounds included."""
        fa, fb = self.f(a), self.f(b)
        idx = np.where(self.soft[fa:fb + 1])[0]
        if not len(idx):
            return a, b
        return self.t(fa + idx[0]), self.t(fa + idx[-1] + 1)

    def offset(self, t, back=0.12, fwd=0.5):
        """Where speech ends near time t: the start of the first pause after it, or None.
        It then walks on over soft sounds, so a trailing "s" or breathy end is kept."""
        P = self.PAUSE_FRAMES
        for f in range(self.f(t - back), self.f(t + fwd)):
            if self.silent[f:f + P].all():
                lim = min(self.n - 1, f + self.SOFT_FRAMES)
                while f < lim and self.soft[f]:
                    f += 1
                return self.t(f)
        return None

    def runs(self, a, b, min_len):
        """Silent runs of at least min_len seconds between times a and b, as (start, end) times."""
        out, start = [], None
        for f in range(self.f(a), self.f(b) + 1):
            if self.silent[f] and start is None:
                start = f
            elif not self.silent[f] and start is not None:
                if self.t(f - start) >= min_len:
                    out.append((self.t(start), self.t(f)))
                start = None
        if start is not None and self.t(self.f(b) + 1 - start) >= min_len:
            out.append((self.t(start), self.t(self.f(b) + 1)))
        return out


def whisper():
    return models.whisper()


def filler_prompt():
    return FILLER_PROMPT.get(models.language(), FILLER_PROMPT['en'])


def transcribe_slice(a16, s, e, names):
    """Transcribe one short stretch on its own. Used when a take looks like it hides a restart."""
    seg = a16[int(s * 16000):int(e * 16000)]
    res, _ = whisper().transcribe(seg, word_timestamps=True, language=models.speech_language(), beam_size=5,
                                  vad_filter=False, condition_on_previous_text=False,
                                  initial_prompt=f'{filler_prompt()} {names}'.strip())
    return [dict(w=w.word.strip(), t=round(w.start + s, 3), end=round(w.end + s, 3))
            for r in res for w in r.words if w.end > w.start]


# Whisper sometimes swallows a restart into one stretched word: in one take, "I" ran 3.1 s and
# hid a second "Frederick is said to have boasted". No real word in these scripts lasts this long.
LONG_WORD = 1.0


# With the filler prompt the model now and then skips whole sentences of a fast read (on an eight-minute
# recording: 53 of 301 lines). The skipped time shows up as one stretched word ("two." ran 26 s) or as a gap
# between two words that is full of voice. A piece with this much unheard voice is heard again without the prompt.
UNHEARD = 2.0


def unheard(words, s, e, en):
    """The longest stretch of voice in the piece s-e, in seconds, that no word accounts for."""
    worst, prev = 0.0, s
    for w in words + [dict(t=e, end=e)]:
        for a, b in ((prev, w['t']), (w['t'] + LONG_WORD, w['end'])):  # the gap before the word; a word's overlong tail
            if b - a >= UNHEARD:
                worst = max(worst, float((~en.silent[en.f(a):en.f(b)]).sum()) * FRAME / SR)
        prev = max(prev, w['end'])
    return worst


def transcribe(a16, en, names):
    """Transcribe in pieces split at pauses. Whisper drops lines on long files; short pieces keep it honest."""
    model = whisper()
    total = len(a16) / 16000
    cuts = [0.0] + [(s + e) / 2 for s, e in en.runs(0, total, 0.35)] + [total]
    pieces, start = [], 0.0
    for c in cuts[1:]:
        if c - start >= 20 or c == total:
            pieces.append((start, c))
            start = c
    # Fillers in the prompt make Whisper write them out instead of silently skipping them.
    prompt = f'{filler_prompt()} {names}'.strip()

    def hear(seg, s, prompt):
        res, _ = model.transcribe(seg, word_timestamps=True, language=models.speech_language(), beam_size=5,
                                  vad_filter=False, condition_on_previous_text=False, initial_prompt=prompt)
        return [dict(w=w.word.strip(), t=round(w.start + s, 3), end=round(w.end + s, 3))
                for r in res for w in r.words if w.end > w.start]

    words = []
    for s, e in pieces:
        seg = a16[int(s * 16000):int(e * 16000)]
        if len(seg) < 1600:
            continue
        got, note = hear(seg, s, prompt), ''
        lost = unheard(got, s, e, en)
        if lost >= UNHEARD:
            again = hear(seg, s, names.strip() or None)
            if unheard(again, s, e, en) < lost:
                got, note = again, f'   ({lost:.1f} s of voice had no words: heard again without the filler prompt)'
        words += got
        print(f'  transcribed {s:6.1f}-{e:6.1f} s{note}', flush=True)
    return words


def tokens(words):
    toks = []
    for i, wd in enumerate(words):
        if toks and re.fullmatch(r'\s*,\d+[.,?!]?', wd['w']):  # "90" + ",000"
            toks[-1]['tok'] += norm(wd['w'])[0]
            toks[-1]['end'] = wd['end']
            continue
        frag = wd['w'].endswith('-')  # Whisper marks cut-off words like "squ-"
        for piece in norm(wd['w']):
            toks.append(dict(tok=piece, t=wd['t'], end=wd['end'], frag=frag, w=i))
    return toks


def alike(a, b):
    """The same word, or the model's near miss of it: "hopped" for "hop", "Lowland" for "Lolland"."""
    if a == b:
        return True
    if a.isdigit() or b.isdigit() or a[0] != b[0]:
        return False
    if min(len(a), len(b)) >= 3 and (a.startswith(b) or b.startswith(a)) and abs(len(a) - len(b)) <= 3:
        return True
    return min(len(a), len(b)) >= 4 and difflib.SequenceMatcher(None, a, b).ratio() >= 0.72


def takes_of(ptoks, toks):
    """Every stretch of the transcript that reads as this line, best window per stretch."""
    n = len(ptoks)
    # A heard word that is a near miss of one of this line's words counts as that word.
    pset, alias = set(ptoks), {}
    for x in toks:
        t = x['tok']
        if t not in alias:
            alias[t] = t if t in pset else next((p for p in ptoks if alike(t, p)), t)
    first = set(ptoks[:3])
    cands = []
    for s in range(len(toks)):
        if alias[toks[s]['tok']] not in first:
            continue
        for L in range(max(1, n - 2), n + 5):
            win = toks[s:s + L]
            if len(win) < L:
                break
            wt = [alias[x['tok']] for x in win]
            sm = difflib.SequenceMatcher(None, ptoks, wt, autojunk=False)
            blocks = [b for b in sm.get_matching_blocks() if b.size]
            matched = sum(b.size for b in blocks)
            if matched / n < 0.6 or not blocks:
                continue
            hit = {b.b + k for b in blocks for k in range(b.size)}
            if 0 not in hit or (L - 1) not in hit:
                continue  # a tighter window covers this one
            extra = sum(1 for k in range(L) if k not in hit and wt[k] not in FILLERS)
            score = matched / n - 0.4 * extra / n
            # Script words Whisper didn't hear at the very start or end of the line: the cut must reach further.
            lead, trail = blocks[0].a, n - (blocks[-1].a + blocks[-1].size)
            cands.append(dict(s=s, e=s + L, score=score, hit=sorted(hit), lead=lead, trail=trail))
    cands.sort(key=lambda c: (-c['score'], c['e'] - c['s']))
    kept = []
    for c in cands:
        if all(c['e'] <= k['s'] or c['s'] >= k['e'] for k in kept):
            kept.append(c)
    return sorted(kept, key=lambda c: c['s'])


def choose(phrases, cands, total):
    """One take per line, in order. Completeness first, then the later take."""
    MISS = -100.0
    m = len(phrases)
    # dp[i] = list of (value, end_token, picks)
    best = {-1: (0.0, [])}  # key: end token of last pick
    for i in range(m):
        forced = phrases[i].get('take')
        opts = cands[i] if not forced else [c for k, c in enumerate(cands[i], 1) if k == forced]
        nxt = {}
        for end, (val, picks) in best.items():
            # skip this line
            v = val + MISS
            if end not in nxt or nxt[end][0] < v:
                nxt[end] = (v, picks + [None])
            for c in opts:
                if c['s'] < end:
                    continue
                v = val + 10 * c['score'] + 0.3 * c['t'] / total
                if c['e'] not in nxt or nxt[c['e']][0] < v:
                    nxt[c['e']] = (v, picks + [c])
        best = nxt
    return max(best.values(), key=lambda x: x[0])[1]


def room_tone(a, en):
    runs = sorted(en.runs(0, len(a) / SR, 0.3), key=lambda r: r[0] - r[1])
    if not runs:
        return None
    s, e = runs[0]
    tone = a[int((s + 0.05) * SR):int((e - 0.05) * SR)]
    if len(tone) < SR * 0.1 or 20 * np.log10(np.sqrt((tone ** 2).mean()) + 1e-9) < -75:
        return None
    return tone


def gap(sec, tone):
    n = int(sec * SR)
    if tone is None or n == 0:
        return np.zeros(n, np.float32)
    g = np.tile(tone, n // len(tone) + 1)[:n].copy()
    k = min(n // 2, int(0.02 * SR))
    if k:
        g[:k] *= np.linspace(0, 1, k)
        g[-k:] *= np.linspace(1, 0, k)
    return g


def fade(x, ms=8):
    k = min(len(x) // 2, int(ms / 1000 * SR))
    if k:
        x = x.copy()
        x[:k] *= np.linspace(0, 1, k)
        x[-k:] *= np.linspace(1, 0, k)
    return x


def read_lines(path):
    if path.lower().endswith('.json'):
        data = json.load(open(path, encoding='utf-8'))
        if isinstance(data, dict):
            data = data.get('lines') or data.get('phrases') or []
        rows = [{'text': x} if isinstance(x, str) else dict(x) for x in data]
    else:
        text = open(path, encoding='utf-8-sig').read().splitlines()
        rows = [{'text': r.strip()} for r in text if r.strip() and not r.strip().startswith('#')]
    for i, r in enumerate(rows, 1):
        r.setdefault('id', f'L{i:02d}')
    return rows


def clean(phrases, raw_path, dest, edit_path=None, words_path=None, names=''):
    """Edit raw_path into dest. Returns {'raw_s', 'out_s', 'missing': [ids], 'notes': [...]}."""
    spec = {'phrases': phrases, 'names': names or ''}
    print('loading', raw_path)
    a = load(raw_path, SR)
    a16 = load(raw_path, 16000)
    total = len(a) / SR
    en = Energy(a)
    words = transcribe(a16, en, spec.get('names', ''))
    if words_path:
        json.dump(words, open(words_path, 'w', encoding='utf-8'), indent=0, ensure_ascii=False)
    toks = tokens(words)
    phrases = spec['phrases']
    cands = []
    for p in phrases:
        cs = takes_of(norm(p['text']), toks)
        for c in cs:
            c['t'] = toks[c['s']]['t']
        cands.append(cs)
    picks = choose(phrases, cands, total)

    out = [gap(LEAD, None)]
    prev = None  # (raw end time, end token) of the last kept take
    tone = room_tone(a, en)
    log, missing, notes = [], [], []
    for p, c, cs in zip(phrases, picks, cands):
        if c is None:
            missing.append(p['id'])
            log.append(dict(id=p['id'], take=None, takes=len(cs)))
            continue
        win = toks[c['s']:c['e']]
        flows = prev is not None and c['s'] == prev[1]  # nothing was said between the two takes
        hit = set(c['hit'])
        # Rough edges from Whisper, then moved onto the real pauses.
        t0, t1 = win[0]['t'], win[-1]['end']
        long = [x for x in win if x['end'] - x['t'] > LONG_WORD]
        if long:
            # Listen to this take again on its own; if it holds a restart, keep only the last full read.
            sub = tokens(transcribe_slice(a16, max(0, t0 - 0.3), min(total, t1 + 0.3), spec.get('names', '')))
            local = takes_of(norm(p['text']), sub)
            if local:
                top = max(x['score'] for x in local)
                lc = [x for x in local if x['score'] >= top - 0.05][-1]
                if sub[lc['s']]['t'] > t0 + 0.3:
                    notes.append(f"{p['id']}: '{long[0]['tok']}' ran {long[0]['end'] - long[0]['t']:.1f} s and hid a restart; "
                                 f"now starts at {sub[lc['s']]['t']:.2f} s (listen to check)")
                    win, hit, c = sub[lc['s']:lc['e']], set(lc['hit']), dict(c, lead=lc['lead'], trail=lc['trail'])
                    t0, t1 = win[0]['t'], win[-1]['end']
                    flows = False
            else:
                notes.append(f"{p['id']}: '{long[0]['tok']}' ran {long[0]['end'] - long[0]['t']:.1f} s; "
                             f"Whisper may have hidden a retake there (listen to check)")
        on = en.onset(t0, back=0.9 + 0.35 * c["lead"])
        off = en.offset(t1, fwd=0.5 + 0.35 * c['trail'])
        start = (on if on is not None else t0 - 0.1) - 0.05
        end = (off if off is not None else t1) + 0.1
        # Whisper's edges can sit inside the pause; trim to where the voice actually is.
        sa, sb = en.speech_span(start, end)
        start, end = max(0.0, start, sa - 0.05), min(end, sb + 0.12)
        if prev is not None and start < prev[0]:
            start = prev[0]  # never play the same audio twice
        if flows and start - prev[0] <= prev[2] + 0.1:
            out.pop()  # drop the set pause and keep the real one
            out.append(fade(a[int(prev[0] * SR):int(start * SR)], 4))
        # Words inside the take that aren't in the script: fillers, stutters and repeats are cut.
        cuts = []
        for k, x in enumerate(win):
            if k in hit:
                continue
            prev_tok = win[k - 1]['tok'] if k else None
            next_tok = win[k + 1]['tok'] if k + 1 < len(win) else None
            junk = x['tok'] in FILLERS or x['frag'] or x['tok'] in (prev_tok, next_tok) or \
                any(nx['tok'].startswith(x['tok']) and len(x['tok']) < len(nx['tok']) for nx in win[k + 1:k + 2])
            if not junk:
                notes.append(f"{p['id']}: kept unscripted word '{x['tok']}' at {x['t']:.2f} s (wording change? check the caption)")
                continue
            a_end = en.offset(win[k - 1]['end']) if k else None
            b_start = en.onset(win[k + 1]['t']) if k + 1 < len(win) else None
            if a_end is None or b_start is None or b_start <= a_end:
                notes.append(f"{p['id']}: '{x['tok']}' at {x['t']:.2f} s runs into the next word, left in")
                continue
            cuts.append((a_end + 0.04, b_start - 0.03, x['tok']))
        # Long pauses inside a line get shortened to 0.4 s.
        for s, e in en.runs(start + 0.05, end - 0.05, 0.6):
            if not any(cs_ <= s <= ce for cs_, ce, _ in cuts):
                cuts.append((s + 0.2, e - 0.2, 'pause'))
        cuts.sort()
        cuts = [c_ for c_ in cuts if c_[1] > c_[0] and start < c_[0] and c_[1] < end]
        pieces, joins, cur = [], [], start
        for cs_, ce, what in cuts:
            if cs_ > cur:
                pieces.append((cur, cs_))
                joins.append(0.0 if what == 'pause' else 0.2)
                cur = ce
        pieces.append((cur, end))
        for k, (s, e) in enumerate(pieces):
            out.append(fade(a[int(s * SR):int(e * SR)]))
            if k < len(joins):
                out.append(gap(joins[k], tone))
        pause = p.get('pause', DEFAULT_PAUSE)
        out.append(gap(max(0.05, pause - PAD), tone))
        prev = (end, c['e'], pause)
        n_take = next(k for k, x in enumerate(cs, 1) if x['s'] == c['s'] and x['e'] == c['e'])
        log.append(dict(id=p['id'], take=n_take, takes=len(cs), score=round(c['score'], 2),
                        raw=[round(start, 2), round(end, 2)], cut=[f'{w} {s:.2f}-{e:.2f}' for s, e, w in cuts],
                        heard=' '.join(x['tok'] for x in win)))
        flag = '' if c['score'] >= 0.9 else '   <- CHECK'
        print(f"  {p['id']:10s} take {n_take}/{len(cs)}  score {c['score']:.2f}  raw {start:7.2f}-{end:7.2f}"
              f"  cuts {len(cuts)}{flag}")
    out[-1] = gap(TAIL, tone)
    y = np.concatenate(out)
    os.makedirs(os.path.dirname(os.path.abspath(dest)) or '.', exist_ok=True)
    w = wave.open(dest, 'wb')
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())
    w.close()
    if edit_path:
        json.dump(dict(raw=os.path.basename(raw_path), raw_s=round(total, 2), out_s=round(len(y) / SR, 2), phrases=log,
                       notes=notes), open(edit_path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f'wrote {dest}: {total:.1f} s raw -> {len(y) / SR:.1f} s')
    for n in notes:
        print('  NOTE', n)
    if missing:
        print(f'MISSING, no take found for: {", ".join(missing)}. The line may be misheard or not recorded. '
              'The voice file was written without them.')
    return {'raw_s': round(total, 2), 'out_s': round(len(y) / SR, 2), 'missing': missing, 'notes': notes}


if __name__ == '__main__':
    args = sys.argv[1:]
    opt = {'--edit': None, '--words': None, '--names': ''}
    pos = []
    while args:
        a = args.pop(0)
        if a in opt:
            if not args:
                sys.exit(__doc__)
            opt[a] = args.pop(0)
        else:
            pos.append(a)
    if len(pos) != 3:
        sys.exit(__doc__)
    res = clean(read_lines(pos[0]), pos[1], pos[2], opt['--edit'], opt['--words'], opt['--names'])
    if res['missing']:
        sys.exit(2)
