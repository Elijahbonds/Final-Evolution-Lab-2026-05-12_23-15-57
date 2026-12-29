// lane/homes-cities: a creator's first minute with buildings, by mouse on the real editor page. STEPS=…/studio.steps.mjs node studio.mjs <out> desk
export default async ({ page, url, shot }) => {
  const objs = () => page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const o = JSON.parse(localStorage.getItem(k)); if (o?.venues) return o.venues[0].objects.map((q) => ({ id: q.id, type: q.type, template: q.template, name: q.name, wall: q.wall, roof: q.roof, p: q.t.p.map((v) => +v.toFixed(1)), doc: !!q.doc })); } catch { /* not a project */ } } return null; });
  const say = async (n) => console.log(n, JSON.stringify(await objs()));
  await page.goto(url); await page.waitForTimeout(7000); const skip = page.getByTestId('first-court-skip'); if (await skip.count()) await skip.click();
  const list = page.getByTestId('asset-list');
  for (const n of ['Library', 'Tailor', 'Harbor Loft']) { await list.getByRole('button', { name: n, exact: false }).first().click(); await page.waitForTimeout(2600); }
  await page.waitForTimeout(2500); await say('placed'); await shot('1-placed');
  console.log('inspector:', (await page.getByTestId('inspector').innerText()).replace(/\s+/g, ' ').slice(0, 700));
  const ins = page.getByTestId('inspector'); await ins.locator('select').nth(0).selectOption({ label: 'Lagoon' }); await page.waitForTimeout(3500); await say('painted');
  const c = page.getByTestId('studio-canvas'), b = await c.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(150); } await page.waitForTimeout(1500); await shot('2-far');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(3500); await say('undone');
  await page.reload(); await page.waitForTimeout(6000); await say('after a reload'); await shot('3-reload');
  await page.getByRole('button', { name: /Play here|Play-test/ }).allInnerTexts().then((t) => console.log('play buttons:', t.join(' | ')));
};
