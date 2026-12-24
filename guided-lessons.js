// Course state is separate from its presentation. Only native actions complete a lesson.
export function createLessons(sky, game, practice, progress, night, parry) {
  const c = game.P, course = window.skyPracticeCourse;
  const changed = key => (game.stats[key] || 0) > (progress.stats[key] || 0);
  const landed = () => c.onGround && c.state === 'normal';
  const supports = b => !b.off && Math.abs(c.pos.y - b.maxY) < .05 &&
    c.pos.x >= b.minX - c.r && c.pos.x <= b.maxX + c.r &&
    c.pos.z >= b.minZ - c.r && c.pos.z <= b.maxZ + c.r;
  // Floor markers describe a cross-section of this forward course, not a
  // small circle that has to be touched at its exact centre.
  const reached = at => landed() && c.pos.x + c.r >= at[0] &&
    Math.abs(c.pos.y - at[1]) < .2 && sky.jn.some(supports);
  const landedAfterSwing = () => changed('barJumps') && landed() && sky.jn.some(b =>
    (b.swingCourse === 'upper-landing' || b.practice === 'dash-roof') && supports(b));
  const holdingCourseBar = () => c.state === 'swing' &&
    !!window.skySwing?.course?.bars?.includes(window.skySwing?.active?.bar);
  const near = (at, r = 1.3) => Math.hypot(c.pos.x - at[0], c.pos.z - at[2]) < r && Math.abs(c.pos.y - at[1]) < 1;
  const make = (id, chapter, title, hint, goal, done, extra = {}) => ({
    id, chapter, title, hint, goal, done, checkpoint: course.sections.find(s => s.id === id), ...extra,
  });
  const LEAP = !!window.SKY_VAULT?.on;   // 12/24 乗り越えの技（flow-vault.js）が有効なら、越える段と登る段で教える
  const lessons = [
    make('move', 0, ['道に沿って進もう', 'Follow the path'], ['離すと、その場で止まります', 'Release to stop'], [9, 2, 0], () => reached([9, 2, 0])),
    make('vault', 0, ...(LEAP ? [['低い壁の手前で、ジャンプ', 'Jump just before the low wall'], ['走ったまま、止まらず跳び越えます', 'You clear it without stopping']] : [['低い壁は、そのまま越える', 'Keep moving over low walls'], ['前へ進むだけで乗り越えます', 'Move forward to vault automatically']]), [16.5, 2, 0], () => c.pos.x > 13.1 && (changed('vaults') || changed('jumps') || changed('mantles'))),
    make('jump', 0, ['ジャンプで渡ろう', 'Jump across'], ['端でジャンプ', 'Jump at the edge'], [22, 2, 0], () => changed('jumps') && landed() && c.pos.x > 20.5 && c.pos.y > 1.9, { action: 'tJump' }),
    make('crouch', 0, ['低い所も、そのまま進む', 'Keep moving under the gate'], ['自動でかがみます', 'You crouch automatically'], [28, 2, 0], () => c.pos.x > 26.4 && c.pos.y > 1.9),
    make('mantle', 0, ['段差へ、ジャンプ', 'Jump up to the ledge'], LEAP ? ['止まらず、前宙で上がります', 'Flip up without stopping'] : ['縁をつかんで登れます', 'Catch the edge and climb up'], [34, 4.4, 0], () => changed('mantles') && c.pos.y > 4.3 && landed(), { action: 'tJump' }),
    make('wallrun', 1, ['壁を走って渡ろう', 'Run along the wall'], ['壁ぎわで前へ進みながらジャンプ', 'Move along the wall and jump'], [50, 4.4, -1.3], () => changed('wallruns') && c.pos.x > 46.2 && c.pos.y > 4.2 && landed(), { path: [[37, 4.4, -1.3]], action: 'tJump' }),
    make('hook', 1, ['ひし形のマークへ、フック', 'Hook to the diamond marker'], ['マークをタップ ／ Q', 'Tap the marker / Q'], [64, 6.6, 0], () => changed('hooks') && c.pos.x > 61 && c.pos.y > 5.1 && landed(), { action: 'hook' }),
    make('downhill', 1, ['斜面を滑ろう', 'Slide down'], ['斜面で「斜面滑り」 ／ E', 'Use Slide on the slope / E'], [83, 0, 0], () => changed('slides') && c.pos.x > 81.5 && c.pos.y < .5 && c.onGround, { action: 'tSlide', retryIf: () => c.pos.x > 82 && landed() && !changed('slides') }),
    make('ladder', 1, ['はしごを登ろう', 'Climb the ladder'], ['はしごへ、そのまま前入力', 'Move into it and keep moving forward'], [92, 4, 0], () => changed('ladders') && c.pos.y > 3.9 && landed(), { path: [[88, 0, 0]] }),
    make('zip', 1, ['ロープへ、ジャンプ', 'Jump to the zipline'], ['つかまれば自動で渡ります', 'Travel is automatic once attached'], [111.5, 2.8, -3.2], () => changed('zips') && c.pos.x > 107 && c.pos.y > 2.7 && landed(), { path: [[94, 4, 0]], action: 'tJump' }),
    make('walljump', 1, ['壁を蹴って、上へ', 'Kick off the wall'], ['ジャンプ → 空中でもう一度', 'Jump, then jump again in midair'], [119, 4, 0], () => changed('walljumps') && c.pos.x > 117.7 && c.pos.y > 3.9 && landed(), { path: [[115, 2.8, -3.2]], action: 'tJump', handoff: holdingCourseBar }),
    make('swing', 1, ['鉄棒で、向こうの足場へ', 'Swing onto the next roof'], ['前へ振れたらジャンプ', 'Jump as you swing forward'], [140, 6.8, 0], landedAfterSwing, { action: 'tJump', retryIf: () => changed('barJumps') && landed() && !landedAfterSwing() }),
    make('dash', 1, ['加速して、跳ぶ', 'Speed up and jump'], ['青いDASHを取って、先の屋上へ', 'Collect DASH and jump to the next roof'], [163, 0, 0], () => changed('dashPickups') && c.pos.x > 154 && c.pos.y < .2 && landed(), { action: 'tJump' }),
    make('flash', 2, ['追手を吹き飛ばして、逃げよう', 'Blast the pursuers away and escape'], ['追手が近づいたら、衝撃玉を使う ／ 1', 'Use Shockwave when the pursuers get close / 1'], [176, 0, 0], () => progress.flashPursued && window.skyFlashbang.stats.affected > progress.flash && c.pos.x > 180.3 && landed(), { action: 'tFlash' }),
    make('blast', 3, ['赤い缶で、高く跳ぶ', 'Launch with the red barrel'], ['缶をタップ ／ Q', 'Tap the barrel / Q'], [198, 2, 0], () => changed('blastLaunches') && c.pos.x > 194 && c.pos.y > 1.9 && landed(), { action: 'barrel' }),
    make('jumpgun', 3, ['ジャンプ弾で、もう一つ上へ', 'Use the jump charge'], ['金色の弾を拾い、ジャンプ弾 ／ 4', 'Collect gold, then Launch / 4'], [220, 8, 0], () => changed('jumpGunLaunches') && c.pos.x > 214 && c.pos.y > 7.9 && landed(), { action: 'tJumpGun' }),
    // 12/11 (docs/GUIDED_PARRY_2026-12-11.md, guided-parry.js): wait for the red cue, jump, kick the chaser and land on a crate.
    make('parry', 3, ['赤で跳んで、かわす', 'Jump on red to dodge'], ['追手の合図が赤になったらジャンプ', 'Jump when the cue turns red'], course.parry?.stand || [230, 8, 0], () => !!parry?.done(), { action: 'tJump' }),
    make('exit', 3, ['先の屋上へ進もう', 'Head to the next roof'], ['覚えた操作で、本番へ', 'Take these controls into a real run'], [243, 8, 0], () => reached([243, 8, 0])),
  ];
  lessons.push(
    make('rescue', 3, ['最後は、自動で退避', 'One last escape upward'], ['緊急退避を使う ／ 3', 'Use Rescue / 3'], [259, 11, 0], () => changed('rescues') && c.pos.y > 10.8 && landed(), { action: 'tRescue' })
  );
  // 12/06 (docs/FIRST_GOAL_2026-12-06.md STEP 3): the last stage is a 20 s night on the plaza (guided-night.js). No marker:
  // stay away from the two chasers until the sun is up. It always ends (the runner cannot be caught here).
  lessons.push(make('dawn', 3, ['夜明けまで、生き延びろ', 'Survive until dawn'], ['追手から逃げ回ろう。朝日が昇れば、ゾンビは動けなくなる', 'Keep away from them. Once the sun rises, they stop moving'], [262, 11, 0], () => !!night?.done));
  // If a required action was missed, return from the landing beyond it rather
  // than leave the next marker behind a camera that cannot turn around.
  const missedAt = {vault:16.5,jump:26.4,mantle:36,wallrun:53,hook:68,ladder:95,zip:115,walljump:120.5,swing:153,dash:155,flash:184,blast:202,jumpgun:224};
  for(const lesson of lessons)if(missedAt[lesson.id]!==undefined){
    const retry=lesson.retryIf;
    lesson.retryIf=()=>retry?.()||(landed()&&c.pos.x>missedAt[lesson.id]&&!lesson.done());
  }
  // Observe native actions even just before their lesson becomes current. A
  // player may jump early or cross a marker between physics steps; entering a
  // lesson must not erase that action. Each record belongs to its obstacle.
  const actionZones = {
    vault:[7.5,16.5,['vaults','jumps','mantles']], jump:[13.1,26.4,['jumps']],
    mantle:[26.4,36,['mantles']], wallrun:[34,53,['wallruns']], hook:[46,68,['hooks']],
    downhill:[69,83,['slides']], ladder:[87,97,['ladders']], zip:[92,115,['zips']],
    walljump:[113,121,['walljumps']], swing:[118,153,['barJumps']], dash:[140,155,['dashPickups']],
  };
  const actions = new Map();
  let observed = {...game.stats}, swingNext = 0;
  function observe() {
    for (const [id, [minX, maxX, keys]] of Object.entries(actionZones)) {
      if (c.pos.x < minX || c.pos.x > maxX || Math.abs(c.pos.z) > 4.1 + c.r) continue;
      for (const key of keys) if ((game.stats[key] || 0) > (observed[key] || 0)) {
        if (!actions.has(id)) actions.set(id, {});
        const record = actions.get(id);
        if (record[key] === undefined) record[key] = observed[key] || 0;
      }
    }
    observed = {...game.stats};
    const bars = window.skySwing?.course?.bars || [], active = window.skySwing?.active;
    const held = bars.indexOf(active?.bar);
    if (held >= 0) swingNext = held + 1;
  }
  function baseline(lesson) { return {...game.stats, ...actions.get(lesson.id)}; }
  function reset(lesson) {
    const index = lessons.indexOf(lesson);
    for (const later of lessons.slice(Math.max(0,index))) actions.delete(later.id);
    observed = {...game.stats}; swingNext = 0;
  }
  function goal(lesson) {
    if (lesson.path?.[progress.path]) return lesson.path[progress.path];
    if (lesson.id === 'zip' && !changed('zips')) return [94, 6.3, 0];
    if (lesson.id === 'walljump' && !changed('walljumps')) return [115, 2.8, 0];
    if (lesson.id === 'dash' && !changed('dashPickups')) return course.dashPositions[0];
    if (lesson.id === 'blast' && !changed('blastLaunches')) return [188, 1.12, 0];
    if (lesson.id === 'jumpgun' && !window.skyJumpGun.carrying && !changed('jumpGunLaunches')) return course.jumpPositions[0];
    if (lesson.id === 'swing') {
      const bars = window.skySwing.course.bars, active = window.skySwing.active;
      // Use the actual held bar and route position. Re-catching the first bar
      // must never be mistaken for releasing the second one.
      const held = bars.indexOf(active?.bar);
      const next = held >= 0 ? held + 1 : Math.max(swingNext,
        changed('barJumps') ? bars.filter(b => c.pos.x >= b.at[0]).length : 0);
      return next >= bars.length ? [140, 6.8, 0] : bars[next].at;
    }
    return typeof lesson.goal === 'function' ? lesson.goal() : lesson.goal;
  }
  return { lessons, goal, near, reached, observe, baseline, reset };
}
