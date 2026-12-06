import { fieldClass, labelClass } from '../lib/forms';

// Villas y alquiler vacacional: capacidad de la casa entera y los anuncios del
// mismo alojamiento en otras plataformas (Airbnb, Booking.com…). Los enlaces
// los pone el dueño; Journery no copia anuncios ajenos, solo enlaza al suyo.
// Mismo componente en admin y buzz.

export type ExternalListing = { platform?: string; url: string };
export type VillaData = { max_guests: string; bedrooms: string; bathrooms: string; listings: string[] };

export const emptyVilla = (): VillaData => ({ max_guests: '', bedrooms: '', bathrooms: '', listings: [] });

type ApiVilla = {
  max_guests?: number | null; bedrooms?: number | null; bathrooms?: string | number | null;
  external_listings?: ExternalListing[] | null;
};

export const villaFromApi = (a: ApiVilla): VillaData => ({
  max_guests: a.max_guests ? String(a.max_guests) : '',
  bedrooms: a.bedrooms != null ? String(a.bedrooms) : '',
  bathrooms: a.bathrooms != null && a.bathrooms !== '' ? String(Number(a.bathrooms)) : '',
  listings: (a.external_listings ?? []).map((l) => l.url).filter(Boolean),
});

export const villaToApi = (v: VillaData) => ({
  max_guests: v.max_guests ? Number(v.max_guests) : null,
  bedrooms: v.bedrooms !== '' ? Number(v.bedrooms) : null,
  bathrooms: v.bathrooms !== '' ? v.bathrooms : null,
  external_listings: v.listings.map((u) => u.trim()).filter(Boolean).map((url) => ({ url })),
});

// Misma regla que la API (api/external_listings.py): https y dominio de la plataforma.
const PLATFORMS: [string, RegExp][] = [
  ['Airbnb', /(^|\.)airbnb\.[a-z]{2,3}(\.[a-z]{2,3})?$/],
  ['Booking.com', /(^|\.)booking\.com$/],
  ['Vrbo', /(^|\.)vrbo\.com$/],
  ['Expedia', /(^|\.)expedia\.[a-z]{2,3}(\.[a-z]{2,3})?$/],
];
export function platformLabel(url: string): string {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    return PLATFORMS.find(([, rx]) => rx.test(u.hostname.toLowerCase()))?.[0] ?? '';
  } catch {
    return '';
  }
}

const MAX_LISTINGS = 5;

/** Capacidad (huéspedes, habitaciones, baños): para villas y apartamentos. */
export function VillaCapacityFields({ value, onChange }: { value: VillaData; onChange: (v: VillaData) => void }) {
  const set = (k: 'max_guests' | 'bedrooms' | 'bathrooms', v: string) => onChange({ ...value, [k]: v });
  return (
    <section className="border-t border-slate-100 pt-5">
      <h3 className="mb-1 text-sm font-semibold text-slate-900">La casa entera</h3>
      <p className="mb-3 text-xs text-slate-400">Para villas y apartamentos que se alquilan completos.</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className={labelClass}>Huéspedes como máximo</label>
          <input type="number" min="1" max="100" value={value.max_guests} placeholder="8"
            onChange={(e) => set('max_guests', e.target.value)} className={fieldClass} />
        </div>
        <div>
          <label className={labelClass}>Dormitorios</label>
          <input type="number" min="0" max="50" value={value.bedrooms} placeholder="4"
            onChange={(e) => set('bedrooms', e.target.value)} className={fieldClass} />
        </div>
        <div>
          <label className={labelClass}>Baños</label>
          <input type="number" min="0" max="50" step="0.5" value={value.bathrooms} placeholder="3.5"
            onChange={(e) => set('bathrooms', e.target.value)} className={fieldClass} />
        </div>
      </div>
    </section>
  );
}

/** Anuncios del mismo alojamiento en Airbnb, Booking.com, Vrbo o Expedia. */
export function ExternalListingsFields({ value, onChange }: { value: VillaData; onChange: (v: VillaData) => void }) {
  const setAt = (i: number, url: string) => onChange({ ...value, listings: value.listings.map((u, j) => (j === i ? url : u)) });
  const remove = (i: number) => onChange({ ...value, listings: value.listings.filter((_, j) => j !== i) });
  const add = () => onChange({ ...value, listings: [...value.listings, ''] });
  return (
    <section className="border-t border-slate-100 pt-5">
      <h3 className="mb-1 text-sm font-semibold text-slate-900">Anuncios en otras plataformas</h3>
      <p className="mb-3 text-xs text-slate-400">
        Si este alojamiento también se anuncia en Airbnb, Booking.com, Vrbo o Expedia, pega aquí el enlace de tu
        anuncio. La ficha pública mostrará «Ver en Airbnb». Solo anuncios propios.
      </p>
      <div className="space-y-2">
        {value.listings.map((url, i) => {
          const plat = url.trim() ? platformLabel(url) : '';
          const bad = url.trim() !== '' && !plat;
          return (
            <div key={i}>
              <div className="flex items-center gap-2">
                <input type="url" inputMode="url" value={url} onChange={(e) => setAt(i, e.target.value)}
                  placeholder="https://www.airbnb.com/rooms/…" aria-invalid={bad}
                  className={`${fieldClass} ${bad ? 'border-rose-400' : ''}`} />
                {plat && <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{plat}</span>}
                <button type="button" onClick={() => remove(i)} aria-label="Quitar enlace"
                  className="shrink-0 rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700">✕</button>
              </div>
              {bad && <p className="mt-1 text-xs text-rose-600">Tiene que ser un enlace https de Airbnb, Booking.com, Vrbo o Expedia.</p>}
            </div>
          );
        })}
      </div>
      {value.listings.length < MAX_LISTINGS && (
        <button type="button" onClick={add} className="mt-3 text-sm font-semibold text-emerald-700 hover:text-emerald-800">
          + Añadir enlace
        </button>
      )}
    </section>
  );
}
