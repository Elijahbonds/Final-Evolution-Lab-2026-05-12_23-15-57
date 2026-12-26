// SCREEN-OFFER-1: the one offer card at the end of an adult's Quick Screen results (lib/sessions/screenOffer.ts). Plain markup:
// the title, the shard price only when the catalog has one, a link to the existing private 1-on-1 booking on /sessions,
// and, when the balance is short, a link to the existing wallet page. No checkout, no booking from here.
import type { ScreenOffer } from '@/lib/sessions/screenOffer';

export function ScreenOfferCard({ offer }: { offer: ScreenOffer }) {
  return (
    <section data-screen-offer={offer.key} className="rounded-2xl border border-fel-wire-15 bg-white/[0.04] p-4 text-center">
      <p className="text-[18px] font-semibold text-white">{offer.title}</p>
      {offer.priceShards !== null ? <p data-screen-offer-price className="mt-1 text-[16px] text-fel-white-80">{offer.priceShards.toLocaleString('en-US')} shards</p> : null}
      <p className="mt-1 text-[16px] text-fel-white-70">A 1-on-1 with Elijah to work on what your screen found. Members 18+.</p>
      <p className="mt-3 text-[16px]">
        <a href={offer.href} data-screen-offer-link className="underline">Pick a time</a>
      </p>
      {offer.shortShards !== null && offer.topUpHref ? (
        <p data-screen-offer-short className="mt-2 text-[14px] text-fel-white-60">
          You need {offer.shortShards.toLocaleString('en-US')} more shard{offer.shortShards === 1 ? '' : 's'}. <a href={offer.topUpHref} className="underline">Get shards in your wallet</a>
        </p>
      ) : null}
    </section>
  );
}
