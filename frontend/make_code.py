"""Collects the project's own source files into assets/code.json for the code viewer.

Run it after changing code, before publishing:  python frontend/make_code.py
Only files that git tracks (or would add) are read, so .env files stay out.
"""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KINDS = {".sql", ".py", ".js", ".html", ".css", ".md"}
OUT = ROOT / "frontend" / "assets" / "code.json"

listed = subprocess.run(
    ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "database", "backend", "frontend", "README.md"],
    cwd=ROOT, capture_output=True, check=True).stdout.decode("utf-8").split("\0")
files = {}
for name in sorted(set(filter(None, listed))):
    path = ROOT / name
    if path.suffix in KINDS and path.is_file():
        files[name] = path.read_text(encoding="utf-8").replace("\r\n", "\n").rstrip("\n")
OUT.write_text(json.dumps(files, ensure_ascii=False), encoding="utf-8")
print(f"{len(files)} files, {OUT.stat().st_size // 1024} KB")
