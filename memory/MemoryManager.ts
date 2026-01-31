import { SessionMemory } from './SessionMemory';
import { PersistentMemory } from './PersistentMemory';
import { MemoryQuery, MemoryEntry } from './types';

/**
 * Memory Manager
 * 
 * Orchestrates short-term and long-term memory.
 * Provides unified interface to agents.
 * Read/write strategy: Write-through for critical data, write-back for preferences.
 */
export class MemoryManager {
  private sessionMemory: SessionMemory;
  private persistentMemory: PersistentMemory;

  constructor() {
    this.sessionMemory = new SessionMemory();
    this.persistentMemory = new PersistentMemory();
  }

  /**
   * Read from memory (checks session first, then persistent)
   */
  async read(key: string): Promise<any> {
    // Check session memory first
    const sessionValue = this.sessionMemory.get(key);
    if (sessionValue !== null) {
      return sessionValue;
    }

    // Check persistent memory
    const persistentValue = this.persistentMemory.load(key);
    if (persistentValue !== null) {
      // Also cache in session for faster access
      this.sessionMemory.add(key, persistentValue, true);
      return persistentValue;
    }

    return null;
  }

  /**
   * Write to memory
   * 
   * @param key Memory key
   * @param value Value to store
   * @param persistent If true, also writes to persistent memory (write-through)
   */
  async write(key: string, value: any, persistent: boolean = false): Promise<void> {
    // Always write to session memory
    this.sessionMemory.add(key, value, persistent);

    // Write-through for persistent data
    if (persistent) {
      this.persistentMemory.save(key, value);
    }
  }

  /**
   * Query memory
   */
  async query(query: MemoryQuery): Promise<any[]> {
    const results: MemoryEntry[] = [];

    // Query session memory
    const sessionResults = this.sessionMemory.query(query);
    results.push(...sessionResults);

    // Query persistent memory (if not filtering by persistent flag)
    if (query.persistent !== false) {
      const persistentResults = this.persistentMemory.query({
        ...query,
        persistent: true,
      });
      results.push(...persistentResults);
    }

    // Deduplicate by key (session takes precedence)
    const seen = new Set<string>();
    const unique: MemoryEntry[] = [];

    for (const entry of results) {
      if (!seen.has(entry.key)) {
        seen.add(entry.key);
        unique.push(entry);
      }
    }

    // Sort by last accessed
    unique.sort((a, b) => b.lastAccessed - a.lastAccessed);

    return unique.map(e => e.value);
  }

  /**
   * Get conversation history
   */
  getConversationHistory(): Array<{ role: string; parts: any[] }> {
    return this.sessionMemory.getConversationHistory();
  }

  /**
   * Add message to conversation history
   */
  addMessage(role: string, parts: any[]): void {
    this.sessionMemory.addMessage(role, parts);
  }

  /**
   * Get current context
   */
  getContext(): Record<string, any> {
    return this.sessionMemory.getContext();
  }

  /**
   * Update context
   */
  updateContext(updates: Record<string, any>): void {
    this.sessionMemory.updateContext(updates);
  }

  /**
   * Get user preferences (from persistent memory)
   */
  getUserPreferences(): Record<string, any> {
    return this.persistentMemory.getUserPreferences();
  }

  /**
   * Save user preferences (write-through)
   */
  saveUserPreferences(preferences: Record<string, any>): void {
    this.persistentMemory.saveUserPreferences(preferences);
    this.sessionMemory.add('user_preferences', preferences, true);
  }

  /**
   * Get past outcomes
   */
  getPastOutcomes(): any[] {
    return this.persistentMemory.getPastOutcomes();
  }

  /**
   * Add past outcome
   */
  addPastOutcome(outcome: any): void {
    this.persistentMemory.addPastOutcome(outcome);
  }

  /**
   * Clear session memory (keeps persistent)
   */
  clearSession(): void {
    this.sessionMemory.clear();
  }

  /**
   * Clear all memory (session + persistent)
   */
  clearAll(): void {
    this.sessionMemory.clearAll();
    this.persistentMemory.clear();
  }

  /**
   * Get memory statistics
   */
  getStats(): {
    sessionSize: number;
    persistentSize: number;
    totalSize: number;
  } {
    return {
      sessionSize: this.sessionMemory.size(),
      persistentSize: this.persistentMemory.getSize(),
      totalSize: this.sessionMemory.size() + this.persistentMemory.getSize(),
    };
  }

  /**
   * Save task to memory
   */
  async saveTask(task: any): Promise<void> {
    await this.write(`task_${task.id}`, task, true);
    
    // Also maintain a list of user tasks
    const userTasks = await this.getUserTasks(task.assignedTo || task.createdBy || 'all');
    if (!userTasks.find((t: any) => t.id === task.id)) {
      userTasks.push(task);
      await this.write(`user_tasks_${task.assignedTo || task.createdBy || 'all'}`, userTasks, true);
    }
  }

  /**
   * Get user's tasks from memory
   */
  async getUserTasks(userId: string): Promise<any[]> {
    const tasks = await this.read(`user_tasks_${userId}`);
    if (Array.isArray(tasks)) {
      return tasks;
    }
    
    // Fallback: query all tasks
    const allTasks = await this.query({
      pattern: 'task_',
      persistent: true,
    });
    
    return allTasks.filter((task: any) => 
      task && (task.assignedTo === userId || task.createdBy === userId)
    );
  }

  /**
   * Get task execution history
   */
  async getTaskHistory(userId?: string, limit: number = 50): Promise<any[]> {
    const history = await this.query({
      pattern: 'task_execution_',
      persistent: true,
      limit,
    });

    // Filter by user if provided
    if (userId) {
      return history.filter((entry: any) => 
        entry && entry.userId === userId
      );
    }

    return history;
  }

  /**
   * Get task by ID from memory
   */
  async getTask(taskId: string): Promise<any | null> {
    return await this.read(`task_${taskId}`);
  }

  /**
   * Update task in memory
   */
  async updateTask(taskId: string, updates: any): Promise<void> {
    const task = await this.getTask(taskId);
    if (task) {
      const updatedTask = { ...task, ...updates, updatedAt: new Date() };
      await this.saveTask(updatedTask);
    }
  }

  /**
   * Save incomplete task to persistent memory
   */
  async saveIncompleteTask(userId: string, task: any): Promise<void> {
    // Save individual incomplete task
    await this.write(`incomplete_task_${userId}_${task.id}`, task, true);
    
    // Update incomplete tasks list
    const incompleteTasks = await this.getIncompleteTasks(userId);
    const existingIndex = incompleteTasks.findIndex((t: any) => t.id === task.id);
    
    if (existingIndex >= 0) {
      incompleteTasks[existingIndex] = task;
    } else {
      incompleteTasks.push(task);
    }
    
    await this.write(`incomplete_tasks_${userId}`, incompleteTasks, true);
  }

  /**
   * Get incomplete tasks for a user
   */
  async getIncompleteTasks(userId: string): Promise<any[]> {
    const incompleteTasks = await this.read(`incomplete_tasks_${userId}`);
    if (Array.isArray(incompleteTasks)) {
      return incompleteTasks;
    }
    
    // Fallback: query all incomplete tasks
    const allTasks = await this.query({
      pattern: `incomplete_task_${userId}_`,
      persistent: true,
    });
    
    return allTasks;
  }

  /**
   * Clear incomplete task (remove from incomplete list)
   */
  async clearIncompleteTask(userId: string, taskId: string): Promise<void> {
    // Remove from list
    const incompleteTasks = await this.getIncompleteTasks(userId);
    const filtered = incompleteTasks.filter((t: any) => t.id !== taskId);
    await this.write(`incomplete_tasks_${userId}`, filtered, true);
    
    // Remove individual task entry
    await this.persistentMemory.evict(`incomplete_task_${userId}_${taskId}`);
  }
}
