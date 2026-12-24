#!/usr/bin/env python3
"""Transcribe an MP3/audio file with word-level timestamps (faster-whisper or Groq) + RMS audio envelope."""

from __future__ import annotations

import argparse
import array
import json
import math
import os
import subprocess
import urllib.request
from pathlib import Path


def probe_audio_duration(audio_path: Path) -> float:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(audio_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return max(0.5, float(res.stdout.strip()))


def fmt_vtt_time(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    h, rem = divmod(ms_total, 3600000)
    m, rem = divmod(rem, 60000)
    s, ms = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


def fmt_srt_time(seconds: float) -> str:
    return fmt_vtt_time(seconds).replace(".", ",")


def compute_audio_envelope(audio_path: Path, fps: float, duration: float, sample_rate: int = 8000) -> dict:
    """Decode mono s16le PCM via ffmpeg and compute normalized RMS energy per video frame."""
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(audio_path),
        "-ac",
        "1",
        "-ar",
        str(sample_rate),
        "-f",
        "s16le",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, check=True)
    samples = array.array("h")
    samples.frombytes(res.stdout)

    total_frames = max(1, int(math.ceil(duration * fps)))
    frame_size = max(1, int(round(sample_rate / fps)))
    rms_vals: list[float] = []

    for i in range(total_frames):
        start = i * frame_size
        chunk = samples[start : start + frame_size]
        if not chunk:
            rms_vals.append(0.0)
            continue
        acc = sum(float(v) * float(v) for v in chunk)
        rms = math.sqrt(acc / len(chunk)) / 32768.0
        rms_vals.append(rms)

    peak = max(rms_vals) if rms_vals else 1.0
    if peak < 1e-6:
        peak = 1.0
    norm = [round(min(1.0, v / peak), 4) for v in rms_vals]
    # Light exponential smoothing so visual glow pulses smoothly
    smooth: list[float] = []
    prev = 0.0
    for v in norm:
        cur = prev * 0.65 + v * 0.35
        smooth.append(round(cur, 4))
        prev = cur

    return {
        "fps": round(fps, 6),
        "duration": round(duration, 4),
        "frame_count": len(smooth),
        "values": smooth,
    }


def detect_audio_emphasis(
    envelope: dict,
    segments: list[dict],
    lead_s: float = 0.1,
    min_pause_s: float = 0.28,
    min_peak_gap_s: float = 1.2,
) -> dict:
    """Extract dramatic pauses and vocal emphasis peaks for AI directors (cuts, zoom-ins, callouts).

    All suggested visual trigger times include the measured MOTION.md lead (-100 ms before voice onset).
    """
    fps = float(envelope.get("fps") or 30.0)
    vals = envelope.get("values") or []
    words = [w for s in segments for w in (s.get("words") or [])]

    def nearest_word(t_sec: float) -> str:
        if not words:
            return ""
        best = min(words, key=lambda w: abs(float(w["start"]) - t_sec))
        return str(best.get("word", ""))

    # 1. Pause detection from word gaps
    pauses: list[dict] = []
    for i in range(1, len(words)):
        prev_end = float(words[i - 1]["end"])
        cur_start = float(words[i]["start"])
        gap = cur_start - prev_end
        if gap >= min_pause_s:
            pauses.append(
                {
                    "start": round(prev_end, 3),
                    "end": round(cur_start, 3),
                    "duration_s": round(gap, 3),
                    "next_word": str(words[i].get("word", "")),
                    "visual_cut_at": round(max(0.0, cur_start - lead_s), 3),
                }
            )

    # 2. RMS vocal emphasis peaks (local maxima above p78 energy)
    peaks: list[dict] = []
    if len(vals) >= 10:
        sorted_v = sorted(vals)
        thr = max(0.38, sorted_v[int(len(sorted_v) * 0.78)])
        last_t = -99.0
        for i in range(2, len(vals) - 2):
            v = float(vals[i])
            if v >= thr and v >= vals[i - 1] and v >= vals[i + 1] and v >= vals[i - 2] and v >= vals[i + 2]:
                t_sec = i / fps
                if t_sec - last_t >= min_peak_gap_s:
                    peaks.append(
                        {
                            "time": round(t_sec, 3),
                            "visual_trigger_at": round(max(0.0, t_sec - lead_s), 3),
                            "energy": round(v, 3),
                            "word": nearest_word(t_sec),
                            "suggested_action": "punch-in / callout / badge" if v >= 0.72 else "accent motion",
                        }
                    )
                    last_t = t_sec

    return {
        "duration": envelope.get("duration"),
        "audio_to_motion_lead_s": round(-lead_s, 3),
        "pause_count": len(pauses),
        "peak_count": len(peaks),
        "pauses": pauses,
        "emphasis_peaks": peaks,
    }


def transcribe_faster_whisper(audio_path: Path, model_size: str, language: str | None) -> tuple[str, list[dict]]:
    from faster_whisper import WhisperModel
    import numpy as np

    # Decode via ffmpeg to 16kHz mono float32 PCM so faster-whisper bypasses PyAV version breaks
    # (e.g. av>=14 removing metadata_errors kwarg used inside faster_whisper.audio.decode_audio).
    pcm = subprocess.check_output(
        [
            "ffmpeg", "-v", "error", "-i", str(audio_path),
            "-f", "s16le", "-acodec", "pcm_s16le", "-ac", "1", "-ar", "16000", "-",
        ]
    )
    audio_f32 = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0

    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments_iter, info = model.transcribe(
        audio_f32,
        language=None if not language or language == "auto" else language,
        word_timestamps=True,
        vad_filter=True,
    )
    segments: list[dict] = []
    for idx, seg in enumerate(segments_iter, start=1):
        words = []
        for w in seg.words or []:
            txt = (w.word or "").strip()
            if not txt:
                continue
            words.append(
                {
                    "word": txt,
                    "start": round(float(w.start), 3),
                    "end": round(float(w.end), 3),
                }
            )
        text = (seg.text or "").strip()
        if not text:
            continue
        segments.append(
            {
                "id": idx,
                "start": round(float(seg.start), 3),
                "end": round(float(seg.end), 3),
                "text": text,
                "words": words,
            }
        )
    return str(info.language or language or "unknown"), segments


def transcribe_groq(audio_path: Path, language: str | None) -> tuple[str, list[dict]]:
    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not set.")
    # Multipart upload via curl for zero extra dependencies
    cmd = [
        "curl",
        "-sS",
        "-X",
        "POST",
        "https://api.groq.com/openai/v1/audio/transcriptions",
        "-H",
        f"Authorization: Bearer {api_key}",
        "-F",
        f"file=@{audio_path}",
        "-F",
        "model=whisper-large-v3-turbo",
        "-F",
        "response_format=verbose_json",
        "-F",
        "timestamp_granularities[]=word",
        "-F",
        "timestamp_granularities[]=segment",
    ]
    if language and language != "auto":
        cmd += ["-F", f"language={language}"]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)
    if "error" in data:
        raise RuntimeError(f"Groq Whisper error: {data['error']}")
    all_words = [
        {
            "word": str(w.get("word", "")).strip(),
            "start": round(float(w.get("start", 0.0)), 3),
            "end": round(float(w.get("end", 0.0)), 3),
        }
        for w in data.get("words", [])
        if str(w.get("word", "")).strip()
    ]
    segments: list[dict] = []
    for idx, seg in enumerate(data.get("segments", []), start=1):
        st = float(seg.get("start", 0.0))
        en = float(seg.get("end", 0.0))
        seg_words = [w for w in all_words if st - 0.05 <= w["start"] <= en + 0.05]
        text = str(seg.get("text", "")).strip()
        if not text:
            continue
        segments.append(
            {
                "id": idx,
                "start": round(st, 3),
                "end": round(en, 3),
                "text": text,
                "words": seg_words,
            }
        )
    return str(data.get("language") or language or "unknown"), segments


def write_subtitles(segments: list[dict], out_dir: Path) -> None:
    vtt_lines = ["WEBVTT", ""]
    srt_lines = []
    for i, seg in enumerate(segments, start=1):
        st = float(seg["start"])
        en = float(seg["end"])
        txt = seg["text"]
        vtt_lines.append(f"{fmt_vtt_time(st)} --> {fmt_vtt_time(en)}")
        vtt_lines.append(txt)
        vtt_lines.append("")
        srt_lines.append(str(i))
        srt_lines.append(f"{fmt_srt_time(st)} --> {fmt_srt_time(en)}")
        srt_lines.append(txt)
        srt_lines.append("")
    (out_dir / "subtitles.vtt").write_text("\n".join(vtt_lines), encoding="utf-8")
    (out_dir / "subtitles.srt").write_text("\n".join(srt_lines), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Transcribe audio with word timestamps + audio envelope.")
    parser.add_argument("audio", help="Path to MP3/WAV/M4A file")
    parser.add_argument("--out-dir", default="output")
    parser.add_argument("--engine", default="local", choices=["local", "groq"])
    parser.add_argument("--model", default="small", help="faster-whisper model (tiny/base/small/medium)")
    parser.add_argument("--lang", default="auto", help="Language code (auto, id, en, etc.)")
    parser.add_argument("--fps", type=float, default=30.0, help="Envelope FPS matching render FPS")
    args = parser.parse_args()

    audio_path = Path(args.audio)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    duration = probe_audio_duration(audio_path)
    if args.engine == "groq":
        lang, segments = transcribe_groq(audio_path, args.lang)
    else:
        lang, segments = transcribe_faster_whisper(audio_path, args.model, args.lang)

    transcript = {
        "source_audio": str(audio_path),
        "engine": args.engine,
        "model": args.model if args.engine == "local" else "whisper-large-v3-turbo",
        "language": lang,
        "duration": round(duration, 4),
        "segment_count": len(segments),
        "full_text": " ".join(s["text"] for s in segments),
        "segments": segments,
    }
    (out_dir / "transcript.json").write_text(json.dumps(transcript, indent=2, ensure_ascii=False), encoding="utf-8")
    write_subtitles(segments, out_dir)

    envelope = compute_audio_envelope(audio_path, args.fps, duration)
    (out_dir / "audio_envelope.json").write_text(json.dumps(envelope), encoding="utf-8")

    emphasis = detect_audio_emphasis(envelope, segments, lead_s=0.1)
    (out_dir / "emphasis.json").write_text(json.dumps(emphasis, indent=2, ensure_ascii=False), encoding="utf-8")

    print(
        f"Done: {len(segments)} segments, lang={lang}, duration={duration:.2f}s, "
        f"envelope={envelope['frame_count']} frames @ {args.fps}fps, "
        f"pauses={emphasis['pause_count']}, emphasis_peaks={emphasis['peak_count']}"
    )


if __name__ == "__main__":
    main()
