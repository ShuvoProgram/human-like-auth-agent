/**
 * Task Priority Engine
 * 
 * Calculates task priority based on role permissions, urgency, and relevance
 */

import { Task, TaskPriority, TaskType } from '../types/task';

// Role to task type relevance mapping
const ROLE_TASK_RELEVANCE: Record<string, TaskType[]> = {
  'role_admin': [
    'PURCHASE_ORDER_CREATE', 'PURCHASE_ORDER_APPROVE', 'PURCHASE_ORDER_UPDATE',
    'INVENTORY_ADJUST', 'STOCK_TRANSFER', 'STOCK_RECEIVE', 'STOCK_ISSUE', 'STOCK_APPROVE',
    'USER_CREATE', 'USER_UPDATE', 'USER_DELETE',
    'REPORT_GENERATE', 'VENDOR_MANAGE', 'WAREHOUSE_MANAGE'
  ],
  'role_inventory_manager': [
    'INVENTORY_ADJUST', 'STOCK_TRANSFER', 'STOCK_RECEIVE', 'STOCK_ISSUE', 'STOCK_APPROVE',
    'PURCHASE_ORDER_APPROVE', 'REPORT_GENERATE', 'WAREHOUSE_MANAGE'
  ],
  'role_warehouse_staff': [
    'STOCK_RECEIVE', 'STOCK_ISSUE', 'STOCK_TRANSFER'
  ],
  'role_purchase_officer': [
    'PURCHASE_ORDER_CREATE', 'PURCHASE_ORDER_UPDATE', 'VENDOR_MANAGE'
  ],
  'role_accountant': [
    'PURCHASE_ORDER_APPROVE', 'REPORT_GENERATE'
  ],
  'role_supervisor': [
    'STOCK_APPROVE', 'PURCHASE_ORDER_APPROVE'
  ],
  'role_viewer': [] // Viewers don't have task relevance
};

// Task type to permission mapping
const TASK_PERMISSION_MAP: Record<TaskType, string[]> = {
  'PURCHASE_ORDER_CREATE': ['perm_purchase_order_create'],
  'PURCHASE_ORDER_APPROVE': ['perm_purchase_order_approve'],
  'PURCHASE_ORDER_UPDATE': ['perm_purchase_order_update'],
  'INVENTORY_ADJUST': ['perm_inventory_update', 'perm_stock_adjust'],
  'STOCK_TRANSFER': ['perm_stock_transfer'],
  'STOCK_RECEIVE': ['perm_stock_receive'],
  'STOCK_ISSUE': ['perm_stock_issue'],
  'STOCK_APPROVE': ['perm_stock_approve'],
  'USER_CREATE': ['perm_user_create'],
  'USER_UPDATE': ['perm_user_update'],
  'USER_DELETE': ['perm_user_delete'],
  'REPORT_GENERATE': ['perm_report_view', 'perm_report_export'],
  'VENDOR_MANAGE': ['perm_vendor_manage'],
  'WAREHOUSE_MANAGE': ['perm_warehouse_manage']
};

/**
 * Calculate task priority based on multiple factors
 */
export function calculateTaskPriority(
  task: Task,
  roleIds: string[],
  permissions: string[],
  userDepartment?: string
): TaskPriority {
  // Factor 1: Permission Match (40% weight)
  const permissionMatch = calculatePermissionMatch(task, permissions);

  // Factor 2: Role Relevance (30% weight)
  const roleRelevance = calculateRoleRelevance(task, roleIds);

  // Factor 3: Urgency (20% weight)
  const urgency = calculateUrgency(task);

  // Factor 4: Department Alignment (10% weight)
  const departmentAlignment = calculateDepartmentAlignment(task, userDepartment);

  // Calculate weighted score (0-100)
  const score = Math.round(
    permissionMatch * 0.4 +
    roleRelevance * 0.3 +
    urgency * 0.2 +
    departmentAlignment * 0.1
  );

  return {
    score: Math.max(0, Math.min(100, score)),
    factors: {
      permissionMatch,
      roleRelevance,
      urgency,
      departmentAlignment
    }
  };
}

/**
 * Calculate permission match score (0-100)
 */
function calculatePermissionMatch(task: Task, userPermissions: string[]): number {
  if (task.requiredPermissions.length === 0) {
    return 50; // Neutral score if no permissions required
  }

  const matchingPermissions = task.requiredPermissions.filter(perm =>
    userPermissions.includes(perm)
  );

  if (matchingPermissions.length === 0) {
    return 0; // No match
  }

  // Calculate percentage of required permissions that user has
  const matchRatio = matchingPermissions.length / task.requiredPermissions.length;
  return Math.round(matchRatio * 100);
}

/**
 * Calculate role relevance score (0-100)
 */
function calculateRoleRelevance(task: Task, roleIds: string[]): number {
  // Check if any of user's roles are relevant to this task type
  for (const roleId of roleIds) {
    const relevantTasks = ROLE_TASK_RELEVANCE[roleId] || [];
    if (relevantTasks.includes(task.type)) {
      return 100; // High relevance
    }
  }

  // Check if user has any permissions that match task requirements
  const taskPermissions = TASK_PERMISSION_MAP[task.type] || [];
  if (taskPermissions.length > 0) {
    // Partial relevance if task type is somewhat related
    return 30;
  }

  return 0; // No relevance
}

/**
 * Calculate urgency score (0-100)
 */
function calculateUrgency(task: Task): number {
  if (!task.dueDate) {
    return 30; // Low urgency if no due date
  }

  const now = new Date();
  const dueDate = new Date(task.dueDate);
  const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (daysUntilDue < 0) {
    return 100; // Overdue - maximum urgency
  } else if (daysUntilDue === 0) {
    return 95; // Due today
  } else if (daysUntilDue <= 1) {
    return 85; // Due tomorrow
  } else if (daysUntilDue <= 3) {
    return 70; // Due in 3 days
  } else if (daysUntilDue <= 7) {
    return 50; // Due in a week
  } else if (daysUntilDue <= 14) {
    return 30; // Due in 2 weeks
  } else {
    return 10; // Due later
  }
}

/**
 * Calculate department alignment score (0-100)
 */
function calculateDepartmentAlignment(task: Task, userDepartment?: string): number {
  if (!userDepartment || !task.relatedEntity) {
    return 50; // Neutral if no department or related entity
  }

  // Check if task's related entity matches user's department
  // This is a simplified check - in real implementation, you'd check entity metadata
  const entityType = task.relatedEntity.type;
  
  // Department-based relevance (simplified)
  if (entityType === 'warehouse' && userDepartment === 'Warehouse') {
    return 100;
  } else if (entityType === 'purchase_order' && userDepartment === 'Procurement') {
    return 100;
  } else if (entityType === 'inventory' && (userDepartment === 'Warehouse' || userDepartment === 'Operations')) {
    return 80;
  } else if (entityType === 'user' && userDepartment === 'IT') {
    return 100;
  } else if (entityType === 'report' && userDepartment === 'Finance') {
    return 80;
  }

  return 30; // Low alignment
}

/**
 * Prioritize tasks array based on calculated priorities
 */
export function prioritizeTasks(
  tasks: Task[],
  roleIds: string[],
  permissions: string[],
  userDepartment?: string
): Task[] {
  // Calculate priority for each task
  const tasksWithPriority = tasks.map(task => {
    const priority = calculateTaskPriority(task, roleIds, permissions, userDepartment);
    return {
      ...task,
      priority: priority.score,
      priorityDetails: priority
    };
  });

  // Sort by priority (highest first), then by creation date (newest first)
  return tasksWithPriority.sort((a, b) => {
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/**
 * Get priority label for display
 */
export function getPriorityLabel(priority: number): 'high' | 'medium' | 'low' {
  if (priority >= 70) return 'high';
  if (priority >= 40) return 'medium';
  return 'low';
}

/**
 * Get priority color for UI
 */
export function getPriorityColor(priority: number): string {
  if (priority >= 70) return 'text-red-600 bg-red-50';
  if (priority >= 40) return 'text-yellow-600 bg-yellow-50';
  return 'text-gray-600 bg-gray-50';
}
