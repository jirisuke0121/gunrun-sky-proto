#!/usr/bin/env python3
"""Pack the playable build (index.html at the zip root) for a portal upload such as Y8.

Usage: python3 tools/make_release_zip.py [output.zip] [--no-y8-sdk] [--ads]
       python3 tools/make_release_zip.py out.zip --itch   (itch.io: no Y8 SDK, no ads, build name "-itch-<commit>")
The Y8 SDK (tools/y8-sdk-snippet.html: App ID + ad Game ID) is injected into the zip's index.html only;
the repo's index.html (GitHub Pages) is never changed. --no-y8-sdk packs a build without it.
The ads between runs (tools/y8-ads.js, docs/Y8_ADS_2026-12-24.md) and the matching sentences of privacy.html go into the
Y8 zip only as well, and only with --ads. 2026-12-30: the owner decided Y8 builds ship without ads, so the default is off.
Ships the top-level game pages/scripts/styles and assets/. Leaves out the editors,
owner/admin pages, benches, docs, server code and the pool/ folder.
"""
import re, subprocess, sys, zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith("--")]
itch = "--itch" in sys.argv[1:]
with_y8 = not itch and "--no-y8-sdk" not in sys.argv[1:]
with_ads = with_y8 and "--ads" in sys.argv[1:]
# privacy.html says the game shows no ads; that is true for GitHub Pages only.
PRIVACY = [
    ("shows no ads of its own and does not sell data.", "and does not sell data. The Y8 version shows ads between runs."),
    ("The game itself shows no advertising and uses no third-party analytics or tracking cookies.",
     "The Y8 version shows ads between runs through Y8's own ad system. Y8 and its ad partners (for example Google) may use cookies or similar technologies for this under their own privacy policies; the game does not send them your nickname or play records. The game itself uses no third-party analytics."),
    ("ゲーム独自の広告は出さず、データを販売しません。", "データを販売しません。Y8版は、プレイの合間に広告を表示します。"),
    ("ゲーム自体は広告を表示せず、外部の分析ツールや追跡用Cookieも使いません。",
     "Y8版は、プレイの合間にY8の仕組みで広告を表示します。そのためにY8と広告の提供元（Googleなど）が、それぞれのプライバシーポリシーに基づいてCookieなどを使うことがあります。ニックネームやプレイ記録をゲームから広告の提供元へ送ることはありません。ゲーム自体は外部の分析ツールを使いません。"),
]
out = Path(args[0]) if args else root / "sky-corridor-web.zip"

EXCLUDE = {
    # canyon.html / canyon-world.js SHIP: the 入門 course a first-time player is sent to is canyon.html?learn=1
    # (onboarding.js -> guided-intro.js), and the home links to canyon.html?practice=1. Leaving them out made every
    # first visit a 404 on the portal (found 2026-11-29; the exclusion dated from before the course moved there).
    "hook-editor.html", "hook-editor.js", "wall-jump-candidates.js",  # editors
    "size_check.sh",
    # owner / admin and review pages: never ship them to a portal
    "owner.html", "owner-token.html", "owner.js", "owner.css",
}
commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=root, capture_output=True, text=True).stdout.strip() or "nogit"
files = []
for pattern in ("*.html", "*.js", "*.css", "*.svg"):
    files += [p for p in sorted(root.glob(pattern)) if p.name not in EXCLUDE]
files += [p for p in sorted((root / "assets").rglob("*")) if p.is_file()]

with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for p in files:
        name = p.relative_to(root).as_posix()
        if with_y8 and name == "index.html":
            html = p.read_text(encoding="utf-8")
            if html.count("</head>") != 1:
                sys.exit("index.html must contain exactly one </head> to inject the Y8 SDK")
            snippet = (root / "tools" / "y8-sdk-snippet.html").read_text(encoding="utf-8")
            if with_ads:
                snippet = '<script src="./y8-ads.js"></script>\n' + snippet
                z.write(root / "tools" / "y8-ads.js", "y8-ads.js")
            z.writestr(name, html.replace("</head>", snippet + "</head>", 1))
        elif with_ads and name == "privacy.html":
            html = p.read_text(encoding="utf-8")
            for old, new in PRIVACY:
                if html.count(old) != 1:
                    sys.exit(f"privacy.html must contain exactly once: {old}")
                html = html.replace(old, new)
            # The Y8 text changed on 2026-12-24: show that date, or the page's own if it is later (edit both when these sentences change).
            for pattern, new in ((r"Updated: December (\d+), 2026", "Updated: December %d, 2026"), (r"改定日：2026年12月(\d+)日", "改定日：2026年12月%d日")):
                html = re.sub(pattern, lambda m: new % max(24, int(m[1])), html)
            z.writestr(name, html)
        elif (with_y8 or itch) and name == "foundation-runtime.js":
            # The usage log says which upload it came from (2026-12-21-y8-432761b).
            code = p.read_text(encoding="utf-8")
            if len(re.findall(r"const BUILD = '[\w.-]+';", code)) != 1:
                sys.exit("foundation-runtime.js must define BUILD exactly once")
            z.writestr(name, re.sub(r"const BUILD = '([\w.-]+)';", lambda m: f"const BUILD = '{m[1]}-{'itch' if itch else 'y8'}-{commit}';", code))
        else:
            z.write(p, name)
raw = sum(p.stat().st_size for p in files)
if itch:  # https://itch.io/docs/creators/html5 (2026-12-28): 1,000 files, 240-character paths, 200 MB a file, 500 MB in all
    names = [p.relative_to(root).as_posix() for p in files]
    if len(files) > 1000 or max(map(len, names)) > 240 or max(p.stat().st_size for p in files) > 200 * 1048576 or raw > 500 * 1048576:
        sys.exit("over an itch.io HTML5 limit")
print(f"{out.name}: {len(files)} files, {raw/1048576:.2f} MB raw, {out.stat().st_size/1048576:.2f} MB zipped")
