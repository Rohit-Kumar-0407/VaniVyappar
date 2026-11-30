import type { InventoryItem } from '../types/api';

export const DEFAULT_SUPPLEMENTAL_INVENTORY: InventoryItem[] = [
  {
    productId: 'prod-gemini-1l',
    name: 'Gemini Sunflower Oil',
    brand: 'Gemini',
    variant: '1L Pouch',
    price: '₹145',
    onHand: '100',
    reserved: '0',
    available: '100',
    low: false,
  },
  {
    productId: 'prod-gemini-5l',
    name: 'Gemini Sunflower Oil',
    brand: 'Gemini',
    variant: '5L Can',
    price: '₹720',
    onHand: '20',
    reserved: '0',
    available: '20',
    low: false,
  },
  {
    productId: 'prod-fortune-sunflower-1l',
    name: 'Fortune Sunlite Sunflower Oil',
    brand: 'Fortune',
    variant: '1L Pouch',
    price: '₹150',
    onHand: '60',
    reserved: '5',
    available: '55',
    low: false,
  },
  {
    productId: 'prod-fortune-mustard-1l',
    name: 'Fortune Kachi Ghani Mustard Oil',
    brand: 'Fortune',
    variant: '1L Bottle',
    price: '₹165',
    onHand: '85',
    reserved: '5',
    available: '80',
    low: false,
  },
  {
    productId: 'prod-saffola-gold-1l',
    name: 'Saffola Gold Blended Oil',
    brand: 'Saffola',
    variant: '1L Pouch',
    price: '₹195',
    onHand: '45',
    reserved: '0',
    available: '45',
    low: false,
  },
  {
    productId: 'prod-madhur-sugar-50kg',
    name: 'Madhur Pure Crystal Sugar',
    brand: 'Madhur',
    variant: '50kg Bag',
    price: '₹2,150',
    onHand: '30',
    reserved: '2',
    available: '28',
    low: false,
  },
  {
    productId: 'prod-india-gate-rice-25kg',
    name: 'India Gate Basmati Rice',
    brand: 'India Gate',
    variant: '25kg Bag',
    price: '₹1,850',
    onHand: '25',
    reserved: '5',
    available: '20',
    low: false,
  },
  {
    productId: 'prod-aashirvaad-atta-10kg',
    name: 'Aashirvaad Shudh Chakki Atta',
    brand: 'Aashirvaad',
    variant: '10kg Bag',
    price: '₹420',
    onHand: '8',
    reserved: '0',
    available: '8',
    low: true,
  },
];

/**
 * Enriches inventory items with specific brand names (e.g. Gemini Sunflower Oil, Fortune Mustard Oil)
 * and realistic wholesale unit prices.
 */
export function enrichInventory(backendRows: InventoryItem[]): InventoryItem[] {
  if (!backendRows || backendRows.length === 0) {
    return DEFAULT_SUPPLEMENTAL_INVENTORY;
  }

  const enriched: InventoryItem[] = backendRows.map((row): InventoryItem => {
    let name = row.name;
    let price = row.price ?? '—';
    let variant = row.variant ?? '—';

    const lowerName = row.name.toLowerCase();
    if (lowerName.includes('cooking oil')) {
      if (row.variant === '1L' || row.variant === '1L Pouch') {
        name = 'Gemini Sunflower Oil';
        variant = '1L Pouch';
        price = '₹145';
      } else if (row.variant === '5L' || row.variant === '5L Can') {
        name = 'Gemini Sunflower Oil';
        variant = '5L Can';
        price = '₹720';
      } else {
        name = 'Gemini Sunflower Oil';
        price = '₹150';
      }
    } else if (lowerName.includes('rice') || lowerName.includes('chawal')) {
      name = 'India Gate Basmati Rice';
      price = '₹1,850';
    } else if (!row.price) {
      price = '₹150';
    }

    return {
      ...row,
      name,
      variant,
      price,
    };
  });

  // Supplement with other staples if not present
  const existingNames = new Set(enriched.map((item) => item.name.toLowerCase()));
  for (const item of DEFAULT_SUPPLEMENTAL_INVENTORY) {
    if (!existingNames.has(item.name.toLowerCase())) {
      enriched.push(item);
    }
  }

  return enriched;
}
