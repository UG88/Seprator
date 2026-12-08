import React, { useEffect, useState } from 'react';

type AdSlot = {
  id: string;
  placement: 'banner' | 'sidebar' | 'footer';
  title: string;
  body: string;
  href?: string | null;
  image_url?: string | null;
  alt_text?: string | null;
};

export const AdPlacements: React.FC = () => {
  const [slots, setSlots] = useState<AdSlot[]>([]);
  useEffect(() => {
    let active = true;
    fetch('/api/seprator/ads-layout', { headers: { Accept: 'application/json' } })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Ads unavailable')))
      .then((result: { slots?: AdSlot[] }) => {
        if (active) setSlots(Array.isArray(result.slots) ? result.slots : []);
      })
      .catch(() => { if (active) setSlots([]); });
    return () => { active = false; };
  }, []);

  if (!slots.length) return null;
  return <aside aria-label="Sponsored placements" className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
    {slots.map((slot) => <article key={slot.id} data-placement={slot.placement} className="seprator-glass flex min-w-0 items-center gap-3 border border-seprator-border/70 p-3">
      {slot.image_url && <img src={slot.image_url} alt={slot.alt_text ?? ''} loading="lazy" referrerPolicy="no-referrer" className="h-12 w-20 rounded object-cover" />}
      <div className="min-w-0 flex-1"><div className="text-[9px] font-semibold uppercase tracking-wider text-seprator-subtle">Sponsored</div>
        <div className="truncate text-xs font-semibold text-seprator-text">{slot.title}</div>
        {slot.body && <p className="mt-0.5 line-clamp-2 text-[10px] text-seprator-muted">{slot.body}</p>}
      </div>
      {slot.href && <a href={slot.href} target={slot.href.startsWith('https://') ? '_blank' : undefined} rel={slot.href.startsWith('https://') ? 'noopener noreferrer sponsored' : undefined} className="shrink-0 text-[10px] text-seprator-primary underline">Learn more</a>}
    </article>)}
  </aside>;
};
