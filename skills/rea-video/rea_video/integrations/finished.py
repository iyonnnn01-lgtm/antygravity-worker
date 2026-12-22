"""Which generation jobs already have their video, so running the same jobs.json again does not pay for them twice.

remake/done.json keeps, per job, a fingerprint of the request that made its video. A job counts as finished when its
video is still on disk and the request has not changed since; a video with no fingerprint on file also counts."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from ..util import read_json, sha256_file, write_json

LEDGER = "done.json"
_WHERE = ("output_dir", "output_path")  # where the clip lands, not what it shows


def job_key(job: dict) -> str:
    """The job's key in results.json, as both runners write it."""
    return str(job["id"] if job.get("unit") else job["shot"])


def _content(value: Any) -> Any:
    """The request with every local file replaced by a hash of its bytes: a redrawn reference is a new request."""
    if isinstance(value, dict):
        return {k: _content(v) for k, v in value.items() if k not in _WHERE}
    if isinstance(value, list):
        return [_content(v) for v in value]
    if isinstance(value, str) and 0 < len(value) < 1024 and "\n" not in value:
        try:
            if Path(value).is_file():
                return "sha256:" + sha256_file(Path(value))
        except (OSError, ValueError):
            pass
    return value


def fingerprint(job: dict) -> str:
    request = {"params": _content(job.get("params") or {}), "model_options": _content(job.get("model_options") or {})}
    return hashlib.sha256(json.dumps(request, sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()


def _load(path: Path) -> dict:
    try:
        got = read_json(path)
    except (OSError, ValueError):
        return {}
    return got if isinstance(got, dict) else {}


def results_of(jobs_path: Path) -> dict:
    got = _load(jobs_path.with_name("results.json")).get("results")
    return got if isinstance(got, dict) else {}


def _has_video(entry: Any) -> bool:
    video = entry.get("video") if isinstance(entry, dict) else None
    return bool(video) and Path(str(video)).is_file()


def finished(jobs: list[dict], jobs_path: Path) -> set[str]:
    results, ledger = results_of(jobs_path), _load(jobs_path.with_name(LEDGER))
    return {k for j in jobs if _has_video(results.get(k := job_key(j)))
            and (k not in ledger or ledger[k] == fingerprint(j))}


def record(prints: dict[str, str], before: dict, jobs_path: Path) -> None:
    """After a run: keep the fingerprint of every job whose result is new (compared with `before`) and has a video."""
    results = results_of(jobs_path)
    new = {k: fp for k, fp in prints.items() if _has_video(results.get(k)) and results[k] != before.get(k)}
    if new:
        path = jobs_path.with_name(LEDGER)
        write_json(path, {**_load(path), **new})
