"""Word times for the script from a recording.
usage: node run.mjs voice <short>     (directly: node run.mjs py scripts/words.py <audio> <READ_THIS.txt> <out words.json>)
Whisper hears the audio, the script supplies the spelling. Script words Whisper missed get times spread over the gap
they fall in, and are listed so they can be checked by ear."""
import sys, json, re, difflib, subprocess, os, tempfile
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from aiquest import models
from aiquest.ffmpeg import need
audio, script, out = sys.argv[1:4]
wav = os.path.join(tempfile.gettempdir(), f"ce-align-{os.getpid()}.wav")
subprocess.run([need(), "-v", "error", "-y", "-i", audio, "-ac", "1", "-ar", "16000", wav], check=True)
# The model and language follow AIQUEST_LANG (run.mjs sets it from short.json): English uses small.en, every other
# language the multilingual small model. WHISPER_MODEL still overrides the model (e.g. medium for harder audio).
name = models.speech_model_name(os.environ.get("WHISPER_MODEL"))
m = models.whisper(name)
segs, _ = m.transcribe(wav, word_timestamps=True, vad_filter=False, condition_on_previous_text=False, beam_size=5, language=models.speech_language(name))
heard = [{"w": w.word.strip(), "s": w.start, "e": w.end} for s in segs for w in s.words]
os.remove(wav)
norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())
lines = [l.strip() for l in open(script, encoding="utf-8-sig") if l.strip() and not l.strip().startswith("#")]
words = []
for li, l in enumerate(lines):
    for w in l.split():
        words.append({"w": w, "line": li})
a = [norm(w["w"]) for w in words]; b = [norm(h["w"]) for h in heard]
sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
for tag, i1, i2, j1, j2 in sm.get_opcodes():
    if tag == "equal":
        for k in range(i2 - i1):
            words[i1 + k]["s"] = heard[j1 + k]["s"]; words[i1 + k]["e"] = heard[j1 + k]["e"]
    elif tag == "replace" and j2 > j1:
        # same stretch heard differently: spread the script words over the heard stretch
        t0, t1 = heard[j1]["s"], heard[j2 - 1]["e"]; n = i2 - i1
        for k in range(n):
            words[i1 + k]["s"] = t0 + (t1 - t0) * k / n; words[i1 + k]["e"] = t0 + (t1 - t0) * (k + 1) / n; words[i1 + k]["guess"] = 1
missing = [i for i, w in enumerate(words) if "s" not in w]
# fill what is still missing from its neighbours
i = 0
while i < len(words):
    if "s" in words[i]: i += 1; continue
    j = i
    while j < len(words) and "s" not in words[j]: j += 1
    t0 = words[i - 1]["e"] if i > 0 else 0.0
    t1 = words[j]["s"] if j < len(words) else t0 + 0.3 * (j - i)
    for k in range(i, j):
        words[k]["s"] = t0 + (t1 - t0) * (k - i) / (j - i); words[k]["e"] = t0 + (t1 - t0) * (k - i + 1) / (j - i); words[k]["guess"] = 1
    i = j
for w in words: w["s"] = round(w["s"], 3); w["e"] = round(w["e"], 3)
json.dump(words, open(out, "w"), indent=0)
print(len(words), "script words,", len(heard), "heard,", sum(1 for w in words if w.get("guess")), "timed by guess:")
print("  " + ", ".join(f"{w['w']}@{w['s']}" for w in words if w.get("guess")))
print("last word ends", words[-1]["e"])
