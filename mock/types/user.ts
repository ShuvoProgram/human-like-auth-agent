/**
 * User, Role, and Permission Type Definitions
 * 
 * Defines the RBAC (Role-Based Access Control) system types
 * for user management and authorization.
 */

export interface Permission {
  id: string;
  name: string;
  resource: string; // e.g., 'inventory', 'purchase_order', 'user'
  action: string; // e.g., 'view', 'create', 'update', 'delete', 'approve'
  description: string;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  permissionIds: string[]; // References to Permission IDs
  isSystemRole: boolean; // System roles cannot be deleted
  createdAt: string;
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  department: string;
  position: string;
  phone?: string;
  roleIds: string[]; // References to Role IDs (users can have multiple roles)
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserWithRoles extends User {
  roles: Role[];
}

export interface RoleWithPermissions extends Role {
  permissions: Permission[];
}
