#!/usr/bin/env python3
"""Encode rendered frames with cinematic grading, audio mixing, optional cut SFX, and -14 LUFS loudnorm."""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path


def run(cmd: list[str]) -> None:
    print("RUN:", " ".join(cmd))
    subprocess.run(cmd, check=True)


def build_video_filter(duration: float, grade: bool, fade_sec: float) -> str:
    filters: list[str] = []
    if grade:
        # Subtle filmic contrast, slight saturation lift, vignette, and light organic grain
        filters.append("eq=contrast=1.05:saturation=1.08:brightness=0.01")
        filters.append("vignette=PI/6")
        filters.append("noise=alls=4:allf=t+u")
    if fade_sec > 0 and duration > fade_sec * 2.5:
        filters.append(f"fade=t=in:st=0:d={fade_sec:.3f}")
        filters.append(f"fade=t=out:st={max(0.1, duration - fade_sec):.3f}:d={fade_sec:.3f}")
    # Force TV-range bt709 yuv420p (fixes yuvj420p warning when encoding from JPG shards)
    filters.append("scale=out_color_matrix=bt709:out_range=tv,format=yuv420p")
    return ",".join(filters)


def make_cut_sfx_track(cuts: list[float], duration: float, out_wav: Path) -> bool:
    if not cuts:
        return False
    # Generate a subtle soft sub-impact click at each cut timestamp
    delays = []
    inputs = ["-f", "lavfi", "-t", f"{duration:.3f}", "-i", "anullsrc=r=44100:cl=stereo"]
    filter_parts = []
    for i, t in enumerate(cuts[:12]):
        ms = max(0, int(round(t * 1000)))
        inputs += [
            "-f",
            "lavfi",
            "-t",
            "0.18",
            "-i",
            "sine=frequency=110:sample_rate=44100",
        ]
        idx = i + 1
        filter_parts.append(
            f"[{idx}:a]afade=t=in:st=0:d=0.008,afade=t=out:st=0.02:d=0.16,volume=0.22,adelay={ms}|{ms}[s{idx}]"
        )
        delays.append(f"[s{idx}]")
    mix_inputs = "[0:a]" + "".join(delays)
    n_inputs = len(delays) + 1
    filter_parts.append(f"{mix_inputs}amix=inputs={n_inputs}:duration=first:normalize=0[sfx]")
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"] + inputs + [
        "-filter_complex",
        ";".join(filter_parts),
        "-map",
        "[sfx]",
        str(out_wav),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    return res.returncode == 0 and out_wav.exists()


def main() -> None:
    parser = argparse.ArgumentParser(description="Encode & grade final video matching exact reference spec.")
    parser.add_argument("--spec", default="output/spec.json")
    parser.add_argument("--shots", default="output/shots.json")
    parser.add_argument("--frames-dir", default="output/frames")
    parser.add_argument("--frame-ext", default="png", choices=["png", "jpg"])
    parser.add_argument("--ref-video", default="output/ref_input.mp4")
    parser.add_argument("--vo", default="output/vo.mp3")
    parser.add_argument("--audio-mode", default="vo-only", choices=["vo-only", "ref-audio", "vo-plus-ref-ducked", "none"])
    parser.add_argument("--grade", action="store_true", help="Apply cinematic vignette, grain, and color eq")
    parser.add_argument("--enable-sfx", action="store_true", help="Add subtle impact SFX on shot cuts")
    parser.add_argument("--fade", type=float, default=0.0, help="Optional fade in/out seconds (default 0 so Frame 0 thumbnail is never black)")
    parser.add_argument("-o", "--output", default="output/remake.mp4")
    args = parser.parse_args()

    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    shots_path = Path(args.shots)
    shots_data = json.loads(shots_path.read_text(encoding="utf-8")) if shots_path.exists() else {}
    cuts = [float(c) for c in shots_data.get("cuts", [])]

    fps_str = str(spec["fps_str"])
    duration = float(spec["duration"])
    frames_pattern = str(Path(args.frames_dir) / f"frame_%05d.{args.frame_ext}")
    vf = build_video_filter(duration, args.grade, args.fade)

    vo_path = Path(args.vo)
    ref_path = Path(args.ref_video)
    has_vo = vo_path.exists() and vo_path.stat().st_size > 0
    has_ref_audio = bool(spec.get("has_audio")) and ref_path.exists()

    sfx_wav = Path(args.output).parent / "_sfx.wav"
    has_sfx = args.enable_sfx and make_cut_sfx_track(cuts, duration, sfx_wav)

    cmd = [
        "ffmpeg",
        "-y",
        "-framerate",
        fps_str,
        "-i",
        frames_pattern,
    ]
    input_idx = 1
    vo_idx = ref_idx = sfx_idx = None

    if args.audio_mode in {"vo-only", "vo-plus-ref-ducked"} and has_vo:
        cmd += ["-i", str(vo_path)]
        vo_idx = input_idx
        input_idx += 1

    if args.audio_mode in {"ref-audio", "vo-plus-ref-ducked"} and has_ref_audio:
        cmd += ["-t", f"{duration:.3f}", "-i", str(ref_path)]
        ref_idx = input_idx
        input_idx += 1

    if has_sfx:
        cmd += ["-i", str(sfx_wav)]
        sfx_idx = input_idx
        input_idx += 1

    audio_map = None
    filter_parts: list[str] = [f"[0:v]{vf}[vout]"]

    if vo_idx is not None and ref_idx is not None:
        # Duck reference music under voiceover
        filter_parts.append(f"[{ref_idx}:a]volume=0.22,apad[ref_bg]")
        filter_parts.append(f"[{vo_idx}:a]volume=1.0,apad[vo_fg]")
        mix = "[ref_bg][vo_fg]"
        n = 2
        if sfx_idx is not None:
            mix += f"[{sfx_idx}:a]"
            n += 1
        filter_parts.append(
            f"{mix}amix=inputs={n}:duration=longest:normalize=0,atrim=0:{duration:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
        )
        audio_map = "[aout]"
    elif vo_idx is not None:
        if sfx_idx is not None:
            filter_parts.append(
                f"[{vo_idx}:a]apad[vo_pad];[vo_pad][{sfx_idx}:a]amix=inputs=2:duration=longest:normalize=0,atrim=0:{duration:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
            )
        else:
            filter_parts.append(
                f"[{vo_idx}:a]apad,atrim=0:{duration:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
            )
        audio_map = "[aout]"
    elif ref_idx is not None:
        if sfx_idx is not None:
            filter_parts.append(
                f"[{ref_idx}:a]apad[ref_pad];[ref_pad][{sfx_idx}:a]amix=inputs=2:duration=longest:normalize=0,atrim=0:{duration:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
            )
        else:
            filter_parts.append(
                f"[{ref_idx}:a]apad,atrim=0:{duration:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
            )
        audio_map = "[aout]"
    elif sfx_idx is not None:
        filter_parts.append(
            f"[{sfx_idx}:a]apad,atrim=0:{duration:.3f},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
        )
        audio_map = "[aout]"

    cmd += ["-filter_complex", ";".join(filter_parts), "-map", "[vout]"]
    if audio_map is not None:
        cmd += ["-map", audio_map, "-c:a", "aac", "-b:a", "192k", "-t", f"{duration:.3f}"]

    cmd += [
        "-r",
        fps_str,
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-color_range",
        "tv",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-movflags",
        "+faststart",
        args.output,
    ]
    run(cmd)

    if sfx_wav.exists():
        sfx_wav.unlink()


if __name__ == "__main__":
    main()
