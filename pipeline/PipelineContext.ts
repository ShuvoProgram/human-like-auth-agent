import { AgentContext, PipelineStage } from '../agents/types';

/**
 * Pipeline Context
 * 
 * Maintains state across pipeline execution.
 * Tracks execution history.
 */
export class PipelineContext {
  private context: AgentContext;
  private executionHistory: Array<{
    stage: string;
    timestamp: number;
    result?: any;
    error?: any;
  }>;
  private currentStage: PipelineStage;

  constructor(initialContext: AgentContext) {
    this.context = { ...initialContext };
    this.executionHistory = [];
    this.currentStage = 'idle';
  }

  /**
   * Get current context
   */
  getContext(): AgentContext {
    return { ...this.context };
  }

  /**
   * Update context
   */
  updateContext(updates: Partial<AgentContext>): void {
    this.context = { ...this.context, ...updates };
  }

  /**
   * Add previous result to context
   */
  addResult(stage: string, result: any): void {
    this.context.previousResults = {
      ...this.context.previousResults,
      [stage]: result,
    };

    this.executionHistory.push({
      stage,
      timestamp: Date.now(),
      result,
    });
  }

  /**
   * Add error to history
   */
  addError(stage: string, error: any): void {
    this.executionHistory.push({
      stage,
      timestamp: Date.now(),
      error,
    });
  }

  /**
   * Get execution history
   */
  getExecutionHistory(): Array<{
    stage: string;
    timestamp: number;
    result?: any;
    error?: any;
  }> {
    return [...this.executionHistory];
  }

  /**
   * Get current stage
   */
  getCurrentStage(): PipelineStage {
    return this.currentStage;
  }

  /**
   * Set current stage
   */
  setCurrentStage(stage: PipelineStage): void {
    this.currentStage = stage;
  }

  /**
   * Get pipeline ID
   */
  getPipelineId(): string {
    return this.context.pipelineId;
  }
}
