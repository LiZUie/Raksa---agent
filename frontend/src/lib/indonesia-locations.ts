export interface IndonesiaLocation {
  id: string;
  city: string;
  province: string;
  lat: number;
  lon: number;
  region: 'Sumatera' | 'Jawa' | 'Bali & Nusa Tenggara' | 'Kalimantan' | 'Sulawesi' | 'Maluku & Papua';
}

export const INDONESIA_LOCATIONS: IndonesiaLocation[] = [
  // Jawa
  { id: 'bogor', city: 'Bogor', province: 'Jawa Barat', lat: -6.595, lon: 106.8166, region: 'Jawa' },
  { id: 'bandung', city: 'Bandung', province: 'Jawa Barat', lat: -6.9175, lon: 107.6191, region: 'Jawa' },
  { id: 'jakarta', city: 'Jakarta Pusat', province: 'DKI Jakarta', lat: -6.1865, lon: 106.8341, region: 'Jawa' },
  { id: 'bekasi', city: 'Bekasi', province: 'Jawa Barat', lat: -6.2383, lon: 106.9756, region: 'Jawa' },
  { id: 'tangerang', city: 'Tangerang', province: 'Banten', lat: -6.1783, lon: 106.6319, region: 'Jawa' },
  { id: 'serang', city: 'Serang', province: 'Banten', lat: -6.12, lon: 106.1503, region: 'Jawa' },
  { id: 'semarang', city: 'Semarang', province: 'Jawa Tengah', lat: -6.9667, lon: 110.4167, region: 'Jawa' },
  { id: 'solo', city: 'Surakarta (Solo)', province: 'Jawa Tengah', lat: -7.5755, lon: 110.8243, region: 'Jawa' },
  { id: 'yogyakarta', city: 'Yogyakarta', province: 'DI Yogyakarta', lat: -7.7956, lon: 110.3695, region: 'Jawa' },
  { id: 'surabaya', city: 'Surabaya', province: 'Jawa Timur', lat: -7.2575, lon: 112.7521, region: 'Jawa' },
  { id: 'malang', city: 'Malang', province: 'Jawa Timur', lat: -7.9666, lon: 112.6326, region: 'Jawa' },

  // Sumatera
  { id: 'banda-aceh', city: 'Banda Aceh', province: 'Aceh', lat: 5.5483, lon: 95.3238, region: 'Sumatera' },
  { id: 'medan', city: 'Medan', province: 'Sumatera Utara', lat: 3.5952, lon: 98.6722, region: 'Sumatera' },
  { id: 'padang', city: 'Padang', province: 'Sumatera Barat', lat: -0.9471, lon: 100.4172, region: 'Sumatera' },
  { id: 'pekanbaru', city: 'Pekanbaru', province: 'Riau', lat: 0.5071, lon: 101.4478, region: 'Sumatera' },
  { id: 'batam', city: 'Batam', province: 'Kepulauan Riau', lat: 1.0456, lon: 104.0305, region: 'Sumatera' },
  { id: 'jambi', city: 'Jambi', province: 'Jambi', lat: -1.6101, lon: 103.6131, region: 'Sumatera' },
  { id: 'bengkulu', city: 'Bengkulu', province: 'Bengkulu', lat: -3.7928, lon: 102.2608, region: 'Sumatera' },
  { id: 'palembang', city: 'Palembang', province: 'Sumatera Selatan', lat: -2.9761, lon: 104.7754, region: 'Sumatera' },
  { id: 'pangkalpinang', city: 'Pangkalpinang', province: 'Kep. Bangka Belitung', lat: -2.1316, lon: 106.1169, region: 'Sumatera' },
  { id: 'bandar-lampung', city: 'Bandar Lampung', province: 'Lampung', lat: -5.4292, lon: 105.261, region: 'Sumatera' },

  // Bali & Nusa Tenggara
  { id: 'denpasar', city: 'Denpasar', province: 'Bali', lat: -8.6705, lon: 115.2126, region: 'Bali & Nusa Tenggara' },
  { id: 'mataram', city: 'Mataram', province: 'Nusa Tenggara Barat', lat: -8.5833, lon: 116.1167, region: 'Bali & Nusa Tenggara' },
  { id: 'kupang', city: 'Kupang', province: 'Nusa Tenggara Timur', lat: -10.1772, lon: 123.607, region: 'Bali & Nusa Tenggara' },

  // Kalimantan
  { id: 'pontianak', city: 'Pontianak', province: 'Kalimantan Barat', lat: -0.0263, lon: 109.3425, region: 'Kalimantan' },
  { id: 'palangkaraya', city: 'Palangka Raya', province: 'Kalimantan Tengah', lat: -2.2136, lon: 113.9108, region: 'Kalimantan' },
  { id: 'banjarmasin', city: 'Banjarmasin', province: 'Kalimantan Selatan', lat: -3.3194, lon: 114.5908, region: 'Kalimantan' },
  { id: 'balikpapan', city: 'Balikpapan', province: 'Kalimantan Timur', lat: -1.2379, lon: 116.8529, region: 'Kalimantan' },
  { id: 'samarinda', city: 'Samarinda', province: 'Kalimantan Timur', lat: -0.5022, lon: 117.1536, region: 'Kalimantan' },
  { id: 'tarakan', city: 'Tarakan', province: 'Kalimantan Utara', lat: 3.3274, lon: 117.5785, region: 'Kalimantan' },

  // Sulawesi
  { id: 'manado', city: 'Manado', province: 'Sulawesi Utara', lat: 1.4748, lon: 124.8421, region: 'Sulawesi' },
  { id: 'gorontalo', city: 'Gorontalo', province: 'Gorontalo', lat: 0.5435, lon: 123.0568, region: 'Sulawesi' },
  { id: 'palu', city: 'Palu', province: 'Sulawesi Tengah', lat: -0.8917, lon: 119.8707, region: 'Sulawesi' },
  { id: 'mamuju', city: 'Mamuju', province: 'Sulawesi Barat', lat: -2.677, lon: 118.8862, region: 'Sulawesi' },
  { id: 'makassar', city: 'Makassar', province: 'Sulawesi Selatan', lat: -5.1477, lon: 119.4327, region: 'Sulawesi' },
  { id: 'kendari', city: 'Kendari', province: 'Sulawesi Tenggara', lat: -3.9985, lon: 122.5129, region: 'Sulawesi' },

  // Maluku & Papua
  { id: 'ambon', city: 'Ambon', province: 'Maluku', lat: -3.6954, lon: 128.1814, region: 'Maluku & Papua' },
  { id: 'ternate', city: 'Ternate', province: 'Maluku Utara', lat: 0.7893, lon: 127.3871, region: 'Maluku & Papua' },
  { id: 'sorong', city: 'Sorong', province: 'Papua Barat Daya', lat: -0.8762, lon: 131.2558, region: 'Maluku & Papua' },
  { id: 'manokwari', city: 'Manokwari', province: 'Papua Barat', lat: -0.8615, lon: 134.062, region: 'Maluku & Papua' },
  { id: 'jayapura', city: 'Jayapura', province: 'Papua', lat: -2.5337, lon: 140.7181, region: 'Maluku & Papua' },
];

export const DEFAULT_LOCATION_ID = 'bogor';

export function findIndonesiaLocation(id?: string | null): IndonesiaLocation {
  if (!id) return INDONESIA_LOCATIONS[0];
  return INDONESIA_LOCATIONS.find((loc) => loc.id === id) || INDONESIA_LOCATIONS[0];
}

export function formatLocationLabel(loc: IndonesiaLocation): string {
  return `${loc.city}, ${loc.province}`;
}

export function describeWmoWeatherCode(code?: number, rainMm = 0): string {
  if (rainMm >= 5) return 'Hujan Lebat';
  if (rainMm >= 1.5) return 'Hujan';
  if (rainMm > 0) return 'Gerimis Ringan';
  if (code === undefined || code === null) return 'Cerah Berawan';
  if (code === 0) return 'Cerah';
  if (code <= 2) return 'Cerah Berawan';
  if (code === 3) return 'Berawan';
  if (code >= 45 && code <= 48) return 'Berkabut';
  if (code >= 51 && code <= 57) return 'Gerimis Ringan';
  if (code >= 61 && code <= 65) return 'Hujan';
  if (code >= 80 && code <= 82) return 'Hujan Lokal';
  if (code >= 95) return 'Badai Petir';
  return 'Berawan Cerah';
}
