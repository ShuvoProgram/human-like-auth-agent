/**
 * Dashboard Adapter
 * 
 * Converts agent messages and pipeline results into dashboard state
 */

import { DashboardState, DashboardUpdate } from '../pipeline/types';
import { DashboardTaskSummary } from '../pipeline/types';
import { Task } from '../types/task';
import { getTasksByIds } from '../tasks/utils';

/**
 * Convert task to dashboard summary
 */
function taskToSummary(task: Task): DashboardTaskSummary {
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    dueDate: task.dueDate instanceof Date 
      ? task.dueDate.toISOString() 
      : task.dueDate?.toString(),
    priority: task.priority,
    type: task.type,
    description: task.description,
  };
}

/**
 * Extract dashboard update from pipeline result
 */
export function extractDashboardUpdate(pipelineResult: any): DashboardUpdate | null {
  return pipelineResult?.dashboardUpdate || null;
}

/**
 * Build dashboard state from update and all tasks
 */
export function buildDashboardState(
  update: DashboardUpdate,
  allTasks: Task[],
  currentState?: DashboardState
): DashboardState {
  const state: DashboardState = currentState || {
    sections: {},
    lastUpdatedAt: Date.now(),
  };

  // Update today tasks
  if (update.todayTasks !== undefined) {
    if (update.todayTasks.length === 0) {
      state.sections.today = [];
    } else {
      const tasks = getTasksByIds(allTasks, update.todayTasks);
      state.sections.today = tasks.map(taskToSummary);
    }
  }

  // Update incomplete tasks
  if (update.incompleteTasks !== undefined) {
    if (update.incompleteTasks.length === 0) {
      state.sections.incomplete = [];
    } else {
      const tasks = getTasksByIds(allTasks, update.incompleteTasks);
      state.sections.incomplete = tasks.map(taskToSummary);
    }
  }

  // Update insights
  if (update.insights !== undefined) {
    state.sections.insights = update.insights;
  }

  // Clear sections if requested
  if (update.clearSections) {
    update.clearSections.forEach(section => {
      if (section === 'today') delete state.sections.today;
      if (section === 'incomplete') delete state.sections.incomplete;
      if (section === 'insights') delete state.sections.insights;
      if (section === 'history') delete state.sections.history;
    });
  }

  state.lastUpdatedAt = Date.now();
  return state;
}

/**
 * Merge dashboard state updates
 */
export function mergeDashboardState(
  currentState: DashboardState,
  newUpdate: DashboardUpdate,
  allTasks: Task[]
): DashboardState {
  return buildDashboardState(newUpdate, allTasks, currentState);
}
