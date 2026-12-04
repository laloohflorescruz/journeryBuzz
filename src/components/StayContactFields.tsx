import { fieldClass, labelClass } from '../lib/forms';

// Contacto y datos prácticos de un hospedaje (web, teléfono, estrellas, pagos…).
// Mismo componente en admin y buzz: solo cambian las etiquetas (prop `label`).

export const PAYMENT_OPTIONS = [
  ['cash', 'Efectivo'], ['credit_cards', 'Tarjetas de crédito'], ['debit_cards', 'Tarjetas de débito'],
  ['visa', 'Visa'], ['mastercard', 'Mastercard'], ['american_express', 'American Express'], ['bitcoin', 'Bitcoin'],
] as const;

export type StayContact = {
  website: string; phone: string; email: string; address: string;
  stars: string; chain: string; check_in_time: string; check_out_time: string;
  payment_methods: string[]; wheelchair: string; smoking: string; has_bar: boolean;
  facebook: string; instagram: string;
};

export const emptyStayContact = (): StayContact => ({
  website: '', phone: '', email: '', address: '', stars: '', chain: '', check_in_time: '', check_out_time: '',
  payment_methods: [], wheelchair: '', smoking: '', has_bar: false, facebook: '', instagram: '',
});

type ApiContact = {
  website?: string; phone?: string; email?: string; address?: string; stars?: number | null; chain?: string;
  check_in_time?: string | null; check_out_time?: string | null; payment_methods?: string[];
  wheelchair?: string; smoking?: string; has_bar?: boolean; socials?: { facebook?: string; instagram?: string } | null;
};

export const stayContactFromApi = (a: ApiContact): StayContact => ({
  website: a.website ?? '', phone: a.phone ?? '', email: a.email ?? '', address: a.address ?? '',
  stars: a.stars ? String(a.stars) : '', chain: a.chain ?? '',
  check_in_time: (a.check_in_time ?? '').slice(0, 5), check_out_time: (a.check_out_time ?? '').slice(0, 5),
  payment_methods: a.payment_methods ?? [], wheelchair: a.wheelchair ?? '', smoking: a.smoking ?? '',
  has_bar: !!a.has_bar, facebook: a.socials?.facebook ?? '', instagram: a.socials?.instagram ?? '',
});

const withScheme = (url: string) => {
  const u = url.trim();
  return !u || /^https?:\/\//i.test(u) ? u : `https://${u}`;
};

export const stayContactToApi = (c: StayContact) => ({
  website: withScheme(c.website), phone: c.phone.trim(), email: c.email.trim(), address: c.address.trim(),
  stars: c.stars ? Number(c.stars) : null, chain: c.chain.trim(),
  check_in_time: c.check_in_time || null, check_out_time: c.check_out_time || null,
  payment_methods: c.payment_methods, wheelchair: c.wheelchair, smoking: c.smoking, has_bar: c.has_bar,
  socials: Object.fromEntries(
    ([['facebook', c.facebook], ['instagram', c.instagram]] as const)
      .map(([k, v]) => [k, withScheme(v)] as const).filter(([, v]) => v),
  ),
});

/** Etiquetas en español; buzz pasa su traductor. */
export type Label = (key: string, es: string) => string;
const esLabel: Label = (_k, es) => es;

export default function StayContactFields({ value, onChange, label = esLabel }: {
  value: StayContact; onChange: (v: StayContact) => void; label?: Label;
}) {
  const set = <K extends keyof StayContact>(k: K, v: StayContact[K]) => onChange({ ...value, [k]: v });
  const text = (k: 'website' | 'phone' | 'email' | 'address' | 'chain' | 'facebook' | 'instagram', es: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={labelClass}>{label(k, es)}</label>
      <input value={value[k]} onChange={(e) => set(k, e.target.value)} className={fieldClass} {...props} />
    </div>
  );
  const togglePay = (code: string) => set('payment_methods',
    value.payment_methods.includes(code) ? value.payment_methods.filter((c) => c !== code) : [...value.payment_methods, code]);

  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">{label('contactTitle', 'Contacto')}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {text('website', 'Página web', { type: 'url', placeholder: 'https://www.mihotel.com', inputMode: 'url' })}
          {text('phone', 'Teléfono', { type: 'tel', placeholder: '+1 809 000 0000' })}
          {text('email', 'Correo de reservas', { type: 'email', placeholder: 'reservas@mihotel.com' })}
          {text('address', 'Dirección', { placeholder: 'Calle El Conde 12' })}
          {text('facebook', 'Facebook', { type: 'url', placeholder: 'https://facebook.com/mihotel' })}
          {text('instagram', 'Instagram', { type: 'url', placeholder: 'https://instagram.com/mihotel' })}
        </div>
        <p className="mt-2 text-xs text-slate-400">{label('contactHint', 'Se muestran en la ficha pública. Usa solo datos del negocio, nunca datos personales.')}</p>
      </section>

      <section className="border-t border-slate-100 pt-5">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">{label('practicalTitle', 'Datos prácticos')}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label className={labelClass}>{label('stars', 'Estrellas')}</label>
            <select value={value.stars} onChange={(e) => set('stars', e.target.value)} className={fieldClass}>
              <option value="">{label('noStars', 'Sin categoría')}</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}
            </select>
          </div>
          {text('chain', 'Cadena', { placeholder: 'Ej. Iberostar' })}
          <div>
            <label className={labelClass}>{label('checkIn', 'Entrada desde')}</label>
            <input type="time" value={value.check_in_time} onChange={(e) => set('check_in_time', e.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className={labelClass}>{label('checkOut', 'Salida hasta')}</label>
            <input type="time" value={value.check_out_time} onChange={(e) => set('check_out_time', e.target.value)} className={fieldClass} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>{label('wheelchair', 'Accesibilidad en silla de ruedas')}</label>
            <select value={value.wheelchair} onChange={(e) => set('wheelchair', e.target.value)} className={fieldClass}>
              <option value="">{label('unknown', 'Sin indicar')}</option>
              <option value="yes">{label('wheelYes', 'Accesible')}</option>
              <option value="limited">{label('wheelLimited', 'Accesible en parte')}</option>
              <option value="no">{label('wheelNo', 'No accesible')}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>{label('smoking', 'Tabaco')}</label>
            <select value={value.smoking} onChange={(e) => set('smoking', e.target.value)} className={fieldClass}>
              <option value="">{label('unknown', 'Sin indicar')}</option>
              <option value="no">{label('smokeNo', 'No se fuma')}</option>
              <option value="outside">{label('smokeOutside', 'Solo en exteriores')}</option>
              <option value="separated">{label('smokeSeparated', 'Zonas para fumar')}</option>
              <option value="yes">{label('smokeYes', 'Se permite fumar')}</option>
            </select>
          </div>
        </div>

        <div className="mt-5">
          <label className={labelClass}>{label('payments', 'Formas de pago')}</label>
          <div className="flex flex-wrap gap-2">
            {PAYMENT_OPTIONS.map(([code, es]) => {
              const on = value.payment_methods.includes(code);
              return (
                <button key={code} type="button" aria-pressed={on} onClick={() => togglePay(code)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-600 hover:border-slate-900'}`}>
                  {label(`pay_${code}`, es)}
                </button>
              );
            })}
          </div>
        </div>

        <label className="mt-5 flex cursor-pointer items-center gap-2">
          <input type="checkbox" checked={value.has_bar} onChange={(e) => set('has_bar', e.target.checked)} className="h-4 w-4 accent-emerald-600" />
          <span className="text-sm font-medium text-slate-600">{label('hasBar', 'Tiene bar')}</span>
        </label>
      </section>
    </div>
  );
}
