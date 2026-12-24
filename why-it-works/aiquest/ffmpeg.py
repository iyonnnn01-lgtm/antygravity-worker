"""The project's own FFmpeg (it comes with the Python package imageio-ffmpeg), so nobody has to install one.

  from aiquest.ffmpeg import FFMPEG, duration, info
"""
import re
import shutil
import subprocess


def _find():
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return shutil.which('ffmpeg')


FFMPEG = _find()


def need():
    if not FFMPEG:
        raise SystemExit('FFmpeg is missing. Run: node run.mjs setup')
    return FFMPEG


def info(path):
    """What FFmpeg says about a file: {'duration': s, 'width': px, 'height': px, 'fps': n, 'audio': bool}.
    Values that are not there are None. Replaces ffprobe, which imageio-ffmpeg does not bring."""
    err = subprocess.run([need(), '-hide_banner', '-i', path], capture_output=True, text=True, errors='replace').stderr
    out = {'duration': None, 'width': None, 'height': None, 'fps': None, 'audio': False}
    m = re.search(r'Duration: (\d+):(\d+):(\d+(?:\.\d+)?)', err)
    if m:
        out['duration'] = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    for line in err.splitlines():
        if 'Video:' in line and out['width'] is None:
            m = re.search(r'[ ,](\d{2,5})x(\d{2,5})[ ,\[]', line)
            if m:
                out['width'], out['height'] = int(m.group(1)), int(m.group(2))
            m = re.search(r'([\d.]+) fps', line)
            if m:
                out['fps'] = float(m.group(1))
        if 'Audio:' in line:
            out['audio'] = True
    return out


def duration(path):
    """Length in seconds. Decodes the file when the header does not say."""
    d = info(path)['duration']
    if d:
        return d
    err = subprocess.run([need(), '-hide_banner', '-i', path, '-f', 'null', '-'], capture_output=True, text=True,
                         errors='replace').stderr
    t = re.findall(r'time=(\d+):(\d+):(\d+(?:\.\d+)?)', err)
    if not t:
        raise SystemExit(f'Could not read {path}: is it a sound or video file?')
    h, m, s = t[-1]
    return int(h) * 3600 + int(m) * 60 + float(s)


def samples(path, rate=16000):
    """The sound of any file FFmpeg reads, as mono float samples at the given rate."""
    import numpy as np
    raw = subprocess.run([need(), '-v', 'error', '-i', path, '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-'],
                         capture_output=True)
    if raw.returncode != 0 or len(raw.stdout) < rate * 4:
        raise SystemExit(f'Could not read audio from {path}. Is it a sound file (mp3, wav, m4a, flac) with at '
                         'least a second of audio?')
    return np.frombuffer(raw.stdout, np.float32).copy()
