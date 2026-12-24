"""What a finished video holds, read with PyAV (no separate probe program needed).
usage: node run.mjs py scripts/probe.py <video.mp4>   -> one line PROBE_JSON {...}"""
import json, sys
import av

c = av.open(sys.argv[1])
v = next((s for s in c.streams if s.type == 'video'), None)
a = next((s for s in c.streams if s.type == 'audio'), None)
frames = v.frames if v is not None else 0
if v is not None and not frames:  # some files do not store the count: decode to count
    frames = sum(1 for _ in c.decode(video=0))
info = {
    'width': v.codec_context.width if v is not None else 0,
    'height': v.codec_context.height if v is not None else 0,
    'fps': float(v.average_rate) if v is not None and v.average_rate else 0,
    'frames': frames,
    'video': v.codec_context.name if v is not None else None,
    'audio': a.codec_context.name if a is not None else None,
    'channels': a.codec_context.channels if a is not None else 0,
    'seconds': round(float(c.duration) / 1e6, 3) if c.duration else 0,
}
print('PROBE_JSON ' + json.dumps(info))
