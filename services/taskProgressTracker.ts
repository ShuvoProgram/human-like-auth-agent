/**
 * Task Progress Tracker
 * 
 * Monitors user interactions with tasks and tracks progress
 */

import { Task, TaskProgress } from '../types/task';
import { incompleteTaskService } from './incompleteTaskService';
import { MemoryManager } from '../memory/MemoryManager';

interface ProgressUpdate {
  stepId?: string;
  stepCompleted?: boolean;
  data?: Record<string, any>;
  currentStep?: string;
}

/**
 * Task Progress Tracker
 * 
 * Tracks user interactions and progress on tasks
 */
class TaskProgressTracker {
  private memoryManager: MemoryManager;
  private activeTasks: Map<string, { taskId: string; userId: string; lastSave: number }> = new Map();
  private autoSaveInterval: number = 30000; // 30 seconds
  private autoSaveTimer?: NodeJS.Timeout;

  constructor(memoryManager?: MemoryManager) {
    this.memoryManager = memoryManager || new MemoryManager();
    this.startAutoSave();
  }

  /**
   * Start tracking a task (when user opens/clicks on it)
   */
  async startTracking(taskId: string, userId: string): Promise<void> {
    // Mark task as in progress
    await incompleteTaskService.markTaskInProgress(taskId, userId);

    // Track active task
    this.activeTasks.set(`${userId}_${taskId}`, {
      taskId,
      userId,
      lastSave: Date.now(),
    });
  }

  /**
   * Update progress for a task
   */
  async updateProgress(
    taskId: string,
    userId: string,
    update: ProgressUpdate
  ): Promise<void> {
    // Get current task
    const task = await incompleteTaskService.getIncompleteTasksForUser(userId);
    const currentTask = task.find(t => t.id === taskId);
    
    if (!currentTask) {
      // Task not found in incomplete, try to get from service
      const taskFromService = await incompleteTaskService.resumeTask(taskId, userId);
      if (!taskFromService) {
        return;
      }
    }

    // Build progress update
    const progressUpdate: Partial<TaskProgress> = {
      lastActivityAt: new Date(),
    };

    if (update.stepId && update.stepCompleted) {
      // Mark step as completed
      const currentProgress = currentTask?.progress;
      const completedSteps = currentProgress?.completedSteps || [];
      if (!completedSteps.includes(update.stepId)) {
        progressUpdate.completedSteps = [...completedSteps, update.stepId];
      }
    }

    if (update.currentStep) {
      progressUpdate.currentStep = update.currentStep;
    }

    if (update.data) {
      progressUpdate.progressData = {
        ...(currentTask?.progress?.progressData || {}),
        ...update.data,
      };
    }

    // Update progress
    await incompleteTaskService.updateTaskProgress(taskId, userId, progressUpdate);

    // Update last save time
    const key = `${userId}_${taskId}`;
    if (this.activeTasks.has(key)) {
      this.activeTasks.set(key, {
        taskId,
        userId,
        lastSave: Date.now(),
      });
    }
  }

  /**
   * Mark step as completed
   */
  async completeStep(taskId: string, userId: string, stepId: string): Promise<void> {
    await this.updateProgress(taskId, userId, {
      stepId,
      stepCompleted: true,
    });
  }

  /**
   * Update current step
   */
  async setCurrentStep(taskId: string, userId: string, stepId: string): Promise<void> {
    await this.updateProgress(taskId, userId, {
      currentStep: stepId,
    });
  }

  /**
   * Save progress data (form data, etc.)
   */
  async saveProgressData(
    taskId: string,
    userId: string,
    data: Record<string, any>
  ): Promise<void> {
    await this.updateProgress(taskId, userId, {
      data,
    });
  }

  /**
   * Stop tracking a task (when user completes or navigates away)
   */
  async stopTracking(taskId: string, userId: string, completed: boolean = false): Promise<void> {
    // Save final state
    await this.saveTaskState(taskId, userId);

    // Remove from active tasks
    this.activeTasks.delete(`${userId}_${taskId}`);

    // If completed, mark as complete
    if (completed) {
      await incompleteTaskService.markTaskComplete(taskId, userId);
    }
  }

  /**
   * Save all active task states (called on logout/navigation)
   */
  async saveAllActiveTasks(): Promise<void> {
    const promises: Promise<void>[] = [];
    
    for (const [key, { taskId, userId }] of this.activeTasks.entries()) {
      promises.push(this.saveTaskState(taskId, userId));
    }

    await Promise.all(promises);
  }

  /**
   * Save task state to persistent memory
   */
  private async saveTaskState(taskId: string, userId: string): Promise<void> {
    try {
      // Get task from service
      const { taskService } = await import('./taskService');
      const task = await taskService.getTaskById(taskId);
      
      if (task && task.progress?.isIncomplete) {
        await incompleteTaskService.saveIncompleteTaskState(task, userId);
      }
    } catch (error) {
      console.error(`Failed to save task state for ${taskId}:`, error);
    }
  }

  /**
   * Start auto-save timer
   */
  private startAutoSave(): void {
    if (this.autoSaveTimer) {
      clearInterval(this.autoSaveTimer);
    }

    this.autoSaveTimer = setInterval(() => {
      this.saveAllActiveTasks();
    }, this.autoSaveInterval);
  }

  /**
   * Stop auto-save timer
   */
  stopAutoSave(): void {
    if (this.autoSaveTimer) {
      clearInterval(this.autoSaveTimer);
      this.autoSaveTimer = undefined;
    }
  }

  /**
   * Get active tasks for a user
   */
  getActiveTasks(userId: string): string[] {
    const tasks: string[] = [];
    for (const [key, { taskId, userId: taskUserId }] of this.activeTasks.entries()) {
      if (taskUserId === userId) {
        tasks.push(taskId);
      }
    }
    return tasks;
  }

  /**
   * Cleanup (call on logout)
   */
  async cleanup(userId?: string): Promise<void> {
    if (userId) {
      // Save all tasks for this user
      const userTasks = this.getActiveTasks(userId);
      for (const taskId of userTasks) {
        await this.saveTaskState(taskId, userId);
        this.activeTasks.delete(`${userId}_${taskId}`);
      }
    } else {
      // Save all active tasks
      await this.saveAllActiveTasks();
      this.activeTasks.clear();
    }
  }
}

// Singleton instance
let trackerInstance: TaskProgressTracker | null = null;

export function getTaskProgressTracker(memoryManager?: MemoryManager): TaskProgressTracker {
  if (!trackerInstance) {
    trackerInstance = new TaskProgressTracker(memoryManager);
  }
  return trackerInstance;
}

export const taskProgressTracker = getTaskProgressTracker();
