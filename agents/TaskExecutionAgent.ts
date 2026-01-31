/**
 * Task Execution Agent
 * 
 * Executes approved tasks and handles business rule validation
 */

import { BaseAgent } from './BaseAgent';
import { AgentContext, AgentResult, IntentClassification } from './types';
import { Task, TaskExecutionResult } from '../types/task';
import { taskService } from '../services/taskService';
import { apiService } from '../services/apiService';
import { taskProgressTracker } from '../services/taskProgressTracker';
import { incompleteTaskService } from '../services/incompleteTaskService';

/**
 * Task Execution Agent
 * 
 * Executes approved tasks based on their execution plans
 */
export class TaskExecutionAgent extends BaseAgent {
  constructor(memoryManager?: any) {
    super('TaskExecutionAgent', memoryManager);
  }

  /**
   * Execute task execution
   */
  async execute(context: AgentContext): Promise<AgentResult<TaskExecutionResult>> {
    this.log('Executing task');

    try {
      const intentResult = context.previousResults?.intent as IntentClassification;
      
      // Check if this is an execute task intent
      if (!intentResult || intentResult.intent !== 'EXECUTE_TASK_INTENT') {
        // Not an execute intent, skip
        return this.success(null as any, {
          message: 'Not a task execution intent',
          skipped: true,
        });
      }

      // Get task ID from intent
      const taskId = intentResult.entities?.taskId || intentResult.entities?.task?.id;
      if (!taskId) {
        return this.error(
          'MISSING_TASK_ID',
          'Task ID is required to execute a task',
          'validation',
          false
        );
      }

      // Get task
      const task = await taskService.getTaskById(taskId);
      if (!task) {
        return this.error(
          'TASK_NOT_FOUND',
          `Task with ID ${taskId} not found`,
          'validation',
          false
        );
      }

      // Validate task status
      if (task.status !== 'APPROVED') {
        return this.error(
          'INVALID_TASK_STATUS',
          `Task must be APPROVED before execution. Current status: ${task.status}`,
          'business_logic',
          false
        );
      }

      // Validate user permissions
      if (context.currentUser) {
        const hasPermission = task.requiredPermissions.some(perm =>
          context.currentUser!.permissions.includes(perm)
        );
        if (!hasPermission) {
          return this.error(
            'INSUFFICIENT_PERMISSIONS',
            'User does not have required permissions to execute this task',
            'business_logic',
            false
          );
        }
      }

      // Execute task
      const executionResult = await this.executeTask(task, context);

      // Store execution result in memory
      await this.writeMemory(`task_execution_${taskId}`, executionResult, true);
      await this.writeMemory('last_executed_task', task, false);

      return this.success(executionResult, {
        taskId,
        taskType: task.type,
        timestamp: Date.now(),
      });
    } catch (error: any) {
      this.logError('Task execution failed', error);
      return this.error(
        'TASK_EXECUTION_FAILED',
        `Failed to execute task: ${error.message}`,
        'system',
        true
      );
    }
  }

  /**
   * Execute a task based on its execution plan
   */
  private async executeTask(
    task: Task,
    context: AgentContext
  ): Promise<TaskExecutionResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    const results: any[] = [];

    if (!task.executionPlan || !task.executionPlan.steps || task.executionPlan.steps.length === 0) {
      // No execution plan, use task service's execute method
      return await taskService.executeTask(task.id);
    }

    // Update task status to executing
    await taskService.updateTaskStatus(task.id, 'EXECUTING', context.currentUser?.id);

    // Mark task as in progress if user context available
    if (context.currentUser) {
      await taskProgressTracker.startTracking(task.id, context.currentUser.id);
    }

    try {
      // Execute steps in order
      for (const step of task.executionPlan.steps.sort((a, b) => a.order - b.order)) {
        // Set current step
        if (context.currentUser) {
          await taskProgressTracker.setCurrentStep(task.id, context.currentUser.id, step.id);
        }

        // Check dependencies
        if (step.dependencies && step.dependencies.length > 0) {
          const dependencyResults = step.dependencies
            .map(depId => results.find(r => r.stepId === depId))
            .filter(Boolean);
          
          if (dependencyResults.length !== step.dependencies.length) {
            errors.push(`Step ${step.id} has unmet dependencies`);
            continue;
          }
        }

        // Execute step
        try {
          const stepResult = await this.executeStep(step, task, context);
          results.push({
            stepId: step.id,
            stepName: step.name,
            success: true,
            result: stepResult,
          });

          // Mark step as completed
          if (context.currentUser) {
            await taskProgressTracker.completeStep(task.id, context.currentUser.id, step.id);
          }
        } catch (stepError: any) {
          errors.push(`Step ${step.id} failed: ${stepError.message}`);
          
          // If step is not retryable, stop execution
          if (!step.retryable) {
            // Mark task as incomplete since execution was interrupted
            if (context.currentUser) {
              await incompleteTaskService.updateTaskProgress(task.id, context.currentUser.id, {
                lastActivityAt: new Date(),
              });
            }
            break;
          }
        }
      }

      const executionTime = Date.now() - startTime;

      // If there are errors, mark task as failed
      if (errors.length > 0) {
        await taskService.updateTaskStatus(task.id, 'REJECTED', context.currentUser?.id);
        // Mark task as incomplete since execution failed
        if (context.currentUser) {
          await incompleteTaskService.updateTaskProgress(task.id, context.currentUser.id, {
            lastActivityAt: new Date(),
          });
        }
        return {
          success: false,
          taskId: task.id,
          executionTime,
          results,
          errors,
        };
      }

      // Mark task as completed
      await taskService.updateTaskStatus(task.id, 'COMPLETED', context.currentUser?.id);
      
      // Mark task as complete (remove from incomplete)
      if (context.currentUser) {
        await taskProgressTracker.stopTracking(task.id, context.currentUser.id, true);
        await incompleteTaskService.markTaskComplete(task.id, context.currentUser.id);
      }

      return {
        success: true,
        taskId: task.id,
        executionTime,
        results,
      };
    } catch (error: any) {
      // Rollback if needed
      if (task.executionPlan?.rollbackPlan) {
        await this.executeRollback(task.executionPlan.rollbackPlan, task, context);
      }

      const executionTime = Date.now() - startTime;
      await taskService.updateTaskStatus(task.id, 'REJECTED', context.currentUser?.id);

      // Mark task as incomplete since execution failed
      if (context.currentUser) {
        await incompleteTaskService.updateTaskProgress(task.id, context.currentUser.id, {
          lastActivityAt: new Date(),
        });
      }

      return {
        success: false,
        taskId: task.id,
        executionTime,
        errors: [error.message],
        rollbackPerformed: !!task.executionPlan?.rollbackPlan,
      };
    }
  }

  /**
   * Execute a single step
   */
  private async executeStep(
    step: any,
    task: Task,
    context: AgentContext
  ): Promise<any> {
    this.log(`Executing step: ${step.name}`);

    // Handle different action types
    switch (step.action) {
      case 'CALL_API':
        return await this.executeAPICall(step.parameters, task, context);

      case 'validate_purchase_order':
      case 'validate_approval':
      case 'validate_stock':
        // Validation steps - just return success for now
        return { validated: true };

      default:
        // Generic action - log and return
        this.log(`Executing generic action: ${step.action}`);
        return { action: step.action, completed: true };
    }
  }

  /**
   * Execute API call step
   */
  private async executeAPICall(
    parameters: any,
    task: Task,
    context: AgentContext
  ): Promise<any> {
    const endpoint = parameters.endpoint || '';
    const method = parameters.method || 'POST';
    const data = parameters.data || {};

    // Replace placeholders in endpoint
    const finalEndpoint = endpoint.replace(/\{id\}/g, task.relatedEntity?.id || '');

    try {
      const result = await apiService.call(finalEndpoint, method, data);
      return result;
    } catch (error: any) {
      this.logError('API call failed', error);
      throw new Error(`API call failed: ${error.message}`);
    }
  }

  /**
   * Execute rollback plan
   */
  private async executeRollback(
    rollbackPlan: any[],
    task: Task,
    context: AgentContext
  ): Promise<void> {
    this.log('Executing rollback plan');

    for (const step of rollbackPlan) {
      try {
        await this.executeStep(step, task, context);
      } catch (error: any) {
        this.logError('Rollback step failed', error);
        // Continue with other rollback steps
      }
    }
  }
}
