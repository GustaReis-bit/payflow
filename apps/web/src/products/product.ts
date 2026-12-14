export interface Product {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  status: 'active' | 'inactive';
}
