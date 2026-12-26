import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { DoorsRow } from '@/components/shell/doors-row';
import { TabPage } from '@/components/shell/tab-page';
import { FAMILIES, OFF_SHELF, SHELF_MODE_COUNT, shelvedModes, type Family } from '@/lib/nav/families';
import { modeMenuMetaFor, visibleModeEntries } from '@/lib/mode-menu';
import { PartyBadge } from '@/components/party/party-badge';   // MULTIPLAYER: the games friends can play together
import { ModesSignInNote, SignInChip } from '@/components/modes/sign-in-to-play';   // PUBLIC-POLISH: say sign-in first

type ModeTile = {
  key: string;
  name: string;
  venue: string;
  href: string;
  desc: string;
  color: string;
  Icon: ReturnType<typeof modeMenuMetaFor>['icon'];
};

function tileFor([key, info]: ReturnType<typeof visibleModeEntries>[number]): ModeTile {
  const meta = modeMenuMetaFor(key);
  return {
    key,
    name: info.name,
    venue: info.venue,
    href: info.href,
    desc: meta.desc,
    color: meta.color,
    Icon: meta.icon,
  };
}

function ModeCard({ tile, guest }: { tile: ModeTile; guest: boolean }) {
  const { Icon } = tile;
  return (
    <Link
      href={tile.href}
      className="group flex h-full min-w-0 gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition-all duration-200 hover:bg-white/[0.055]"
      style={{ ['--mode-accent' as string]: tile.color }}
    >
      <span
        aria-hidden
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl [background-color:color-mix(in_srgb,var(--mode-accent)_10%,transparent)] text-[var(--mode-accent)] transition-transform duration-200 group-hover:scale-105"
      >
        <Icon className="h-5 w-5" />
      </span>
      {/* READABLE (lane/readable-2): the name and the venue line wrap (they were one-line truncates, whose full width set the
          card's minimum: at 150 % root font the page scrolled 6 px sideways); the card itself may shrink (min-w-0). */}
      <span className="min-w-0">
        <span className="fel-heading block text-[15px] font-bold text-white">{tile.name} <PartyBadge modeKey={tile.key} className="ml-1" /></span>
        <span className="mt-0.5 block font-sans text-[12px] uppercase tracking-[0.14em] text-fel-quiet">
          {tile.venue}
        </span>
        <span className="mt-2 block text-[14px] leading-relaxed text-fel-dim">{tile.desc}</span>
        <SignInChip serverGuest={guest} />
      </span>
    </Link>
  );
}

function ModeSection({
  title,
  blurb,
  accent,
  tiles,
  guest,
  open = false,
}: {
  title: string;
  blurb: string;
  accent: string;
  tiles: ModeTile[];
  guest: boolean;
  open?: boolean;
}) {
  if (!tiles.length) return null;
  return (
    // QUALITY-PLAN Q5 (owner, 2026-12-26): "All modes" was nine phone screens long. Each family is a group that opens in
    // place (a native <details>: every mode is still in the page, a keyboard and a screen reader open it the same way);
    // the first is open. No mode was removed.
    <details className="fel-surface group p-4 md:p-5" open={open} data-modes-group={title}>
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-end justify-between gap-2 [&::-webkit-details-marker]:hidden">
        <div>
          <h2 className="fel-heading text-[20px] font-bold text-white"><span aria-hidden className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: accent }} />{title}</h2>
          <p className="mt-1 text-[14px] text-fel-dim">{blurb}</p>
        </div>
        {/* P10: the count in the text ladder (it was the family accent at 11 px, 4.27:1 for the darker accents) */}
        <p className="font-sans text-[12px] font-semibold tabular-nums text-fel-dim">
          {tiles.length} {tiles.length === 1 ? 'mode' : 'modes'}
          <span aria-hidden className="ml-2 inline-block transition-transform group-open:rotate-90">›</span>
        </p>
      </summary>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {tiles.map((tile) => <ModeCard key={tile.key} tile={tile} guest={guest} />)}
      </div>
    </details>
  );
}

export default async function ModesPage() {
  // SCREEN-FIXES (2026-11-10): who is looking, from the server, so the sign-in note and the cards' chips are in the first
  // draw for a signed-out visitor (they arrived after the browser's session read and moved every card down)
  const guest = !(await getServerSession(authOptions));
  const byKey = new Map(visibleModeEntries().map((entry) => [entry[0], tileFor(entry)]));
  const shelved = new Set(shelvedModes());
  const sections = FAMILIES.map((family: Family) => ({
    title: family.label,
    blurb: family.blurb,
    accent: family.accent,
    tiles: family.modes.map((key) => byKey.get(key)).filter((tile): tile is ModeTile => Boolean(tile)),
  }));
  const offShelf = [...byKey.values()].filter((tile) => !shelved.has(tile.key));

  return (
    <TabPage
      eyebrow="Modes"
      title="All live modes"
      // PUBLIC-POLISH (2026-11-02, live sweep J7): plain words. It read "34 shelf modes plus 1 training-floor entry. Every
      // card has a route, venue and play contract." — the shelf's own vocabulary, on a page visitors land on.
      lede={`${SHELF_MODE_COUNT} games, grouped by sport, plus ${offShelf.length} training ${offShelf.length === 1 ? 'tool' : 'tools'} at the end. Pick one and play.`}
      accent="#00E5FF"
    >
      <div className="space-y-5">
        <ModesSignInNote serverGuest={guest} />
        {sections.map((section, i) => <ModeSection key={section.title} {...section} guest={guest} open={i === 0} />)}
        <ModeSection
          title="Training floor"
          blurb={offShelf.map((tile) => OFF_SHELF[tile.key]).filter(Boolean).join(' · ') || 'Training tools that live outside the game list.'}
          accent="#00FF9D"
          tiles={offShelf}
          guest={guest}
        />
      </div>
      <DoorsRow tab="play" />
    </TabPage>
  );
}
