"""Audiobook pipeline: chunk text on sentence boundaries, stream each chunk
from POST /v1/audio/stream, write per-chunk MP3s ready for ffmpeg concat.

Run: `python main.py samples/chapter-01.txt`
Output: `output/<chapter-name>/part-NNN.mp3` for each chunk.
"""

from __future__ import annotations

import os
import re
import sys
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

# /v1/audio/stream takes up to 20,000 spoken characters per request; in plain
# text every character is spoken. /v1/audio/speech takes 2,000.
MAX_CHARS = 20_000


def chunk_text(text: str, max_chars: int = MAX_CHARS) -> list[str]:
    """Split into chunks under max_chars, preferring paragraph then sentence boundaries.

    Branches, in order:
      1. Paragraph fits in current buffer. Append.
      2. Paragraph doesn't fit, but is under max_chars on its own. Flush, restart.
      3. Paragraph is larger than max_chars. Fall back to sentence splits.

    The sentence-split regex uses a lookbehind so the punctuation stays with the
    previous sentence. Splitting on a bare `.` breaks on abbreviations.
    """
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    chunks: list[str] = []
    buf = ""

    for para in paragraphs:
        if len(buf) + len(para) + 2 <= max_chars:
            buf = f"{buf}\n\n{para}" if buf else para
            continue

        if buf:
            chunks.append(buf)
            buf = ""

        if len(para) > max_chars:
            for sent in re.split(r"(?<=[.!?])\s+", para):
                if len(buf) + len(sent) + 1 <= max_chars:
                    buf = f"{buf} {sent}".strip()
                else:
                    if buf:
                        chunks.append(buf)
                    buf = sent
        else:
            buf = para

    if buf:
        chunks.append(buf)
    return chunks


def synthesize_chunks(
    chunks: list[str],
    out_dir: Path,
    voice_id: str = "geffen_32",
    model: str = "simba-3.2",
    max_retries: int = 3,
) -> list[Path]:
    """Stream each chunk to its MP3 sequentially, with exponential-backoff retries."""
    load_dotenv()
    token = os.environ.get("SPEECHIFY_API_KEY")
    if not token:
        raise SystemExit("Set SPEECHIFY_API_KEY (copy .env.example to .env).")

    out_dir.mkdir(parents=True, exist_ok=True)

    files: list[Path] = []
    for i, chunk in enumerate(chunks):
        out = out_dir / f"part-{i:03d}.mp3"
        attempt = 0
        while True:
            try:
                with requests.post(
                    "https://api.speechify.ai/v1/audio/stream",
                    headers={"Authorization": f"Bearer {token}", "Accept": "audio/mpeg"},
                    json={"input": chunk, "voice_id": voice_id, "model": model},
                    stream=True,
                    timeout=60,
                ) as response:
                    response.raise_for_status()
                    with out.open("wb") as f:
                        for audio in response.iter_content(chunk_size=8192):
                            f.write(audio)
                break
            except requests.RequestException as exc:
                attempt += 1
                if attempt > max_retries:
                    raise
                wait = 2**attempt
                print(f"chunk {i}: retry {attempt} after {wait}s ({exc})")
                time.sleep(wait)

        files.append(out)
        print(f"  wrote {out} ({out.stat().st_size:,} bytes)")

    return files


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python main.py <path-to-chapter.txt>")
        sys.exit(1)

    source = Path(sys.argv[1])
    if not source.exists():
        raise SystemExit(f"Not found: {source}")

    text = source.read_text()
    chunks = chunk_text(text)
    print(f"Source: {source} ({len(text):,} chars)")
    print(f"Chunks: {len(chunks)} (under {MAX_CHARS:,} char cap)")
    for i, c in enumerate(chunks):
        print(f"  chunk {i:>3}: {len(c):>6,} chars")

    chapter_name = source.stem
    out_dir = Path("output") / chapter_name
    files = synthesize_chunks(chunks, out_dir)

    print(f"\nWrote {len(files)} chunk MP3s to {out_dir}/")
    print(f"Stitch into one file with: ./concat.sh {out_dir}")


if __name__ == "__main__":
    main()
