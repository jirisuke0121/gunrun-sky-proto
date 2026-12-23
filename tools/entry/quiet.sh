#!/bin/bash
# ほかの計測が動いていない時まで待ってから、渡したコマンドを 1 本だけ流す（同じ Mac で何本も並行しているとき）。
#   tools/entry/quiet.sh node tools/entry/step-bot.cjs …
# 静か＝自分以外の headless ブラウザが合計 CPU 25% 未満 ＆ 今の CPU の空きが IDLE_MIN（既定 45%）以上、が続けて 2 回（約 7 秒）。
#   （load average は 1 分の平均で、静かになった後もしばらく高いままなので使わない）
# 流している間も 5 秒おきに、ほかの headless ブラウザの CPU を見る。平均が BUSY_MAX（既定 60%）を超えたら「混んだ」と書いて 76 で終わる
#   ＝その数字は採らない（RETRY 回まで、また静かになるのを待ってやり直す）。
# 自分の計測どうしも 1 本ずつ（mkdir の錠）。WAIT_MAX 秒（既定 3000）待っても静かにならなければ 75。
LOCK=/tmp/gunrun-entry-measure.lock; IDLE_MIN=${IDLE_MIN:-45}; BUSY_MAX=${BUSY_MAX:-60}; WAIT_MAX=${WAIT_MAX:-3000}; RETRY=${RETRY:-3}; t0=$SECONDS
until mkdir "$LOCK" 2>/dev/null; do [ $((SECONDS-t0)) -gt $WAIT_MAX ] && exit 75; sleep 5; done
LOG=$(mktemp); trap 'rmdir "$LOCK" 2>/dev/null; rm -f "$LOG"' EXIT
# 自分（$$）の子孫を除いた headless ブラウザの CPU の合計
others() { ps -Ao pid,ppid,%cpu,command | awk -v me=$$ '{p[$1]=$2; if ($0 ~ /chrome-headless-shell|Chrome for Testing|chrome-mac\/Chromium/ && $0 !~ /awk/) c[$1]=$3}
  END{for(i in c){k=i;own=0;while(k>1&&(k in p)){if(k==me){own=1;break}k=p[k]} if(!own)s+=c[i]} printf "%d", s}'; }
idle() { if [ "$(uname)" = Darwin ]; then top -l 2 -n 0 -s 2 | awk '/CPU usage/{v=$7} END{printf "%d", v}'; else echo 100; fi; }
for try in $(seq 1 $RETRY); do
  ok=0
  while [ $ok -lt 2 ]; do
    o=$(others); i=$(idle); if [ "$o" -lt 25 ] && [ "$i" -ge $IDLE_MIN ]; then ok=$((ok+1)); else ok=0; sleep 1; fi
    [ $((SECONDS-t0)) -gt $WAIT_MAX ] && { echo "quiet: still busy after ${WAIT_MAX}s (others $o%, idle $i%)"; exit 75; }
  done
  echo "quiet: start after $((SECONDS-t0))s, others $o%, idle $i%"; : > "$LOG"
  ( while :; do others; echo; sleep 5; done ) > "$LOG" & W=$!
  "$@"; code=$?; kill $W 2>/dev/null; wait $W 2>/dev/null
  avg=$(awk 'NF{s+=$1;n++} END{printf "%d", n?s/n:0}' "$LOG"); echo "quiet: end, others average ${avg}% while running"
  [ "$avg" -le $BUSY_MAX ] && exit $code
  echo "quiet: CROWDED, numbers above are not used (try $try)"
done
exit 76
