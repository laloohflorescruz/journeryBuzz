import api from './api';

// CRUD de restaurantes (API: /restaurants/). Igual que los hospedajes: la
// empresa (tenant) la fija el servidor y las fichas importadas de
// OpenStreetMap (source='osm') no tienen empresa hasta que alguien las reclama.

export type RestaurantType = 'restaurant' | 'cafe' | 'bar' | 'fast_food';
export type PriceRange = '' | 'budget' | 'moderate' | 'expensive';

/** Servicios del local: el mismo set de banderas que el modelo de la API. */
export const SERVICE_FLAGS = [
  'reservations', 'takeaway', 'delivery', 'outdoor_seating', 'vegetarian_options',
  'vegan_options', 'gluten_free_options', 'free_wifi', 'air_conditioning',
] as const;
export type ServiceFlag = (typeof SERVICE_FLAGS)[number];

export const SERVICE_LABELS: Record<ServiceFlag, string> = {
  reservations: 'Acepta reservas',
  takeaway: 'Para llevar',
  delivery: 'A domicilio',
  outdoor_seating: 'Terraza',
  vegetarian_options: 'Opciones vegetarianas',
  vegan_options: 'Opciones veganas',
  gluten_free_options: 'Sin gluten',
  free_wifi: 'WiFi gratis',
  air_conditioning: 'Aire acondicionado',
};

/** Códigos de cocina que acepta la API (Restaurant.CUISINE_CHOICES). */
export const CUISINE_LABELS: Record<string, string> = {
  dominican: 'Dominicana', caribbean: 'Caribeña', latin_american: 'Latinoamericana', mexican: 'Mexicana',
  seafood: 'Mariscos', fish: 'Pescado', italian: 'Italiana', pizza: 'Pizza', spanish: 'Española',
  french: 'Francesa', international: 'Internacional', american: 'Americana', burger: 'Hamburguesas',
  chicken: 'Pollo', steak_house: 'Carnes', grill: 'Parrilla', barbecue: 'Barbacoa', chinese: 'China',
  japanese: 'Japonesa', sushi: 'Sushi', asian: 'Asiática', thai: 'Tailandesa', indian: 'India',
  mediterranean: 'Mediterránea', vegetarian: 'Vegetariana', vegan: 'Vegana', coffee_shop: 'Café',
  ice_cream: 'Helados', bakery: 'Repostería', sandwich: 'Sándwiches', regional: 'Regional',
  peruvian: 'Peruana', argentinian: 'Argentina', brazilian: 'Brasileña', cuban: 'Cubana', fusion: 'Fusión',
};
export const MAX_CUISINES = 6;

export const PRICE_RANGE_OPTIONS: { value: PriceRange; label: string }[] = [
  { value: '', label: 'Sin indicar' },
  { value: 'budget', label: '$ · Económico' },
  { value: 'moderate', label: '$$ · Moderado' },
  { value: 'expensive', label: '$$$ · Alto' },
];

export interface CityRef { id: number; name: string; country_name?: string }
export interface CompanyRef { id: number; name: string }

export type Restaurant = {
  id: number;
  name: string;
  slug?: string | null;
  restaurant_type: RestaurantType;
  cuisines: string[];
  description: string;
  location: string;
  city: CityRef | null;
  latitude: number;
  longitude: number;
  price_range: PriceRange;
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
  smoking: string;
  socials: { facebook?: string; instagram?: string };
  /** 'osm' = ficha importada de OpenStreetMap. */
  source: string;
  company: CompanyRef | null;
  creator_contact: { id: number; username: string } | null;
  last_edited_by_username: string | null;
  is_active: boolean;
  is_draft: boolean;
  created_at: string | null;
  updated_at: string | null;
} & Record<ServiceFlag, boolean>;

export type RestaurantPayload = Partial<
  Omit<Restaurant, 'id' | 'city' | 'company' | 'source' | 'creator_contact' | 'last_edited_by_username' | 'created_at' | 'updated_at'>
> & { city_id?: number | null };

const list = (d: unknown): Restaurant[] =>
  Array.isArray(d) ? d : ((d as { results?: Restaurant[] })?.results ?? []);

/** `mine` = solo los de la empresa del usuario (un admin los recibe todos). */
export async function listRestaurants(params: { mine?: boolean } = {}): Promise<Restaurant[]> {
  const { data } = await api.get('/restaurants/', { params: params.mine ? { mine: 'true' } : undefined });
  return list(data);
}

export async function getRestaurant(id: number): Promise<Restaurant> {
  const { data } = await api.get<Restaurant>(`/restaurants/${id}/`);
  return data;
}

export async function createRestaurant(payload: RestaurantPayload): Promise<Restaurant> {
  const { data } = await api.post<Restaurant>('/restaurants/', payload);
  return data;
}

export async function updateRestaurant(id: number, payload: RestaurantPayload): Promise<Restaurant> {
  const { data } = await api.put<Restaurant>(`/restaurants/${id}/`, payload);
  return data;
}

export async function deleteRestaurant(id: number): Promise<void> {
  await api.delete(`/restaurants/${id}/`);
}
