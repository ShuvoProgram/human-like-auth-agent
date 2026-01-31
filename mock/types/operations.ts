/**
 * Stock Operation Type Definitions
 * 
 * Defines types for various stock operations like receipts, issues, transfers, etc.
 */

export type StockOperationType = 
  | 'RECEIPT'      // Receiving goods from supplier
  | 'ISSUE'        // Issuing items to department/project
  | 'TRANSFER'     // Transferring between warehouses
  | 'ADJUSTMENT'   // Stock adjustment (correction)
  | 'RETURN'       // Return from customer/department
  | 'DAMAGE'       // Damaged goods write-off
  | 'LOSS';        // Stock loss write-off

export type StockOperationStatus = 
  | 'PENDING'     // Operation pending approval
  | 'APPROVED'     // Approved but not executed
  | 'COMPLETED'    // Successfully executed
  | 'CANCELLED'    // Cancelled operation
  | 'REJECTED';    // Rejected operation

export interface StockOperation {
  id: string;
  operationNumber: string; // Unique operation reference number
  type: StockOperationType;
  status: StockOperationStatus;
  date: string; // Operation date
  warehouseId: string;
  warehouseName: string;
  targetWarehouseId?: string; // For transfer operations
  targetWarehouseName?: string;
  referenceNumber?: string; // Reference to PO, invoice, etc.
  purchaseOrderId?: string; // If related to a purchase order
  description: string;
  items: StockOperationItem[];
  performedBy: string; // User ID who performed the operation
  performedByName: string;
  approvedBy?: string; // User ID who approved (if required)
  approvedByName?: string;
  approvedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockOperationItem {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  quantity: number;
  unit: string;
  unitCost?: number; // Cost per unit at time of operation
  totalCost?: number; // quantity * unitCost
  batchNumber?: string; // For batch tracking
  expiryDate?: string; // For perishable items
  serialNumbers?: string[]; // For serialized items
}
