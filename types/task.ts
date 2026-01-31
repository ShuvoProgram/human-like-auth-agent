/**
 * Task Management Types
 * 
 * Defines types for role-based task management system
 */

/**
 * Task type enumeration
 */
export type TaskType =
  | 'PURCHASE_ORDER_CREATE'
  | 'PURCHASE_ORDER_APPROVE'
  | 'PURCHASE_ORDER_UPDATE'
  | 'INVENTORY_ADJUST'
  | 'STOCK_TRANSFER'
  | 'STOCK_RECEIVE'
  | 'STOCK_ISSUE'
  | 'STOCK_APPROVE'
  | 'USER_CREATE'
  | 'USER_UPDATE'
  | 'USER_DELETE'
  | 'REPORT_GENERATE'
  | 'VENDOR_MANAGE'
  | 'WAREHOUSE_MANAGE';

/**
 * Task status enumeration
 */
export type TaskStatus =
  | 'PENDING'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'EXECUTING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

/**
 * Business logic context for tasks
 */
export interface BusinessLogicContext {
  rules: string[];
  constraints: string[];
  requiredPermissions: string[];
  validationErrors?: string[];
  dependencies?: string[];
  estimatedImpact?: 'low' | 'medium' | 'high';
}

/**
 * Task execution plan
 */
export interface TaskExecutionPlan {
  steps: ExecutionStep[];
  estimatedDuration: number; // milliseconds
  requiredResources?: string[];
  rollbackPlan?: ExecutionStep[];
  canExecute: boolean;
  executionReason?: string;
}

/**
 * Execution step in a task plan
 */
export interface ExecutionStep {
  id: string;
  name: string;
  description: string;
  action: string; // API endpoint or action type
  parameters: Record<string, any>;
  order: number;
  dependencies?: string[]; // IDs of steps that must complete first
  retryable: boolean;
}

/**
 * Related entity reference
 */
export interface RelatedEntity {
  type: string; // 'purchase_order', 'inventory', 'user', etc.
  id: string;
  name?: string;
  metadata?: Record<string, any>;
}

/**
 * Task priority calculation result
 */
export interface TaskPriority {
  score: number; // 0-100
  factors: {
    permissionMatch: number;
    roleRelevance: number;
    urgency: number;
    departmentAlignment: number;
  };
}

/**
 * Task progress tracking
 */
export interface TaskProgress {
  userId: string;
  startedAt: Date;
  lastActivityAt: Date;
  completedSteps: string[]; // Step IDs that have been completed
  currentStep?: string; // Current step ID user is on
  progressData?: Record<string, any>; // Data entered so far
  isIncomplete: boolean;
}

/**
 * Main Task interface
 */
export interface Task {
  id: string;
  type: TaskType;
  title: string;
  description: string;
  status: TaskStatus;
  priority: number; // Calculated priority score
  priorityDetails?: TaskPriority;
  assignedTo?: string; // User ID
  createdBy?: string; // User ID
  dueDate?: Date;
  relatedEntity?: RelatedEntity;
  requiredPermissions: string[];
  businessLogic: BusinessLogicContext;
  executionPlan?: TaskExecutionPlan;
  approvedBy?: string; // User ID
  approvedAt?: Date;
  executedAt?: Date;
  completedAt?: Date;
  rejectionReason?: string;
  comments?: TaskComment[];
  progress?: TaskProgress;
  resumedAt?: Date; // When user resumed this task
  resumeCount?: number; // How many times user resumed
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Task comment
 */
export interface TaskComment {
  id: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: Date;
}

/**
 * Task filter options
 */
export interface TaskFilter {
  status?: TaskStatus[];
  type?: TaskType[];
  priority?: 'high' | 'medium' | 'low';
  assignedTo?: string;
  createdBy?: string;
  dueDateFrom?: Date;
  dueDateTo?: Date;
  searchQuery?: string;
}

/**
 * Task creation request
 */
export interface TaskCreationRequest {
  type: TaskType;
  title: string;
  description: string;
  relatedEntity?: RelatedEntity;
  dueDate?: Date;
  executionPlan?: TaskExecutionPlan;
  businessLogic?: Partial<BusinessLogicContext>;
}

/**
 * Task update request
 */
export interface TaskUpdateRequest {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: number;
  dueDate?: Date;
  executionPlan?: TaskExecutionPlan;
  comments?: TaskComment[];
}

/**
 * Task approval request
 */
export interface TaskApprovalRequest {
  taskId: string;
  approved: boolean;
  reason?: string;
  comments?: string;
}

/**
 * Task execution result
 */
export interface TaskExecutionResult {
  success: boolean;
  taskId: string;
  executionTime: number; // milliseconds
  results?: any[];
  errors?: string[];
  rollbackPerformed?: boolean;
}
