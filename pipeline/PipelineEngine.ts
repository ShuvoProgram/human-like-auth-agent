import { IntentClassifier } from '../agents/IntentClassifier';
import { BusinessLogicAnalyzer } from '../agents/BusinessLogicAnalyzer';
import { TaskCreationAgent } from '../agents/TaskCreationAgent';
import { ActionPlanner } from '../agents/ActionPlanner';
import { TaskExecutionAgent } from '../agents/TaskExecutionAgent';
import { BackendAPICaller } from '../agents/BackendAPICaller';
import { AgentContext, PipelineResult, PipelineStage } from '../agents/types';
import { EventStream } from './EventStream';
import { PipelineContext } from './PipelineContext';
import { MemoryManager } from '../memory/MemoryManager';
import { ErrorHandler } from '../utils/ErrorHandler';
import { DashboardUpdate } from './types';
import { getTodayTasks, getIncompleteTasks } from '../tasks/utils';

/**
 * Pipeline Engine
 * 
 * Orchestrates agent execution in sequence.
 * Handles data flow between stages.
 * Manages error propagation and recovery.
 */
export class PipelineEngine {
  private intentClassifier: IntentClassifier;
  private businessAnalyzer: BusinessLogicAnalyzer;
  private taskCreationAgent: TaskCreationAgent;
  private actionPlanner: ActionPlanner;
  private taskExecutionAgent: TaskExecutionAgent;
  private apiCaller: BackendAPICaller;
  private eventStream: EventStream;
  private memoryManager: MemoryManager;

  constructor(memoryManager?: MemoryManager, eventStream?: EventStream) {
    this.memoryManager = memoryManager || new MemoryManager();
    this.eventStream = eventStream || new EventStream();
    
    // Initialize agents with memory manager
    this.intentClassifier = new IntentClassifier(this.memoryManager);
    this.businessAnalyzer = new BusinessLogicAnalyzer(this.memoryManager);
    this.taskCreationAgent = new TaskCreationAgent(this.memoryManager);
    this.actionPlanner = new ActionPlanner(this.memoryManager);
    this.taskExecutionAgent = new TaskExecutionAgent(this.memoryManager);
    this.apiCaller = new BackendAPICaller(this.memoryManager);
  }

  /**
   * Execute the full pipeline
   */
  async execute(context: AgentContext): Promise<PipelineResult> {
    const startTime = Date.now();
    const pipelineId = context.pipelineId || `pipeline_${Date.now()}`;
    const pipelineContext = new PipelineContext({ ...context, pipelineId });

    try {
      // Stage 1: Intent Classification
      this.eventStream.emit('intent-classified', { status: 'starting' }, pipelineId);
      pipelineContext.setCurrentStage('classifying');
      
      const intentResult = await this.intentClassifier.execute(pipelineContext.getContext());
      if (!intentResult.success) {
        return this.createErrorResult(pipelineContext, 'classifying', intentResult.error!, startTime);
      }
      
      pipelineContext.addResult('intent', intentResult.data);
      this.eventStream.emit('intent-classified', { intent: intentResult.data }, pipelineId);

      // Stage 2: Business Logic Analysis
      this.eventStream.emit('analyzing', { status: 'starting' }, pipelineId);
      pipelineContext.setCurrentStage('analyzing');
      
      const analysisResult = await this.businessAnalyzer.execute(pipelineContext.getContext());
      if (!analysisResult.success) {
        return this.createErrorResult(pipelineContext, 'analyzing', analysisResult.error!, startTime);
      }
      
      pipelineContext.addResult('analysis', analysisResult.data);
      this.eventStream.emit('analyzing', { analysis: analysisResult.data }, pipelineId);

      // Stage 2.5: Task Creation (if CREATE_TASK_INTENT)
      const intent = intentResult.data;
      let taskCreationResult = null;
      if (intent.intent === 'CREATE_TASK_INTENT') {
        this.eventStream.emit('task-creating', { status: 'starting' }, pipelineId);
        pipelineContext.setCurrentStage('analyzing'); // Keep same stage
        
        const taskResult = await this.taskCreationAgent.execute(pipelineContext.getContext());
        if (taskResult.success && taskResult.data) {
          taskCreationResult = taskResult.data;
          pipelineContext.addResult('task', taskCreationResult);
          this.eventStream.emit('task-creating', { task: taskCreationResult }, pipelineId);
        }
        // Don't fail pipeline if task creation fails - let it continue
      }

      // Stage 3: Action Planning
      this.eventStream.emit('planning', { status: 'starting' }, pipelineId);
      pipelineContext.setCurrentStage('planning');
      
      const planResult = await this.actionPlanner.execute(pipelineContext.getContext());
      if (!planResult.success) {
        return this.createErrorResult(pipelineContext, 'planning', planResult.error!, startTime);
      }
      
      pipelineContext.addResult('plan', planResult.data);
      this.eventStream.emit('planning', { plan: planResult.data }, pipelineId);

      // Stage 3.5: Task Execution (if EXECUTE_TASK_INTENT)
      let taskExecutionResult = null;
      if (intent.intent === 'EXECUTE_TASK_INTENT') {
        this.eventStream.emit('task-executing', { status: 'starting' }, pipelineId);
        pipelineContext.setCurrentStage('executing');
        
        const execResult = await this.taskExecutionAgent.execute(pipelineContext.getContext());
        if (execResult.success && execResult.data) {
          taskExecutionResult = execResult.data;
          pipelineContext.addResult('taskExecution', taskExecutionResult);
          this.eventStream.emit('task-executing', { result: taskExecutionResult }, pipelineId);
        }
        // Don't fail pipeline if task execution fails - let it continue
      }

      // Stage 4: API Execution (if needed)
      const actions = planResult.data.actions || [];
      const hasAPIActions = actions.some((a: any) => a.type === 'CALL_API' || a.type === 'SUBMIT_FORM');
      
      let apiResults = null;
      if (hasAPIActions) {
        this.eventStream.emit('executing', { status: 'starting' }, pipelineId);
        pipelineContext.setCurrentStage('executing');
        
        const apiResult = await this.apiCaller.execute(pipelineContext.getContext());
        if (apiResult.success) {
          apiResults = apiResult.data;
          pipelineContext.addResult('apiResults', apiResults);
        }
        // Don't fail pipeline if API calls fail - let UI handle it
        this.eventStream.emit('executing', { results: apiResults }, pipelineId);
      }

      // Complete
      pipelineContext.setCurrentStage('complete');
      const duration = Date.now() - startTime;

      // Generate dashboard update for task-related intents
      const dashboardUpdate = await this.generateDashboardUpdate(
        intentResult.data,
        context
      );

      const result: PipelineResult = {
        success: true,
        stage: 'complete',
        results: {
          intent: intentResult.data,
          analysis: analysisResult.data,
          plan: planResult.data,
          apiResults: apiResults || undefined,
          task: taskCreationResult || undefined,
          taskExecution: taskExecutionResult || undefined,
        },
        finalActions: actions,
        duration,
        dashboardUpdate,
      };

      this.eventStream.emit('complete', { result }, pipelineId);

      // Store in memory
      await this.memoryManager.write(`pipeline_result_${pipelineId}`, result, false);

      return result;
    } catch (error: any) {
      const agentError = ErrorHandler.createError(error, 'Pipeline execution');
      return this.createErrorResult(pipelineContext, pipelineContext.getCurrentStage(), agentError, startTime);
    }
  }

  /**
   * Create error result
   */
  private createErrorResult(
    context: PipelineContext,
    stage: PipelineStage,
    error: any,
    startTime: number
  ): PipelineResult {
    context.setCurrentStage('error');
    context.addError(stage, error);
    
    const duration = Date.now() - startTime;
    
    const result: PipelineResult = {
      success: false,
      stage: 'error',
      results: {},
      finalActions: [],
      error,
      duration,
    };

    this.eventStream.emit('error', { error, stage }, context.getPipelineId());

    return result;
  }

  /**
   * Get event stream (for subscriptions)
   */
  getEventStream(): EventStream {
    return this.eventStream;
  }

  /**
   * Get memory manager
   */
  getMemoryManager(): MemoryManager {
    return this.memoryManager;
  }

  /**
   * Generate dashboard update based on intent
   */
  private async generateDashboardUpdate(
    intent: any,
    context: AgentContext
  ): Promise<DashboardUpdate | undefined> {
    const intentType = intent?.intent;

    // Handle task viewing intents
    if (intentType === 'VIEW_TASKS_INTENT' || intentType === 'REVIEW_TASK_INTENT') {
      try {
        // Load tasks data dynamically
        const tasksModule = await import('../mock/data/tasks.json');
        const allTasks = (tasksModule.default || tasksModule) as any[];

        // Check user query for specific filters
        const userInput = context.userInput?.toLowerCase() || '';

        // Check if asking for today's tasks
        if (userInput.includes('today') || userInput.includes('due today')) {
          const todayTasks = getTodayTasks(allTasks);
          return {
            todayTasks: todayTasks.map(t => t.id),
          };
        }

        // Check if asking for incomplete tasks
        if (userInput.includes('incomplete') || userInput.includes('pending') || 
            userInput.includes('not done') || userInput.includes('unfinished')) {
          const incompleteTasks = getIncompleteTasks(allTasks);
          return {
            incompleteTasks: incompleteTasks.map(t => t.id),
          };
        }

        // Default: show both today and incomplete
        const todayTasks = getTodayTasks(allTasks);
        const incompleteTasks = getIncompleteTasks(allTasks);
        return {
          todayTasks: todayTasks.map(t => t.id),
          incompleteTasks: incompleteTasks.map(t => t.id),
        };
      } catch (error) {
        console.warn('[PipelineEngine] Failed to load tasks for dashboard update:', error);
        return undefined;
      }
    }

    return undefined;
  }
}
