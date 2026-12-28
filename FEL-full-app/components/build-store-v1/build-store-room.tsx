'use client';

// FEL Build Store V1 — 1-Room Controller-First Walkable Store UI.
// Palette lock: BUILD_STORE_PALETTE (lib/build-store-v1/catalog.ts), never a colour spelled here.
// Cyber C-8/C-9/C-10: zero V1.2 marketplace or Section 6 community launcher DOM elements, zero iframes,
// zero unsafe HTML injection, zero dynamic code execution, zero uploads, plain-text catalog rendering only.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Title } from '@/components/ui/fel/title';
import { COLOR } from '@/lib/design/tokens';
import { readPad } from '@/lib/input/profiles';
import {
  BUILD_STORE_CATALOG,
  BUILD_STORE_COPY,
  BUILD_STORE_PALETTE,
  getDemoFeaturedBox,
  getStaffPicks,
  sanitizeCatalogNote,
  type BuildStoreGameBox,
} from '@/lib/build-store-v1/catalog';
import {
  cycleStoreZone,
  detectGamepadGlyphSet,
  snapSpinAngle,
  heldStoreActions,
  type NeutralGlyphSet,
  type StoreZone,
} from '@/lib/build-store-v1/controller';
import {
  clearAllPocketCartridges,
  formatMegabytes,
  getOfflineStatusLabel,
  isOfflinePlayable,
  reconcileEvictedCartridges,
  removePocketCartridge,
  savePocketCartridge,
  type CartridgeManifestRecord,
} from '@/lib/build-store-v1/pocketCartridge';
import {
  createBrowserManifestStore,
  readHouseShelf,
  saveHouseShelfEntry,
  type HouseShelfEntry,
} from '@/lib/build-store-v1/idbStore';

interface BuildStoreRoomProps {
  agePrompt?: boolean;
}

export function BuildStoreRoom({ agePrompt = false }: BuildStoreRoomProps) {
  const router = useRouter();
  const staffPicks = useMemo(() => getStaffPicks(), []);
  const demoBox = useMemo(() => getDemoFeaturedBox(), []);
  const manifestStoreRef = useRef(createBrowserManifestStore());

  const [zone, setZone] = useState<StoreZone>('staff_picks');
  const [focusedSlug, setFocusedSlug] = useState<string>(staffPicks[0]?.slug ?? BUILD_STORE_CATALOG[0].slug);
  const [inspectedSlug, setInspectedSlug] = useState<string | null>(null);
  const [spinDeg, setSpinDeg] = useState<number>(0);
  const [quickShelfOpen, setQuickShelfOpen] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [online, setOnline] = useState<boolean>(true);
  const [hasSwController, setHasSwController] = useState<boolean>(false);
  const [glyphs, setGlyphs] = useState<NeutralGlyphSet>(() => detectGamepadGlyphSet(null));

  // Demo Kiosk 60-second playable slice state
  const [demoActive, setDemoActive] = useState<boolean>(false);
  const [demoSecondsLeft, setDemoSecondsLeft] = useState<number>(60);
  const [demoEnded, setDemoEnded] = useState<boolean>(false);

  // House Console Shelf + Pocket Cartridge local state
  const [shelfMap, setShelfMap] = useState<Record<string, HouseShelfEntry>>({});
  const [cartridges, setCartridges] = useState<Record<string, CartridgeManifestRecord>>({});
  const [downloadingSlug, setDownloadingSlug] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<{ loaded: number; total: number }>({ loaded: 0, total: 1 });
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);
  const [clearStatusText, setClearStatusText] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef<boolean>(false);
  const touchStartXRef = useRef<number | null>(null);

  const focusedBox = useMemo(
    () => BUILD_STORE_CATALOG.find((b) => b.slug === focusedSlug) ?? BUILD_STORE_CATALOG[0],
    [focusedSlug],
  );
  const inspectedBox = useMemo(
    () => (inspectedSlug ? BUILD_STORE_CATALOG.find((b) => b.slug === inspectedSlug) ?? null : null),
    [inspectedSlug],
  );

  // Load sound preference, online status, House Shelf, and Pocket Cartridge manifest
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setOnline(navigator.onLine);
    setHasSwController(Boolean(navigator.serviceWorker?.controller));
    const onSwChange = () => setHasSwController(Boolean(navigator.serviceWorker?.controller));
    navigator.serviceWorker?.addEventListener?.('controllerchange', onSwChange);
    const savedSound = window.localStorage.getItem('fel_build_store_sound');
    if (savedSound === '0') setSoundOn(false);

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    void readHouseShelf().then(setShelfMap);
    if ('caches' in window) {
      void reconcileEvictedCartridges(window.caches, manifestStoreRef.current).then((recs) => {
        const next: Record<string, CartridgeManifestRecord> = {};
        for (const r of recs) next[r.slug] = r;
        setCartridges(next);
      });
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      navigator.serviceWorker?.removeEventListener?.('controllerchange', onSwChange);
    };
  }, []);

  // 60-second Demo Kiosk countdown
  useEffect(() => {
    if (!demoActive) return;
    if (demoSecondsLeft <= 0) {
      setDemoActive(false);
      setDemoEnded(true);
      return;
    }
    const timer = window.setTimeout(() => setDemoSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [demoActive, demoSecondsLeft]);

  const toggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('fel_build_store_sound', next ? '1' : '0');
      }
      return next;
    });
  }, []);

  const grabCopy = useCallback(
    async (box: BuildStoreGameBox) => {
      const existing = shelfMap[box.slug];
      const entry: HouseShelfEntry = {
        slug: box.slug,
        grabbed: true,
        bestRun: existing?.bestRun ?? null,
        lastPlayedIso: existing?.lastPlayedIso ?? new Date().toISOString(),
        labLegendEarned:
          existing?.labLegendEarned ??
          (typeof existing?.bestRun === 'number' && existing.bestRun >= box.masteryThreshold),
      };
      setShelfMap((prev) => ({ ...prev, [box.slug]: entry }));
      await saveHouseShelfEntry(entry);
    },
    [shelfMap],
  );

  const quickPlay = useCallback(
    async (box: BuildStoreGameBox) => {
      if (!online && !isOfflinePlayable(Boolean(cartridges[box.slug]), hasSwController)) return;
      await grabCopy(box);
      router.push(box.playPath);
    },
    [cartridges, grabCopy, hasSwController, online, router],
  );

  const startSaveOffline = useCallback(
    async (box: BuildStoreGameBox) => {
      if (typeof window === 'undefined' || !('caches' in window) || busyRef.current) return;
      busyRef.current = true;
      setStorageWarning(null);
      setClearStatusText(null);
      setDownloadingSlug(box.slug);
      setDownloadProgress({ loaded: 0, total: Math.max(1, box.estimatedMb * 1024 * 1024) });
      const controller = new AbortController();
      abortRef.current = controller;

      const result = await savePocketCartridge({
        slug: box.slug,
        title: box.title,
        version: box.version,
        origin: window.location.origin,
        assets: box.cartridgeAssets,
        cacheStorage: window.caches,
        manifestStore: manifestStoreRef.current,
        storageApi: navigator.storage,
        signal: controller.signal,
        onProgress: (loaded, total) => setDownloadProgress({ loaded, total }),
      });

      setDownloadingSlug(null);
      abortRef.current = null;
      busyRef.current = false;

      if (result.ok) {
        setCartridges((prev) => ({ ...prev, [box.slug]: result.record }));
      } else if (result.reason === 'low_storage') {
        setStorageWarning(result.message);
      }
    },
    [],
  );

  const cancelDownload = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const removeOffline = useCallback(async (slug: string) => {
    if (typeof window === 'undefined' || !('caches' in window) || busyRef.current) return;
    busyRef.current = true;
    try {
      await removePocketCartridge(slug, window.caches, manifestStoreRef.current);
    setCartridges((prev) => {
      const next = { ...prev };
      delete next[slug];
      return next;
    });
    } finally {
      busyRef.current = false;
    }
  }, []);

  const handleClearAllOffline = useCallback(async () => {
    if (typeof window === 'undefined' || !('caches' in window) || busyRef.current) return;
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    busyRef.current = true;
    try {
      await clearAllPocketCartridges(window.caches, manifestStoreRef.current);
      setCartridges({});
      setConfirmClearAll(false);
      setClearStatusText(BUILD_STORE_COPY.zeroMbOffline);
    } finally {
      busyRef.current = false;
    }
  }, [confirmClearAll]);

  const moveFocus = useCallback(
    (delta: -1 | 1) => {
      const idx = BUILD_STORE_CATALOG.findIndex((b) => b.slug === focusedSlug);
      const next = (idx + delta + BUILD_STORE_CATALOG.length) % BUILD_STORE_CATALOG.length;
      setFocusedSlug(BUILD_STORE_CATALOG[next].slug);
    },
    [focusedSlug],
  );

  const handleStoreAction = useCallback(
    (action: string) => {
      if (action === 'menu') {
        setQuickShelfOpen((o) => !o);
        return;
      }
      if (action === 'aux') {
        setQuickShelfOpen(false);
        setInspectedSlug(null);
        setZone('staff_picks');
        if (staffPicks[0]) setFocusedSlug(staffPicks[0].slug);
        return;
      }
      if (action === 'prev_zone') {
        setZone((z) => cycleStoreZone(z, -1));
        return;
      }
      if (action === 'next_zone') {
        setZone((z) => cycleStoreZone(z, 1));
        return;
      }
      if (action === 'back') {
        if (demoActive) {
          setDemoActive(false);
          setDemoEnded(true);
          return;
        }
        if (demoEnded) {
          setDemoEnded(false);
          return;
        }
        if (quickShelfOpen) {
          setQuickShelfOpen(false);
          return;
        }
        if (inspectedSlug) {
          setInspectedSlug(null);
          setSpinDeg(0);
          return;
        }
        return;
      }
      if (action === 'snap_left' || action === 'snap_up') {
        moveFocus(-1);
        return;
      }
      if (action === 'snap_right' || action === 'snap_down') {
        moveFocus(1);
        return;
      }
      if (action === 'secondary') {
        const target = inspectedBox ?? focusedBox;
        if (target && target.cartridgeAssets.length > 0) void startSaveOffline(target);
        return;
      }
      if (action === 'primary') {
        if (quickShelfOpen) {
          void quickPlay(focusedBox);
          return;
        }
        if (zone === 'demo_kiosk' && !inspectedSlug && !demoActive && !demoEnded) {
          setDemoSecondsLeft(60);
          setDemoEnded(false);
          setDemoActive(true);
          return;
        }
        if (!inspectedSlug) {
          setInspectedSlug(focusedBox.slug);
          setSpinDeg(0);
        } else if (inspectedBox) {
          void quickPlay(inspectedBox);
        }
      }
    },
    [
      demoActive,
      demoEnded,
      focusedBox,
      inspectedBox,
      inspectedSlug,
      moveFocus,
      quickPlay,
      quickShelfOpen,
      staffPicks,
      startSaveOffline,
      zone,
    ],
  );

  // Desktop keyboard fallback (A / D / Arrows / M / Esc / Enter). Tab stays the browser's: it moves between the buttons.
  useEffect(() => {
    if (agePrompt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'm' || e.key === 'M') {
        handleStoreAction('menu');
      } else if (e.key === 'Escape') {
        handleStoreAction('back');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        handleStoreAction('snap_right');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        handleStoreAction('snap_left');
      } else if (e.key === 'q' || e.key === 'Q') {
        handleStoreAction('prev_zone');
      } else if (e.key === 'e' || e.key === 'E') {
        handleStoreAction('next_zone');
      } else if (e.key === 'p' || e.key === 'P') {
        handleStoreAction('aux');
      } else if (e.key === 's' || e.key === 'S') {
        handleStoreAction('secondary');
      } else if (e.key === 'Enter') {
        // a focused button answers Enter itself: acting here too would do two things for one press
        if (e.target instanceof Element && e.target.closest('button, a')) return;
        handleStoreAction('primary');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [agePrompt, handleStoreAction]);

  // The loop reads the newest handler and view through refs, so it starts once: restarting it on every action would forget
  // which buttons are still held and take one long press as several.
  const actionRef = useRef(handleStoreAction);
  const inspectingRef = useRef(false);
  useEffect(() => {
    actionRef.current = handleStoreAction;
    inspectingRef.current = !!inspectedSlug;
  }, [handleStoreAction, inspectedSlug]);

  // Gamepad polling (Section 2.1), read through the input layer: the same buttons on every controller it knows
  useEffect(() => {
    if (agePrompt || typeof window === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    let rafId = 0;
    let prevHeld = new Set<string>();
    let lastSnapAt = 0;

    const onConnected = (ev: GamepadEvent) => setGlyphs(detectGamepadGlyphSet(ev.gamepad.id));
    const onDisconnected = () => setGlyphs(detectGamepadGlyphSet(null));
    window.addEventListener('gamepadconnected', onConnected);
    window.addEventListener('gamepaddisconnected', onDisconnected);

    const poll = () => {
      const pads = navigator.getGamepads();
      const pad = pads.find((p) => p && p.connected) ?? null;
      if (pad) {
        const state = readPad(pad);
        const held = heldStoreActions(state);
        for (const action of held) if (!prevHeld.has(action)) actionRef.current(action);
        prevHeld = new Set(held);
        const now = performance.now();
        const { lx, rx } = state;
        if (Math.abs(lx) > 0.55 && now - lastSnapAt > 120) {
          lastSnapAt = now;
          actionRef.current(lx > 0 ? 'snap_right' : 'snap_left');
        }
        if (inspectingRef.current && Math.abs(rx) > 0.2) {
          setSpinDeg((d) => (d + rx * 6 + 360) % 360);
        }
      }
      rafId = window.requestAnimationFrame(poll);
    };
    rafId = window.requestAnimationFrame(poll);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('gamepadconnected', onConnected);
      window.removeEventListener('gamepaddisconnected', onDisconnected);
    };
  }, [agePrompt]);

  if (agePrompt) {
    return (
      <main
        className="min-h-screen flex items-center justify-center p-6"
        style={{ backgroundColor: BUILD_STORE_PALETTE.base, color: BUILD_STORE_PALETTE.text }}
      >
        <section
          className="max-w-md w-full rounded-xl p-6 border"
          style={{ backgroundColor: BUILD_STORE_PALETTE.panel, borderColor: BUILD_STORE_PALETTE.cyan }}
        >
          <Title kind="sheet" className="mb-2">{BUILD_STORE_COPY.storeSign}</Title>
          <p className="text-sm opacity-90 mb-4">
            Confirm your birth year in your account settings before entering the store.
          </p>
          <button
            type="button"
            onClick={() => router.push('/settings')}
            className="min-h-[44px] px-5 py-2 rounded-lg font-semibold"
            style={{ backgroundColor: BUILD_STORE_PALETTE.cyan, color: BUILD_STORE_PALETTE.base }}
          >
            Continue to Settings
          </button>
        </section>
      </main>
    );
  }

  const totalOfflineBytes = Object.values(cartridges).reduce((acc, r) => acc + r.bytes, 0);
  const ownedBoxes = BUILD_STORE_CATALOG.filter((b) => shelfMap[b.slug]?.grabbed);
  const leftShelf = BUILD_STORE_CATALOG.filter((b) => b.shelfSide === 'left');
  const rightShelf = BUILD_STORE_CATALOG.filter((b) => b.shelfSide === 'right');

  return (
    <main
      className="min-h-screen flex flex-col justify-between select-none"
      style={{ backgroundColor: BUILD_STORE_PALETTE.base, color: BUILD_STORE_PALETTE.text }}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(dx) > 48) moveFocus(dx < 0 ? 1 : -1);
      }}
    >
      {/* Front Glass (Venice dusk -> night sky gradient) & Header */}
      <header
        className="w-full px-4 py-4 border-b flex items-center justify-between gap-3"
        style={{
          background: `linear-gradient(180deg, ${COLOR.surface2} 0%, ${BUILD_STORE_PALETTE.base} 100%)`,
          borderColor: 'rgba(0, 229, 255, 0.35)',
        }}
      >
        <div style={{ borderBottom: `2px solid ${BUILD_STORE_PALETTE.gold}` }}>
          <Title kind="sheet">{BUILD_STORE_COPY.storeSign}</Title>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickShelfOpen((o) => !o)}
            className="min-h-[44px] min-w-[44px] px-4 py-2 rounded-lg text-sm font-semibold border"
            style={{
              backgroundColor: BUILD_STORE_PALETTE.panel,
              borderColor: BUILD_STORE_PALETTE.cyan,
              color: BUILD_STORE_PALETTE.text,
            }}
          >
            {BUILD_STORE_COPY.quickShelf}
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            className="min-h-[44px] min-w-[44px] px-4 py-2 rounded-lg text-sm font-semibold border"
            style={{
              backgroundColor: BUILD_STORE_PALETTE.panel,
              borderColor: soundOn ? BUILD_STORE_PALETTE.gold : 'rgba(244,247,250,0.3)',
              color: BUILD_STORE_PALETTE.text,
            }}
          >
            {BUILD_STORE_COPY.sound}: {soundOn ? 'On' : 'Off'}
          </button>
        </div>
      </header>

      {/* 1-Room Floor Plan Grid */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Entrance + Elijah's Staff Picks Rack */}
        <section
          aria-label={BUILD_STORE_COPY.staffPicksSign}
          className="lg:col-span-3 rounded-xl p-4 border"
          style={{
            backgroundColor: BUILD_STORE_PALETTE.panel,
            borderColor: zone === 'staff_picks' ? BUILD_STORE_PALETTE.cyan : 'rgba(255,215,0,0.35)',
          }}
        >
          <h2 className="text-base font-bold mb-3" style={{ color: BUILD_STORE_PALETTE.gold }}>
            {BUILD_STORE_COPY.staffPicksSign}
          </h2>
          <div className="flex flex-col gap-3">
            {staffPicks.map((box) => {
              const isFocused = focusedSlug === box.slug;
              const note = box.staffNote ? sanitizeCatalogNote(box.staffNote) : '';
              return (
                <button
                  key={box.slug}
                  type="button"
                  onClick={() => {
                    setZone('staff_picks');
                    setFocusedSlug(box.slug);
                    setInspectedSlug(box.slug);
                    setSpinDeg(0);
                  }}
                  className="text-left rounded-lg p-3 transition-transform motion-reduce:transition-none"
                  style={{
                    backgroundColor: BUILD_STORE_PALETTE.base,
                    outline: isFocused ? `3px solid ${BUILD_STORE_PALETTE.cyan}` : '1px solid rgba(255,215,0,0.35)',
                    transform: isFocused ? 'translateY(-2px)' : 'none',
                  }}
                >
                  <div className="font-semibold text-sm">{box.title}</div>
                  {note ? (
                    <p
                      className="mt-1 text-xs font-medium px-2 py-1 rounded"
                      style={{ backgroundColor: 'rgba(255,215,0,0.14)', color: BUILD_STORE_PALETTE.gold }}
                    >
                      {note}
                    </p>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        {/* 1 Lit Center Aisle (Left Shelf 4 + Right Shelf 4) + Demo Kiosk */}
        <section
          aria-label="Center Aisle"
          className="lg:col-span-6 rounded-xl p-4 border flex flex-col justify-between gap-4"
          style={{
            backgroundColor: BUILD_STORE_PALETTE.panel,
            borderColor: zone === 'aisle' ? BUILD_STORE_PALETTE.cyan : 'rgba(0,229,255,0.25)',
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            {[leftShelf, rightShelf].map((shelf, shelfIdx) => (
              <div key={shelfIdx} className="flex flex-col gap-3">
                {shelf.map((box) => {
                  const isFocused = focusedSlug === box.slug;
                  const saved = Boolean(cartridges[box.slug]);
                  const legend = Boolean(shelfMap[box.slug]?.labLegendEarned);
                  return (
                    <button
                      key={box.slug}
                      type="button"
                      onClick={() => {
                        setZone('aisle');
                        setFocusedSlug(box.slug);
                        setInspectedSlug(box.slug);
                        setSpinDeg(0);
                      }}
                      className="text-left rounded-lg p-3 min-h-[72px] transition-transform motion-reduce:transition-none"
                      style={{
                        backgroundColor: BUILD_STORE_PALETTE.base,
                        outline: isFocused
                          ? `3px solid ${BUILD_STORE_PALETTE.cyan}`
                          : legend
                            ? `2px solid ${BUILD_STORE_PALETTE.gold}`
                            : '1px solid rgba(244,247,250,0.15)',
                        transform: isFocused ? 'translateY(-3px)' : 'none',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{box.title}</span>
                        {legend ? (
                          <span className="text-xs font-bold" style={{ color: BUILD_STORE_PALETTE.gold }}>
                            {BUILD_STORE_COPY.labLegend}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 text-xs opacity-80">
                        {saved
                          ? getOfflineStatusLabel(online, true, hasSwController, cartridges[box.slug].bytes)
                          : !online
                            ? BUILD_STORE_COPY.needsInternet
                            : `${BUILD_STORE_COPY.saveOfflinePrefix} · ~${box.estimatedMb} MB`}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Glowing Demo Kiosk */}
          <div
            className="rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{
              backgroundColor: BUILD_STORE_PALETTE.base,
              borderColor: zone === 'demo_kiosk' ? BUILD_STORE_PALETTE.cyan : 'rgba(0,229,255,0.45)',
            }}
          >
            <div>
              <div className="text-xs uppercase tracking-wider" style={{ color: BUILD_STORE_PALETTE.cyan }}>
                {demoBox.title}
              </div>
              <div className="text-base font-bold">{BUILD_STORE_COPY.demoKioskPrompt}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setZone('demo_kiosk');
                setDemoSecondsLeft(60);
                setDemoEnded(false);
                setDemoActive(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-lg font-semibold text-sm"
              style={{ backgroundColor: BUILD_STORE_PALETTE.cyan, color: BUILD_STORE_PALETTE.base }}
            >
              {BUILD_STORE_COPY.demoKioskPrompt}
            </button>
          </div>
        </section>

        {/* House Console Shelf */}
        <section
          aria-label={BUILD_STORE_COPY.yourShelf}
          className="lg:col-span-3 rounded-xl p-4 border"
          style={{
            backgroundColor: BUILD_STORE_PALETTE.panel,
            borderColor: zone === 'house_shelf' ? BUILD_STORE_PALETTE.cyan : 'rgba(244,247,250,0.2)',
          }}
        >
          <h2 className="text-base font-bold mb-3" style={{ color: BUILD_STORE_PALETTE.gold }}>
            {BUILD_STORE_COPY.yourShelf}
          </h2>
          {ownedBoxes.length === 0 ? (
            <p className="text-sm opacity-80">Pull any box from the aisle and select {BUILD_STORE_COPY.grabCopy}.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {ownedBoxes.map((box) => {
                const entry = shelfMap[box.slug];
                return (
                  <button
                    key={box.slug}
                    type="button"
                    onClick={() => void quickPlay(box)}
                    className="text-left rounded-lg p-3 border"
                    style={{
                      backgroundColor: BUILD_STORE_PALETTE.base,
                      borderColor: entry?.labLegendEarned ? BUILD_STORE_PALETTE.gold : 'rgba(0,229,255,0.3)',
                    }}
                  >
                    <div className="font-semibold text-sm">{box.title}</div>
                    <div className="text-xs opacity-80">
                      {typeof entry?.bestRun === 'number'
                        ? `${BUILD_STORE_COPY.bestRun}: ${entry.bestRun}`
                        : BUILD_STORE_COPY.noRunsYet}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Inspected Box Overlay (Front / Back 360 Spin + Actions + Pocket Cartridge) */}
      {inspectedBox ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={inspectedBox.title}
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(11, 15, 20, 0.88)' }}
        >
          <div
            className="max-w-lg w-full rounded-2xl p-5 border flex flex-col gap-4"
            style={{ backgroundColor: BUILD_STORE_PALETTE.panel, borderColor: BUILD_STORE_PALETTE.cyan }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">{inspectedBox.title}</h2>
              <button
                type="button"
                onClick={() => setSpinDeg((d) => (snapSpinAngle(d) === 0 ? 180 : 0))}
                className="min-h-[44px] px-3 py-1 rounded-lg text-xs font-semibold border"
                style={{ borderColor: BUILD_STORE_PALETTE.cyan, color: BUILD_STORE_PALETTE.cyan }}
              >
                {snapSpinAngle(spinDeg) === 0 ? 'Flip to Back' : 'Flip to Front'}
              </button>
            </div>

            <p className="text-sm opacity-90">{inspectedBox.blurb}</p>
            <div className="text-xs font-semibold" style={{ color: BUILD_STORE_PALETTE.gold }}>
              {typeof shelfMap[inspectedBox.slug]?.bestRun === 'number'
                ? `${BUILD_STORE_COPY.bestRun}: ${shelfMap[inspectedBox.slug].bestRun}`
                : BUILD_STORE_COPY.noRunsYet}
            </div>

            {/* Pocket Cartridge 5-State Control: shown only where the box has files to keep (none has yet) */}
            {inspectedBox.cartridgeAssets.length > 0 || cartridges[inspectedBox.slug] ? (
            <div className="rounded-lg p-3 border" style={{ backgroundColor: BUILD_STORE_PALETTE.base, borderColor: 'rgba(255,215,0,0.35)' }}>
              {downloadingSlug === inspectedBox.slug ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs" style={{ color: BUILD_STORE_PALETTE.cyan }}>
                    {formatMegabytes(downloadProgress.loaded)} / {formatMegabytes(downloadProgress.total)} MB
                  </span>
                  <button
                    type="button"
                    onClick={cancelDownload}
                    className="min-h-[44px] px-3 py-1 rounded text-xs font-semibold border"
                    style={{ borderColor: BUILD_STORE_PALETTE.cyan }}
                  >
                    {BUILD_STORE_COPY.cancel}
                  </button>
                </div>
              ) : cartridges[inspectedBox.slug] ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold" style={{ color: BUILD_STORE_PALETTE.gold }}>
                    {getOfflineStatusLabel(online, true, hasSwController, cartridges[inspectedBox.slug].bytes)}
                  </span>
                  <div className="flex gap-2">
                    {online && cartridges[inspectedBox.slug].version !== inspectedBox.version ? (
                      <button
                        type="button"
                        onClick={() => void startSaveOffline(inspectedBox)}
                        className="min-h-[44px] px-3 py-1 rounded text-xs font-semibold"
                        style={{ backgroundColor: BUILD_STORE_PALETTE.cyan, color: BUILD_STORE_PALETTE.base }}
                      >
                        {BUILD_STORE_COPY.update}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void removeOffline(inspectedBox.slug)}
                      className="min-h-[44px] px-3 py-1 rounded text-xs font-semibold border"
                      style={{ borderColor: 'rgba(244,247,250,0.35)' }}
                    >
                      {BUILD_STORE_COPY.removeOfflineCopy}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!online}
                  onClick={() => void startSaveOffline(inspectedBox)}
                  className="min-h-[44px] w-full px-3 py-2 rounded-lg text-sm font-semibold border disabled:opacity-50"
                  style={{ borderColor: BUILD_STORE_PALETTE.cyan, color: BUILD_STORE_PALETTE.cyan }}
                >
                  {online
                    ? `${BUILD_STORE_COPY.saveOfflinePrefix} · ~${inspectedBox.estimatedMb} MB`
                    : BUILD_STORE_COPY.needsInternet}
                </button>
              )}
              {storageWarning ? (
                <div className="mt-2 text-xs" style={{ color: BUILD_STORE_PALETTE.gold }}>
                  <p>{storageWarning}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectedSlug(null);
                      setQuickShelfOpen(true);
                    }}
                    className="mt-1 underline font-semibold"
                  >
                    {BUILD_STORE_COPY.manageOfflineCopies}
                  </button>
                </div>
              ) : null}
            </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void grabCopy(inspectedBox)}
                className="min-h-[44px] flex-1 px-4 py-2 rounded-lg font-semibold text-sm border"
                style={{ borderColor: BUILD_STORE_PALETTE.gold, color: BUILD_STORE_PALETTE.gold }}
              >
                {BUILD_STORE_COPY.grabCopy}
              </button>
              <button
                type="button"
                disabled={!online && !isOfflinePlayable(Boolean(cartridges[inspectedBox.slug]), hasSwController)}
                onClick={() => void quickPlay(inspectedBox)}
                className="min-h-[44px] flex-1 px-4 py-2 rounded-lg font-semibold text-sm disabled:opacity-50"
                style={{ backgroundColor: BUILD_STORE_PALETTE.cyan, color: BUILD_STORE_PALETTE.base }}
              >
                {!online && !isOfflinePlayable(Boolean(cartridges[inspectedBox.slug]), hasSwController)
                  ? BUILD_STORE_COPY.needsInternet
                  : BUILD_STORE_COPY.quickPlay}
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectedSlug(null);
                  setSpinDeg(0);
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg text-sm border"
                style={{ borderColor: 'rgba(244,247,250,0.3)' }}
              >
                {BUILD_STORE_COPY.backToAisle}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 60-Second Demo Kiosk Overlay */}
      {demoActive || demoEnded ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={BUILD_STORE_COPY.demoKioskPrompt}
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(11, 15, 20, 0.92)' }}
        >
          <div
            className="max-w-lg w-full rounded-2xl p-5 border flex flex-col gap-4"
            style={{ backgroundColor: BUILD_STORE_PALETTE.panel, borderColor: BUILD_STORE_PALETTE.cyan }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{demoBox.title}</h2>
              <span className="text-sm font-bold" style={{ color: BUILD_STORE_PALETTE.cyan }}>
                {demoSecondsLeft}s
              </span>
            </div>
            <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: BUILD_STORE_PALETTE.base }}>
              <div
                className="h-full"
                style={{
                  width: `${(demoSecondsLeft / 60) * 100}%`,
                  backgroundColor: BUILD_STORE_PALETTE.cyan,
                }}
              />
            </div>
            {demoActive ? (
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDemoActive(false);
                    setDemoEnded(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg text-sm border"
                  style={{ borderColor: 'rgba(244,247,250,0.35)' }}
                >
                  {BUILD_STORE_COPY.backToAisle}
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void grabCopy(demoBox);
                    setDemoEnded(false);
                  }}
                  className="min-h-[44px] flex-1 px-4 py-2 rounded-lg font-semibold text-sm"
                  style={{ backgroundColor: BUILD_STORE_PALETTE.gold, color: BUILD_STORE_PALETTE.base }}
                >
                  {BUILD_STORE_COPY.takeItHome}
                </button>
                <button
                  type="button"
                  onClick={() => setDemoEnded(false)}
                  className="min-h-[44px] flex-1 px-4 py-2 rounded-lg font-semibold text-sm border"
                  style={{ borderColor: BUILD_STORE_PALETTE.cyan }}
                >
                  {BUILD_STORE_COPY.backToAisle}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* 1-Tap Quick Shelf Overlay */}
      {quickShelfOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={BUILD_STORE_COPY.quickShelf}
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(11, 15, 20, 0.9)' }}
        >
          <div
            className="max-w-3xl w-full rounded-2xl p-5 border flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
            style={{ backgroundColor: BUILD_STORE_PALETTE.panel, borderColor: BUILD_STORE_PALETTE.cyan }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold" style={{ color: BUILD_STORE_PALETTE.cyan }}>
                {BUILD_STORE_COPY.quickShelf}
              </h2>
              <button
                type="button"
                onClick={() => setQuickShelfOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg text-sm border"
                style={{ borderColor: 'rgba(244,247,250,0.35)' }}
              >
                {BUILD_STORE_COPY.backToAisle}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {BUILD_STORE_CATALOG.map((box) => {
                const saved = cartridges[box.slug];
                const entry = shelfMap[box.slug];
                return (
                  <button
                    key={box.slug}
                    type="button"
                    onClick={() => void quickPlay(box)}
                    className="text-left rounded-lg p-3 border min-h-[72px]"
                    style={{
                      backgroundColor: BUILD_STORE_PALETTE.base,
                      borderColor: entry?.labLegendEarned ? BUILD_STORE_PALETTE.gold : 'rgba(0,229,255,0.3)',
                    }}
                  >
                    <div className="font-semibold text-sm">{box.title}</div>
                    <div className="text-xs opacity-80 mt-1">
                      {saved
                        ? getOfflineStatusLabel(online, true, hasSwController, saved.bytes)
                        : !online
                          ? BUILD_STORE_COPY.needsInternet
                          : BUILD_STORE_COPY.quickPlay}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'rgba(244,247,250,0.15)' }}>
              <span className="text-xs opacity-80">
                {clearStatusText ?? `${formatMegabytes(totalOfflineBytes)} MB saved offline`}
              </span>
              <button
                type="button"
                onClick={() => void handleClearAllOffline()}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold border"
                style={{ borderColor: BUILD_STORE_PALETTE.gold, color: BUILD_STORE_PALETTE.gold }}
              >
                {confirmClearAll
                  ? `Confirm ${BUILD_STORE_COPY.clearAllPrefix}`
                  : `${BUILD_STORE_COPY.clearAllPrefix} (${formatMegabytes(totalOfflineBytes)} MB)`}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Mobile Touch Pills (>= 44x44px) + Controller Prompt Strip */}
      <footer
        className="w-full px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: BUILD_STORE_PALETTE.panel, borderColor: 'rgba(0,229,255,0.25)' }}
      >
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          <span>[{glyphs.primary}] {BUILD_STORE_COPY.touchInspect}</span>
          <span>[{glyphs.back}] {BUILD_STORE_COPY.backToAisle}</span>
          <span>[{glyphs.aux}] {BUILD_STORE_COPY.staffPicksSign}</span>
          <span>[{glyphs.menu}] {BUILD_STORE_COPY.quickShelf}</span>
        </div>
        <div className="flex sm:hidden items-center gap-2 w-full justify-end">
          <button
            type="button"
            onClick={() => setInspectedSlug(focusedBox.slug)}
            className="min-h-[44px] min-w-[44px] px-5 py-2 rounded-full font-semibold text-sm border"
            style={{ borderColor: BUILD_STORE_PALETTE.cyan, color: BUILD_STORE_PALETTE.cyan }}
          >
            {BUILD_STORE_COPY.touchInspect}
          </button>
          <button
            type="button"
            onClick={() => void quickPlay(focusedBox)}
            className="min-h-[44px] min-w-[44px] px-5 py-2 rounded-full font-semibold text-sm"
            style={{ backgroundColor: BUILD_STORE_PALETTE.cyan, color: BUILD_STORE_PALETTE.base }}
          >
            {BUILD_STORE_COPY.touchPlay}
          </button>
        </div>
      </footer>
    </main>
  );
}
