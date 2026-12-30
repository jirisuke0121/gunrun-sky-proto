#!/bin/bash
# ダブルクリックで最新化提出。自分専用の場所（~/gunrun-release/repo）に main を取り直すので、作業中のフォルダは触らない。
DIR="$HOME/gunrun-release"
mkdir -p "$DIR"
if [ -d "$DIR/repo/.git" ]; then
  git -C "$DIR/repo" fetch -q origin main && git -C "$DIR/repo" checkout -q -f -B main origin/main
else
  git clone -q --filter=blob:none https://github.com/jirisuke0121/gunrun-sky-proto "$DIR/repo"
fi && python3 "$DIR/repo/tools/release/submit.py" || echo "失敗しました。上の表示を確認してください。"
read -r -p "Enter で閉じる"
