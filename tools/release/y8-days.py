#!/usr/bin/env python3
"""Y8 の提出から何日目かを 1 行で出す（y8-status.json を読む。日付は日本時間）。"""
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

s = json.loads((Path(__file__).resolve().parent / "y8-status.json").read_text(encoding="utf-8"))
today = datetime.now(timezone(timedelta(hours=9))).date()
days = lambda d: (today - date.fromisoformat(d)).days
md = lambda d: "{}/{}".format(date.fromisoformat(d).month, date.fromisoformat(d).day)
sub, live = s["submitted"], s["live"]
n = days(sub["date"])
when = "今日提出" if n == 0 else f"提出して{n}日目"
state = {"review": "審査中", "live": "公開済み", "withdrawn": "取り下げ"}[sub["status"]]
line = f"■ Y8：{sub['build']}を{when}・{state}"
if sub["status"] != "live":
    line += f"／公開中の{live['build']}（{md(live['date'])}）から{days(live['date'])}日"
if sub["status"] == "review" and n >= 10:
    line += "\n  ※ 審査が10日を超えています。Y8 の Feedback タブで問い合わせる。"
print(line)
