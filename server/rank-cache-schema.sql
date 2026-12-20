-- 12/20：ランキングの結果を D1 にためる（D1 の 1 日の読み取り上限に近づいたため。server/README.md の同日の節）。
-- rank_cache：板（mode|map|difficulty|rules）ごとの計算結果。rank_gen：マップごとの世代（記録が届くたびに +1）。
-- 世代が合わない・6 時間より古い行は、次の /ranking で計算し直す。消しても動く（毎回計算する前の作りに戻るだけ）。
CREATE TABLE IF NOT EXISTS rank_cache (
  key  TEXT PRIMARY KEY,
  map  TEXT NOT NULL,
  gen  INTEGER NOT NULL,
  at   INTEGER NOT NULL,
  body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rank_gen (
  map TEXT PRIMARY KEY,
  gen INTEGER NOT NULL
);
