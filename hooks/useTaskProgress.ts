/**
 * useTaskProgress Hook
 * 
 * Tracks task interactions, step completion, and data entry
 */

import { useEffect, useCallback, useRef } from 'react';
import { Task } from '../types/task';
import { taskProgressTracker } from '../services/taskProgressTracker';
import { incompleteTaskService } from '../services/incompleteTaskService';

interface UseTaskProgressOptions {
  taskId?: string;
  userId?: string;
  autoSave?: boolean;
  autoSaveInterval?: number; // milliseconds
}

interface UseTaskProgressResult {
  startTracking: () => Promise<void>;
  completeStep: (stepId: string) => Promise<void>;
  setCurrentStep: (stepId: string) => Promise<void>;
  saveProgressData: (data: Record<string, any>) => Promise<void>;
  stopTracking: (completed?: boolean) => Promise<void>;
  getProgress: () => Task | null;
}

/**
 * Hook to track task progress
 */
export function useTaskProgress(options: UseTaskProgressOptions = {}): UseTaskProgressResult {
  const {
    taskId,
    userId,
    autoSave = true,
    autoSaveInterval = 30000, // 30 seconds
  } = options;

  const taskRef = useRef<Task | null>(null);
  const isTrackingRef = useRef<boolean>(false);

  /**
   * Start tracking the task
   */
  const startTracking = useCallback(async () => {
    if (!taskId || !userId || isTrackingRef.current) {
      return;
    }

    try {
      await taskProgressTracker.startTracking(taskId, userId);
      isTrackingRef.current = true;
    } catch (error) {
      console.error('Failed to start tracking:', error);
    }
  }, [taskId, userId]);

  /**
   * Complete a step
   */
  const completeStep = useCallback(async (stepId: string) => {
    if (!taskId || !userId) {
      return;
    }

    try {
      await taskProgressTracker.completeStep(taskId, userId, stepId);
    } catch (error) {
      console.error('Failed to complete step:', error);
    }
  }, [taskId, userId]);

  /**
   * Set current step
   */
  const setCurrentStep = useCallback(async (stepId: string) => {
    if (!taskId || !userId) {
      return;
    }

    try {
      await taskProgressTracker.setCurrentStep(taskId, userId, stepId);
    } catch (error) {
      console.error('Failed to set current step:', error);
    }
  }, [taskId, userId]);

  /**
   * Save progress data
   */
  const saveProgressData = useCallback(async (data: Record<string, any>) => {
    if (!taskId || !userId) {
      return;
    }

    try {
      await taskProgressTracker.saveProgressData(taskId, userId, data);
    } catch (error) {
      console.error('Failed to save progress data:', error);
    }
  }, [taskId, userId]);

  /**
   * Stop tracking
   */
  const stopTracking = useCallback(async (completed: boolean = false) => {
    if (!taskId || !userId || !isTrackingRef.current) {
      return;
    }

    try {
      await taskProgressTracker.stopTracking(taskId, userId, completed);
      isTrackingRef.current = false;
    } catch (error) {
      console.error('Failed to stop tracking:', error);
    }
  }, [taskId, userId]);

  /**
   * Get current progress
   */
  const getProgress = useCallback((): Task | null => {
    return taskRef.current;
  }, []);

  // Auto-start tracking when taskId/userId changes
  useEffect(() => {
    if (taskId && userId) {
      startTracking();
    }

    return () => {
      if (isTrackingRef.current) {
        stopTracking(false);
      }
    };
  }, [taskId, userId, startTracking, stopTracking]);

  // Auto-save progress data periodically
  useEffect(() => {
    if (!autoSave || !taskId || !userId || !isTrackingRef.current) {
      return;
    }

    const interval = setInterval(() => {
      // Auto-save is handled by taskProgressTracker
      // This is just a placeholder for any additional auto-save logic
    }, autoSaveInterval);

    return () => clearInterval(interval);
  }, [autoSave, autoSaveInterval, taskId, userId]);

  // Load task progress on mount
  useEffect(() => {
    if (taskId && userId) {
      incompleteTaskService
        .getIncompleteTasksForUser(userId)
        .then((tasks) => {
          const task = tasks.find((t) => t.id === taskId);
          if (task) {
            taskRef.current = task;
          }
        })
        .catch((error) => {
          console.error('Failed to load task progress:', error);
        });
    }
  }, [taskId, userId]);

  // Save on unmount
  useEffect(() => {
    return () => {
      if (isTrackingRef.current && taskId && userId) {
        stopTracking(false);
      }
    };
  }, [taskId, userId, stopTracking]);

  return {
    startTracking,
    completeStep,
    setCurrentStep,
    saveProgressData,
    stopTracking,
    getProgress,
  };
}
