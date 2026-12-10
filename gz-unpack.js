// gzip で出荷しているファイル（assets/*.gz）を開く共通の処理（2026-12-10、Y8 の差し戻し Build 007 への対応）。
// 以前は各所で `new DecompressionStream('gzip')` に直接流していたため、次の 2 つの環境で人・ゾンビ・犬のモデルが
// 読めず、人は「動かない静止モデル」に落ちていた（審査の指摘：キャラが歩く・走るアニメーションをしない）：
//   1) DecompressionStream が無い端末（Safari 16.4 未満・古い WebView など）
//   2) 配信側が `.gz` を Content-Encoding: gzip として返し、ブラウザが先に展開してしまう（展開済みを二重に展開して失敗）
// ここでは、先頭が gzip の印（1f 8b）なら展開（DecompressionStream、無ければ下の小さな inflate）、
// 印が無ければ展開済みとしてそのまま返す。ゲームの中身・点数・ランキングには触らない。
(() => {
  const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const CLORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  // 正準ハフマン表（RFC 1951、puff.c と同じ作り）
  function huffman(lengths, n) {
    const count = new Uint16Array(16), symbol = new Uint16Array(n), offs = new Uint16Array(16);
    for (let i = 0; i < n; i++) count[lengths[i]]++;
    for (let len = 1; len < 15; len++) offs[len + 1] = offs[len] + count[len];
    for (let i = 0; i < n; i++) if (lengths[i]) symbol[offs[lengths[i]]++] = i;
    return { count, symbol };
  }
  let fixedTables = null;
  function fixed() {
    if (fixedTables) return fixedTables;
    const l = new Uint8Array(288);
    for (let i = 0; i < 144; i++) l[i] = 8;
    for (let i = 144; i < 256; i++) l[i] = 9;
    for (let i = 256; i < 280; i++) l[i] = 7;
    for (let i = 280; i < 288; i++) l[i] = 8;
    const d = new Uint8Array(30).fill(5);
    return fixedTables = { lit: huffman(l, 288), dist: huffman(d, 30) };
  }

  // gzip の中身（deflate）を展開する。outSize は末尾 4 バイトの ISIZE。
  function inflate(src, start, outSize) {
    const out = new Uint8Array(outSize);
    let op = 0, pos = start, bitbuf = 0, bitcnt = 0;
    const bits = n => {
      while (bitcnt < n) {
        if (pos >= src.length) throw new Error('inflate: unexpected end');
        bitbuf |= src[pos++] << bitcnt; bitcnt += 8;
      }
      const v = bitbuf & ((1 << n) - 1);
      bitbuf >>>= n; bitcnt -= n;
      return v;
    };
    const decode = h => {
      let code = 0, first = 0, index = 0;
      for (let len = 1; len < 16; len++) {
        code |= bits(1);
        const c = h.count[len];
        if (code - c < first) return h.symbol[index + (code - first)];
        index += c; first += c; first <<= 1; code <<= 1;
      }
      throw new Error('inflate: bad code');
    };
    const codes = (lit, dist) => {
      for (;;) {
        let sym = decode(lit);
        if (sym < 256) { if (op >= outSize) throw new Error('inflate: output overflow'); out[op++] = sym; continue; }
        if (sym === 256) return;
        sym -= 257;
        if (sym >= 29) throw new Error('inflate: bad length');
        const len = LBASE[sym] + bits(LEXT[sym]);
        const ds = decode(dist);
        if (ds >= 30) throw new Error('inflate: bad distance');
        const d = DBASE[ds] + bits(DEXT[ds]);
        if (d > op || op + len > outSize) throw new Error('inflate: bad copy');
        for (let i = 0; i < len; i++, op++) out[op] = out[op - d];
      }
    };
    let last;
    do {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        bitbuf = 0; bitcnt = 0;   // 次のバイト境界へ
        if (pos + 4 > src.length) throw new Error('inflate: unexpected end');
        const len = src[pos] | (src[pos + 1] << 8);
        if ((len ^ 0xffff) !== (src[pos + 2] | (src[pos + 3] << 8))) throw new Error('inflate: bad stored block');
        pos += 4;
        if (pos + len > src.length || op + len > outSize) throw new Error('inflate: bad stored block');
        out.set(src.subarray(pos, pos + len), op); pos += len; op += len;
      } else if (type === 1) {
        const t = fixed(); codes(t.lit, t.dist);
      } else if (type === 2) {
        const nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4;
        if (nlen > 286 || ndist > 30) throw new Error('inflate: bad table');
        const lengths = new Uint8Array(320);
        for (let i = 0; i < ncode; i++) lengths[CLORDER[i]] = bits(3);
        const cl = huffman(lengths, 19);
        const all = new Uint8Array(nlen + ndist);
        for (let i = 0; i < nlen + ndist;) {
          const sym = decode(cl);
          if (sym < 16) { all[i++] = sym; continue; }
          let rep, val = 0;
          if (sym === 16) { if (!i) throw new Error('inflate: bad repeat'); val = all[i - 1]; rep = 3 + bits(2); }
          else if (sym === 17) rep = 3 + bits(3);
          else rep = 11 + bits(7);
          if (i + rep > nlen + ndist) throw new Error('inflate: bad repeat');
          while (rep--) all[i++] = val;
        }
        codes(huffman(all.subarray(0, nlen), nlen), huffman(all.subarray(nlen), ndist));
      } else throw new Error('inflate: bad block type');
    } while (!last);
    if (op !== outSize) throw new Error('inflate: size mismatch');
    return out;
  }

  // gzip 全体（ヘッダ・本体・末尾）を JS だけで展開する。
  function gunzipJs(bytes) {
    if (bytes.length < 18 || bytes[0] !== 0x1f || bytes[1] !== 0x8b || bytes[2] !== 8) throw new Error('not gzip');
    const flg = bytes[3];
    let p = 10;
    if (flg & 4) p += 2 + (bytes[p] | (bytes[p + 1] << 8));
    if (flg & 8) { while (bytes[p++]); }
    if (flg & 16) { while (bytes[p++]); }
    if (flg & 2) p += 2;
    const n = bytes.length;
    const isize = (bytes[n - 4] | (bytes[n - 3] << 8) | (bytes[n - 2] << 16) | (bytes[n - 1] << 24)) >>> 0;
    if (isize > 0x7fffffff) throw new Error('gzip too large');
    return inflate(bytes, p, isize);
  }

  const exact = u8 => (u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength) ? u8.buffer : u8.slice().buffer;
  const stats = { mode: '', native: 0, plain: 0, js: 0, failed: 0 };
  const note = mode => {
    stats[mode]++; stats.mode = mode;
    try { if (document.body) document.body.dataset.skyGzMode = [...new Set([document.body.dataset.skyGzMode, mode].filter(Boolean).join(',').split(','))].join(','); } catch {}
  };

  // Response か ArrayBuffer／Uint8Array を受け取り、展開した ArrayBuffer を返す。
  async function gunzip(input) {
    let bytes;
    if (typeof Response !== 'undefined' && input instanceof Response) bytes = new Uint8Array(await input.arrayBuffer());
    else bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (!(bytes[0] === 0x1f && bytes[1] === 0x8b)) { note('plain'); return exact(bytes); }   // 配信側が先に展開した
    if (typeof DecompressionStream !== 'undefined' && typeof Blob !== 'undefined') {
      try {
        const out = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        note('native'); return out;
      } catch { /* 下の JS で試す */ }
    }
    try { const out = gunzipJs(bytes); note('js'); return exact(out); }
    catch (e) { stats.failed++; throw e; }
  }
  const decoder = () => new TextDecoder('utf-8');
  gunzip.json = async input => JSON.parse(decoder().decode(await gunzip(input)));
  gunzip.js = bytes => exact(gunzipJs(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)));   // 検査用：JS の展開だけを通す
  gunzip.stats = stats;
  globalThis.skyGunzip = gunzip;
})();
