/**
 * useTaskLoader Hook
 * 
 * Loads and prioritizes tasks after user login
 */

import { useState, useEffect, useCallback } from 'react';
import { Task, TaskFilter } from '../types/task';
import { taskService } from '../services/taskService';
import { prioritizeTasks } from '../services/taskPriorityEngine';
import { incompleteTaskService } from '../services/incompleteTaskService';

interface UseTaskLoaderOptions {
  userId?: string;
  roleIds?: string[];
  permissions?: string[];
  department?: string;
  autoRefresh?: boolean;
  refreshInterval?: number; // milliseconds
}

interface UseTaskLoaderResult {
  tasks: Task[];
  incompleteTasks: Task[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  filter: (filter: TaskFilter) => Promise<void>;
  currentFilter: TaskFilter | null;
}

/**
 * Hook to load and manage tasks for a user
 */
export function useTaskLoader(options: UseTaskLoaderOptions = {}): UseTaskLoaderResult {
  const {
    userId,
    roleIds = [],
    permissions = [],
    department,
    autoRefresh = false,
    refreshInterval = 30000, // 30 seconds
  } = options;

  const [tasks, setTasks] = useState<Task[]>([]);
  const [incompleteTasks, setIncompleteTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [currentFilter, setCurrentFilter] = useState<TaskFilter | null>(null);

  /**
   * Load tasks from service
   */
  const loadTasks = useCallback(async (filter?: TaskFilter) => {
    if (!userId || roleIds.length === 0) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Initialize task service
      await taskService.initialize();

      // Get tasks for user
      const userTasks = await taskService.getTasksForUser(
        userId,
        roleIds,
        permissions,
        filter || undefined
      );

      // Load incomplete tasks separately
      let incomplete: Task[] = [];
      try {
        incomplete = await incompleteTaskService.getIncompleteTasksForUser(userId);
        // Prioritize incomplete tasks (they should appear first)
        incomplete = prioritizeTasks(incomplete, roleIds, permissions, department);
      } catch (err: any) {
        console.error('Failed to load incomplete tasks:', err);
      }

      // Filter out incomplete tasks from regular tasks to avoid duplicates
      const incompleteTaskIds = new Set(incomplete.map(t => t.id));
      const regularTasks = userTasks.filter(t => !incompleteTaskIds.has(t.id));

      // Prioritize regular tasks
      const prioritized = prioritizeTasks(
        regularTasks,
        roleIds,
        permissions,
        department
      );

      setTasks(prioritized);
      setIncompleteTasks(incomplete);
      if (filter) {
        setCurrentFilter(filter);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load tasks');
      console.error('Task loading error:', err);
    } finally {
      setLoading(false);
    }
  }, [userId, roleIds, permissions, department]);

  /**
   * Refresh tasks
   */
  const refresh = useCallback(async () => {
    await loadTasks(currentFilter || undefined);
  }, [loadTasks, currentFilter]);

  /**
   * Filter tasks
   */
  const filter = useCallback(async (filter: TaskFilter) => {
    await loadTasks(filter);
  }, [loadTasks]);

  // Initial load
  useEffect(() => {
    if (userId && roleIds.length > 0) {
      loadTasks();
    }
  }, [userId, roleIds.length]); // Only depend on userId and roleIds length

  // Auto-refresh
  useEffect(() => {
    if (!autoRefresh || !userId || roleIds.length === 0) {
      return;
    }

    const interval = setInterval(() => {
      refresh();
    }, refreshInterval);

    return () => clearInterval(interval);
  }, [autoRefresh, refreshInterval, userId, roleIds.length, refresh]);

  return {
    tasks,
    incompleteTasks,
    loading,
    error,
    refresh,
    filter,
    currentFilter,
  };
}
