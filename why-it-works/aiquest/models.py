"""The two models every style shares: the speech model that times a recording, and the stand-in voice.

  python aiquest/models.py status            what is downloaded, and where it lives
  python aiquest/models.py fetch standin     download the stand-in voice (338 MB, once)
  python aiquest/models.py fetch speech      download the speech model (484 MB, once)

Where they live:
  With AIQUEST_STUDIO_MODELS set (AI Quest Studio does this), everything is in that one folder, shared by all styles.
  Without it, the speech model is in the usual Hugging Face cache and the stand-in voice in ~/.cache/aiquest/kokoro.
"""
import hashlib
import json
import os
import sys
import urllib.request

SPEECH_MODEL = 'small.en'          # English narration
SPEECH_MODEL_MULTI = 'small'       # any other language (same size, hears more than English)
SPEECH_BYTES = 483_545_366
STANDIN_VOICE = 'am_michael'       # one voice for every style
_REL = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
KOKORO_FILES = {
    'kokoro-v1.0.onnx': (325_532_387, '7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5'),
    'voices-v1.0.bin': (28_214_398, 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d'),
}


def studio_dir():
    d = os.environ.get('AIQUEST_STUDIO_MODELS', '').strip()
    return os.path.abspath(d) if d else None


def kokoro_dir():
    if studio_dir():
        return os.path.join(studio_dir(), 'kokoro')
    if os.environ.get('KOKORO_DIR'):
        return os.path.abspath(os.environ['KOKORO_DIR'])
    return os.path.join(os.path.expanduser('~'), '.cache', 'aiquest', 'kokoro')


def speech_dir():
    """Folder for the speech model, or None for the Hugging Face default."""
    return os.path.join(studio_dir(), 'whisper') if studio_dir() else None


def _sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def kokoro_ready():
    d = kokoro_dir()
    return all(os.path.isfile(os.path.join(d, n)) and os.path.getsize(os.path.join(d, n)) == size
               for n, (size, _) in KOKORO_FILES.items())


def fetch_kokoro():
    """Download the stand-in voice files if they are not there. Returns the folder."""
    d = kokoro_dir()
    os.makedirs(d, exist_ok=True)
    for name, (size, sha) in KOKORO_FILES.items():
        dest = os.path.join(d, name)
        if os.path.isfile(dest) and os.path.getsize(dest) == size:
            continue
        print(f'downloading the stand-in voice: {name} ({size / 1e6:.0f} MB, once) -> {d}', flush=True)
        part = dest + '.part'
        req = urllib.request.Request(_REL + name, headers={'User-Agent': 'python-urllib'})
        try:
            with urllib.request.urlopen(req, timeout=60) as r, open(part, 'wb') as f:
                got, shown = 0, -1
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
                    got += len(chunk)
                    pct = got * 10 // size
                    if pct != shown:
                        shown = pct
                        print(f'  {min(100, pct * 10)} %', flush=True)
        except Exception as e:
            if os.path.exists(part):
                os.remove(part)
            sys.exit(f'The download of {name} failed ({e}). Check the internet connection and run the command again.')
        if os.path.getsize(part) != size or _sha256(part) != sha:
            os.remove(part)
            sys.exit(f'{name} arrived damaged (wrong size or checksum). Run the command again.')
        os.replace(part, dest)
    return d


def language():
    """Language of the narration: AIQUEST_LANG ("en", "id", ... or "auto"). run.mjs sets it from the short's
    short.json ("language"). English when nothing says otherwise."""
    return (os.environ.get('AIQUEST_LANG') or 'en').strip().lower() or 'en'


def speech_model_name(override=None):
    """An override, or AIQUEST_WHISPER_MODEL, or the English-only model for English and the multilingual
    model for every other language."""
    named = override or os.environ.get('AIQUEST_WHISPER_MODEL')
    if named:
        return named
    return SPEECH_MODEL if language() == 'en' else SPEECH_MODEL_MULTI


def speech_language(name=None):
    """What to tell the speech model about the language: English-only models are always 'en'; otherwise the
    narration language, or None (let the model detect it) for 'auto'."""
    name = name or speech_model_name()
    if name.endswith('.en') or name.startswith('distil'):
        return 'en'
    lang = language()
    return None if lang == 'auto' else lang


_SPEECH = {}


def whisper(override=None):
    """The speech model, loaded once. CPU on purpose: the GPU path needs extra libraries that are often
    missing and fails in a way that cannot be caught. On CPU a minute of speech takes about ten seconds."""
    name = speech_model_name(override)
    if name not in _SPEECH:
        try:
            from faster_whisper import WhisperModel
        except Exception:
            sys.exit('The speech-to-text package is not installed. Run: node run.mjs setup')
        print(f'loading the speech model "{name}" (downloaded on first use, {SPEECH_BYTES / 1e6:.0f} MB)', flush=True)
        kw = {'download_root': speech_dir()} if speech_dir() else {}
        _SPEECH[name] = WhisperModel(name, device='cpu', compute_type='int8', **kw)
    return _SPEECH[name]


def speech_ready():
    try:
        from faster_whisper.utils import download_model
    except Exception:
        return False
    try:
        kw = {'cache_dir': speech_dir()} if speech_dir() else {}
        download_model(speech_model_name(), local_files_only=True, **kw)
        return True
    except Exception:
        return False


def status():
    return {
        'studio': bool(studio_dir()),
        'standin': {'voice': STANDIN_VOICE, 'folder': kokoro_dir(), 'ready': kokoro_ready(),
                    'bytes': sum(s for s, _ in KOKORO_FILES.values())},
        'speech': {'model': speech_model_name(), 'folder': speech_dir() or 'Hugging Face cache',
                   'ready': speech_ready(), 'bytes': SPEECH_BYTES},
    }


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'status'
    if cmd == 'status':
        print(json.dumps(status(), indent=1))
    elif cmd == 'fetch' and len(sys.argv) > 2 and sys.argv[2] in ('standin', 'speech', 'all'):
        if sys.argv[2] in ('standin', 'all'):
            fetch_kokoro()
            print('stand-in voice: ready')
        if sys.argv[2] in ('speech', 'all'):
            whisper()
            print('speech model: ready')
    else:
        sys.exit(__doc__)
