// KitchenHub — the ghost-kitchen marketplace UI (M62). Three floors:
// KITCHENS (partners list spaces + recurring shifts), COOK (chefs browse,
// subscribe to a shift, publish meal-prep plans — only from a kitchen they
// hold), EAT (weekly meal-prep subscriptions). Stripe checkout rides the
// injected seam (absent = checkout is not live, and the hub says so); the
// compliance notice renders permanently.

import React, { useState } from 'react';
import { PublishAsCardLink } from '@/components/create/publish-as-card';   // CREATE HUB
import {
  KitchenMarket, COMPLIANCE_NOTICE, checkoutNote, heldKitchenLabel, hubCheckout, listedNote, mealSubLabel, planPublishedNote,
  takenShiftLabel, type KitchenCheckout, type KitchenShift,
} from './KitchenMarket';
import { HUB_LOOK as L } from '@/lib/design/hubLook';

type Floor = 'eat' | 'cook' | 'kitchens';

export default function KitchenHub({
  profile = { id: 'me', name: 'You' },
  startCheckout,
}: {
  profile?: { id: string; name: string };
  /** STRIPE SEAM — M60 subscription pattern. Absent = checkout is not live: nothing is charged or booked, and the hub says so. */
  startCheckout?: KitchenCheckout;
}) {
  const [floor, setFloor] = useState<Floor>('eat');
  const [rev, setRev] = useState(0);
  const [note, setNote] = useState('');
  // kitchen form
  const [kName, setKName] = useState(''); const [kCity, setKCity] = useState('');
  const [kBlurb, setKBlurb] = useState(''); const [kAmenities, setKAmenities] = useState('');
  const [kCerts, setKCerts] = useState(''); const [kRate, setKRate] = useState(600);
  // plan form
  const [pTitle, setPTitle] = useState(''); const [pMenu, setPMenu] = useState('');
  const [pMeals, setPMeals] = useState(10); const [pPrice, setPPrice] = useState(89);
  const [pKitchen, setPKitchen] = useState('');
  void rev;

  const say = (m: string) => { setNote(m); setTimeout(() => setNote(''), 3000); };
  // HOTFIX (2026-09-24): no seam = no checkout. This used to return true ("simulating checkout"). See hubCheckout in
  // KitchenMarket.ts.
  const { live: checkoutLive, checkout } = hubCheckout(startCheckout);

  const listKitchen = (): void => {
    if (!kName.trim() || !kCity.trim()) { say('Name and city first'); return; }
    const shifts: KitchenShift[] = [
      { id: 'sh_am', days: 'Mon/Wed/Fri', hours: '5am-11am', monthlyUsdCents: kRate * 100, taken: false },
      { id: 'sh_pm', days: 'Mon/Wed/Fri', hours: '8pm-2am', monthlyUsdCents: Math.round(kRate * 0.8) * 100, taken: false },
      { id: 'sh_we', days: 'Sat/Sun', hours: '6am-6pm', monthlyUsdCents: Math.round(kRate * 1.2) * 100, taken: false },
    ];
    KitchenMarket.listKitchen({
      ownerId: profile.id, name: kName.trim(), city: kCity.trim(), blurb: kBlurb.trim(),
      amenities: kAmenities.split(',').map((s) => s.trim()).filter(Boolean),
      certClaims: kCerts.split(',').map((s) => s.trim()).filter(Boolean),
      photoDataUrl: null, shifts,
    });
    setKName(''); setKCity(''); setKBlurb(''); setKAmenities(''); setKCerts('');
    setRev((r) => r + 1);
    say(listedNote(checkoutLive));
  };

  const takeShift = async (kitchenId: string, shiftId: string): Promise<void> => {
    const ok = await KitchenMarket.subscribeShift(kitchenId, shiftId, profile.id, checkout);
    setRev((r) => r + 1);
    say(checkoutNote('shift', ok, checkoutLive));
  };

  const publishPlan = (): void => {
    if (!pTitle.trim() || !pKitchen) { say('Title + pick your kitchen'); return; }
    const menu = pMenu.split('\n').map((s) => s.trim()).filter(Boolean);
    if (menu.length < 3) { say('Give the week at least 3 menu lines'); return; }
    const rec = KitchenMarket.publishPlan({
      chefId: profile.id, chefName: profile.name, kitchenId: pKitchen,
      title: pTitle.trim(), blurb: menu[0], weeklyMenu: menu,
      mealsPerWeek: Math.max(3, pMeals | 0), weeklyUsdCents: Math.max(15, pPrice | 0) * 100,
      dietTags: [],
    });
    if (!rec) { say('You need an active shift at that kitchen first (COOK → subscribe)'); return; }
    setPTitle(''); setPMenu('');
    setRev((r) => r + 1);
    say(planPublishedNote(checkoutLive));
  };

  // QUALITY-PLAN Q3 (2026-12-26): the app's system (lib/design/hubLook.ts), not the amber room it was. Words unchanged;
  // the compliance paragraph and the not-live notice keep every word and their 16 px size.
  const S = { ...L, h1: L.title, compliance: L.legal, notLive: L.notice };

  return (
    <div style={S.root}>
      {/* FEL Kitchens lane (2026-09-05): the Fuel floor — today's MealRx from Your Build + grocery list. */}
      <a href="/kitchens/fuel" className="mb-3 flex items-center justify-between rounded-xl border border-fel-cyan/30 bg-fel-cyan/[0.06] px-4 py-3 text-sm font-bold text-fel-cyan hover:bg-fel-cyan/[0.12]">
        <span>Today&apos;s fuel — your Build, as a plate</span><span aria-hidden>→</span>
      </a>
      <div style={S.h1}>FEL KITCHENS</div>
      <div style={L.lede}>idle kitchens working · chefs cooking · meal prep on subscription</div>
      {!checkoutLive && (
        <div style={S.notLive}>
          NOT LIVE YET — checkout isn&apos;t connected, so SUBSCRIBE and shift bookings charge nothing and book nothing. Listings stay on this device.
        </div>
      )}

      <div style={S.tabs}>
        {([['eat', 'EAT'], ['cook', 'COOK'], ['kitchens', 'LIST A KITCHEN']] as [Floor, string][]).map(([f, l]) => (
          <button key={f} style={{ ...S.tab, ...(floor === f ? S.tabOn : {}) }} onClick={() => setFloor(f)}>{l}</button>
        ))}
      </div>

      {floor === 'eat' && (
        <>
          {KitchenMarket.plans().length === 0 && <div style={L.quiet}>no meal plans yet — chefs are firing up</div>}
          {KitchenMarket.plans().map((p) => {
            const kitchen = KitchenMarket.kitchen(p.kitchenId);
            const mine = KitchenMarket.myMealSubs(profile.id).some((s) => s.planId === p.id);
            return (
              <div key={p.id} style={S.card}>
                <div style={{ fontWeight: 700 }}>{p.title} <span style={{ color: L.meta.color, fontWeight: 400 }}>· {p.chefName}</span></div>
                {/* HOTFIX (2026-09-24): with no live checkout nobody has subscribed, so a count here is only the device's
                    own simulated subscriptions from before the fix. It shows when checkout is live. */}
                <div style={L.meta}>
                  {p.mealsPerWeek} meals/wk · ${(p.weeklyUsdCents / 100).toFixed(2)}/wk · made at {kitchen?.name ?? 'a partner kitchen'}{kitchen ? `, ${kitchen.city}` : ''}{checkoutLive ? ` · ${p.subscribers} subscribed` : ''}
                </div>
                <div style={S.tagRow}>{p.weeklyMenu.slice(0, 5).map((m, i) => <span key={i} style={S.tag}>{m}</span>)}</div>
                <div style={S.row}>
                  {/* HOTFIX (2026-09-24): a subscription saved by the old simulated checkout reads as saved, not booked
                      (see mealSubLabel). */}
                  {mine
                    ? <span style={checkoutLive ? L.good : L.held}>{mealSubLabel(checkoutLive)}</span>
                    : <button style={S.btn} onClick={() => void KitchenMarket.subscribeMeals(p.id, profile.id, checkout).then((ok) => { setRev((r) => r + 1); say(checkoutNote('meals', ok, checkoutLive)); })}>SUBSCRIBE</button>}
                </div>
              </div>
            );
          })}
        </>
      )}

      {floor === 'cook' && (
        <>
          <div style={{ ...L.step, marginTop: 6 }}>1 — GET A KITCHEN</div>
          {KitchenMarket.kitchens().map((k) => (
            <div key={k.id} style={S.card}>
              <div style={{ fontWeight: 700 }}>{k.name} <span style={{ color: L.meta.color, fontWeight: 400 }}>· {k.city}</span></div>
              <div style={L.meta}>{k.blurb}</div>
              <div style={S.tagRow}>
                {k.amenities.map((a) => <span key={a} style={S.tag}>{a}</span>)}
                {k.certClaims.map((c) => <span key={c} style={{ ...S.tag, ...L.tagClaim }}>claims: {c}</span>)}
              </div>
              <div style={S.row}>
                {k.shifts.map((s) => (
                  <button key={s.id} style={{ ...S.btnAlt, ...(s.taken ? { opacity: 0.4, cursor: 'default' } : {}) }}
                    disabled={s.taken}
                    onClick={() => void takeShift(k.id, s.id)}>
                    {s.days} {s.hours} — ${(s.monthlyUsdCents / 100).toFixed(0)}/mo{s.taken ? takenShiftLabel(checkoutLive) : ''}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div style={L.step}>2 — PUBLISH YOUR MEAL PLAN</div>
          <div style={S.row}>
            <input style={S.input} placeholder="plan title…" value={pTitle} onChange={(e) => setPTitle(e.target.value)} />
            <select style={S.input} value={pKitchen} onChange={(e) => setPKitchen(e.target.value)}>
              <option value="">where's it made?</option>
              {KitchenMarket.myKitchenSubs(profile.id).map((s) => {
                const k = KitchenMarket.kitchen(s.kitchenId);
                return k ? <option key={s.kitchenId + s.shiftId} value={k.id}>{`${k.name}${heldKitchenLabel(checkoutLive)}`}</option> : null;
              })}
            </select>
            <label style={L.meta}>meals/wk
              <input style={{ ...S.input, width: 64, marginLeft: 6 }} type="number" min={3} value={pMeals} onChange={(e) => setPMeals(Number(e.target.value))} />
            </label>
            <label style={L.meta}>$/wk
              <input style={{ ...S.input, width: 72, marginLeft: 6 }} type="number" min={15} value={pPrice} onChange={(e) => setPPrice(Number(e.target.value))} />
            </label>
          </div>
          <textarea style={S.area} placeholder={'the week\'s menu — one line per item…'} value={pMenu} onChange={(e) => setPMenu(e.target.value)} />
          <div style={S.row}>
            <button style={S.btn} onClick={publishPlan}>GO LIVE</button>
            {/* CREATE HUB (owner 2026-10-06): a dish from the plan as a recipe Creator Card, through the same guided setup */}
            <PublishAsCardLink discipline="cooking" qa="kitchen-publish-card" style={S.btnAlt}
              entry={{ from: 'kitchens', ...(pTitle.trim() ? { title: pTitle.trim() } : {}) }}>PUBLISH A RECIPE CARD</PublishAsCardLink>
          </div>
        </>
      )}

      {floor === 'kitchens' && (
        <>
          <div style={S.row}>
            <input style={S.input} placeholder="kitchen name…" value={kName} onChange={(e) => setKName(e.target.value)} />
            <input style={S.input} placeholder="city…" value={kCity} onChange={(e) => setKCity(e.target.value)} />
            <label style={L.meta}>base $/mo
              <input style={{ ...S.input, width: 80, marginLeft: 6 }} type="number" min={100} value={kRate} onChange={(e) => setKRate(Number(e.target.value))} />
            </label>
          </div>
          <div style={S.row}>
            <input style={{ ...S.input, minWidth: 260 }} placeholder="one-line pitch…" value={kBlurb} onChange={(e) => setKBlurb(e.target.value)} />
            <input style={{ ...S.input, minWidth: 220 }} placeholder="amenities, comma-separated…" value={kAmenities} onChange={(e) => setKAmenities(e.target.value)} />
            <input style={{ ...S.input, minWidth: 220 }} placeholder="certifications you hold, comma-separated…" value={kCerts} onChange={(e) => setKCerts(e.target.value)} />
          </div>
          <div style={S.row}>
            <button style={S.btn} onClick={listKitchen}>LIST IT (3 standard shifts auto-created)</button>
          </div>
          <div style={{ ...L.meta, marginTop: 8 }}>
            AM prep · late-night · weekend shifts are generated from your base rate; a real listing flow would let you edit each — kept simple for v1.
          </div>
        </>
      )}

      <div style={S.compliance}>{COMPLIANCE_NOTICE}</div>
      {note && <div style={S.note}>{note}</div>}
    </div>
  );
}
