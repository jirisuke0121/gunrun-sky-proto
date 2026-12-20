// Optional combat detail. Movement-only v1 recordings remain valid.
export const DETAIL_MAX_BYTES = 128000;
export const DETAIL_ACTORS = 6;
export const ENEMY_CLIPS = ['Walking', 'Running', 'Attack', 'Dead', 'Limping_Walk_1'];
// 武器番号の上限。12/11 に SR（13）を足したとき、ここが 12 のままで、SR を撃ったランは敵・発砲の記録ごと捨てられていた（12/20）。
// 武器を足したら上げる。Worker もこの関数で受けるので、Worker の更新も要る。
export const WEAPON_MAX = 13;
const MAX_FRAMES = 1202, MAX_SHOTS = 2048, TRACK_BYTES = 62000;
// 12/20 リプレイ その 3：追加の記録 detail.x（無くても今までどおり再生できる）。
//  models：追手ごとの見た目（0 Unity・1 Unity の進化・2〜5 町の人 4 種・6 犬）と大物の印
//  far：近い 6 体の外の追手（最大 6 体。行の形は frames と同じ）
//  body：走者の見た目の体（姿勢の名前・その中の位置・体の向き／傾き・当たりの位置からのずれ。10 回／秒）
//  ev：かわした瞬間（0 オレンジ・1 赤）
// 12/20 より前の Worker は x を知らないので黙って捨てる。ただし detail 全体の大きさ（DETAIL_MAX_BYTES）は x も込みで数えるので、
// 録る側で必ず DETAIL_MAX_BYTES 以内に収める（超えそうなら far → body の順に間引き、最後は x を捨てる）。
// x が壊れていても、捨てるのは x だけ（敵・発砲の記録は残す）。
export const EXTRA_ACTORS = 6;
export const TOWN_MODELS = ['zombie-decayed-man', 'zombie-decayed-woman', 'zombie-old-worker', 'zombie-hoodie'];
export const MODEL_DOG = 6;
const BODY_ROWS = 2402, BODY_BYTES = 40000, FAR_BYTES = 14000, EXTRA_BYTES = 60000, MAX_EVENTS = 512, MAX_NAMES = 96;
const CLIP_NAME = /^[A-Za-z0-9_]{1,40}$/;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const integer = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;
const angle = n => Math.atan2(Math.sin(n), Math.cos(n));
const stamp = n => Math.round(n * 1000) / 1000;
const cm = n => Math.round(n * 100);
const size = value => JSON.stringify(value).length; // Only numeric arrays and fixed ASCII keys.

export function validateReplayDetail(value, duration) {
  if (!value || value.v !== 1 || !Array.isArray(value.shots) || !Array.isArray(value.frames) ||
      value.shots.length > MAX_SHOTS || value.frames.length > MAX_FRAMES || size(value) > DETAIL_MAX_BYTES) return null;
  let previous = -1;
  for (const row of value.shots) {
    if (!Array.isArray(row) || row.length !== 8 || !row.every(finite) || row[0] < previous || row[0] < 0 || row[0] > duration + .11 ||
        !integer(row[1], 0, WEAPON_MAX) || !row.slice(2).every(n => integer(n, -1000000, 1000000))) return null;
    previous = row[0];
  }
  previous = -1;
  for (const frame of value.frames) {
    if (!Array.isArray(frame) || frame.length !== 2 || !finite(frame[0]) || frame[0] <= previous || frame[0] < 0 || frame[0] > duration + .11 ||
        !Array.isArray(frame[1]) || frame[1].length > DETAIL_ACTORS) return null;
    previous = frame[0];
    const ids = new Set();
    for (const row of frame[1]) {
      if (!Array.isArray(row) || row.length !== 9 || !row.every(Number.isInteger) || !integer(row[0], 1, 65535) || ids.has(row[0]) ||
          !row.slice(1, 4).every(n => integer(n, -1000000, 1000000)) || !integer(row[4], -3142, 3142) ||
          !integer(row[5], 0, 1) || !integer(row[6], 1, 3000) || !integer(row[7], 0, ENEMY_CLIPS.length - 1) || !integer(row[8], 0, 120000)) return null;
      ids.add(row[0]);
    }
  }
  const x = validateReplayExtra(value.x, duration);
  return { v: 1, shots: value.shots, frames: value.frames, shotsComplete: value.shotsComplete !== false, ...(x ? { x } : {}) };
}

function validFrames(frames, actors, duration) {
  if (!Array.isArray(frames) || frames.length > MAX_FRAMES) return false;
  let previous = -1;
  for (const frame of frames) {
    if (!Array.isArray(frame) || frame.length !== 2 || !finite(frame[0]) || frame[0] <= previous || frame[0] < 0 || frame[0] > duration + .11 ||
        !Array.isArray(frame[1]) || frame[1].length > actors) return false;
    previous = frame[0];
    const ids = new Set();
    for (const row of frame[1]) {
      if (!Array.isArray(row) || row.length !== 9 || !row.every(Number.isInteger) || !integer(row[0], 1, 65535) || ids.has(row[0]) ||
          !row.slice(1, 4).every(n => integer(n, -1000000, 1000000)) || !integer(row[4], -3142, 3142) ||
          !integer(row[5], 0, 1) || !integer(row[6], 1, 3000) || !integer(row[7], 0, ENEMY_CLIPS.length - 1) || !integer(row[8], 0, 120000)) return false;
      ids.add(row[0]);
    }
  }
  return true;
}

export function validateReplayExtra(x, duration) {
  if (!x || x.v !== 1 || size(x) > EXTRA_BYTES) return null;
  const out = { v: 1 };
  if (x.models !== undefined) {
    if (!Array.isArray(x.models) || x.models.length > 65535 || !x.models.every(r => Array.isArray(r) && r.length === 3 && integer(r[0], 1, 65535) && integer(r[1], 0, MODEL_DOG) && integer(r[2], 0, 1))) return null;
    out.models = x.models;
  }
  if (x.far !== undefined) { if (!validFrames(x.far, EXTRA_ACTORS, duration)) return null; out.far = x.far; }
  if (x.body !== undefined) {
    const b = x.body;
    if (!b || !Array.isArray(b.names) || b.names.length > MAX_NAMES || !b.names.every(n => typeof n === 'string' && CLIP_NAME.test(n)) ||
        !Array.isArray(b.rows) || b.rows.length > BODY_ROWS) return null;
    let previous = -1;
    for (const r of b.rows) {
      if (!Array.isArray(r) || (r.length !== 7 && r.length !== 9) || !finite(r[0]) || r[0] <= previous || r[0] < 0 || r[0] > duration + .11 ||
          !r.slice(1).every(Number.isInteger) || r[1] < 0 || r[1] >= b.names.length || !integer(r[2], 0, 1000) ||
          !r.slice(3, 6).every(n => integer(n, -7000, 7000)) || !r.slice(6).every(n => integer(n, -300, 300))) return null;
      previous = r[0];
    }
    out.body = { names: b.names, rows: b.rows };
  }
  if (x.ev !== undefined) {
    if (!Array.isArray(x.ev) || x.ev.length > MAX_EVENTS) return null;
    let previous = -1;
    for (const r of x.ev) { if (!Array.isArray(r) || r.length !== 2 || !finite(r[0]) || r[0] < previous || r[0] < 0 || r[0] > duration + .11 || !integer(r[1], 0, 1)) return null; previous = r[0]; }
    out.ev = x.ev;
  }
  return out;
}

export function modelCodeOf(e) {
  if (e.dog) return MODEL_DOG;
  const src = e.m?.src;
  if (src?.kind === 'unity-evolved') return 1;
  if (src?.kind === 'existing') { const i = TOWN_MODELS.findIndex(n => String(src.url || '').includes(n)); return i >= 0 ? 2 + i : 0; }
  return 0;
}

export function createDetailRecorder(game) {
  let frames, shots, ids, nextId, step, frameBytes, shotBytes, shotsComplete;
  let models, far, farBytes, body, bodyNames, bodyStep, bodyBytes, events, dodgeSeen;
  const dodges = () => window.skyAutoDodge?.counts?.dodges || 0;
  function reset() {
    frames = []; shots = []; ids = new WeakMap(); nextId = 1; step = .25; frameBytes = shotBytes = 0; shotsComplete = true;
    models = []; far = []; farBytes = 0; body = []; bodyNames = []; bodyStep = .1; bodyBytes = 0; events = []; dodgeSeen = typeof window === 'undefined' ? 0 : dodges();
  }
  reset();
  function capture(force = false) {
    const t = stamp(game.z.t), last = frames.at(-1);
    captureExtra(t);
    if (last && (t <= last[0] || (!force && t - last[0] < step - .001))) return;
    const sorted = game.Jt.filter(e => !e.remove && e.spawnT <= 0 && e.m?.root?.visible)
      .sort((a, b) => a.pos.distanceToSquared(game.c.pos) - b.pos.distanceToSquared(game.c.pos));
    const nearby = sorted.slice(0, DETAIL_ACTORS), outer = sorted.slice(DETAIL_ACTORS, DETAIL_ACTORS + EXTRA_ACTORS);
    const rowOf = e => {
      if (!ids.has(e)) { ids.set(e, nextId); models.push([nextId, modelCodeOf(e), e.boss ? 1 : 0]); nextId++; }
      const root = e.m.root;
      return [ids.get(e), cm(root.position.x), cm(root.position.y), cm(root.position.z), Math.round(angle(root.rotation.y) * 1000),
        e.m.src?.kind === 'unity-evolved' ? 1 : 0, Math.round(root.scale.x * 1000),
        Math.max(0, ENEMY_CLIPS.indexOf(e.dead ? 'Dead' : e.m.cur)), Math.round(Math.min(120, e.m.curA?.time || 0) * 1000)];
    };
    const rows = nearby.map(rowOf);
    const frame = [t, rows]; frames.push(frame); frameBytes += size(frame) + 1;
    // 外側の追手：居るときだけ（同じ時刻）。大きさの枠を超えたら、古い方から 1 つおきに間引く。
    // 居なくなったら空の行を 1 つ入れて、再生で最後の姿が残り続けないようにする。
    if ((outer.length || far.at(-1)?.[1].length) && (!far.length || t > far.at(-1)[0])) {
      const f = [t, outer.map(rowOf)]; far.push(f); farBytes += size(f) + 1;
      if (farBytes > FAR_BYTES || far.length > MAX_FRAMES) { far = far.filter((_, i) => i % 2 === 0 || i === far.length - 1); farBytes = size(far); }
    }
    if (frameBytes > TRACK_BYTES || frames.length > MAX_FRAMES) {
      // Keep the whole run covered; trade sample rate for size rather than
      // losing the end of a long recording. Preserve both endpoints.
      frames = frames.filter((_, i) => i % 2 === 0 || i === frames.length - 1);
      step *= 2; frameBytes = size(frames);
    }
  }
  function shot(origin, target, weapon) {
    const row = [stamp(game.z.t), weapon, ...origin.toArray().map(cm), ...target.toArray().map(cm)];
    const bytes = size(row) + 1;
    if (shots.length >= MAX_SHOTS || shotBytes + bytes > TRACK_BYTES) { shotsComplete = false; return; }
    shots.push(row); shotBytes += bytes;
  }
  // 体の動き（10 回／秒）とかわした瞬間。毎コマ呼ばれ、間隔は自分で数える。
  function captureExtra(t) {
    if (typeof window === 'undefined') return;
    const n = dodges();
    if (n > dodgeSeen && events.length < MAX_EVENTS) events.push([t, window.skyAutoDodge?.flightInfo?.red ? 1 : 0]);
    dodgeSeen = n;
    const lastBody = body.at(-1);
    if (lastBody && t - lastBody[0] < bodyStep - .001) return;
    const p = window.skyHumanView?.replayPose;
    if (!p || !CLIP_NAME.test(p.clip)) return;
    let name = bodyNames.indexOf(p.clip);
    if (name < 0) { if (bodyNames.length >= MAX_NAMES) return; name = bodyNames.push(p.clip) - 1; }
    const clampCm = v => Math.max(-300, Math.min(300, cm(v)));
    const row = [t, name, Math.round(p.phase * 1000), Math.round(angle(p.ry) * 1000), Math.round(angle(p.rx) * 1000), Math.round(angle(p.rz) * 1000), clampCm(p.dy)];
    if (Math.abs(p.dx) > .02 || Math.abs(p.dz) > .02) row.push(clampCm(p.dx), clampCm(p.dz));
    body.push(row); bodyBytes += size(row) + 1;
    if (bodyBytes > BODY_BYTES || body.length > BODY_ROWS) { body = body.filter((_, i) => i % 2 === 0 || i === body.length - 1); bodyStep *= 2; bodyBytes = size(body); }
  }
  function snapshot() {
    capture(true);
    const base = { v: 1, shots, frames, shotsComplete };
    const x = { v: 1, models };
    if (far.length) x.far = far;
    if (body.length) x.body = { names: bodyNames, rows: body };
    if (events.length) x.ev = events;
    // 古い Worker も x 込みで detail の大きさを数えるので、ここで必ず枠に収める。
    const fits = () => size({ ...base, x }) <= DETAIL_MAX_BYTES - 512 && size(x) <= EXTRA_BYTES;
    if (!fits()) delete x.far;
    while (!fits() && x.body?.rows.length > 2) x.body = { names: bodyNames, rows: x.body.rows.filter((_, i, a) => i % 2 === 0 || i === a.length - 1) };
    return fits() ? { ...base, x } : base;
  }
  return { reset, capture, shot, snapshot };
}

export function sampleEnemies(frames, time) {
  if (!frames?.length || time < frames[0][0]) return [];
  let lo = 0, hi = frames.length - 1;
  if (time >= frames[hi][0]) return frames[hi][1];
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (frames[mid][0] <= time) lo = mid; else hi = mid; }
  const a = frames[lo], b = frames[hi], f = (time - a[0]) / (b[0] - a[0]);
  const following = new Map(b[1].map(row => [row[0], row]));
  return a[1].map(row => {
    const next = following.get(row[0]), out = row.slice();
    if (!next || Math.hypot(...[1, 2, 3].map(i => next[i] - row[i])) > 600) return out;
    for (const i of [1, 2, 3]) out[i] += (next[i] - row[i]) * f;
    out[4] = row[4] + angle((next[4] - row[4]) / 1000) * 1000 * f;
    if (next[7] === row[7] && next[8] >= row[8]) out[8] += (next[8] - row[8]) * f;
    return out;
  });
}
