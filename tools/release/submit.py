#!/usr/bin/env python3
"""最新化提出：Y8 用と itch.io 用の zip を作り、itch.io へは butler で送り、Y8 は提出の準備まで。

使い方は README.md。`--dry-run` は作るだけ（送らない・開かない・記録しない）。
"""
import datetime, html, json, shutil, subprocess, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
HOME = Path.home() / "gunrun-release"
DRY = "--dry-run" in sys.argv


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def out(cmd, **kw):
    return run(cmd, capture_output=True, text=True, **kw).stdout.strip()


def load(path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def ask(config, key, question):
    if key not in config and not DRY:
        answer = input(f"{question}（後でよければ Enter）: ").strip()
        if answer:
            config[key] = answer
    return config.get(key, "")


def itch_target(value):
    """https://user.itch.io/game でも user/game でも受ける。"""
    v = value.strip().rstrip("/")
    if ".itch.io/" in v:
        user, game = v.split("//")[-1].split(".itch.io/", 1)
        return f"{user}/{game.split('/')[0]}"
    return v


def notes(since):
    span = [f"{since}..HEAD"] if since else ["-15"]
    try:
        subjects = out(["git", "log", "--no-merges", "--pretty=- %s", *span], cwd=REPO)
    except subprocess.CalledProcessError:
        subjects = out(["git", "log", "--no-merges", "--pretty=- %s", "-15"], cwd=REPO)
    if not subjects:
        return "前回から変更はありません。"
    if not DRY and shutil.which("claude"):
        print("更新の文章を作っています（Claude Code）…")
        prompt = ("ゲーム『空中回廊 追跡 / Zombie Parkour Escape』の更新のお知らせを、次の変更一覧から書いて。"
                  "遊ぶ人に分かる言葉で3〜5項目。内部の切り替えや検査の話は省く。一覧に無いことは書かない。"
                  "日本語版の後に英語版。本文だけを出力。\n\n" + subjects[:6000])
        try:
            text = out(["claude", "-p", prompt], cwd=HOME, timeout=180)
            if text:
                return text
        except (subprocess.SubprocessError, OSError):
            print("Claude Code で作れなかったので、変更一覧をそのまま使います。")
    return subjects


def page(folder, zips, texts):
    blocks = "".join(
        f"<h2>{html.escape(name)}</h2><textarea rows='10'>{html.escape(body)}</textarea>"
        "<button onclick='copy(this)'>コピー</button>" for name, body in texts)
    files = "".join(f"<li>{html.escape(k)}: <code>{html.escape(str(v))}</code></li>" for k, v in zips.items())
    path = folder / "submit.html"
    path.write_text(
        "<!doctype html><meta charset='utf-8'><title>提出の準備</title>"
        "<style>body{font:15px/1.6 sans-serif;max-width:760px;margin:24px auto;padding:0 16px}"
        "textarea{width:100%}button{margin:4px 0 16px}</style>"
        f"<h1>提出の準備</h1><ul>{files}</ul>{blocks}"
        "<script>function copy(b){const t=b.previousElementSibling;t.select();"
        "navigator.clipboard?navigator.clipboard.writeText(t.value):document.execCommand('copy');"
        "b.textContent='コピーしました'}</script>", encoding="utf-8")
    return path


def main():
    HOME.mkdir(exist_ok=True)
    (HOME / "texts").mkdir(exist_ok=True)
    config, state = load(HOME / "config.json"), load(HOME / "state.json")
    commit = out(["git", "rev-parse", "--short", "HEAD"], cwd=REPO)
    version = f"{datetime.datetime.now():%Y%m%d-%H%M}-{commit}"
    folder = HOME / "out" / version
    folder.mkdir(parents=True, exist_ok=True)

    zips = {"Y8 用": folder / f"y8-{version}.zip", "itch.io 用": folder / f"itch-{version}.zip"}
    build = [sys.executable, str(REPO / "tools" / "make_release_zip.py")]
    run(build + [str(zips["Y8 用"])])
    run(build + [str(zips["itch.io 用"]), "--itch"])

    update = notes(state.get("commit"))
    (folder / "update.txt").write_text(update, encoding="utf-8")
    texts = [("今回の更新", update)]
    texts += [(p.stem, p.read_text(encoding="utf-8")) for p in sorted((HOME / "texts").glob("*.txt"))]
    sheet = page(folder, zips, texts)

    target = itch_target(ask(config, "itch", "itch.io のゲームページの URL"))
    y8_url = ask(config, "y8_url", "Y8 の提出（編集）ページの URL")
    if not DRY:
        save(HOME / "config.json", config)

    butler = shutil.which("butler") or str(HOME / "butler" / "butler")
    pushed = False
    if DRY:
        print(f"(dry-run) 作った場所: {folder}")
        return
    if not Path(butler).exists():
        print(f"\nbutler がまだ無いので、itch.io へは送っていません。\n"
              f"https://itchio.itch.io/butler から Mac 版を取って、中身を {HOME / 'butler'} に置いてください。")
        (HOME / "butler").mkdir(exist_ok=True)
        subprocess.run(["open", "https://itchio.itch.io/butler"])
    elif target:
        try:
            run([butler, "login"])
            run([butler, "push", str(zips["itch.io 用"]), f"{target}:html5", "--userversion", version])
            pushed = True
            print("itch.io へ送りました。初回だけ、編集画面で新しい方を「ブラウザでプレイする」にして、前の手動アップロードを外してください。")
        except subprocess.CalledProcessError:
            print("itch.io へ送れませんでした。上のエラーを確認してください。")

    subprocess.run(["open", str(sheet)])
    if y8_url.startswith("https://"):
        subprocess.run(["open", y8_url])
    subprocess.run(["open", "-R", str(zips["Y8 用"])])
    subprocess.run(["pbcopy"], input=update, text=True)
    print("\nY8: 選ばれている zip をアップロードして、更新の文章を貼ってください（コピー済みです）。")
    if input("提出が終わったら y（次回の更新文章はここからの差分になります）: ").strip().lower() == "y":
        save(HOME / "state.json", {"commit": commit, "version": version, "itch_pushed": pushed})


if __name__ == "__main__":
    main()
