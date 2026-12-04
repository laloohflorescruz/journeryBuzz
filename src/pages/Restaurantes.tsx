import { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icon';
import IconSelect from '../components/IconSelect';
import { ImageUploader, GalleryUploader } from '../components/ImageUploader';
import RichTextEditor from '../components/RichTextEditor';
import { PAYMENT_OPTIONS } from '../components/StayContactFields';
import {
  listRestaurants, createRestaurant, updateRestaurant, deleteRestaurant, getRestaurant,
  SERVICE_FLAGS, SERVICE_LABELS, CUISINE_LABELS, MAX_CUISINES, PRICE_RANGE_OPTIONS,
  type Restaurant, type RestaurantPayload, type ServiceFlag, type PriceRange,
} from '../services/restaurants';
import { apiErrorMessage } from '../lib/apiError';
import { Input } from '../components/FormFields';
import { fieldClass, labelClass } from '../lib/forms';

// CRUD de restaurantes conectado a /restaurants/. Mismo esquema que Hospedajes:
// lista sobria + formulario por pestañas. Las fichas importadas de
// OpenStreetMap llegan sin empresa; su dueño puede reclamarlas desde el portal.

interface Place { id: number; name: string }

const TYPE_OPTIONS = [
  { value: 'restaurant', label: 'Restaurantes', icon: 'utensils' },
  { value: 'cafe', label: 'Cafeterías', icon: 'sun' },
  { value: 'bar', label: 'Bares', icon: 'music' },
  { value: 'fast_food', label: 'Comida rápida', icon: 'clock' },
];
const TYPE_LABEL: Record<string, string> = Object.fromEntries(TYPE_OPTIONS.map((o) => [o.value, o.label]));
const PRICE_LABEL: Record<string, string> = Object.fromEntries(PRICE_RANGE_OPTIONS.map((o) => [o.value, o.label]));

type FormTab = 'general' | 'contacto' | 'cocina' | 'multimedia';
const TABS: { key: FormTab; label: string }[] = [
  { key: 'general', label: '📝 General' },
  { key: 'contacto', label: '📞 Contacto y datos' },
  { key: 'cocina', label: '🍽️ Cocina y servicios' },
  { key: 'multimedia', label: '🖼️ Multimedia' },
];

const PAGE_SIZE = 10;

const emptyFlags = () =>
  Object.fromEntries(SERVICE_FLAGS.map((f) => [f, false])) as Record<ServiceFlag, boolean>;

const EMPTY_FORM = () => ({
  name: '', slug: '', restaurant_type: 'restaurant', description: '',
  location: '', country: '', city_id: '' as number | '',
  latitude: '', longitude: '',
  price_range: '' as PriceRange, cuisines: [] as string[], opening_hours: '',
  rating: '', reviews: '',
  image: '', gallery: [] as string[], features: [] as string[],
  website: '', phone: '', email: '', address: '', facebook: '', instagram: '',
  payment_methods: [] as string[], wheelchair: '', smoking: '',
  is_active: true, is_draft: false,
  ...emptyFlags(),
});
type FormState = ReturnType<typeof EMPTY_FORM>;

const withScheme = (url: string) => {
  const u = url.trim();
  return !u || /^https?:\/\//i.test(u) ? u : `https://${u}`;
};

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
    on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-900'}`;

function Restaurantes() {
  const { user, can, isAdminOrAbove } = useAuth();
  const isAdmin = isAdminOrAbove();
  const canCreate = can('restaurant:create');
  const canUpdate = can('restaurant:update');
  const canDelete = can('restaurant:delete');

  const [view, setView] = useState<'list' | 'form'>('list');
  const [items, setItems] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingSource, setEditingSource] = useState('');
  const [formTab, setFormTab] = useState<FormTab>('general');
  const [form, setForm] = useState<FormState>(EMPTY_FORM());

  // País/Ciudad siempre desde la BD, en cascada (regla del proyecto).
  const [countriesDb, setCountriesDb] = useState<Place[]>([]);
  const [citiesDb, setCitiesDb] = useState<Place[]>([]);

  const canEdit = (r: Restaurant) => canUpdate && (isAdmin || r.creator_contact?.id === user?.id);

  const load = () => {
    setLoading(true);
    listRestaurants({ mine: true })
      .then((data) => { setItems(data); setError(''); })
      .catch(() => setError('No se pudieron cargar los restaurantes.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    api.get('/countries/').then(({ data }) => setCountriesDb(data)).catch(() => setCountriesDb([]));
  }, []);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggleIn = (k: 'cuisines' | 'payment_methods', code: string) => setForm((f) => {
    const cur = f[k];
    if (cur.includes(code)) return { ...f, [k]: cur.filter((c) => c !== code) };
    if (k === 'cuisines' && cur.length >= MAX_CUISINES) return f;
    return { ...f, [k]: [...cur, code] };
  });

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
    setEditingSource('');
    setFormTab('general');
    setView('form');
  };

  const startEdit = async (id: number) => {
    setError(''); setSuccess('');
    try {
      const r = await getRestaurant(id);
      const flags = Object.fromEntries(SERVICE_FLAGS.map((f) => [f, r[f] ?? false])) as Record<ServiceFlag, boolean>;
      const countryName = r.city?.country_name ?? '';
      setForm({
        name: r.name ?? '', slug: r.slug ?? '', restaurant_type: r.restaurant_type || 'restaurant',
        description: r.description ?? '', location: r.location ?? '',
        country: countryName, city_id: r.city?.id ?? '',
        latitude: r.latitude ? String(r.latitude) : '', longitude: r.longitude ? String(r.longitude) : '',
        price_range: r.price_range ?? '', cuisines: r.cuisines ?? [], opening_hours: r.opening_hours ?? '',
        rating: r.rating ? String(r.rating) : '', reviews: r.reviews ? String(r.reviews) : '',
        image: r.image ?? '', gallery: r.gallery ?? [], features: r.features ?? [],
        website: r.website ?? '', phone: r.phone ?? '', email: r.email ?? '', address: r.address ?? '',
        facebook: r.socials?.facebook ?? '', instagram: r.socials?.instagram ?? '',
        payment_methods: r.payment_methods ?? [], wheelchair: r.wheelchair ?? '', smoking: r.smoking ?? '',
        is_active: r.is_active, is_draft: r.is_draft,
        ...flags,
      });
      await loadCities(countryName);
      setEditingId(id);
      setEditingSource(r.source ?? '');
      setFormTab('general');
      setView('form');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo cargar el restaurante para editar.'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    if (!form.name.trim()) { setFormTab('general'); setError('El nombre es obligatorio.'); return; }
    setSaving(true);
    const payload: RestaurantPayload = {
      name: form.name,
      // Vacío = que lo genere la API a partir del nombre.
      slug: form.slug.trim() || undefined,
      restaurant_type: form.restaurant_type as RestaurantPayload['restaurant_type'],
      description: form.description,
      location: form.location,
      city_id: form.city_id === '' ? null : Number(form.city_id),
      latitude: Number(form.latitude) || 0,
      longitude: Number(form.longitude) || 0,
      price_range: form.price_range,
      cuisines: form.cuisines,
      opening_hours: form.opening_hours.trim(),
      rating: Number(form.rating) || 0,
      reviews: Number(form.reviews) || 0,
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
      smoking: form.smoking,
      is_active: form.is_active,
      is_draft: form.is_draft,
      ...Object.fromEntries(SERVICE_FLAGS.map((f) => [f, form[f]])),
    };
    try {
      if (editingId) {
        await updateRestaurant(editingId, payload);
        setSuccess('Restaurante actualizado correctamente.');
      } else {
        await createRestaurant(payload);
        setSuccess('Restaurante creado correctamente.');
      }
      setView('list');
      setEditingId(null);
      load();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo guardar el restaurante. Revisa los campos.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteRestaurant(id);
      setDeleteId(null);
      load();
    } catch {
      setDeleteId(null);
      setError('No se pudo eliminar el restaurante.');
    }
  };

  // ── Filtrado / paginación ──
  const filtered = items.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchSearch = !q || r.name.toLowerCase().includes(q) || (r.location ?? '').toLowerCase().includes(q)
      || (r.city?.name ?? '').toLowerCase().includes(q);
    return matchSearch && (!filterType || r.restaurant_type === filterType);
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
            <Icon name="utensils" className="h-6 w-6 text-emerald-600" />
            {editingId ? 'Editar restaurante' : 'Agregar restaurante'}
          </h1>
          {editingId && <span className="text-sm text-slate-400">ID #{editingId}</span>}
        </div>

        {editingSource === 'osm' && (
          <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">
            Ficha importada de OpenStreetMap. Los datos sin verificar se muestran «por confirmar» en el portal;
            corrígelos aquí cuando el restaurante los confirme.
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
            {/* ── GENERAL ── */}
            {formTab === 'general' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input label="Nombre *" value={form.name} required
                    placeholder="Ej. La Yola"
                    onChange={(e) => set('name', e.target.value)} />
                  <div>
                    <label className={labelClass}>Dirección en el portal (slug)</label>
                    <input value={form.slug} onChange={(e) => set('slug', e.target.value)}
                      placeholder="la-yola" className={fieldClass} />
                    <p className="mt-1 text-xs text-slate-400">
                      /restaurante/<span className="font-medium text-slate-500">{form.slug || 'se-genera-del-nombre'}</span>
                      {' '}— si lo dejas vacío se crea solo y se numera si ya existe.
                    </p>
                  </div>
                  <div>
                    <label className={labelClass}>Tipo de local</label>
                    <IconSelect value={form.restaurant_type} onChange={(v) => set('restaurant_type', v)}
                      options={TYPE_OPTIONS} />
                  </div>
                  <div>
                    <label className={labelClass}>Rango de precios</label>
                    <select value={form.price_range} onChange={(e) => set('price_range', e.target.value as PriceRange)}
                      className={fieldClass}>
                      {PRICE_RANGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>

                <RichTextEditor label="Descripción" value={form.description}
                  onChange={(html) => set('description', html)}
                  placeholder="Describe el restaurante: su cocina, el ambiente, sus platos más pedidos…" />

                {/* País/Ciudad desde la BD, en cascada */}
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

                <Input label="Ubicación" value={form.location}
                  placeholder="Ej. Las Terrenas, Samaná"
                  onChange={(e) => set('location', e.target.value)} />

                <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                  <Input label="Latitud" type="number" step="any" value={form.latitude}
                    placeholder="18.4861" onChange={(e) => set('latitude', e.target.value)} />
                  <Input label="Longitud" type="number" step="any" value={form.longitude}
                    placeholder="-69.9312" onChange={(e) => set('longitude', e.target.value)} />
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

            {/* ── CONTACTO Y DATOS PRÁCTICOS ── */}
            {formTab === 'contacto' && (
              <div className="space-y-6">
                <section>
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">Contacto</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {text('website', 'Página web o menú en línea', { type: 'url', placeholder: 'https://www.mirestaurante.com', inputMode: 'url' })}
                    {text('phone', 'Teléfono para reservas', { type: 'tel', placeholder: '+1 809 000 0000' })}
                    {text('email', 'Correo de reservas', { type: 'email', placeholder: 'reservas@mirestaurante.com' })}
                    {text('address', 'Dirección', { placeholder: 'Calle Duarte 25' })}
                    {text('facebook', 'Facebook', { type: 'url', placeholder: 'https://facebook.com/mirestaurante' })}
                    {text('instagram', 'Instagram', { type: 'url', placeholder: 'https://instagram.com/mirestaurante' })}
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
                      placeholder="Ej. lunes a sábado de 12:00 a 23:00; domingo de 12:00 a 17:00" className={fieldClass} />
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className={labelClass}>Accesibilidad en silla de ruedas</label>
                      <select value={form.wheelchair} onChange={(e) => set('wheelchair', e.target.value)} className={fieldClass}>
                        <option value="">Sin indicar</option>
                        <option value="yes">Accesible</option>
                        <option value="limited">Accesible en parte</option>
                        <option value="no">No accesible</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Tabaco</label>
                      <select value={form.smoking} onChange={(e) => set('smoking', e.target.value)} className={fieldClass}>
                        <option value="">Sin indicar</option>
                        <option value="no">No se fuma</option>
                        <option value="outside">Solo en exteriores</option>
                        <option value="separated">Zonas para fumar</option>
                        <option value="yes">Se permite fumar</option>
                      </select>
                    </div>
                  </div>
                  <div className="mt-5">
                    <label className={labelClass}>Formas de pago</label>
                    <div className="flex flex-wrap gap-2">
                      {PAYMENT_OPTIONS.map(([code, es]) => (
                        <button key={code} type="button" aria-pressed={form.payment_methods.includes(code)}
                          onClick={() => toggleIn('payment_methods', code)} className={chip(form.payment_methods.includes(code))}>
                          {es}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-5 grid grid-cols-1 gap-4 sm:max-w-md sm:grid-cols-2">
                    <Input label="Calificación (0–5)" type="number" min="0" max="5" step="0.1"
                      value={form.rating} placeholder="0.0" onChange={(e) => set('rating', e.target.value)} />
                    <Input label="Reseñas" type="number" min="0" value={form.reviews}
                      placeholder="0" onChange={(e) => set('reviews', e.target.value)} />
                  </div>
                </section>
              </div>
            )}

            {/* ── COCINA Y SERVICIOS ── */}
            {formTab === 'cocina' && (
              <div className="space-y-6">
                <div>
                  <label className={labelClass}>
                    Cocina <span className="font-normal text-slate-400">({form.cuisines.length}/{MAX_CUISINES})</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(CUISINE_LABELS).map(([code, es]) => {
                      const on = form.cuisines.includes(code);
                      return (
                        <button key={code} type="button" aria-pressed={on} onClick={() => toggleIn('cuisines', code)}
                          disabled={!on && form.cuisines.length >= MAX_CUISINES}
                          className={`${chip(on)} disabled:cursor-not-allowed disabled:opacity-40`}>
                          {es}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-6">
                  <label className="mb-2 block text-xs font-medium text-slate-600">Servicios</label>
                  <div className="flex flex-wrap gap-2">
                    {SERVICE_FLAGS.map((flag) => (
                      <button key={flag} type="button" aria-pressed={form[flag]} onClick={() => set(flag, !form[flag])}
                        className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                          form[flag]
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-slate-600 hover:border-emerald-400'}`}>
                        {SERVICE_LABELS[flag]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-6">
                  <label className={labelClass}>Otros detalles <span className="font-normal text-slate-400">(texto libre)</span></label>
                  <div className="space-y-2">
                    {form.features.map((a, i) => (
                      <div key={i} className="flex gap-2">
                        <input value={a} maxLength={80} className={fieldClass} placeholder="Ej. Música en vivo los viernes"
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
              </div>
            )}

            {/* ── MULTIMEDIA ── */}
            {formTab === 'multimedia' && (
              <div className="space-y-5">
                <ImageUploader label="Imagen principal" value={form.image} folder="restaurants"
                  onChange={(url) => set('image', url)} />
                <div>
                  <label className={labelClass}>Galería de fotos</label>
                  <GalleryUploader items={form.gallery} folder="restaurants"
                    onChange={(urls) => set('gallery', urls)} />
                </div>
                <p className="text-xs text-slate-400">Usa solo fotos propias del restaurante o con permiso de uso.</p>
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
              {saving ? 'Guardando…' : editingId ? 'Guardar' : 'Agregar restaurante'}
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
            <Icon name="utensils" className="h-6 w-6 text-emerald-600" /> Restaurantes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {filtered.length} {filtered.length === 1 ? 'restaurante' : 'restaurantes'}
            {isFiltered ? ' (filtrados)' : ' en total'}
          </p>
        </div>
        {canCreate && (
          <button type="button" onClick={startCreate}
            className="inline-flex items-center gap-2 self-start rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 sm:self-auto">
            <Icon name="plus" className="h-4 w-4" /> Agregar restaurante
          </button>
        )}
      </div>

      {success && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{success}</div>}
      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
            placeholder="Buscar por nombre, ciudad o ubicación…"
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
            <Icon name="utensils" className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            {items.length === 0 ? 'Aún no hay restaurantes' : 'Ningún restaurante coincide con el filtro'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">Restaurantes, cafeterías y bares que aparecen en «Dónde comer» del portal.</p>
          {items.length === 0 && canCreate && (
            <button type="button" onClick={startCreate}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
              <Icon name="plus" className="h-4 w-4" /> Agregar restaurante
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
                  <th className="px-4 py-3">Cocina</th>
                  <th className="px-4 py-3">Precio</th>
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
                            : <Icon name="utensils" className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800">{r.name}</p>
                          <p className="truncate text-xs text-slate-400">
                            {r.city?.name || r.location || 'Sin ciudad'}
                            {r.company ? ` · ${r.company.name}` : r.source === 'osm' ? ' · OpenStreetMap, sin reclamar' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{TYPE_LABEL[r.restaurant_type] || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="block max-w-[12rem] truncate">
                        {r.cuisines?.length ? r.cuisines.map((c) => CUISINE_LABELS[c] ?? c).join(', ') : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.price_range ? PRICE_LABEL[r.price_range].split(' · ')[0] : '—'}</td>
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

export default Restaurantes;
