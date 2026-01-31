/**
 * Task Creation Agent
 * 
 * Analyzes user commands and creates tasks based on business logic
 */

import { BaseAgent } from './BaseAgent';
import { AgentContext, AgentResult, IntentClassification, BusinessLogicAnalysis } from './types';
import { Task, TaskType, TaskCreationRequest, TaskExecutionPlan, ExecutionStep } from '../types/task';
import { taskService } from '../services/taskService';

/**
 * Task Creation Agent
 * 
 * Creates tasks from user intents and business logic analysis
 */
export class TaskCreationAgent extends BaseAgent {
  constructor(memoryManager?: any) {
    super('TaskCreationAgent', memoryManager);
  }

  /**
   * Execute task creation
   */
  async execute(context: AgentContext): Promise<AgentResult<Task>> {
    this.log('Creating task from user intent');

    try {
      const intentResult = context.previousResults?.intent as IntentClassification;
      const analysisResult = context.previousResults?.analysis as BusinessLogicAnalysis;

      if (!intentResult || intentResult.intent !== 'CREATE_TASK_INTENT') {
        // Not a task creation intent, skip
        return this.success(null as any, {
          message: 'Not a task creation intent',
          skipped: true,
        });
      }

      if (!analysisResult || !analysisResult.valid) {
        return this.error(
          'INVALID_ANALYSIS',
          'Business logic analysis is invalid. Cannot create task.',
          'business_logic',
          false
        );
      }

      // Determine task type from intent entities
      const taskType = this.determineTaskType(intentResult, context);
      if (!taskType) {
        return this.error(
          'INVALID_TASK_TYPE',
          'Could not determine task type from user input',
          'validation',
          false
        );
      }

      // Create task request
      const taskRequest: TaskCreationRequest = {
        type: taskType,
        title: this.generateTaskTitle(intentResult, taskType),
        description: this.generateTaskDescription(intentResult, taskType),
        relatedEntity: intentResult.entities?.relatedEntity,
        dueDate: intentResult.entities?.dueDate ? new Date(intentResult.entities.dueDate) : undefined,
        executionPlan: this.createExecutionPlan(intentResult, taskType, analysisResult),
        businessLogic: {
          rules: analysisResult.constraints.map(c => c.rule),
          constraints: analysisResult.constraints.map(c => c.message),
          requiredPermissions: this.getRequiredPermissions(taskType),
          validationErrors: analysisResult.validationErrors,
          dependencies: analysisResult.dependencies,
          estimatedImpact: this.estimateImpact(taskType),
        },
      };

      // Create task
      const task = await taskService.createTask(
        taskRequest,
        context.currentUser?.id
      );

      // Store task in memory
      await this.writeMemory(`task_${task.id}`, task, true);
      await this.writeMemory('last_created_task', task, false);

      // Update task priority based on user role
      if (context.currentUser) {
        const { prioritizeTasks } = await import('../services/taskPriorityEngine');
        const prioritized = prioritizeTasks(
          [task],
          context.currentUser.roleIds,
          context.currentUser.permissions,
          context.currentUser.department
        );
        if (prioritized.length > 0) {
          await taskService.updateTaskPriority(task.id, prioritized[0].priority);
        }
      }

      return this.success(task, {
        taskType,
        timestamp: Date.now(),
      });
    } catch (error: any) {
      this.logError('Task creation failed', error);
      return this.error(
        'TASK_CREATION_FAILED',
        `Failed to create task: ${error.message}`,
        'system',
        false
      );
    }
  }

  /**
   * Determine task type from intent
   */
  private determineTaskType(
    intent: IntentClassification,
    context: AgentContext
  ): TaskType | null {
    // Check if task type is explicitly provided
    if (intent.entities?.taskType) {
      return intent.entities.taskType as TaskType;
    }

    // Infer from user input
    const userInput = (context.userInput || '').toLowerCase();
    const entities = intent.entities || {};

    // Purchase order related
    if (userInput.includes('purchase order') || userInput.includes('po') || userInput.includes('buy')) {
      if (userInput.includes('approve') || userInput.includes('approval')) {
        return 'PURCHASE_ORDER_APPROVE';
      }
      if (userInput.includes('create') || userInput.includes('new') || userInput.includes('make')) {
        return 'PURCHASE_ORDER_CREATE';
      }
      return 'PURCHASE_ORDER_UPDATE';
    }

    // Stock operations
    if (userInput.includes('stock') || userInput.includes('inventory')) {
      if (userInput.includes('transfer')) {
        return 'STOCK_TRANSFER';
      }
      if (userInput.includes('receive') || userInput.includes('receipt')) {
        return 'STOCK_RECEIVE';
      }
      if (userInput.includes('issue') || userInput.includes('issue')) {
        return 'STOCK_ISSUE';
      }
      if (userInput.includes('approve') || userInput.includes('approval')) {
        return 'STOCK_APPROVE';
      }
      if (userInput.includes('adjust') || userInput.includes('adjustment')) {
        return 'INVENTORY_ADJUST';
      }
    }

    // User management
    if (userInput.includes('user') || userInput.includes('account')) {
      if (userInput.includes('create') || userInput.includes('new')) {
        return 'USER_CREATE';
      }
      if (userInput.includes('update') || userInput.includes('modify')) {
        return 'USER_UPDATE';
      }
      if (userInput.includes('delete') || userInput.includes('remove')) {
        return 'USER_DELETE';
      }
    }

    // Reports
    if (userInput.includes('report') || userInput.includes('generate')) {
      return 'REPORT_GENERATE';
    }

    // Vendor
    if (userInput.includes('vendor') || userInput.includes('supplier')) {
      return 'VENDOR_MANAGE';
    }

    // Warehouse
    if (userInput.includes('warehouse')) {
      return 'WAREHOUSE_MANAGE';
    }

    return null;
  }

  /**
   * Generate task title
   */
  private generateTaskTitle(
    intent: IntentClassification,
    taskType: TaskType
  ): string {
    if (intent.entities?.title) {
      return intent.entities.title;
    }

    const taskTypeLabels: Record<TaskType, string> = {
      'PURCHASE_ORDER_CREATE': 'Create Purchase Order',
      'PURCHASE_ORDER_APPROVE': 'Approve Purchase Order',
      'PURCHASE_ORDER_UPDATE': 'Update Purchase Order',
      'INVENTORY_ADJUST': 'Adjust Inventory',
      'STOCK_TRANSFER': 'Transfer Stock',
      'STOCK_RECEIVE': 'Receive Stock',
      'STOCK_ISSUE': 'Issue Stock',
      'STOCK_APPROVE': 'Approve Stock Operation',
      'USER_CREATE': 'Create User Account',
      'USER_UPDATE': 'Update User Account',
      'USER_DELETE': 'Delete User Account',
      'REPORT_GENERATE': 'Generate Report',
      'VENDOR_MANAGE': 'Manage Vendor',
      'WAREHOUSE_MANAGE': 'Manage Warehouse',
    };

    return taskTypeLabels[taskType] || 'New Task';
  }

  /**
   * Generate task description
   */
  private generateTaskDescription(
    intent: IntentClassification,
    taskType: TaskType
  ): string {
    if (intent.entities?.description) {
      return intent.entities.description;
    }

    const userInput = intent.entities?.userInput || '';
    if (userInput) {
      return userInput;
    }

    return `Task created from user request: ${taskType}`;
  }

  /**
   * Create execution plan for task
   */
  private createExecutionPlan(
    intent: IntentClassification,
    taskType: TaskType,
    analysis: BusinessLogicAnalysis
  ): TaskExecutionPlan {
    const steps: ExecutionStep[] = [];

    // Create steps based on task type
    switch (taskType) {
      case 'PURCHASE_ORDER_CREATE':
        steps.push({
          id: 'step_1',
          name: 'Validate Purchase Order Data',
          description: 'Validate purchase order details and vendor information',
          action: 'validate_purchase_order',
          parameters: intent.entities || {},
          order: 1,
          retryable: false,
        });
        steps.push({
          id: 'step_2',
          name: 'Create Purchase Order',
          description: 'Create purchase order via API',
          action: 'CALL_API',
          parameters: {
            endpoint: '/api/purchase-orders',
            method: 'POST',
            data: intent.entities || {},
          },
          order: 2,
          dependencies: ['step_1'],
          retryable: true,
        });
        break;

      case 'PURCHASE_ORDER_APPROVE':
        steps.push({
          id: 'step_1',
          name: 'Validate Approval Authority',
          description: 'Check if user has approval authority',
          action: 'validate_approval',
          parameters: intent.entities || {},
          order: 1,
          retryable: false,
        });
        steps.push({
          id: 'step_2',
          name: 'Approve Purchase Order',
          description: 'Approve purchase order via API',
          action: 'CALL_API',
          parameters: {
            endpoint: '/api/purchase-orders/{id}/approve',
            method: 'POST',
            data: intent.entities || {},
          },
          order: 2,
          dependencies: ['step_1'],
          retryable: true,
        });
        break;

      case 'STOCK_TRANSFER':
        steps.push({
          id: 'step_1',
          name: 'Validate Stock Availability',
          description: 'Check if stock is available for transfer',
          action: 'validate_stock',
          parameters: intent.entities || {},
          order: 1,
          retryable: false,
        });
        steps.push({
          id: 'step_2',
          name: 'Execute Stock Transfer',
          description: 'Transfer stock via API',
          action: 'CALL_API',
          parameters: {
            endpoint: '/api/stock/transfer',
            method: 'POST',
            data: intent.entities || {},
          },
          order: 2,
          dependencies: ['step_1'],
          retryable: true,
        });
        break;

      default:
        // Generic execution plan
        steps.push({
          id: 'step_1',
          name: 'Execute Task',
          description: `Execute ${taskType} task`,
          action: 'CALL_API',
          parameters: {
            endpoint: `/api/tasks/${taskType.toLowerCase()}`,
            method: 'POST',
            data: intent.entities || {},
          },
          order: 1,
          retryable: true,
        });
    }

    return {
      steps,
      estimatedDuration: steps.length * 1000, // 1 second per step
      canExecute: analysis.valid,
      executionReason: `Task created from user intent: ${intent.intent}`,
    };
  }

  /**
   * Get required permissions for task type
   */
  private getRequiredPermissions(taskType: TaskType): string[] {
    const permissionMap: Record<TaskType, string[]> = {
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
      'WAREHOUSE_MANAGE': ['perm_warehouse_manage'],
    };

    return permissionMap[taskType] || [];
  }

  /**
   * Estimate business impact
   */
  private estimateImpact(taskType: TaskType): 'low' | 'medium' | 'high' {
    const highImpact: TaskType[] = [
      'PURCHASE_ORDER_APPROVE',
      'STOCK_APPROVE',
      'USER_DELETE',
    ];

    const mediumImpact: TaskType[] = [
      'PURCHASE_ORDER_CREATE',
      'STOCK_TRANSFER',
      'INVENTORY_ADJUST',
      'WAREHOUSE_MANAGE',
    ];

    if (highImpact.includes(taskType)) return 'high';
    if (mediumImpact.includes(taskType)) return 'medium';
    return 'low';
  }
}
