import { randomUUID } from './random-uuid.js?v=20261106-lan-v1';
import { createAutoResolutionMonitor } from './auto-resolution-monitor.js?v=20261101-foundation-v1';
import { createFrameMetrics } from './foundation-metrics.js?v=20261101-foundation-v1';
import { collectEnvironment } from './environment-profile.js?v=20261102-environment-v1';

// Independent of result/ghost delivery. No requests or failures block gameplay.
// 変更を公開したら日付を直す（12/21 まで 11/02 のままで、どの版の記録か分からなかった）。Y8 の zip は make_release_zip.py が「-y8-コミット」を付ける。
const BUILD = '2026-12-29-bare-ranked';
const endpoint = 'https://gunrun-runs.jirisuke0121.workers.dev/telemetry';
const session = randomUUID();
let game, publicGame, round = null, finished = null, starts = 0, errors = 0;
const CHECK_KEY = 'gunrun-quality-check-v1';
let qualityChecked = false, suggestion = null;
try { qualityChecked = localStorage.getItem(CHECK_KEY) === 'done'; } catch {}
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const search = new URLSearchParams(location.search);
const dev = local || search.has('practice') || search.has('oldtown_swing') || search.has('swingCourse');
const map = location.pathname.endsWith('temple.html') ? 'temple' : location.pathname.endsWith('canyon.html') ? 'rock-canyon' : 'old-town';
let host = location.hostname;
try { if (document.referrer) host += ' ' + new URL(document.referrer).hostname; } catch {}
const source = /(^|[ .])(?:y8\.com|y8games\.com)(?:$| )/.test(host) ? 'y8' : location.hostname === 'jirisuke0121.github.io' ? 'github' : /\.itch\.zone$/.test(location.hostname) ? 'itch' : 'unknown';   // itch.io のゲームは itch.io ではなく *.itch.zone の枠で動く
const ua = navigator.userAgent;
const device = /iPhone|iPod/.test(ua) ? 'iphone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ipad' : /Android/.test(ua) ? 'android' : 'desktop';
const environment = collectEnvironment(navigator, window.screen, window.devicePixelRatio);
// 12/21：入門コースは「どこまで進んだか」だけを送る（docs/FUNNEL_2026-12-21.md）。プレイ記録・操作は今までどおり送らない。
const learning = location.pathname.endsWith('canyon.html') && search.has('learn');
const stored = () => { try { return JSON.parse(localStorage.getItem('gunrun-sky-proto-v1') || '{}').sendLog !== false; } catch { return true; } };
function allowed() {
  if (learning) return !dev && !window.skyDevMode && navigator.webdriver !== true && stored();
  if (window.skyOwnerReplay || dev || window.skyDevMode || window.skyPracticeMode || window.skyChallenge?.debug || window.skyHumanView?.firstPersonRun || game?.z.mission) return false;
  if (game) return game.U.sendLog === true;
  return stored();
}
let playerId;
function player() {
  if(window.skyRunRecording?.player)playerId=window.skyRunRecording.player;
  if(playerId)return playerId;
  try {playerId=localStorage.getItem('gunrun-pid');if(!playerId){playerId=randomUUID();localStorage.setItem('gunrun-pid',playerId)}}catch{}
  return playerId || null;
}
function name(){try{return localStorage.getItem('gunrun-name')||null}catch{return null}}
function send(event, extra = {}) {
  if (!allowed()) return;
  const body = JSON.stringify({ v: 1, id: randomUUID(), session, event, build: BUILD, map, source,
    device, environment, player:player(), name:name(),
    difficulty: game?.z.challenge?.id || window.skyChallenge?.id || 'unknown', ...extra });
  try { fetch(endpoint, { method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8' }, body, keepalive: true }).catch(() => {}); } catch {}
}
function qualitySnapshot() {
  const snapshot = window.skyRenderQuality?.snapshot();
  // 'phone'（スマホ既定・影なし）は、Workerの受け付ける値を変えずに送るため 'high' として送る。影なしは shadows:false で分かる。
  // 'light'（影なし・画素の上限つき）は 'balanced' として送る（shadows:false の balanced はこれだけ）。
  return snapshot ? { quality: snapshot.mode === 'phone' ? 'high' : snapshot.mode === 'light' ? 'balanced' : snapshot.mode, ratio: snapshot.pixelRatio, nativeRatio: snapshot.nativePixelRatio,
    width: snapshot.buffer?.[0] ?? null, height: snapshot.buffer?.[1] ?? null,
    viewportWidth: publicGame?.debug.renderer.domElement.clientWidth || innerWidth,
    viewportHeight: publicGame?.debug.renderer.domElement.clientHeight || innerHeight, shadows: snapshot.shadows } : null;
}
function finishRound(reason) {
  if (!round) return;
  const value = round; round = null; let stepDown = false;
  finished = value.metrics.snapshot();
  if (finished) finished = { ...finished, ...qualitySnapshot() };
  send('finish', { run: value.id, difficulty: value.difficulty, reason, performance: finished });
  const quality = window.skyRenderQuality;
  // 12/21：自動で選んでいる端末は、重ければ聞かずに次のプレイから 1 段下げる（前はホームに戻った人にだけ聞いていて、ほとんど届かなかった）。
  if (window.skyRenderQuality?.automatic) {
    if (!value.excluded && value.monitor.shouldReduce && quality?.revision === value.revision) stepDown = true;
  } else if (!qualityChecked && !value.excluded && (value.quality === 'high' || value.quality === 'phone') && quality?.revision === value.revision) {
    // 12/24：画素を減らしても速くならないと測れた端末（quality-probe.js。iPhone に多い）には勧めない
    if (value.monitor.shouldReduce && !(quality.probed && !quality.budget)) suggestion = { revision: value.revision };
    else if (value.monitor.evaluated) markQualityChecked();
  }
  quality?.finishRound();
  if (stepDown) quality.lower(window.skyPerfTrace?.averages?.());
}
function markQualityChecked() {
  qualityChecked = true;
  try { localStorage.setItem(CHECK_KEY, 'done'); } catch {}
}
function showQualitySuggestion() {
  if (!suggestion) return;
  const value = suggestion; suggestion = null;
  if (window.skyRenderQuality?.revision !== value.revision) return;
  const dialog = document.createElement('dialog'); dialog.id = 'qualitySuggestion';
  dialog.setAttribute('aria-labelledby', 'qualitySuggestionTitle');
  dialog.setAttribute('aria-describedby', 'qualitySuggestionDescription');
  dialog.innerHTML = '<h2 id="qualitySuggestionTitle">描画を軽くしますか？</h2><p id="qualitySuggestionDescription">最初のプレイで動作が重い状態が続きました。軽量にすると3D描画の細かさを抑え、影を省きます。操作やゲームのルールは変わりません。設定からいつでも戻せます。</p><div><button type="button" id="qualityAccept">軽量にする</button><button type="button" id="qualityKeep">高画質を続ける</button></div>';
  Object.assign(dialog.style, { maxWidth: 'min(460px,90vw)', padding: '24px', borderRadius: '12px', color: '#f4efe4', background: '#272b2f', lineHeight: '1.7' });
  for (const button of dialog.querySelectorAll('button')) Object.assign(button.style, { font: 'inherit', padding: '12px', margin: '6px', cursor: 'pointer' });
  function close(accept) {
    if (accept) window.skyRenderQuality.select('performance');
    markQualityChecked(); dialog.close(); dialog.remove(); document.getElementById('bStart')?.focus();
  }
  dialog.querySelector('#qualityAccept').addEventListener('click', () => close(true));
  dialog.querySelector('#qualityKeep').addEventListener('click', () => close(false));
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(false); });
  document.body.append(dialog); document.exitPointerLock?.(); dialog.showModal();
}
let waiting = null;
window.skyFoundation = {
  profile(){return {device,source,environment:{...environment}}},
  attach(s, g) { game = s; publicGame = g; send('home'); },
  beginRound(id = waiting) {
    if (window.skyFirstNight?.spot) { waiting = id; return; }   // 12/29 最初の練習（first-night.js）は、ランに数えない。本番に入ったときに数える
    waiting = null; if (!id) return;
    finishRound('quit');
    finished = null;
    window.skyRenderQuality?.beginRound();
    round = { id, monitor: createAutoResolutionMonitor(), metrics: createFrameMetrics(),
      quality: window.skyRenderQuality?.mode, revision: window.skyRenderQuality?.revision,
      difficulty: game?.z.challenge?.id || window.skyChallenge?.id || 'unknown',
      excluded: !!(window.skyDevMode || window.skyPracticeMode || window.skyChallenge?.debug || game?.z.mission) };
    starts++;
    send('start', { run: id });
    if (starts > 1) send('retry', { run: id });
  },
  frame(now, active) {
    if (!round) return;
    active = active && !document.hidden && document.hasFocus();
    round.monitor.sample(now, active && !round.excluded, true);
    round.metrics.sample(now, active);
  },
  modeChanged(mode) {
    if (mode === 'menu') { finishRound('quit'); showQualitySuggestion(); }
    if (mode === 'pause') { round?.metrics.sample(NaN, false); round?.monitor.sample(NaN, false, false); }
  },
  finishRound,
  learn: exit => sendLearn(exit),
  entry: stage => sendEntry(stage),
  resetQualityCheck() { qualityChecked = false; suggestion = null; try { localStorage.removeItem(CHECK_KEY); } catch {} },
  performance() { return finished ? { ...finished } : null; },
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { round?.metrics.sample(NaN, false); round?.monitor.sample(NaN, false, false); sendLearn(); sendEntry(); }
});
addEventListener('blur', () => { round?.metrics.sample(NaN, false); round?.monitor.sample(NaN, false, false); });
addEventListener('pagehide', () => { finishRound('quit'); sendLearn(); sendEntry(); });
// 入門を離れる（閉じる・ほかのアプリへ・本番へ・スキップ）ときに、いた段階を 1 行だけ送る。戻って先へ進んだら、また 1 行。
let learnSent = '';
function sendLearn(exit) {
  if (!learning || learnSent === 'left') return;
  const stage = String(document.body?.dataset.learnStage || 'loading').toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 24);
  if (!exit && stage === learnSent) return;
  learnSent = exit ? 'left' : stage;
  send('learn', { reason: exit ? stage + '.' + exit : stage });
}
// 12/24：入門を挟まない直行（entry-flow.js）でも、初回の人がどこで離れたかを残す（docs/ENTRY_STEP_2026-12-23.md の 7 章）。
//   card-loading／card-ready … 初回カードのまま離れた（読み込み中／押せる状態）・run-m1-jx-dx … 最初の本番で、動く・跳ぶ・かわすのどこまでできたか
// サーバーを更新しなくても受け付ける形にするため、入門と同じ learn（map は rock-canyon）で送る。reason の頭（card-・run-）で入門の段と分かれる。
let entrySent = '';
function sendEntry(stage) {
  if (learning || !allowed() || navigator.webdriver === true) return;
  if (!stage) {
    const start = document.getElementById?.('onbStart'), coach = window.skyEntry?.coach;
    stage = start ? (start.disabled ? 'card-loading' : 'card-ready') : window.skyFirstNight?.at || (coach ? 'run-' + coach.stage : '');
  }
  if (!stage || stage === entrySent) return;
  entrySent = stage; send('learn', { map: 'rock-canyon', reason: stage });
}
// エラーは種類と、短い内容（URL の ? 以降と、長い数字・ID は落とす。120 字まで）。前は種類だけで、Y8 の javascript エラーの正体が分からなかった。
const file = url => { try { const u = new URL(url, location.href); return (u.host === location.host ? '' : u.host) + '/' + u.pathname.split('/').pop(); } catch { return ''; } };
const brief = text => String(text ?? '').replace(/https?:\/\/[^\s'")]+/g, file).replace(/[0-9a-f]{12,}|\d{6,}/gi, '#').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 120);
// 12/23：WebGL が作れないと、後のファイルが次々に落ちる。最初の 1 件だけを送る（webgl-notice.js が先に印を付ける）。
let muted = false;
function reportError(kind, detail) { if (muted) return; muted = !!window.skyNoWebGL; if (errors++ < 5) send('error', { error: kind, run: round?.id ?? null, detail: brief(detail) || null }); }
addEventListener('error', event => {
  const own = event.target === window;
  reportError(own ? 'javascript' : 'resource', own ? `${event.message || 'error'} @${file(event.filename || '')}:${event.lineno || 0}` : `${event.target?.tagName || ''} ${event.target?.src || event.target?.href || ''}`);
}, true);
addEventListener('unhandledrejection', event => { const r = event.reason; reportError('promise', r?.message ? `${r.name || 'Error'}: ${r.message}` : typeof r === 'string' ? r : typeof r); });
send('boot');
