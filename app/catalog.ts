export const categories = [
  { id: 'car', en: 'Car Parts', bn: 'গাড়ির যন্ত্রাংশ', image: 'brakes', detail: 'Brakes, filters & electrical', detailBn: 'ব্রেক, ফিল্টার ও বৈদ্যুতিক যন্ত্রাংশ' },
  { id: 'moto', en: 'Motorcycle Parts', bn: 'মোটরসাইকেলের যন্ত্রাংশ', image: 'chain', detail: 'Chains, sprockets & more', detailBn: 'চেইন, স্প্রকেট ও আরও অনেক কিছু' },
  { id: 'fluids', en: 'Oils & Fluids', bn: 'তেল ও তরল', image: 'oil', detail: 'Engine oils & maintenance fluids', detailBn: 'ইঞ্জিন অয়েল ও রক্ষণাবেক্ষণের তরল' },
] as const;

export type Category = typeof categories[number]['id'];
export type Variant = { label: string; bn: string; price: number; stock: number; originalPrice?: number };
export type Product = {
  id: string; name: string; bn: string; brand: string; code: string;
  category: Category; image: string; variants: Variant[];
  vehicles?: string[]; rating?: number; restricted?: boolean;
};

export const vehicles = [
  { id: 'axio', label: 'Toyota Corolla Axio · 2016 · 1.5L', category: 'car' },
  { id: 'vezel', label: 'Honda Vezel · 2018 · 1.5L', category: 'car' },
  { id: 'gixxer', label: 'Suzuki Gixxer · 2022 · 155cc', category: 'moto' },
  { id: 'r15', label: 'Yamaha R15 · 2023 · 155cc', category: 'moto' },
];

export const products: Product[] = [
  { id: 'ceramic-brake-kit', name: 'Ceramic Brake Pad & Rotor Kit', bn: 'সেরামিক ব্রেক প্যাড ও রোটর কিট', brand: 'Apex', code: '000-481', category: 'car', image: 'brakes', variants: [{ label: 'Front axle', bn: 'সামনের অ্যাক্সেল', price: 4850, stock: 8 }, { label: 'Rear axle', bn: 'পেছনের অ্যাক্সেল', price: 4350, stock: 4 }], vehicles: ['axio'], rating: 4.8 },
  { id: 'drive-chain-kit', name: 'Heavy-Duty Drive Chain Kit', bn: 'হেভি ডিউটি ড্রাইভ চেইন কিট', brand: 'Torque', code: 'TR-428', category: 'moto', image: 'chain', variants: [{ label: '428 pitch', bn: '৪২৮ পিচ', price: 2450, originalPrice: 2700, stock: 6 }], vehicles: ['gixxer'], rating: 4.7 },
  { id: 'synthetic-engine-oil', name: 'Full Synthetic Engine Oil 5W-30', bn: 'ফুল সিনথেটিক ইঞ্জিন অয়েল 5W-30', brand: 'Vector', code: 'VX-530', category: 'fluids', image: 'oil', variants: [{ label: '4 L', bn: '৪ লিটার', price: 3200, stock: 12 }, { label: '1 L', bn: '১ লিটার', price: 880, stock: 20 }], vehicles: ['axio', 'vezel'], rating: 4.9 },
  { id: 'engine-air-filter', name: 'High-Flow Engine Air Filter', bn: 'হাই ফ্লো ইঞ্জিন এয়ার ফিল্টার', brand: 'Apex', code: 'AF-014', category: 'car', image: 'filter', variants: [{ label: '1 filter', bn: '১টি ফিল্টার', price: 750, stock: 9 }], vehicles: ['axio', 'vezel'], rating: 4.6 },
  { id: 'iridium-spark-plugs', name: 'Iridium Spark Plug Set', bn: 'ইরিডিয়াম স্পার্ক প্লাগ সেট', brand: 'Torque', code: 'SP-019', category: 'car', image: 'plugs', variants: [{ label: 'Pair', bn: 'জোড়া', price: 1250, stock: 14 }], vehicles: ['axio'], rating: 4.5 },
  { id: 'agm-battery', name: 'AGM Battery 12V', bn: 'এজিএম ব্যাটারি 12V', brand: 'Vector', code: 'BAT-12', category: 'car', image: 'battery', variants: [{ label: '45 Ah', bn: '৪৫ Ah', price: 8200, stock: 0 }] },
  { id: 'coolant', name: 'Ready-Mix Engine Coolant', bn: 'রেডি মিক্স ইঞ্জিন কুল্যান্ট', brand: 'Vector', code: 'CL-001', category: 'fluids', image: 'coolant', variants: [{ label: '1 L', bn: '১ লিটার', price: 620, originalPrice: 700, stock: 17 }] },
  { id: 'mirror-set', name: 'Motorcycle Mirror Set', bn: 'মোটরসাইকেলের মিরর সেট', brand: 'Torque', code: 'MR-021', category: 'moto', image: 'mirrors', variants: [{ label: 'Pair', bn: 'জোড়া', price: 950, stock: 8 }], vehicles: ['gixxer', 'r15'] },
  { id: 'specialty-fuel', name: 'Specialty Fuel Inquiry', bn: 'বিশেষ জ্বালানির অনুসন্ধান', brand: 'Vector', code: 'FUEL-01', category: 'fluids', image: 'oil', variants: [], restricted: true },
];

export const deals = products.filter(product => product.variants.some(option => savingsFor(option) > 0));

export function savingsFor(option: Variant) {
  return Math.max(0, (option.originalPrice ?? option.price) - option.price);
}

export const brands = [...new Set(products.map(product => product.brand))].sort();

export const zones = [
  { id: 'dhaka', en: 'Dhaka metro', bn: 'ঢাকা মেট্রো', fee: 80 },
  { id: 'outside', en: 'Outside Dhaka', bn: 'ঢাকার বাইরে', fee: 150 },
];

export function fit(product: Product, vehicle: string) {
  if (!vehicle || !product.vehicles) return 'unknown';
  return product.vehicles.includes(vehicle) ? 'match' : 'excluded';
}

export function findProducts(query: string, category: string, catalog = products) {
  const term = query.trim().toLowerCase();
  const code = term.replace(/[^a-z0-9]/g, '');
  const exact = (product: Product) => Boolean(code) && product.code.toLowerCase().replace(/[^a-z0-9]/g, '') === code;
  return catalog.filter(product => (!category || product.category === category) &&
    (exact(product) || [product.name, product.bn, product.brand, product.code].some(value => value.toLowerCase().includes(term))))
    .sort((a, b) => Number(exact(b)) - Number(exact(a)));
}
