// フックの実測の場面。from = 立つ場所（E, N, H）。after = 離したあと押し続ける向きの目標（E, N）。expect = 着地してほしい範囲。
module.exports = [
  // 山門の楼（フック点 E36 N5.8 H9.7。楼の棟 8.2 m の上）
  { id: 'gate-from-axis', name: '参道（地面）→ 山門の楼', hook: 'hook-gate', from: [36, 13.5, 0], expect: { e: [32, 40], n: [3.4, 8.2], h: 9.6, tol: 1.7 } },
  { id: 'gate-from-chumon', name: '中門の棟 → 山門の楼', hook: 'hook-gate', from: [36, 17, 6.1], expect: { e: [32, 40], n: [3.4, 8.2], h: 9.6, tol: 1.7 } },
  { id: 'gate-from-ring', name: '南回廊の棟（西）→ 山門の楼', hook: 'hook-gate', from: [26, 17, 4.9], expect: { e: [30, 42], n: [2.6, 9], h: 9.6, tol: 5.1 } },
  // 金堂の正面（E36 N26.5 H6.1。下の屋根の南の斜面の上）
  { id: 'kondo-from-court', name: '中庭（地面）→ 金堂の正面', hook: 'hook-kondo', from: [36, 21, 0], expect: { e: [26, 46], n: [25, 39], h: 4.6, tol: 1.7 } },
  { id: 'kondo-from-chumon', name: '中門の棟 → 金堂の正面', hook: 'hook-kondo', from: [36, 17, 6.1], expect: { e: [26, 46], n: [25, 39], h: 4.6, tol: 1.7 } },
  { id: 'kondo-from-ring', name: '南回廊の棟（東）→ 金堂の正面', hook: 'hook-kondo', from: [47, 17, 4.9], expect: { e: [26, 46], n: [25, 39], h: 4.6, tol: 1.7 } },
  // 鐘楼（E12.5 N26.5 H6.1）
  { id: 'bell-from-ring', name: '西回廊の棟 → 鐘楼', hook: 'hook-bell', from: [18, 26.5, 4.9], expect: { e: [9, 16], n: [23, 30], h: 4.6, tol: 0.3 } },
  { id: 'bell-from-roka', name: '池の渡廊 → 鐘楼', hook: 'hook-bell', from: [3.1, 26.5, 3.5], expect: { e: [9, 16], n: [23, 30], h: 4.6, tol: 0.3 } },
  { id: 'bell-from-ground', name: '池の南の地面 → 鐘楼', hook: 'hook-bell', from: [12.5, 19, 0], expect: { e: [9, 16], n: [23, 30], h: 4.6, tol: 0.3 } },
  // 奥の院（E86.5 N57 H10.7。屋根 9.2 m の上）
  // 山頂（鉤 E88.6 N59.2 H17.4。山頂 15.9 m の 1.5 m 上）
  { id: 'peak-from-hill3', name: '裏山の三段目 → 山頂', hook: 'hook-peak', from: [79, 56.5, 6.9], expect: { e: [87.5, 91], n: [57.3, 60.6], h: 15.9, tol: 0.3 } },
  { id: 'peak-from-torii5', name: '鳥居の 5 組目 → 山頂', hook: 'hook-peak', from: [72, 58.8, 6.8], expect: { e: [87.5, 91], n: [57.3, 60.6], h: 15.9, tol: 0.3 } },
  { id: 'peak-from-okunoin', name: '奥の院 → 山頂', hook: 'hook-peak', from: [83.5, 57.5, 9.2], expect: { e: [87.5, 91], n: [57.3, 60.6], h: 15.9, tol: 0.3 } },
  // 御神木の枝（E74.5 N13 H8.6。南東の庭。幹は E71.4〜72.6・N9〜10.2）
  { id: 'tree-from-ring-s', name: '南回廊の棟（東の角）→ 御神木 → 東へ押す', hook: 'hook-shinboku', from: [54, 17, 4.9], after: [84.2, 13], expect: { e: [80, 88.4], n: [7, 20], h: 5.35, tol: 0.9 } },
  { id: 'tree-from-ring-e', name: '東回廊の棟（南の端）→ 御神木 → 東へ押す', hook: 'hook-shinboku', from: [54, 20, 4.9], after: [84.2, 13], expect: { e: [80, 88.4], n: [7, 20], h: 5.35, tol: 0.9 } },
  { id: 'tree-from-ring-noinput', name: '南回廊の棟（東の角）→ 御神木（何も押さない）', hook: 'hook-shinboku', from: [54, 17, 4.9], expect: { e: [80, 88.4], n: [7, 20], h: 5.35, tol: 0.9 } },
  { id: 'tree-from-wall', name: '東の塀（西側）→ 御神木 → 東へ押す', hook: 'hook-shinboku', from: [63, 24.2, 3.5], after: [84.2, 10], expect: { e: [80, 88.4], n: [7, 20], h: 5.35, tol: 0.9 } },
  { id: 'tree-from-yard', name: '南東の庭（地面）→ 御神木 → 東へ押す', hook: 'hook-shinboku', from: [60, 13, 0], after: [84.2, 13], expect: { e: [80, 88.4], n: [7, 20], h: 5.35, tol: 0.9 } },
  { id: 'tree-from-chozuya', name: '手水舎 → 御神木 → 東へ押す', hook: 'hook-shinboku', from: [76.3, 21.1, 3.0], after: [84.2, 10], expect: { e: [80, 88.4], n: [7, 20], h: 5.35, tol: 0.9 } },
  { id: 'tree-from-emonk', name: '東僧房（南）の棟 → 御神木 → 西へ押す（庭へ降りる）', hook: 'hook-shinboku', from: [84.2, 13, 6.1], after: [62, 13], expect: { e: [44, 78], n: [4.4, 23.5], h: 0, tol: 0.1 } },
  { id: 'tree-from-gate', name: '山門の東の石段の上 → 御神木', hook: 'hook-shinboku', from: [43, 7.6, 4.6], after: [84.2, 13], expect: { e: [80, 88.4], n: [7, 20], h: 5.35, tol: 0.9 } },
];
