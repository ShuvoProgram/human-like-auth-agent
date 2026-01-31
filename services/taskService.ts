/**
 * Task Service
 * 
 * Core service for task CRUD operations and role-based filtering
 */

import { Task, TaskStatus, TaskCreationRequest, TaskUpdateRequest, TaskFilter, TaskApprovalRequest, TaskExecutionResult, TaskProgress } from '../types/task';

// Lazy load tasks data
let tasksData: Task[] | null = null;

async function loadTasksData(): Promise<Task[]> {
  if (tasksData === null) {
    try {
      // @ts-ignore - JSON module imports may not have type declarations
      const tasksModule = await import('../mock/data/tasks.json');
      tasksData = (tasksModule.default || tasksModule) as Task[];
    } catch (error) {
      console.warn('Mock tasks file not found, using empty array');
      tasksData = [];
    }
  }
  return tasksData || [];
}

/**
 * Task Service class
 */
class TaskService {
  private tasks: Map<string, Task> = new Map();
  private initialized: boolean = false;

  /**
   * Initialize task service with mock data
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    
    const mockTasks = await loadTasksData();
    mockTasks.forEach(task => {
      // Convert date strings to Date objects
      const processedTask: Task = {
        ...task,
        createdAt: new Date(task.createdAt),
        updatedAt: new Date(task.updatedAt),
        dueDate: task.dueDate ? new Date(task.dueDate) : undefined,
        approvedAt: task.approvedAt ? new Date(task.approvedAt) : undefined,
        executedAt: task.executedAt ? new Date(task.executedAt) : undefined,
        completedAt: task.completedAt ? new Date(task.completedAt) : undefined,
        comments: task.comments?.map(c => ({
          ...c,
          timestamp: new Date(c.timestamp)
        })) || []
      };
      this.tasks.set(task.id, processedTask);
    });
    this.initialized = true;
  }

  /**
   * Create a new task
   */
  async createTask(request: TaskCreationRequest, createdBy?: string): Promise<Task> {
    await this.initialize();

    const task: Task = {
      id: `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: request.type,
      title: request.title,
      description: request.description,
      status: 'PENDING',
      priority: 50, // Default priority, will be recalculated
      createdBy: createdBy,
      dueDate: request.dueDate,
      relatedEntity: request.relatedEntity,
      requiredPermissions: request.businessLogic?.requiredPermissions || [],
      businessLogic: {
        rules: request.businessLogic?.rules || [],
        constraints: request.businessLogic?.constraints || [],
        requiredPermissions: request.businessLogic?.requiredPermissions || [],
        validationErrors: request.businessLogic?.validationErrors,
        dependencies: request.businessLogic?.dependencies,
        estimatedImpact: request.businessLogic?.estimatedImpact || 'medium'
      },
      executionPlan: request.executionPlan,
      createdAt: new Date(),
      updatedAt: new Date(),
      comments: []
    };

    this.tasks.set(task.id, task);
    return task;
  }

  /**
   * Get task by ID
   */
  async getTaskById(taskId: string): Promise<Task | null> {
    await this.initialize();
    return this.tasks.get(taskId) || null;
  }

  /**
   * Get tasks for a user filtered by role and permissions
   */
  async getTasksForUser(
    userId: string,
    roleIds: string[],
    permissions: string[],
    filter?: TaskFilter
  ): Promise<Task[]> {
    await this.initialize();

    let tasks = Array.from(this.tasks.values());

    // Filter by user assignment or creation
    if (filter?.assignedTo) {
      tasks = tasks.filter(t => t.assignedTo === filter.assignedTo);
    } else if (filter?.createdBy) {
      tasks = tasks.filter(t => t.createdBy === filter.createdBy);
    } else {
      // Show tasks assigned to user, created by user, or unassigned tasks user can handle
      tasks = tasks.filter(t => 
        t.assignedTo === userId || 
        t.createdBy === userId || 
        (!t.assignedTo && this.userCanHandleTask(t, permissions))
      );
    }

    // Filter by status
    if (filter?.status && filter.status.length > 0) {
      tasks = tasks.filter(t => filter.status!.includes(t.status));
    }

    // Filter by type
    if (filter?.type && filter.type.length > 0) {
      tasks = tasks.filter(t => filter.type!.includes(t.type));
    }

    // Filter by priority
    if (filter?.priority) {
      const priorityRanges = {
        high: [70, 100],
        medium: [40, 69],
        low: [0, 39]
      };
      const [min, max] = priorityRanges[filter.priority];
      tasks = tasks.filter(t => t.priority >= min && t.priority <= max);
    }

    // Filter by due date range
    if (filter?.dueDateFrom) {
      tasks = tasks.filter(t => t.dueDate && t.dueDate >= filter.dueDateFrom!);
    }
    if (filter?.dueDateTo) {
      tasks = tasks.filter(t => t.dueDate && t.dueDate <= filter.dueDateTo!);
    }

    // Search query
    if (filter?.searchQuery) {
      const query = filter.searchQuery.toLowerCase();
      tasks = tasks.filter(t => 
        t.title.toLowerCase().includes(query) ||
        t.description.toLowerCase().includes(query)
      );
    }

    return tasks;
  }

  /**
   * Check if user can handle a task based on permissions
   */
  private userCanHandleTask(task: Task, userPermissions: string[]): boolean {
    if (task.requiredPermissions.length === 0) return true;
    return task.requiredPermissions.some(perm => userPermissions.includes(perm));
  }

  /**
   * Update task status
   */
  async updateTaskStatus(taskId: string, status: TaskStatus, userId?: string): Promise<Task | null> {
    await this.initialize();
    const task = this.tasks.get(taskId);
    if (!task) return null;

    const updatedTask: Task = {
      ...task,
      status,
      updatedAt: new Date()
    };

    // Set approval metadata
    if (status === 'APPROVED' && userId) {
      updatedTask.approvedBy = userId;
      updatedTask.approvedAt = new Date();
    }

    // Set execution metadata
    if (status === 'EXECUTING' && userId) {
      updatedTask.executedAt = new Date();
    }

    // Set completion metadata
    if (status === 'COMPLETED') {
      updatedTask.completedAt = new Date();
    }

    this.tasks.set(taskId, updatedTask);
    return updatedTask;
  }

  /**
   * Update task
   */
  async updateTask(taskId: string, update: TaskUpdateRequest): Promise<Task | null> {
    await this.initialize();
    const task = this.tasks.get(taskId);
    if (!task) return null;

    const updatedTask: Task = {
      ...task,
      ...update,
      updatedAt: new Date()
    };

    if (update.executionPlan) {
      updatedTask.executionPlan = update.executionPlan;
    }

    if (update.comments) {
      updatedTask.comments = [...(task.comments || []), ...update.comments];
    }

    this.tasks.set(taskId, updatedTask);
    return updatedTask;
  }

  /**
   * Approve or reject a task
   */
  async approveTask(request: TaskApprovalRequest, userId: string): Promise<Task | null> {
    await this.initialize();
    const task = this.tasks.get(request.taskId);
    if (!task) return null;

    const newStatus: TaskStatus = request.approved ? 'APPROVED' : 'REJECTED';
    
    const updatedTask: Task = {
      ...task,
      status: newStatus,
      approvedBy: request.approved ? userId : undefined,
      approvedAt: request.approved ? new Date() : undefined,
      rejectionReason: !request.approved ? request.reason : undefined,
      updatedAt: new Date()
    };

    // Add comment if provided
    if (request.comments) {
      updatedTask.comments = [
        ...(task.comments || []),
        {
          id: `comment_${Date.now()}`,
          userId,
          userName: 'User', // Will be replaced with actual user name
          text: request.comments,
          timestamp: new Date()
        }
      ];
    }

    this.tasks.set(request.taskId, updatedTask);
    return updatedTask;
  }

  /**
   * Execute a task
   */
  async executeTask(taskId: string): Promise<TaskExecutionResult> {
    await this.initialize();
    const task = this.tasks.get(taskId);
    if (!task) {
      return {
        success: false,
        taskId,
        executionTime: 0,
        errors: ['Task not found']
      };
    }

    if (task.status !== 'APPROVED') {
      return {
        success: false,
        taskId,
        executionTime: 0,
        errors: [`Task must be APPROVED before execution. Current status: ${task.status}`]
      };
    }

    const startTime = Date.now();

    // Update status to executing
    await this.updateTaskStatus(taskId, 'EXECUTING');

    // Simulate execution (in real implementation, this would call APIs)
    const executionTime = Date.now() - startTime;

    // Update status to completed
    await this.updateTaskStatus(taskId, 'COMPLETED');

    return {
      success: true,
      taskId,
      executionTime,
      results: []
    };
  }

  /**
   * Delete a task
   */
  async deleteTask(taskId: string): Promise<boolean> {
    await this.initialize();
    return this.tasks.delete(taskId);
  }

  /**
   * Get all tasks (for admin purposes)
   */
  async getAllTasks(filter?: TaskFilter): Promise<Task[]> {
    await this.initialize();
    let tasks = Array.from(this.tasks.values());

    // Apply filters
    if (filter?.status && filter.status.length > 0) {
      tasks = tasks.filter(t => filter.status!.includes(t.status));
    }
    if (filter?.type && filter.type.length > 0) {
      tasks = tasks.filter(t => filter.type!.includes(t.type));
    }
    if (filter?.searchQuery) {
      const query = filter.searchQuery.toLowerCase();
      tasks = tasks.filter(t => 
        t.title.toLowerCase().includes(query) ||
        t.description.toLowerCase().includes(query)
      );
    }

    return tasks;
  }

  /**
   * Update task priority
   */
  async updateTaskPriority(taskId: string, priority: number): Promise<Task | null> {
    await this.initialize();
    const task = this.tasks.get(taskId);
    if (!task) return null;

    const updatedTask: Task = {
      ...task,
      priority: Math.max(0, Math.min(100, priority)), // Clamp between 0-100
      updatedAt: new Date()
    };

    this.tasks.set(taskId, updatedTask);
    return updatedTask;
  }

  /**
   * Get incomplete tasks for a user
   */
  async getIncompleteTasksForUser(userId: string): Promise<Task[]> {
    await this.initialize();
    
    const { incompleteTaskService } = await import('./incompleteTaskService');
    return await incompleteTaskService.getIncompleteTasksForUser(userId);
  }

  /**
   * Update task progress
   */
  async updateTaskProgress(taskId: string, progress: TaskProgress): Promise<Task | null> {
    await this.initialize();
    const task = this.tasks.get(taskId);
    if (!task) return null;

    const updatedTask: Task = {
      ...task,
      progress,
      updatedAt: new Date()
    };

    this.tasks.set(taskId, updatedTask);
    return updatedTask;
  }

  /**
   * Mark task as in progress
   */
  async markTaskInProgress(taskId: string, userId: string): Promise<Task | null> {
    await this.initialize();
    const task = this.tasks.get(taskId);
    if (!task) return null;

    const progress: TaskProgress = {
      userId,
      startedAt: task.progress?.startedAt || new Date(),
      lastActivityAt: new Date(),
      completedSteps: task.progress?.completedSteps || [],
      currentStep: task.progress?.currentStep,
      progressData: task.progress?.progressData || {},
      isIncomplete: true,
    };

    const updatedTask: Task = {
      ...task,
      progress,
      updatedAt: new Date()
    };

    this.tasks.set(taskId, updatedTask);
    return updatedTask;
  }
}

export const taskService = new TaskService();
