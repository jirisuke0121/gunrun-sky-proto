#!/bin/bash
# ほかの計測が動いていない時まで待ってから、渡したコマンドを 1 本だけ流す（同じ Mac で何本も並行しているとき）。
#   tools/entry/quiet.sh node tools/entry/step-bot.cjs …
# 静か＝自分以外の headless ブラウザが合計 CPU 25% 未満 ＆ load(1分) が LOAD_MAX（既定 12。8 コア）未満、が 3 回（15 秒）続く。
# 自分の計測どうしも 1 本ずつ（mkdir の錠）。WAIT_MAX 秒（既定 3000）待っても静かにならなければ 75 で終わる（数字を採らない）。
LOCK=/tmp/gunrun-entry-measure.lock; LOAD_MAX=${LOAD_MAX:-12}; WAIT_MAX=${WAIT_MAX:-3000}; t0=$SECONDS; ok=0
until mkdir "$LOCK" 2>/dev/null; do [ $((SECONDS-t0)) -gt $WAIT_MAX ] && exit 75; sleep 5; done
trap 'rmdir "$LOCK" 2>/dev/null' EXIT
busy() { ps -Ao %cpu,command | grep -E "chrome-headless-shell|Chrome for Testing|chrome-mac/Chromium" | grep -v grep | awk '{s+=$1} END{printf "%d", s}'; }
load() { sysctl -n vm.loadavg 2>/dev/null | awk '{print $2}' || awk '{print $1}' /proc/loadavg; }
while [ $ok -lt 3 ]; do
  if [ "$(busy)" -lt 25 ] && awk "BEGIN{exit !($(load) < $LOAD_MAX)}"; then ok=$((ok+1)); else ok=0; fi
  [ $((SECONDS-t0)) -gt $WAIT_MAX ] && { echo "quiet: still busy after ${WAIT_MAX}s (browsers $(busy)%, load $(load))"; exit 75; }
  [ $ok -lt 3 ] && sleep 5
done
echo "quiet: start after $((SECONDS-t0))s wait, load $(load), other browsers $(busy)%"
"$@"; code=$?
echo "quiet: end, load $(load)"; exit $code
