import api from './api';

// CRUD de servicios de transporte (API: /transport-services/): terminales de
// guaguas, puertos, traslados, taxis, alquiler de bicis o botes. Mismos permisos
// que los vehículos (`vehicle:*`). La empresa y el origen (OSM) los fija el servidor.

export type TransportMode = 'bus' | 'urban' | 'shuttle' | 'taxi' | 'ferry' | 'bike' | 'boat';

/** Trayecto con datos publicados; lo que no se sabe se deja vacío. */
export interface TransportRoute {
  name?: string;
  from: string;
  to: string;
  via?: string;
  duration?: string;
  fare?: number;
  currency?: string;
}

export interface CityRef { id: number; name: string; country_name?: string }
export interface CompanyRef { id: number; name: string }

export interface TransportService {
  id: number;
  name: string;
  slug?: string | null;
  mode: TransportMode;
  operator: string;
  description: string;
  location: string;
  city: CityRef | null;
  latitude: number;
  longitude: number;
  routes: TransportRoute[];
  image: string;
  gallery: string[];
  features: string[];
  opening_hours: string;
  website: string;
  phone: string;
  email: string;
  address: string;
  payment_methods: string[];
  wheelchair: string;
  socials: { facebook?: string; instagram?: string };
  source: string;
  company: CompanyRef | null;
  creator_contact: { id: number; username: string } | null;
  last_edited_by_username: string | null;
  is_active: boolean;
  is_draft: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export type TransportServicePayload = Partial<
  Omit<TransportService, 'id' | 'city' | 'company' | 'source' | 'creator_contact'
    | 'last_edited_by_username' | 'created_at' | 'updated_at'>
> & { city_id?: number | null };

const list = (d: unknown): TransportService[] =>
  Array.isArray(d) ? d : ((d as { results?: TransportService[] })?.results ?? []);

/** `mine` = solo los de la empresa del usuario (un admin los recibe todos). */
export async function listTransportServices(params: { mine?: boolean } = {}): Promise<TransportService[]> {
  const { data } = await api.get('/transport-services/', { params: params.mine ? { mine: 'true' } : undefined });
  return list(data);
}

export async function getTransportService(id: number): Promise<TransportService> {
  const { data } = await api.get<TransportService>(`/transport-services/${id}/`);
  return data;
}

export async function createTransportService(payload: TransportServicePayload): Promise<TransportService> {
  const { data } = await api.post<TransportService>('/transport-services/', payload);
  return data;
}

export async function updateTransportService(id: number, payload: TransportServicePayload): Promise<TransportService> {
  const { data } = await api.put<TransportService>(`/transport-services/${id}/`, payload);
  return data;
}

export async function deleteTransportService(id: number): Promise<void> {
  await api.delete(`/transport-services/${id}/`);
}
