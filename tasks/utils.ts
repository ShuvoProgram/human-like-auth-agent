/**
 * Task utility functions for filtering and processing tasks
 */

import { Task } from '../types/task';

/**
 * Get tasks that are due today
 */
export function getTodayTasks(allTasks: Task[], currentDate?: Date): Task[] {
  const today = currentDate || new Date();
  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(today);
  todayEnd.setHours(23, 59, 59, 999);

  return allTasks.filter(task => {
    if (!task.dueDate) return false;
    
    const dueDate = task.dueDate instanceof Date 
      ? task.dueDate 
      : new Date(task.dueDate);
    
    return dueDate >= todayStart && dueDate <= todayEnd;
  });
}

/**
 * Get incomplete tasks (tasks that are not completed, approved, or cancelled)
 */
export function getIncompleteTasks(allTasks: Task[]): Task[] {
  const incompleteStatuses: string[] = ['PENDING', 'IN_REVIEW', 'EXECUTING'];
  
  return allTasks.filter(task => {
    // Check by status
    if (incompleteStatuses.includes(task.status)) {
      return true;
    }
    
    // Also check if task has progress marked as incomplete
    if (task.progress?.isIncomplete) {
      return true;
    }
    
    return false;
  });
}

/**
 * Get tasks by IDs
 */
export function getTasksByIds(allTasks: Task[], taskIds: string[]): Task[] {
  return allTasks.filter(task => taskIds.includes(task.id));
}

/**
 * Rank tasks for a user query (simple relevance scoring)
 */
export function rankTasksForUserQuery(
  allTasks: Task[],
  queryText: string
): Task[] {
  if (!queryText || queryText.trim() === '') {
    return allTasks;
  }

  const query = queryText.toLowerCase();
  const queryWords = query.split(/\s+/).filter(w => w.length > 2);

  const scoredTasks = allTasks.map(task => {
    let score = 0;

    // Title match
    const titleLower = task.title.toLowerCase();
    if (titleLower.includes(query)) {
      score += 10;
    }
    queryWords.forEach(word => {
      if (titleLower.includes(word)) {
        score += 3;
      }
    });

    // Description match
    const descLower = task.description.toLowerCase();
    if (descLower.includes(query)) {
      score += 5;
    }
    queryWords.forEach(word => {
      if (descLower.includes(word)) {
        score += 1;
      }
    });

    // Type match
    const typeLower = task.type.toLowerCase();
    if (typeLower.includes(query)) {
      score += 4;
    }

    return { task, score };
  });

  return scoredTasks
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(item => item.task);
}
