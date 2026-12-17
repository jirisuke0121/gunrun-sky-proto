// 測定用の仮想時計（12/17）。ページの最初に入れる（addInitScript）。__vclock.on() から先は、performance.now・Date.now・setInterval・setTimeout を
// 測る側が進める時間で動かす。同じ乱数・同じ時間なら、同じ結果になる（前は、探索の打ち切りや見張りの時計が実時間で、同じ試行番号でも結果が変わった）。
// 大物の出現の時計（boss-zombie.js の setInterval）も進む。
(() => {
  const rNow = performance.now.bind(performance), rDate = Date.now.bind(Date), rSI = window.setInterval.bind(window), rST = window.setTimeout.bind(window), rCI = window.clearInterval.bind(window), rCT = window.clearTimeout.bind(window);
  let on = false, t = 0, d0 = 0, seq = 1e6; const T = new Map();
  performance.now = () => on ? t : rNow(); Date.now = () => on ? d0 + t : rDate();
  const add = (fn, ms, every, args) => { const id = ++seq, e = { fn, ms: Math.max(1, +ms || 0), every, args, due: (on ? t : rNow()) + Math.max(1, +ms || 0), real: 0 };
    T.set(id, e);
    e.real = every ? rSI(() => { if (!on) call(e); }, ms) : rST(() => { if (!on && T.has(id)) { T.delete(id); call(e); } }, ms);
    return id; };
  const call = e => { if (typeof e.fn === 'function') e.fn(...e.args); };
  window.setInterval = (fn, ms, ...a) => add(fn, ms, true, a); window.setTimeout = (fn, ms, ...a) => add(fn, ms, false, a);
  const clear = id => { const e = T.get(id); if (e) { T.delete(id); rCI(e.real); rCT(e.real); } else { rCI(id); rCT(id); } };
  window.clearInterval = window.clearTimeout = clear;
  window.__vclock = {
    on() { on = true; t = 1e5; d0 = 1.7e12; for (const e of [...T.values()]) e.due = t + e.ms; window.requestAnimationFrame = () => 0; },
    step(ms) { t += ms; for (const [id, e] of [...T]) { if (!T.has(id) || e.due > t) continue; if (e.every) e.due = Math.max(e.due + e.ms, t + 1e-6); else T.delete(id); try { call(e); } catch (x) { (window.__vclock.errors ||= []).push(String(x)); } } },
    get t() { return t; },
  };
})();
