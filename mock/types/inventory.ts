/**
 * Inventory and Product Type Definitions
 * 
 * Defines types for product catalog and inventory management.
 */

export interface Product {
  id: string;
  sku: string; // Stock Keeping Unit
  name: string;
  description: string;
  category: string;
  subCategory?: string;
  unit: string; // e.g., 'pcs', 'kg', 'box', 'pack'
  costPrice: number; // Cost per unit
  sellingPrice: number; // Selling price per unit
  supplierId: string; // Reference to supplier/vendor
  supplierName: string;
  reorderPoint: number; // Minimum stock level before reordering
  reorderQuantity: number; // Quantity to order when reorder point is reached
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Inventory {
  id: string;
  productId: string; // Reference to Product
  productSku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  location: string; // Specific location within warehouse (e.g., 'Aisle 3, Shelf B')
  quantity: number; // Current stock quantity
  reservedQuantity: number; // Quantity reserved for pending orders
  availableQuantity: number; // quantity - reservedQuantity
  lastCountedAt?: string; // Last physical inventory count date
  lastUpdatedAt: string;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  isActive: boolean;
}
