import api from './api';

// CRUD de agencias de alquiler (API: /rental-agencies/). Mismos permisos que
// los vehículos (`vehicle:*`). La empresa la fija el servidor; el aeropuerto
// más cercano y el origen (OSM) los calcula la importación y son de solo lectura.

export type AgencyType = 'car' | 'motorcycle';

export interface CityRef { id: number; name: string; country_name?: string }
export interface CompanyRef { id: number; name: string }

export interface RentalAgency {
  id: number;
  name: string;
  slug?: string | null;
  agency_type: AgencyType;
  brand: string;
  description: string;
  location: string;
  city: CityRef | null;
  latitude: number;
  longitude: number;
  airport_name: string;
  airport_km: number | null;
  rating: number;
  reviews: number;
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

export type RentalAgencyPayload = Partial<
  Omit<RentalAgency, 'id' | 'city' | 'company' | 'source' | 'airport_name' | 'airport_km' | 'creator_contact'
    | 'last_edited_by_username' | 'created_at' | 'updated_at'>
> & { city_id?: number | null };

const list = (d: unknown): RentalAgency[] =>
  Array.isArray(d) ? d : ((d as { results?: RentalAgency[] })?.results ?? []);

/** `mine` = solo las de la empresa del usuario (un admin las recibe todas). */
export async function listRentalAgencies(params: { mine?: boolean } = {}): Promise<RentalAgency[]> {
  const { data } = await api.get('/rental-agencies/', { params: params.mine ? { mine: 'true' } : undefined });
  return list(data);
}

export async function getRentalAgency(id: number): Promise<RentalAgency> {
  const { data } = await api.get<RentalAgency>(`/rental-agencies/${id}/`);
  return data;
}

export async function createRentalAgency(payload: RentalAgencyPayload): Promise<RentalAgency> {
  const { data } = await api.post<RentalAgency>('/rental-agencies/', payload);
  return data;
}

export async function updateRentalAgency(id: number, payload: RentalAgencyPayload): Promise<RentalAgency> {
  const { data } = await api.put<RentalAgency>(`/rental-agencies/${id}/`, payload);
  return data;
}

export async function deleteRentalAgency(id: number): Promise<void> {
  await api.delete(`/rental-agencies/${id}/`);
}
