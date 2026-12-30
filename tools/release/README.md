# 最新化提出（2026-12-30）

`最新化提出.command` をダブルクリックすると、main の最新から次を行う。

1. Y8 用（SDK あり・広告なし）と itch.io 用（SDK も広告もなし）の zip を作る。
2. 前回の提出からの更新の文章を作る（Claude Code があれば日英、無ければ変更一覧）。
3. itch.io へ butler で送る。
4. Y8 は、提出ページ・文章のコピー画面・zip の場所を開く（アップロードは手で）。

- 初回だけ：butler を `~/gunrun-release/butler/` に置く（https://itchio.itch.io/butler）、itch.io と Y8 の URL を聞かれたら貼る。
- 毎回同じ欄の文章（説明文・操作方法など）は、`~/gunrun-release/texts/欄の名前.txt` に置くと、コピー画面に並ぶ。
- 試すだけ：`python3 tools/release/submit.py --dry-run`
