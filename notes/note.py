#!/usr/bin/env python3
"""Helper for the homepage notes (小记). Standard library only.

New note (creates notes/posts/<date>-<slug>.md from a template, then rebuilds the index):
    python3 notes/note.py new vlm paper "Qwen2.5-VL"
    python3 notes/note.py new robotics roadmap "Robot learning roadmap"
    python3 notes/note.py new agent log "Day 3: ReAct and Reflexion" --slug react-reflexion

Rebuild notes/index.json from every notes/posts/*.md (the pre-commit hook runs this for you):
    python3 notes/note.py build

Front matter fields:
    title     required
    date      YYYY-MM-DD (defaults to the date in the file name)
    category  robotics | agent | vlm
    type      paper | roadmap | log
    tags      [tag1, tag2]
    paper     link to the paper / project page (optional)
    summary   one line shown in the list (optional)
    pinned    true -> shown at the top of its category (good for roadmaps)
    draft     true -> kept out of the site until you flip it to false

Images: put them in notes/posts/img/ and write ![caption](img/figure.png).
Link to another note: [see this](2026-12-17-other-note.md).
"""
import argparse
import datetime
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
POSTS = os.path.join(HERE, "posts")
INDEX = os.path.join(HERE, "index.json")
CATEGORIES = ("robotics", "agent", "vlm")
TYPES = ("paper", "roadmap", "log")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

TEMPLATES = {
    "paper": "## TL;DR\n\n\n## Problem\n\n\n## Method\n\n\n## Results\n\n\n## My Thoughts\n\n",
    "roadmap": "## Goal\n\n\n## Resources\n\n\n## Progress\n\n- [ ] \n",
    "log": "## Today\n\n\n## Next\n\n",
}


def parse_front_matter(text):
    m = re.match(r"^\ufeff?---\s*\n(.*?)\n---\s*(?:\n|$)", text, re.S)
    if not m:
        return {}, text
    meta = {}
    for line in m.group(1).splitlines():
        if ":" not in line or line.lstrip().startswith("#"):
            continue
        key, value = line.split(":", 1)
        key, value = key.strip().lower(), value.strip()
        quoted = re.match(r"""^(["'])(.*?)(?<!\\)\1""", value)
        if quoted:  # "quoted value"  # comment
            meta[key] = quoted.group(2).replace('\\"', '"')
            continue
        value = re.sub(r"(^|\s+)#.*$", "", value).strip()  # trailing "# comment"
        if value.startswith("[") and value.endswith("]"):
            value = [v.strip().strip("\"'") for v in value[1:-1].split(",") if v.strip()]
        elif value.lower() in ("true", "false"):
            value = value.lower() == "true"
        meta[key] = value
    return meta, text[m.end():]


def build(verbose=True):
    os.makedirs(POSTS, exist_ok=True)
    notes, problems, drafts = [], [], 0
    for name in sorted(os.listdir(POSTS)):
        if not name.endswith(".md") or name.startswith(("_", ".")):
            continue
        slug = name[:-3]
        with open(os.path.join(POSTS, name), encoding="utf-8") as f:
            meta, _ = parse_front_matter(f.read())
        if meta.get("draft") is True:
            drafts += 1
            continue
        date = str(meta.get("date") or slug[:10])
        bad = []
        if not meta.get("title"):
            bad.append("missing title")
        if not DATE_RE.match(date):
            bad.append("date must be YYYY-MM-DD")
        if meta.get("category") not in CATEGORIES:
            bad.append("category must be one of " + ", ".join(CATEGORIES))
        if meta.get("type") not in TYPES:
            bad.append("type must be one of " + ", ".join(TYPES))
        if re.search(r"[\s?#&%/]", slug):
            bad.append("file name must not contain spaces or ? # & % /")
        if bad:
            problems.append("%s: %s" % (name, "; ".join(bad)))
            continue
        tags = meta.get("tags") or []
        if isinstance(tags, str):
            tags = [t.strip() for t in tags.split(",") if t.strip()]
        notes.append({
            "slug": slug,
            "title": meta["title"],
            "date": date,
            "category": meta["category"],
            "type": meta["type"],
            "tags": tags,
            "summary": meta.get("summary") or "",
            "paper": meta.get("paper") or "",
            "pinned": meta.get("pinned") is True,
        })
    notes.sort(key=lambda n: (n["date"], n["slug"]), reverse=True)
    data = {"updated": notes[0]["date"] if notes else None, "count": len(notes), "notes": notes}
    out = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    old = open(INDEX, encoding="utf-8").read() if os.path.exists(INDEX) else None
    if out != old:
        with open(INDEX, "w", encoding="utf-8") as f:
            f.write(out)
    if verbose:
        print("notes/index.json: %d note(s)%s" % (len(notes), ", %d draft(s) hidden" % drafts if drafts else ""))
    for p in problems:
        print("  skipped " + p, file=sys.stderr)
    return 1 if problems else 0


def slugify(title):
    s = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return s[:60].rstrip("-")


def new(args):
    date = args.date or datetime.date.today().isoformat()
    if not DATE_RE.match(date):
        sys.exit("--date must be YYYY-MM-DD")
    slug = args.slug or slugify(args.title) or "%s-%s" % (args.category, args.type)
    base = "%s-%s" % (date, slug)
    path, n = os.path.join(POSTS, base + ".md"), 2
    while os.path.exists(path):
        path = os.path.join(POSTS, "%s-%d.md" % (base, n))
        n += 1
    title = args.title.replace('"', '\\"')
    lines = [
        "---",
        'title: "%s"' % title,
        "date: %s" % date,
        "category: %s" % args.category,
        "type: %s" % args.type,
        "tags: []",
    ]
    if args.type == "paper":
        lines.append("paper:            # arXiv / project link")
    lines.append("summary:          # one line shown in the list")
    if args.type == "roadmap":
        lines.append("pinned: true")
    lines += ["---", "", TEMPLATES[args.type]]
    os.makedirs(POSTS, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print("created " + os.path.relpath(path, os.path.dirname(HERE)))
    build()


def main():
    ap = argparse.ArgumentParser(description="Homepage notes helper", formatter_class=argparse.RawDescriptionHelpFormatter,
                                 epilog=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("new", help="create a note from a template")
    p.add_argument("category", choices=CATEGORIES)
    p.add_argument("type", choices=TYPES)
    p.add_argument("title")
    p.add_argument("--slug", help="file name part after the date (default: from the title)")
    p.add_argument("--date", help="YYYY-MM-DD (default: today)")
    sub.add_parser("build", help="regenerate notes/index.json")
    args = ap.parse_args()
    if args.cmd == "new":
        new(args)
    else:
        sys.exit(build())


if __name__ == "__main__":
    main()
