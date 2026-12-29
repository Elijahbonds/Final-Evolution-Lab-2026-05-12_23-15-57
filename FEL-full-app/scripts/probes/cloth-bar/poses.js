// cloth-bar: every hoops and dunk clip of the player at three moments, read off the running game: the pose the tailor sews for is the pose the player sees.
//   npx tsx scripts/probes/cloth-bar/look.mts "$(cat scripts/probes/cloth-bar/poses.js)" > <dump>   then   <blender python> scripts/avatar/tailor/game_poses.py <dump>
(() => {
  const r = window.__LODAB.recs.find((q) => q.body.__fel.role === 'player'), an = r.body.animator, B = new Map(r.body.skeleton.bones.map((b) => [b.name, b.getTransformNode()])), out = {};
  const live = [...B].map(([, n]) => [n, n.rotationQuaternion ? n.rotationQuaternion.clone() : null]);
  for (const c of an.clipNames) {
    if (!/^(bball_|dunk_|run$|walk$|jumpshot$|strafe|jump_|idle)/.test(c) || /prop|celeb_spider/.test(c)) continue;
    an.play(c, { loop: true }); const g = an.currentGroup; if (!g) continue;
    for (const f of [.2, .5, .8]) {
      for (const [n, q] of live) if (q) n.rotationQuaternion.copyFrom(q);
      for (const ta of g.targetedAnimations) if (ta.animation.targetProperty === 'rotationQuaternion' && ta.target.rotationQuaternion) ta.target.rotationQuaternion.copyFrom(ta.animation.evaluate(g.from + (g.to - g.from) * f));
      out[c + '@' + f] = Object.fromEntries([...B].map(([k, n]) => [k, n.rotationQuaternion.asArray().map((x) => Math.round(x * 1e4) / 1e4)]));
    }
  }
  return JSON.stringify(out);
})()
