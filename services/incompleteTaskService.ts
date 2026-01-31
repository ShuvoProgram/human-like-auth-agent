/**
 * Incomplete Task Service
 * 
 * Manages incomplete tasks - tasks that users started but didn't finish
 */

import { Task, TaskProgress } from '../types/task';
import { taskService } from './taskService';
import { MemoryManager } from '../memory/MemoryManager';

/**
 * Incomplete Task Service
 * 
 * Handles tracking and managing incomplete tasks
 */
class IncompleteTaskService {
  private memoryManager: MemoryManager;
  private readonly STALE_TASK_THRESHOLD_DAYS = 30;

  constructor(memoryManager?: MemoryManager) {
    this.memoryManager = memoryManager || new MemoryManager();
  }

  /**
   * Mark a task as in progress
   */
  async markTaskInProgress(taskId: string, userId: string): Promise<void> {
    const task = await taskService.getTaskById(taskId);
    if (!task) {
      throw new Error(`Task ${taskId} not found`);
    }

    // Create or update progress
    const progress: TaskProgress = {
      userId,
      startedAt: task.progress?.startedAt || new Date(),
      lastActivityAt: new Date(),
      completedSteps: task.progress?.completedSteps || [],
      currentStep: task.progress?.currentStep,
      progressData: task.progress?.progressData || {},
      isIncomplete: true,
    };

    // Update task with progress
    await taskService.updateTask(taskId, {
      progress,
    });

    // Save to incomplete tasks list
    await this.saveIncompleteTaskState(task, userId);
  }

  /**
   * Update task progress
   */
  async updateTaskProgress(
    taskId: string,
    userId: string,
    progressUpdate: Partial<TaskProgress>
  ): Promise<void> {
    const task = await taskService.getTaskById(taskId);
    if (!task) {
      throw new Error(`Task ${taskId} not found`);
    }

    const currentProgress = task.progress || {
      userId,
      startedAt: new Date(),
      lastActivityAt: new Date(),
      completedSteps: [],
      isIncomplete: true,
    };

    const updatedProgress: TaskProgress = {
      ...currentProgress,
      ...progressUpdate,
      userId,
      lastActivityAt: new Date(),
      isIncomplete: true,
    };

    // Update task
    await taskService.updateTask(taskId, {
      progress: updatedProgress,
    });

    // Save to incomplete tasks list
    await this.saveIncompleteTaskState(task, userId);
  }

  /**
   * Get all incomplete tasks for a user
   */
  async getIncompleteTasksForUser(userId: string): Promise<Task[]> {
    // First, try to get from memory
    const incompleteTasks = await this.memoryManager.getIncompleteTasks(userId);
    
    if (incompleteTasks && incompleteTasks.length > 0) {
      // Filter out stale tasks and verify they still exist
      const validTasks: Task[] = [];
      
      for (const task of incompleteTasks) {
        // Check if task is stale (no activity for 30 days)
        const lastActivity = task.progress?.lastActivityAt 
          ? new Date(task.progress.lastActivityAt)
          : new Date(task.updatedAt);
        const daysSinceActivity = (Date.now() - lastActivity.getTime()) / (1000 * 60 * 60 * 24);
        
        if (daysSinceActivity > this.STALE_TASK_THRESHOLD_DAYS) {
          // Mark as stale but still return it
          continue;
        }

        // Verify task still exists and is not completed
        const currentTask = await taskService.getTaskById(task.id);
        if (currentTask && 
            currentTask.status !== 'COMPLETED' && 
            currentTask.status !== 'REJECTED' && 
            currentTask.status !== 'CANCELLED') {
          // Merge progress from memory with current task
          validTasks.push({
            ...currentTask,
            progress: task.progress || currentTask.progress,
            resumedAt: task.resumedAt,
            resumeCount: task.resumeCount,
          });
        }
      }

      return validTasks;
    }

    // Fallback: query all tasks and filter for incomplete ones
    const allTasks = await taskService.getTasksForUser(userId, [], []);
    return allTasks.filter(task => 
      task.progress?.isIncomplete && 
      task.status !== 'COMPLETED' && 
      task.status !== 'REJECTED' && 
      task.status !== 'CANCELLED'
    );
  }

  /**
   * Mark task as complete (remove from incomplete list)
   */
  async markTaskComplete(taskId: string, userId: string): Promise<void> {
    const task = await taskService.getTaskById(taskId);
    if (!task) {
      return;
    }

    // Remove progress or mark as complete
    if (task.progress) {
      await taskService.updateTask(taskId, {
        progress: {
          ...task.progress,
          isIncomplete: false,
        },
      });
    }

    // Remove from incomplete tasks list
    await this.memoryManager.clearIncompleteTask(userId, taskId);
  }

  /**
   * Save incomplete task state to persistent memory
   */
  async saveIncompleteTaskState(task: Task, userId: string): Promise<void> {
    // Save individual task
    await this.memoryManager.saveIncompleteTask(userId, task);

    // Update incomplete tasks list
    const incompleteTasks = await this.memoryManager.getIncompleteTasks(userId);
    const existingIndex = incompleteTasks.findIndex(t => t.id === task.id);
    
    if (existingIndex >= 0) {
      incompleteTasks[existingIndex] = task;
    } else {
      incompleteTasks.push(task);
    }

    // Save updated list
    await this.memoryManager.write(`incomplete_tasks_${userId}`, incompleteTasks, true);
  }

  /**
   * Resume a task (update resume metadata)
   */
  async resumeTask(taskId: string, userId: string): Promise<Task | null> {
    const task = await taskService.getTaskById(taskId);
    if (!task) {
      return null;
    }

    // Update resume metadata
    const resumeCount = (task.resumeCount || 0) + 1;
    const updatedTask = await taskService.updateTask(taskId, {
      resumedAt: new Date(),
      resumeCount,
    });

    // Update progress last activity
    if (task.progress) {
      await this.updateTaskProgress(taskId, userId, {
        lastActivityAt: new Date(),
      });
    } else {
      // Create progress if it doesn't exist
      await this.markTaskInProgress(taskId, userId);
    }

    return updatedTask;
  }

  /**
   * Check if a task is incomplete
   */
  isTaskIncomplete(task: Task, userId: string): boolean {
    if (!task.progress) {
      return false;
    }

    if (task.progress.userId !== userId) {
      return false;
    }

    if (!task.progress.isIncomplete) {
      return false;
    }

    if (task.status === 'COMPLETED' || task.status === 'REJECTED' || task.status === 'CANCELLED') {
      return false;
    }

    return true;
  }

  /**
   * Get progress percentage for a task
   */
  getProgressPercentage(task: Task): number {
    if (!task.progress || !task.executionPlan) {
      return 0;
    }

    const totalSteps = task.executionPlan.steps.length;
    if (totalSteps === 0) {
      return task.status === 'COMPLETED' ? 100 : 0;
    }

    const completedSteps = task.progress.completedSteps.length;
    return Math.round((completedSteps / totalSteps) * 100);
  }
}

export const incompleteTaskService = new IncompleteTaskService();
