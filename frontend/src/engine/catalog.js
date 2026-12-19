// Master data: 10 distribution hubs, 12 suppliers (fictional names), 35 SKUs.

export const HUBS = [
  { id: 'WH_MUM', code: 'MUM', name: 'Mumbai Central Hub', short: 'Mumbai', state: 'Maharashtra', lat: 19.076, lon: 72.8777, cap: 150000, tier: 'Tier-1 Mega', scale: 1.35 },
  { id: 'WH_DEL', code: 'DEL', name: 'Delhi NCR Distribution Centre', short: 'Delhi NCR', state: 'Delhi', lat: 28.7041, lon: 77.1025, cap: 180000, tier: 'Tier-1 Mega', scale: 1.45 },
  { id: 'WH_BLR', code: 'BLR', name: 'Bengaluru Logistics Park', short: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lon: 77.5946, cap: 120000, tier: 'Tier-1 Mega', scale: 1.15 },
  { id: 'WH_CHE', code: 'CHE', name: 'Chennai Coastal Terminal', short: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lon: 80.2707, cap: 110000, tier: 'Tier-1 Hub', scale: 1.0 },
  { id: 'WH_KOL', code: 'KOL', name: 'Kolkata Eastern Gateway', short: 'Kolkata', state: 'West Bengal', lat: 22.5726, lon: 88.3639, cap: 95000, tier: 'Tier-1 Hub', scale: 0.95 },
  { id: 'WH_HYD', code: 'HYD', name: 'Hyderabad Central Depot', short: 'Hyderabad', state: 'Telangana', lat: 17.385, lon: 78.4867, cap: 100000, tier: 'Tier-1 Hub', scale: 1.0 },
  { id: 'WH_PUN', code: 'PUN', name: 'Pune Industrial Depot', short: 'Pune', state: 'Maharashtra', lat: 18.5204, lon: 73.8567, cap: 85000, tier: 'Tier-2 Hub', scale: 0.8 },
  { id: 'WH_AMD', code: 'AMD', name: 'Ahmedabad Western Hub', short: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lon: 72.5714, cap: 90000, tier: 'Tier-2 Hub', scale: 0.85 },
  { id: 'WH_JAI', code: 'JAI', name: 'Jaipur Transit Depot', short: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lon: 75.7873, cap: 70000, tier: 'Tier-2 Regional', scale: 0.65 },
  { id: 'WH_LKO', code: 'LKO', name: 'Lucknow North Central Depot', short: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lon: 80.9462, cap: 75000, tier: 'Tier-2 Regional', scale: 0.7 },
];

// Suppliers are invented so no real company is given made-up performance numbers.
// lead = mean days, sd = std-dev days, otif = contractual on-time-in-full target.
export const SUPPLIERS = [
  { id: 'SUP_01', name: 'Konkan Beverage Works', city: 'Thane', lat: 19.2183, lon: 72.9781, lead: 4, sd: 1.0, otif: 0.93, quality: 4.6, port: false },
  { id: 'SUP_02', name: 'Anand Valley Dairy Co-op', city: 'Anand', lat: 22.5645, lon: 72.9289, lead: 2.5, sd: 0.6, otif: 0.96, quality: 4.8, port: false },
  { id: 'SUP_03', name: 'Sahyadri Pharma Labs', city: 'Pune', lat: 18.62, lon: 73.8, lead: 5, sd: 0.9, otif: 0.97, quality: 4.9, port: false },
  { id: 'SUP_04', name: 'Coromandel Electronics Assembly', city: 'Sriperumbudur', lat: 12.9675, lon: 79.9419, lead: 11, sd: 3.2, otif: 0.76, quality: 4.0, port: true },
  { id: 'SUP_05', name: 'Ganga Agro Foods', city: 'Kanpur', lat: 26.4499, lon: 80.3319, lead: 6, sd: 1.6, otif: 0.88, quality: 4.4, port: false },
  { id: 'SUP_06', name: 'Malabar Spice Traders', city: 'Kochi', lat: 9.9312, lon: 76.2673, lead: 8, sd: 2.2, otif: 0.84, quality: 4.3, port: true },
  { id: 'SUP_07', name: 'Narmada Home Care', city: 'Vadodara', lat: 22.3072, lon: 73.1812, lead: 6, sd: 1.3, otif: 0.91, quality: 4.5, port: false },
  { id: 'SUP_08', name: 'Kaveri Appliance Industries', city: 'Hosur', lat: 12.7409, lon: 77.8253, lead: 9, sd: 2.5, otif: 0.82, quality: 4.2, port: false },
  { id: 'SUP_09', name: 'Hooghly Packaging Mills', city: 'Howrah', lat: 22.5958, lon: 88.2636, lead: 7, sd: 1.9, otif: 0.87, quality: 4.3, port: true },
  { id: 'SUP_10', name: 'Kutch Petrochem Lubricants', city: 'Gandhidham', lat: 23.0753, lon: 70.1337, lead: 10, sd: 3.4, otif: 0.78, quality: 4.1, port: true },
  { id: 'SUP_11', name: 'Ludhiana Fastener Forge', city: 'Ludhiana', lat: 30.901, lon: 75.8573, lead: 8.5, sd: 2.0, otif: 0.86, quality: 4.4, port: false },
  { id: 'SUP_12', name: 'Doon Valley Wellness', city: 'Dehradun', lat: 30.3165, lon: 78.0322, lead: 6, sd: 1.4, otif: 0.92, quality: 4.6, port: false },
];

export const CATEGORIES = ['FMCG', 'Electronics', 'Groceries', 'Pharmaceuticals', 'Industrial'];

// [id, name, category, sub, unitCost ₹, margin, shelf-life days, supplier, kg, base units/day, weather]
// weather: heat = sells more when hot; cold = sells more when cool or wet; wetdrop = fewer shoppers in heavy rain
const RAW = [
  ['SKU-1001', 'Kokum Cooler 600 ml', 'FMCG', 'Beverages', 32, 0.38, 180, 'SUP_01', 0.65, 150, 'heat'],
  ['SKU-1002', 'Sparkling Lime Soda 1.25 L', 'FMCG', 'Beverages', 48, 0.35, 180, 'SUP_01', 1.3, 120, 'heat'],
  ['SKU-1003', 'Masala Peanut Snack 150 g', 'FMCG', 'Packaged Food', 28, 0.36, 120, 'SUP_05', 0.16, 140, null],
  ['SKU-1004', 'Multigrain Biscuits 400 g', 'FMCG', 'Packaged Food', 52, 0.3, 150, 'SUP_05', 0.42, 110, null],
  ['SKU-1005', 'Neem Face Wash 100 ml', 'FMCG', 'Personal Care', 85, 0.42, 540, 'SUP_07', 0.12, 60, null],
  ['SKU-1006', 'Herbal Shampoo 340 ml', 'FMCG', 'Personal Care', 165, 0.4, 540, 'SUP_07', 0.37, 52, null],
  ['SKU-1007', 'Matic Detergent 2 kg', 'FMCG', 'Home Care', 210, 0.28, 540, 'SUP_07', 2.05, 64, null],
  ['SKU-1008', 'Dishwash Gel 750 ml', 'FMCG', 'Home Care', 95, 0.32, 540, 'SUP_07', 0.8, 78, null],
  ['SKU-2001', 'Nova 5G Phone 128 GB', 'Electronics', 'Smartphones', 11800, 0.14, 730, 'SUP_04', 0.35, 8, 'wetdrop'],
  ['SKU-2002', 'Nova Lite Phone 64 GB', 'Electronics', 'Smartphones', 6900, 0.16, 730, 'SUP_04', 0.32, 12, 'wetdrop'],
  ['SKU-2003', 'Pulse Fitness Band', 'Electronics', 'Wearables', 1450, 0.24, 540, 'SUP_04', 0.08, 18, 'wetdrop'],
  ['SKU-2004', 'Arc Smartwatch', 'Electronics', 'Wearables', 2900, 0.22, 540, 'SUP_04', 0.1, 10, 'wetdrop'],
  ['SKU-2005', 'Beat TWS Earbuds', 'Electronics', 'Audio', 980, 0.27, 540, 'SUP_08', 0.09, 28, 'wetdrop'],
  ['SKU-2006', 'Room Bluetooth Speaker', 'Electronics', 'Audio', 1850, 0.25, 540, 'SUP_08', 0.7, 12, 'wetdrop'],
  ['SKU-2007', 'AirMax Tower Fan', 'Electronics', 'Home Appliances', 2600, 0.2, 730, 'SUP_08', 6.5, 9, 'heat'],
  ['SKU-2008', 'Mixer Grinder 750 W', 'Electronics', 'Home Appliances', 2300, 0.21, 730, 'SUP_08', 4.2, 8, 'wetdrop'],
  ['SKU-3001', 'Cold-Pressed Mustard Oil 1 L', 'Groceries', 'Edible Oils', 165, 0.16, 270, 'SUP_05', 0.95, 95, null],
  ['SKU-3002', 'Desi Ghee 500 ml', 'Groceries', 'Edible Oils', 310, 0.18, 270, 'SUP_02', 0.48, 52, null],
  ['SKU-3003', 'Basmati Rice 5 kg', 'Groceries', 'Rice & Grains', 520, 0.17, 365, 'SUP_05', 5.1, 46, null],
  ['SKU-3004', 'Chakki Atta 10 kg', 'Groceries', 'Rice & Grains', 390, 0.13, 120, 'SUP_05', 10.2, 58, null],
  ['SKU-3005', 'Fresh Paneer 200 g', 'Groceries', 'Dairy', 78, 0.22, 10, 'SUP_02', 0.21, 80, 'heat'],
  ['SKU-3006', 'Set Curd 400 g', 'Groceries', 'Dairy', 36, 0.24, 12, 'SUP_02', 0.42, 120, 'heat'],
  ['SKU-3007', 'Turmeric Powder 200 g', 'Groceries', 'Spices', 58, 0.3, 540, 'SUP_06', 0.21, 66, null],
  ['SKU-3008', 'Garam Masala 100 g', 'Groceries', 'Spices', 72, 0.33, 540, 'SUP_06', 0.11, 54, null],
  ['SKU-4001', 'Amoxicillin 500 mg (10s)', 'Pharmaceuticals', 'Antibiotics', 68, 0.38, 730, 'SUP_03', 0.03, 62, 'cold'],
  ['SKU-4002', 'Azithromycin 500 mg (3s)', 'Pharmaceuticals', 'Antibiotics', 92, 0.4, 730, 'SUP_03', 0.02, 38, 'cold'],
  ['SKU-4003', 'Cold & Flu Relief (10s)', 'Pharmaceuticals', 'Cold & Flu', 38, 0.44, 540, 'SUP_12', 0.02, 90, 'cold'],
  ['SKU-4004', 'Herbal Cough Syrup 100 ml', 'Pharmaceuticals', 'Cold & Flu', 72, 0.42, 540, 'SUP_12', 0.14, 70, 'cold'],
  ['SKU-4005', 'Metformin 500 mg (15s)', 'Pharmaceuticals', 'Chronic Care', 34, 0.34, 730, 'SUP_03', 0.02, 120, null],
  ['SKU-4006', 'Atorvastatin 10 mg (15s)', 'Pharmaceuticals', 'Chronic Care', 88, 0.36, 730, 'SUP_03', 0.02, 76, null],
  ['SKU-4007', 'Daily Multivitamin (30s)', 'Pharmaceuticals', 'Wellness', 210, 0.45, 540, 'SUP_12', 0.08, 34, null],
  ['SKU-5001', '15W-40 Engine Oil 5 L', 'Industrial', 'Lubricants', 1150, 0.28, 1095, 'SUP_10', 4.6, 20, null],
  ['SKU-5002', 'Hex Bolt M10 · box of 100', 'Industrial', 'Fasteners', 420, 0.31, 1825, 'SUP_11', 2.5, 25, null],
  ['SKU-5003', 'ISI Safety Helmet', 'Industrial', 'Safety Gear', 240, 0.34, 1095, 'SUP_11', 0.45, 23, null],
  ['SKU-5004', 'Corrugated Box 5-ply · pack of 25', 'Industrial', 'Packaging', 310, 0.26, 730, 'SUP_09', 6, 38, null],
];

export const PRODUCTS = RAW.map(([id, name, category, sub, cost, margin, shelf, sup, kg, base, weather], i) => ({
  i,
  id,
  name,
  category,
  sub,
  cost,
  price: Math.round(cost * (1 + margin) * 100) / 100,
  margin,
  shelf,
  sup,
  kg,
  base,
  weather,
  holdRate: shelf <= 30 ? 0.32 : category === 'Electronics' ? 0.24 : 0.2, // annual holding cost as share of unit cost
  perishable: shelf <= 30,
}));

export const SUBCATS = [...new Set(PRODUCTS.map((p) => p.sub))];
export const hubById = Object.fromEntries(HUBS.map((h) => [h.id, h]));
export const supById = Object.fromEntries(SUPPLIERS.map((s) => [s.id, s]));
export const prodById = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

/** Series index for (product index, hub index). */
export const sIndex = (pi, hi) => pi * HUBS.length + hi;
export const N_SERIES = PRODUCTS.length * HUBS.length;
export const seriesOf = (s) => ({ p: PRODUCTS[Math.floor(s / HUBS.length)], h: HUBS[s % HUBS.length] });

// Fixed ordering cost per purchase order (₹): paperwork, receiving and the fixed part of freight.
export const ORDER_COST = 2500;
export const WEEKDAY = {
  retail: [0.93, 0.92, 0.95, 0.98, 1.06, 1.18, 0.98],
  pharma: [1.02, 1.0, 1.0, 1.0, 1.0, 1.0, 0.98],
  industrial: [1.12, 1.12, 1.1, 1.1, 1.08, 0.85, 0.55],
};
export const weekdayProfile = (cat) => (cat === 'Industrial' ? WEEKDAY.industrial : cat === 'Pharmaceuticals' ? WEEKDAY.pharma : WEEKDAY.retail);

export function haversineKm(a, b) {
  const R = 6371;
  const toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR;
  const dLon = (b.lon - a.lon) * toR;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
/** Approximate road distance: great-circle × a typical Indian highway detour factor. */
export const roadKm = (a, b) => haversineKm(a, b) * 1.28;
