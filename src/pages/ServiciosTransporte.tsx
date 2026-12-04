import { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import IconSelect from '../components/IconSelect';
import { ImageUploader, GalleryUploader } from '../components/ImageUploader';
import RichTextEditor from '../components/RichTextEditor';
import { PAYMENT_OPTIONS } from '../components/StayContactFields';
import {
  listTransportServices, createTransportService, updateTransportService, deleteTransportService, getTransportService,
  type TransportService, type TransportServicePayload, type TransportRoute,
} from '../services/transportServices';
import { apiErrorMessage } from '../lib/apiError';
import { Input } from '../components/FormFields';
import { fieldClass, labelClass } from '../lib/forms';

// CRUD de servicios de transporte conectado a /transport-services/ (portal:
// /transporte). Mismo esquema que Agencias de alquiler, más el operador y los
// trayectos publicados (origen, destino, vía, duración y tarifa).

interface Place { id: number; name: string }

const TYPE_OPTIONS = [
  { value: 'bus', label: 'Guaguas interurbanas', icon: 'bus' },
  { value: 'urban', label: 'Transporte urbano', icon: 'bus' },
  { value: 'shuttle', label: 'Traslados', icon: 'van' },
  { value: 'taxi', label: 'Taxis y motoconchos', icon: 'car' },
  { value: 'ferry', label: 'Ferris y lanchas', icon: 'boat' },
  { value: 'bike', label: 'Alquiler de bicicletas', icon: 'bike' },
  { value: 'boat', label: 'Alquiler de botes', icon: 'boat' },
];
const TYPE_LABEL: Record<string, string> = Object.fromEntries(TYPE_OPTIONS.map((o) => [o.value, o.label]));

type FormTab = 'general' | 'trayectos' | 'contacto' | 'multimedia';
const TABS: { key: FormTab; label: string }[] = [
  { key: 'general', label: '📝 General' },
  { key: 'trayectos', label: '🚌 Trayectos' },
  { key: 'contacto', label: '📞 Contacto y datos' },
  { key: 'multimedia', label: '🖼️ Multimedia' },
];

const PAGE_SIZE = 10;

const EMPTY_FORM = () => ({
  name: '', slug: '', mode: 'bus', operator: '', description: '',
  routes: [] as RouteRow[],
  location: '', country: '', city_id: '' as number | '',
  latitude: '', longitude: '', opening_hours: '',
  image: '', gallery: [] as string[], features: [] as string[],
  website: '', phone: '', email: '', address: '', facebook: '', instagram: '',
  payment_methods: [] as string[], wheelchair: '',
  is_active: true, is_draft: false,
});
type FormState = ReturnType<typeof EMPTY_FORM>;

// En el formulario la tarifa es texto (se puede dejar vacía); al guardar va como número.
type RouteRow = Omit<TransportRoute, 'fare'> & { fare: string };
const EMPTY_ROUTE = (): RouteRow => ({ name: '', from: '', to: '', via: '', duration: '', fare: '', currency: 'DOP' });
const toRow = (r: TransportRoute): RouteRow => ({
  name: r.name ?? '', from: r.from, to: r.to, via: r.via ?? '', duration: r.duration ?? '',
  fare: r.fare != null ? String(r.fare) : '', currency: r.currency ?? 'DOP',
});
const fromRow = (r: RouteRow): TransportRoute => {
  const out: TransportRoute = { from: r.from.trim(), to: r.to.trim() };
  if (r.name?.trim()) out.name = r.name.trim();
  if (r.via?.trim()) out.via = r.via.trim();
  if (r.duration?.trim()) out.duration = r.duration.trim();
  if (r.fare.trim() !== '' && !Number.isNaN(Number(r.fare))) {
    out.fare = Number(r.fare);
    out.currency = (r.currency || 'DOP').trim().toUpperCase();
  }
  return out;
};

const withScheme = (url: string) => {
  const u = url.trim();
  return !u || /^https?:\/\//i.test(u) ? u : `https://${u}`;
};

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
    on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-900'}`;

function ServiciosTransporte() {
  const { user, can, isAdminOrAbove } = useAuth();
  const isAdmin = isAdminOrAbove();
  const canCreate = can('vehicle:create');
  const canUpdate = can('vehicle:update');
  const canDelete = can('vehicle:delete');

  const [view, setView] = useState<'list' | 'form'>('list');
  const [items, setItems] = useState<TransportService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editing, setEditing] = useState<TransportService | null>(null);
  const [formTab, setFormTab] = useState<FormTab>('general');
  const [form, setForm] = useState<FormState>(EMPTY_FORM());

  // País/Ciudad siempre desde la BD, en cascada (regla del proyecto).
  const [countriesDb, setCountriesDb] = useState<Place[]>([]);
  const [citiesDb, setCitiesDb] = useState<Place[]>([]);

  const canEdit = (r: TransportService) => canUpdate && (isAdmin || r.creator_contact?.id === user?.id);

  const load = () => {
    setLoading(true);
    listTransportServices({ mine: true })
      .then((data) => { setItems(data); setError(''); })
      .catch(() => setError('No se pudieron cargar los servicios de transporte.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    api.get('/countries/').then(({ data }) => setCountriesDb(data)).catch(() => setCountriesDb([]));
  }, []);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const togglePay = (code: string) => setForm((f) => ({
    ...f,
    payment_methods: f.payment_methods.includes(code)
      ? f.payment_methods.filter((c) => c !== code) : [...f.payment_methods, code],
  }));

  const loadCities = async (countryName: string) => {
    const country = countriesDb.find((c) => c.name === countryName);
    if (!country) { setCitiesDb([]); return; }
    try {
      const { data } = await api.get(`/cities/?country_id=${country.id}`);
      setCitiesDb(data);
    } catch { setCitiesDb([]); }
  };

  const onCountryChange = (name: string) => {
    setForm((f) => ({ ...f, country: name, city_id: '' }));
    setCitiesDb([]);
    loadCities(name);
  };

  const startCreate = () => {
    setError(''); setSuccess('');
    setForm(EMPTY_FORM());
    setCitiesDb([]);
    setEditingId(null);
    setEditing(null);
    setFormTab('general');
    setView('form');
  };

  const startEdit = async (id: number) => {
    setError(''); setSuccess('');
    try {
      const r = await getTransportService(id);
      const countryName = r.city?.country_name ?? '';
      setForm({
        name: r.name ?? '', slug: r.slug ?? '', mode: r.mode || 'bus', operator: r.operator ?? '',
        routes: (r.routes ?? []).map(toRow),
        description: r.description ?? '', location: r.location ?? '',
        country: countryName, city_id: r.city?.id ?? '',
        latitude: r.latitude ? String(r.latitude) : '', longitude: r.longitude ? String(r.longitude) : '',
        opening_hours: r.opening_hours ?? '',
        image: r.image ?? '', gallery: r.gallery ?? [], features: r.features ?? [],
        website: r.website ?? '', phone: r.phone ?? '', email: r.email ?? '', address: r.address ?? '',
        facebook: r.socials?.facebook ?? '', instagram: r.socials?.instagram ?? '',
        payment_methods: r.payment_methods ?? [], wheelchair: r.wheelchair ?? '',
        is_active: r.is_active, is_draft: r.is_draft,
      });
      await loadCities(countryName);
      setEditingId(id);
      setEditing(r);
      setFormTab('general');
      setView('form');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo cargar el servicio para editar.'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    if (!form.name.trim()) { setFormTab('general'); setError('El nombre es obligatorio.'); return; }
    const rutas = form.routes.filter((r) => r.from.trim() || r.to.trim());
    if (rutas.some((r) => !r.from.trim() || !r.to.trim())) {
      setFormTab('trayectos'); setError('Cada trayecto necesita origen y destino.'); return;
    }
    if (rutas.some((r) => r.fare.trim() !== '' && (Number.isNaN(Number(r.fare)) || Number(r.fare) < 0))) {
      setFormTab('trayectos'); setError('La tarifa tiene que ser un número (o vacía si no se sabe).'); return;
    }
    setSaving(true);
    const payload: TransportServicePayload = {
      name: form.name,
      slug: form.slug.trim() || undefined,
      mode: form.mode as TransportServicePayload['mode'],
      operator: form.operator.trim(),
      routes: rutas.map(fromRow),
      description: form.description,
      location: form.location,
      city_id: form.city_id === '' ? null : Number(form.city_id),
      latitude: Number(form.latitude) || 0,
      longitude: Number(form.longitude) || 0,
      opening_hours: form.opening_hours.trim(),
      image: form.image,
      gallery: form.gallery.filter(Boolean),
      features: form.features.filter((a) => a.trim()),
      website: withScheme(form.website),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      socials: Object.fromEntries(
        ([['facebook', form.facebook], ['instagram', form.instagram]] as const)
          .map(([k, v]) => [k, withScheme(v)] as const).filter(([, v]) => v),
      ),
      payment_methods: form.payment_methods,
      wheelchair: form.wheelchair,
      is_active: form.is_active,
      is_draft: form.is_draft,
    };
    try {
      if (editingId) {
        await updateTransportService(editingId, payload);
        setSuccess('Servicio actualizado correctamente.');
      } else {
        await createTransportService(payload);
        setSuccess('Servicio creado correctamente.');
      }
      setView('list');
      setEditingId(null);
      load();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo guardar el servicio. Revisa los campos.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteTransportService(id);
      setDeleteId(null);
      load();
    } catch {
      setDeleteId(null);
      setError('No se pudo eliminar el servicio.');
    }
  };

  const filtered = items.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchSearch = !q || r.name.toLowerCase().includes(q) || (r.location ?? '').toLowerCase().includes(q)
      || (r.operator ?? '').toLowerCase().includes(q) || (r.city?.name ?? '').toLowerCase().includes(q);
    return matchSearch && (!filterType || r.mode === filterType);
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(currentPage, totalPages);
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const isFiltered = !!search.trim() || !!filterType;

  const tabCls = (tab: FormTab) =>
    `whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
      formTab === tab ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
    }`;

  const text = (k: 'website' | 'phone' | 'email' | 'address' | 'facebook' | 'instagram', label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={labelClass}>{label}</label>
      <input value={form[k]} onChange={(e) => set(k, e.target.value)} className={fieldClass} {...props} />
    </div>
  );

  // ─────────────────────────── FORM ───────────────────────────
  if (view === 'form') {
    return (
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex items-center gap-3">
          <button type="button" onClick={() => { setView('list'); setError(''); setEditingId(null); }}
            className="rounded-full border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:border-slate-900 hover:bg-slate-50">
            ← Volver
          </button>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
            <Icon name="bus" className="h-6 w-6 text-emerald-600" />
            {editingId ? 'Editar servicio de transporte' : 'Agregar servicio de transporte'}
          </h1>
          {editingId && <span className="text-sm text-slate-400">ID #{editingId}</span>}
        </div>

        {editing?.source === 'osm' && (
          <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">
            Ficha importada de OpenStreetMap. Los datos sin verificar se muestran «por confirmar» en el portal;
            corrígelos aquí cuando el operador los confirme.
          </div>
        )}
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="sticky top-16 z-20 -mx-1 mb-4 flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white/90 p-1.5 backdrop-blur">
            {TABS.map(({ key, label }) => (
              <button key={key} type="button" onClick={() => setFormTab(key)} className={tabCls(key)}>{label}</button>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {formTab === 'general' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input label="Nombre *" value={form.name} required placeholder="Ej. Terminal Caribe Tours Sosúa"
                    onChange={(e) => set('name', e.target.value)} />
                  <div>
                    <label className={labelClass}>Dirección en el portal (slug)</label>
                    <input value={form.slug} onChange={(e) => set('slug', e.target.value)} placeholder="terminal-caribe-tours-sosua" className={fieldClass} />
                    <p className="mt-1 text-xs text-slate-400">
                      /transporte/<span className="font-medium text-slate-500">{form.slug || 'se-genera-del-nombre'}</span>
                      {' '}— si lo dejas vacío se crea solo y se numera si ya existe.
                    </p>
                  </div>
                  <div>
                    <label className={labelClass}>Tipo de transporte</label>
                    <IconSelect value={form.mode} onChange={(v) => set('mode', v)} options={TYPE_OPTIONS} />
                  </div>
                  <div>
                    <Input label="Operador" value={form.operator} placeholder="Ej. Caribe Tours, Metro Tours…"
                      onChange={(e) => set('operator', e.target.value)} />
                    <p className="mt-1 text-xs text-slate-400">
                      Escríbelo igual en todas sus terminales: el portal las agrupa como una línea.
                    </p>
                  </div>
                </div>

                <RichTextEditor label="Descripción" value={form.description}
                  onChange={(html) => set('description', html)}
                  placeholder="Qué servicio da, desde dónde sale, cómo se compra el billete…" />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>País</label>
                    <select value={form.country} onChange={(e) => onCountryChange(e.target.value)} className={fieldClass}>
                      <option value="">— Selecciona país —</option>
                      {countriesDb.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Ciudad</label>
                    <select value={form.city_id} disabled={!form.country}
                      onChange={(e) => set('city_id', e.target.value ? Number(e.target.value) : '')}
                      className={`${fieldClass} disabled:bg-slate-50 disabled:text-slate-400`}>
                      <option value="">{form.country ? '— Selecciona ciudad —' : 'Selecciona un país primero'}</option>
                      {citiesDb.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>

                <Input label="Ubicación" value={form.location} placeholder="Ej. Higüey, La Altagracia"
                  onChange={(e) => set('location', e.target.value)} />

                <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                  <Input label="Latitud" type="number" step="any" value={form.latitude}
                    placeholder="18.5601" onChange={(e) => set('latitude', e.target.value)} />
                  <Input label="Longitud" type="number" step="any" value={form.longitude}
                    placeholder="-68.3725" onChange={(e) => set('longitude', e.target.value)} />
                </div>

                <div className="flex flex-wrap items-center gap-6">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={form.is_active}
                      onChange={(e) => set('is_active', e.target.checked)} className="h-4 w-4 accent-emerald-600" />
                    <span className="text-sm font-medium text-slate-600">Activo</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input type="checkbox" checked={form.is_draft}
                      onChange={(e) => set('is_draft', e.target.checked)} className="h-4 w-4 accent-amber-500" />
                    <span className="text-sm font-medium text-slate-600">Borrador</span>
                    <span className="text-xs text-slate-400">(no se muestra en el sitio público)</span>
                  </label>
                </div>
              </div>
            )}

            {formTab === 'trayectos' && (
              <div className="space-y-4">
                <p className="text-sm text-slate-500">
                  Solo trayectos con datos publicados por el operador. Deja vacío lo que no se sepa: el portal lo
                  muestra «por confirmar».
                </p>
                {form.routes.map((r, i) => {
                  const upd = (k: keyof RouteRow, v: string) =>
                    set('routes', form.routes.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
                  return (
                    <div key={i} className="rounded-xl border border-slate-200 p-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <Input label="Origen *" value={r.from} placeholder="Santo Domingo" onChange={(e) => upd('from', e.target.value)} />
                        <Input label="Destino *" value={r.to} placeholder="Las Terrenas" onChange={(e) => upd('to', e.target.value)} />
                        <Input label="Pasando por" value={r.via ?? ''} placeholder="Sánchez" onChange={(e) => upd('via', e.target.value)} />
                        <Input label="Duración" value={r.duration ?? ''} placeholder="2 h 30 min" onChange={(e) => upd('duration', e.target.value)} />
                        <div className="grid grid-cols-[1fr_5rem] gap-2">
                          <Input label="Tarifa" type="number" min="0" step="any" value={r.fare} placeholder="550"
                            onChange={(e) => upd('fare', e.target.value)} />
                          <Input label="Moneda" value={r.currency ?? ''} maxLength={3} placeholder="DOP"
                            onChange={(e) => upd('currency', e.target.value.toUpperCase())} />
                        </div>
                        <Input label="Nombre de la ruta" value={r.name ?? ''} placeholder="Corredor Kennedy" onChange={(e) => upd('name', e.target.value)} />
                      </div>
                      <div className="mt-3 text-right">
                        <button type="button" onClick={() => set('routes', form.routes.filter((_, j) => j !== i))}
                          className="text-sm font-medium text-slate-500 hover:text-red-600">
                          Quitar trayecto
                        </button>
                      </div>
                    </div>
                  );
                })}
                <button type="button" onClick={() => set('routes', [...form.routes, EMPTY_ROUTE()])}
                  className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700">
                  <Icon name="plus" className="h-4 w-4" /> Agregar trayecto
                </button>
              </div>
            )}

            {formTab === 'contacto' && (
              <div className="space-y-6">
                <section>
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">Contacto</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {text('website', 'Página web', { type: 'url', placeholder: 'https://www.operador.com', inputMode: 'url' })}
                    {text('phone', 'Teléfono', { type: 'tel', placeholder: '+1 809 000 0000' })}
                    {text('email', 'Correo', { type: 'email', placeholder: 'info@operador.com' })}
                    {text('address', 'Dirección', { placeholder: 'Avenida Barceló 12' })}
                    {text('facebook', 'Facebook', { type: 'url', placeholder: 'https://facebook.com/operador' })}
                    {text('instagram', 'Instagram', { type: 'url', placeholder: 'https://instagram.com/operador' })}
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    Se muestran en la ficha pública. Usa solo datos del negocio, nunca datos personales.
                  </p>
                </section>

                <section className="border-t border-slate-100 pt-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">Datos prácticos</h3>
                  <div>
                    <label className={labelClass}>Horario</label>
                    <input value={form.opening_hours} maxLength={300} onChange={(e) => set('opening_hours', e.target.value)}
                      placeholder="Ej. salidas cada hora de 06:00 a 18:00 — o «Abierto las 24 horas»" className={fieldClass} />
                  </div>
                  <div className="mt-4 sm:max-w-md">
                    <label className={labelClass}>Accesibilidad en silla de ruedas</label>
                    <select value={form.wheelchair} onChange={(e) => set('wheelchair', e.target.value)} className={fieldClass}>
                      <option value="">Sin indicar</option>
                      <option value="yes">Accesible</option>
                      <option value="limited">Accesible en parte</option>
                      <option value="no">No accesible</option>
                    </select>
                  </div>
                  <div className="mt-5">
                    <label className={labelClass}>Formas de pago</label>
                    <div className="flex flex-wrap gap-2">
                      {PAYMENT_OPTIONS.map(([code, es]) => (
                        <button key={code} type="button" aria-pressed={form.payment_methods.includes(code)}
                          onClick={() => togglePay(code)} className={chip(form.payment_methods.includes(code))}>
                          {es}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-5">
                    <label className={labelClass}>Servicios <span className="font-normal text-slate-400">(texto libre)</span></label>
                    <div className="space-y-2">
                      {form.features.map((a, i) => (
                        <div key={i} className="flex gap-2">
                          <input value={a} maxLength={80} className={fieldClass} placeholder="Ej. Aire acondicionado"
                            onChange={(e) => set('features', form.features.map((x, j) => (j === i ? e.target.value : x)))} />
                          <button type="button" onClick={() => set('features', form.features.filter((_, j) => j !== i))}
                            className="rounded-lg px-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500">
                            <Icon name="close" className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      <button type="button" onClick={() => set('features', [...form.features, ''])}
                        className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700">
                        <Icon name="plus" className="h-4 w-4" /> Agregar
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {formTab === 'multimedia' && (
              <div className="space-y-5">
                <ImageUploader label="Imagen principal" value={form.image} folder="transport-services"
                  onChange={(url) => set('image', url)} />
                <div>
                  <label className={labelClass}>Galería de fotos</label>
                  <GalleryUploader items={form.gallery} folder="rental-agencies" onChange={(urls) => set('gallery', urls)} />
                </div>
                <p className="text-xs text-slate-400">Usa solo fotos propias del operador o con permiso de uso.</p>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-3 pb-6">
            <button type="button" onClick={() => { setForm(EMPTY_FORM()); setCitiesDb([]); setFormTab('general'); }}
              className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50">
              Limpiar
            </button>
            <button type="submit" disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50">
              <Icon name="check" className="h-4 w-4" />
              {saving ? 'Guardando…' : editingId ? 'Guardar' : 'Agregar servicio'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ─────────────────────────── LISTA ───────────────────────────
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
            <Icon name="bus" className="h-6 w-6 text-emerald-600" /> Transporte
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {filtered.length} {filtered.length === 1 ? 'servicio' : 'servicios'}
            {isFiltered ? ' (filtradas)' : ' en total'}
          </p>
        </div>
        {canCreate && (
          <button type="button" onClick={startCreate}
            className="inline-flex items-center gap-2 self-start rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 sm:self-auto">
            <Icon name="plus" className="h-4 w-4" /> Agregar servicio
          </button>
        )}
      </div>

      {success && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{success}</div>}
      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
            placeholder="Buscar por nombre, operador, ciudad o ubicación…"
            className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500" />
        </div>
        <IconSelect value={filterType} onChange={(v) => { setFilterType(v); setCurrentPage(1); }}
          placeholder="Todos" className="sm:w-56"
          options={[{ value: '', label: 'Todos' }, ...TYPE_OPTIONS]} />
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">Cargando…</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Icon name="car" className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            {items.length === 0 ? 'Aún no hay servicios de transporte' : 'Ningún servicio coincide con el filtro'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">Terminales, puertos y servicios que aparecen en «Transporte» del portal.</p>
          {items.length === 0 && canCreate && (
            <button type="button" onClick={startCreate}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
              <Icon name="plus" className="h-4 w-4" /> Agregar servicio
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nombre</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100 text-slate-300">
                          {r.image
                            ? <img src={r.image} alt="" className="h-full w-full object-cover"
                                onError={(e) => (e.currentTarget.style.display = 'none')} />
                            : <Icon name="bus" className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800">{r.name}{r.operator && !r.name.includes(r.operator) ? <span className="ml-1.5 text-xs text-slate-400">{r.operator}</span> : null}</p>
                          <p className="truncate text-xs text-slate-400">
                            {r.city?.name || r.location || 'Sin ciudad'}
                            {r.company ? ` · ${r.company.name}` : r.source === 'osm' ? ' · OpenStreetMap, sin reclamar' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {TYPE_LABEL[r.mode] || '—'}
                      {r.routes?.length ? <span className="block text-xs text-slate-400">{r.routes.length} {r.routes.length === 1 ? 'trayecto' : 'trayectos'}</span> : null}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="inline-flex gap-2 text-slate-400">
                        <Icon name="globe" className={`h-4 w-4 ${r.website ? 'text-emerald-600' : ''}`} />
                        <Icon name="phone" className={`h-4 w-4 ${r.phone ? 'text-emerald-600' : ''}`} />
                        <Icon name="mail" className={`h-4 w-4 ${r.email ? 'text-emerald-600' : ''}`} />
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${r.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                          {r.is_active ? 'Activo' : 'Inactivo'}
                        </span>
                        {r.is_draft && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">Borrador</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {deleteId === r.id ? (
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <button type="button" onClick={() => handleDelete(r.id)}
                            className="rounded-lg bg-red-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-600">Eliminar</button>
                          <button type="button" onClick={() => setDeleteId(null)}
                            className="text-xs text-slate-500 hover:text-slate-800">Cancelar</button>
                        </span>
                      ) : canEdit(r) ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <button type="button" onClick={() => startEdit(r.id)} title="Editar"
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600">
                            <Icon name="pencil" className="h-4 w-4" />
                          </button>
                          {canDelete && (
                            <button type="button" onClick={() => setDeleteId(r.id)} title="Eliminar"
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500">
                              <Icon name="close" className="h-4 w-4" />
                            </button>
                          )}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400" title="Sin permiso o no eres el creador">Solo lectura</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <button type="button" onClick={() => setCurrentPage((p) => p - 1)} disabled={page === 1}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:border-slate-900 hover:bg-slate-50 disabled:opacity-40">
                Anterior
              </button>
              <span className="text-sm text-slate-500">{`Página ${page} de ${totalPages}`}</span>
              <button type="button" onClick={() => setCurrentPage((p) => p + 1)} disabled={page === totalPages}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:border-slate-900 hover:bg-slate-50 disabled:opacity-40">
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default ServiciosTransporte;
