/**
 * Purchase Order Type Definitions
 * 
 * Defines types for purchase order management and vendor relationships.
 */

export type PurchaseOrderStatus = 
  | 'DRAFT'            // Being created
  | 'PENDING_APPROVAL' // Awaiting approval
  | 'APPROVED'         // Approved, ready to order
  | 'ORDERED'          // Sent to vendor
  | 'PARTIALLY_RECEIVED' // Some items received
  | 'RECEIVED'         // All items received
  | 'COMPLETED'        // Fully received and processed
  | 'CANCELLED'        // Cancelled order
  | 'REJECTED';        // Rejected during approval

export interface Vendor {
  id: string;
  name: string;
  code: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  paymentTerms: string; // e.g., 'Net 30', 'COD'
  taxId?: string;
  isActive: boolean;
}

export interface PurchaseOrder {
  id: string;
  orderNumber: string; // Unique PO number
  status: PurchaseOrderStatus;
  vendorId: string;
  vendorName: string;
  vendorCode: string;
  orderDate: string;
  expectedDeliveryDate?: string;
  actualDeliveryDate?: string;
  items: PurchaseOrderItem[];
  subtotal: number; // Sum of line items before tax
  taxRate: number; // Tax percentage (e.g., 0.10 for 10%)
  taxAmount: number; // subtotal * taxRate
  shippingCost: number;
  totalAmount: number; // subtotal + taxAmount + shippingCost
  currency: string; // e.g., 'USD', 'EUR'
  requestedBy: string; // User ID
  requestedByName: string;
  approvedBy?: string; // User ID
  approvedByName?: string;
  approvedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number; // Price per unit from vendor
  totalPrice: number; // quantity * unitPrice
  receivedQuantity: number; // Quantity received so far
  pendingQuantity: number; // quantity - receivedQuantity
}
