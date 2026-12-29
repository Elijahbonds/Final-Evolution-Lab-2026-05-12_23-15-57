// lane/homes-cities: the city's older rooms walked into (homes.doors): street, door, room, desk, out, one unbroken walk each. FEEL='{"homes.doors":1}' ONLY=sr.studio node play.mjs <out> doors.steps.mjs phone|desk
export default async (P) => {
  const all = ['sr.studio', 'sr.cypher', 'sr.theatre', 'sr.cinema', 'sr.records', 'sr.maker', 'sr.chair', 'cs.dojo', 'ev.hall', 'ev.print', 'ev.teachers', 'nx.classroom', 'nx.helpdesk'], ids = process.env.ONLY?.split(',') ?? all;
  for (const id of ids) {
    await P.open(`spot=${id}&daypart=midday${process.env.Q ?? ''}`); await P.frames(40);
    const st = () => P.page.evaluate(() => { const s = window.__CITY__.state(); return { x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), h: s.hollow, room: s.room }; }), card = () => P.page.evaluate(() => document.querySelector('[data-testid^="city-"][data-testid*="card"], [data-testid="city-play-card"]')?.textContent?.slice(0, 90) ?? null);
    const spots = await P.page.evaluate(() => window.__CITY__.spots()), door = spots.find((q) => q.id === id), desk = spots.find((q) => q.id === `room.${id}`); if (!desk) { P.log(id, 'NOT WALKED INTO'); continue; }
    const go = async (x, z, near = 0.8, max = 400) => { for (let i = 0; i < max / 20; i++) { const s = await st(); if (Math.hypot(s.x - x, s.z - z) < near) return true; await P.page.evaluate(([a, b]) => window.__CITY__.walkToPoint(a, b), [x, z]); await P.frames(20); } return false; };
    const face = door.z + 2.5, a = await go(door.x, face - 7), s0 = await st(); await P.shot(`${id}-1street`);
    const b = await go(door.x, face - 1.6); await P.frames(30); const s1 = await st(), c1 = await card(); await P.shot(`${id}-2door`);
    const c = await go(door.x, face + 2.5), s2 = await st(); await P.shot(`${id}-3in`);
    const d = await go(desk.x, desk.z, 1.2); await P.frames(40); const s3 = await st(), c3 = await card(); await P.shot(`${id}-4desk`);
    if (process.env.LOOK) { const F = face; for (const [n, a, b] of [['out', [desk.x + 2, 2.2, desk.z], [door.x, 1.4, F]], ['side', [door.x + 6, 2.4, F + 11], [door.x - 5, 1, F + 4]], ['over', [door.x + 14, 11, F - 16], [door.x, 2, F + 4]], ['edge', [door.x + 5, 1.7, F - 7], [door.x - 1, 1.6, F + 3]]]) { await P.view(a, b); await P.frames(4); await P.shot(`${id}-6${n}`); } await P.view(null); }
    const e = await go(door.x, face + 3, 1) && await go(door.x, face - 3.5, 1); await P.frames(20); const s4 = await st(); await P.shot(`${id}-5out`); await go(door.x, face - 19, 1.5, 300); await P.frames(30); const s5 = await st();
    P.log(id, [a, b, c, d, e].map(Number).join(''), JSON.stringify({ street: s0, door: s1, cardAtDoor: c1, in: s2, desk: s3, card: c3, out: s4, away: s5.h }));
  }
};
