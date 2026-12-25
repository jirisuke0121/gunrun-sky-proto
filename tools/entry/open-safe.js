// 本人の Mac などで、公開版の「開く → 押せる → 押した瞬間」を測る（2026-12-25、docs/ENTRY_SMOOTH_2026-12-25.md の 8 章）。
// 公開先の privacy.html を開いたタブで、この中身を実行してから：
//   await openSafe({ fresh: true })     初めて開いた人（コードと素材を取り直す）
//   await openSafe()                    2 回目以降（ブラウザが覚えている物を使う）
//   await openSafe({ keep: true })      測った後も画面を残す（写真を撮る）。片づけは openSafe.close()
// その端末に保存されている記録・設定には触らない：ゲームは枠（srcdoc）の中で、にせの localStorage・sessionStorage を使って動く。
// 記録サーバーへも送らない・音も出さない・マウスも固定しない。<iframe src> や document.write で開く形は使わない（前者は最初の script より
// 先に差し替えられず本物の保存を書き換える。後者は load が早く来て「読み込めませんでした」を通り、読み込みの順番が本物と変わる）。
// タブが裏にあると、コマが 1 秒に 1 回に間引かれる（押した後の固まりのコマの長さは、その間は比べられない）。1 回の呼び出しで 1 回だけ測る。
window.openSafe = async ({ fresh = false, tap = true, keep = false, page = './index.html' } = {}) => {
  const t0 = performance.now(), since = () => Math.round(performance.now() - t0), out = {}, writes = [], net = [];
  let html = await (await fetch(page, { cache: 'reload' })).text(), map = '';
  if (fresh) {   // どの部品も、まだ取ったことのない名前にする（import でだけ出てくる物は importmap で）
    const nc = '&nc=' + Math.random().toString(36).slice(2, 8), mods = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map(m => m[1]);
    html = html.replace(/((?:src|href)=["'])(\.\/[\w./-]+\.(?:js|css)\?v=[^"']*)(["'])/g, (m, a, u, b) => a + u + nc + b);
    map = '<script type="importmap">' + JSON.stringify({ imports: Object.fromEntries(mods.map(s => [s, s + nc])) }) + '<\/script>';
  }
  window.__openSafePatch = w => {
    const fake = () => { const m = new Map(); return { getItem: k => m.has(String(k)) ? m.get(String(k)) : null, setItem: (k, v) => { writes.push(String(k)); m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
    for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(w, name, { value: fake(), configurable: true });
    const real = w.fetch.bind(w); w.fetch = (u, o) => { const s = String(u?.url || u); if (!/workers\.dev|y8\.com/.test(s)) return real(u, fresh ? { ...(o || {}), cache: 'reload' } : o); net.push(s); return Promise.resolve(new w.Response('{"top":[],"total":0,"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } })); };
    w.Navigator.prototype.sendBeacon = () => { net.push('beacon'); return true; };
    const connect = w.AudioNode.prototype.connect; w.AudioNode.prototype.connect = function (to, ...rest) { return to === this.context?.destination ? to : connect.call(this, to, ...rest); };
    w.HTMLMediaElement.prototype.play = w.Element.prototype.requestPointerLock = w.Element.prototype.requestFullscreen = () => Promise.resolve();
    out.safe = w.localStorage !== localStorage; w.document.addEventListener('DOMContentLoaded', () => { out.code = since(); });
    const see = w.setInterval(() => { if (w.document.getElementById('skyBoot')) { out.cover = since(); w.clearInterval(see); } }, 2); w.setTimeout(() => w.clearInterval(see), 9000);
  };
  html = html.replace(/<head([^>]*)>/i, m => `${m}<base href="${new URL('./', location.href).href}"><script>parent.__openSafePatch(window)<\/script>${map}`);
  openSafe.close(); const f = document.createElement('iframe'); f.id = 'openSafe'; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999;background:#000'; f.srcdoc = html; document.body.append(f);
  await new Promise(done => { const i = setInterval(() => { const b = f.contentDocument?.getElementById('onbStart'); if (f.contentWindow?.skyStartReadiness?.ready && b && !b.disabled && b.checkVisibility()) out.ready = since(); else if (since() > 40000) out.timeout = true; else return; clearInterval(i); done(); }, 4); });
  const w = f.contentWindow, s = w.skyShaderLoad; out.shaders = s && { ms: s.ms, programs: s.programs, late: s.late, error: s.error };
  if (tap && !out.timeout) { const c = performance.now(); f.contentDocument.getElementById('onbStart').click(); out.click = Math.round(performance.now() - c); await new Promise(done => setTimeout(done, 1500)); out.mode = w.__game?.mode; }
  out.writes = writes.length; out.net = net.length; if (!keep) openSafe.close(); return out;   // writes・net は、にせの保存と送信の数（本物は 0）
};
openSafe.close = () => document.getElementById('openSafe')?.remove();
