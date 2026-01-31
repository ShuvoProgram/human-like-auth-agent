/**
 * Mock Data Index
 * 
 * Central export point for all mock data and types.
 * Includes helper functions for querying and filtering data.
 */

// Type exports
export * from './types/user';
export * from './types/inventory';
export * from './types/operations';
export * from './types/purchase';

// Data imports
import permissionsData from './data/permissions.json';
import rolesData from './data/roles.json';
import usersData from './data/users.json';
import productsData from './data/products.json';
import inventoryData from './data/inventory.json';
import stockOperationsData from './data/stock-operations.json';
import purchaseOrdersData from './data/purchase-orders.json';

// Type imports
import type { Permission, Role, User, UserWithRoles, RoleWithPermissions } from './types/user';
import type { Product, Inventory } from './types/inventory';
import type { StockOperation } from './types/operations';
import type { PurchaseOrder } from './types/purchase';

// Export data as typed arrays
export const permissions: Permission[] = permissionsData;
export const roles: Role[] = rolesData;
export const users: User[] = usersData;
export const products: Product[] = productsData;
export const inventory: Inventory[] = inventoryData;
export const stockOperations: StockOperation[] = stockOperationsData;
export const purchaseOrders: PurchaseOrder[] = purchaseOrdersData;

/**
 * Helper Functions
 */

/**
 * Get user by ID with roles populated
 */
export function getUserWithRoles(userId: string): UserWithRoles | undefined {
  const user = users.find(u => u.id === userId);
  if (!user) return undefined;

  const userRoles = roles.filter(r => user.roleIds.includes(r.id));
  return {
    ...user,
    roles: userRoles
  };
}

/**
 * Get role by ID with permissions populated
 */
export function getRoleWithPermissions(roleId: string): RoleWithPermissions | undefined {
  const role = roles.find(r => r.id === roleId);
  if (!role) return undefined;

  const rolePermissions = permissions.filter(p => role.permissionIds.includes(p.id));
  return {
    ...role,
    permissions: rolePermissions
  };
}

/**
 * Get all users with a specific role
 */
export function getUsersByRole(roleId: string): User[] {
  return users.filter(u => u.roleIds.includes(roleId));
}

/**
 * Get all permissions for a user (through their roles)
 */
export function getUserPermissions(userId: string): Permission[] {
  const user = users.find(u => u.id === userId);
  if (!user) return [];

  const userRoleIds = user.roleIds;
  const userRoles = roles.filter(r => userRoleIds.includes(r.id));
  const permissionIds = new Set<string>();
  
  userRoles.forEach(role => {
    role.permissionIds.forEach(permId => permissionIds.add(permId));
  });

  return permissions.filter(p => permissionIds.has(p.id));
}

/**
 * Check if user has a specific permission
 */
export function userHasPermission(userId: string, permissionId: string): boolean {
  const userPermissions = getUserPermissions(userId);
  return userPermissions.some(p => p.id === permissionId);
}

/**
 * Get product by ID
 */
export function getProduct(productId: string): Product | undefined {
  return products.find(p => p.id === productId);
}

/**
 * Get inventory for a specific product
 */
export function getProductInventory(productId: string): Inventory[] {
  return inventory.filter(inv => inv.productId === productId);
}

/**
 * Get inventory for a specific warehouse
 */
export function getWarehouseInventory(warehouseId: string): Inventory[] {
  return inventory.filter(inv => inv.warehouseId === warehouseId);
}

/**
 * Get products by category
 */
export function getProductsByCategory(category: string): Product[] {
  return products.filter(p => p.category === category);
}

/**
 * Get stock operations by type
 */
export function getStockOperationsByType(type: StockOperation['type']): StockOperation[] {
  return stockOperations.filter(op => op.type === type);
}

/**
 * Get stock operations for a specific purchase order
 */
export function getStockOperationsByPurchaseOrder(poId: string): StockOperation[] {
  return stockOperations.filter(op => op.purchaseOrderId === poId);
}

/**
 * Get stock operations for a specific warehouse
 */
export function getStockOperationsByWarehouse(warehouseId: string): StockOperation[] {
  return stockOperations.filter(op => 
    op.warehouseId === warehouseId || op.targetWarehouseId === warehouseId
  );
}

/**
 * Get purchase order by ID
 */
export function getPurchaseOrder(poId: string): PurchaseOrder | undefined {
  return purchaseOrders.find(po => po.id === poId);
}

/**
 * Get purchase orders by status
 */
export function getPurchaseOrdersByStatus(status: PurchaseOrder['status']): PurchaseOrder[] {
  return purchaseOrders.filter(po => po.status === status);
}

/**
 * Get purchase orders for a specific vendor
 */
export function getPurchaseOrdersByVendor(vendorId: string): PurchaseOrder[] {
  return purchaseOrders.filter(po => po.vendorId === vendorId);
}

/**
 * Get purchase orders requested by a specific user
 */
export function getPurchaseOrdersByRequester(userId: string): PurchaseOrder[] {
  return purchaseOrders.filter(po => po.requestedBy === userId);
}

/**
 * Get purchase orders pending approval
 */
export function getPendingApprovalPurchaseOrders(): PurchaseOrder[] {
  return purchaseOrders.filter(po => po.status === 'PENDING_APPROVAL');
}

/**
 * Get low stock products (below reorder point)
 */
export function getLowStockProducts(): Product[] {
  return products.filter(product => {
    const productInventory = getProductInventory(product.id);
    const totalQuantity = productInventory.reduce((sum, inv) => sum + inv.availableQuantity, 0);
    return totalQuantity <= product.reorderPoint;
  });
}

/**
 * Get stock operations within a date range
 */
export function getStockOperationsByDateRange(startDate: Date, endDate: Date): StockOperation[] {
  return stockOperations.filter(op => {
    const opDate = new Date(op.date);
    return opDate >= startDate && opDate <= endDate;
  });
}

/**
 * Get purchase orders within a date range
 */
export function getPurchaseOrdersByDateRange(startDate: Date, endDate: Date): PurchaseOrder[] {
  return purchaseOrders.filter(po => {
    const poDate = new Date(po.orderDate);
    return poDate >= startDate && poDate <= endDate;
  });
}

/**
 * Get all active users
 */
export function getActiveUsers(): User[] {
  return users.filter(u => u.isActive);
}

/**
 * Get products by supplier
 */
export function getProductsBySupplier(supplierId: string): Product[] {
  return products.filter(p => p.supplierId === supplierId);
}

/**
 * Calculate total inventory value
 */
export function getTotalInventoryValue(): number {
  return inventory.reduce((total, inv) => {
    const product = getProduct(inv.productId);
    if (!product) return total;
    return total + (inv.availableQuantity * product.costPrice);
  }, 0);
}

/**
 * Get stock operations summary by type
 */
export function getStockOperationsSummary() {
  const summary: Record<string, number> = {};
  stockOperations.forEach(op => {
    summary[op.type] = (summary[op.type] || 0) + 1;
  });
  return summary;
}

/**
 * Get purchase orders summary by status
 */
export function getPurchaseOrdersSummary() {
  const summary: Record<string, number> = {};
  purchaseOrders.forEach(po => {
    summary[po.status] = (summary[po.status] || 0) + 1;
  });
  return summary;
}

/**
 * Get user activity summary (users with most operations)
 */
export function getUserActivitySummary() {
  const userOps: Record<string, number> = {};
  
  stockOperations.forEach(op => {
    userOps[op.performedBy] = (userOps[op.performedBy] || 0) + 1;
  });

  return Object.entries(userOps)
    .map(([userId, count]) => ({
      user: getUserWithRoles(userId),
      operationCount: count
    }))
    .sort((a, b) => b.operationCount - a.operationCount);
}
