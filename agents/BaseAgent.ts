import { AgentContext, AgentResult, AgentError } from './types';
import { MemoryManager } from '../memory/MemoryManager';

/**
 * Abstract base class for all agents in the pipeline
 * Provides common functionality: error handling, logging, memory access
 */
export abstract class BaseAgent {
  protected agentName: string;
  protected memoryManager?: MemoryManager;

  constructor(agentName: string, memoryManager?: MemoryManager) {
    this.agentName = agentName;
    this.memoryManager = memoryManager;
  }

  /**
   * Main execution method - must be implemented by each agent
   */
  abstract execute(context: AgentContext): Promise<AgentResult>;

  /**
   * Log agent activity (can be extended for production logging)
   */
  protected log(message: string, data?: any): void {
    console.log(`[${this.agentName}] ${message}`, data || '');
  }

  /**
   * Log errors
   */
  protected logError(message: string, error: any): void {
    console.error(`[${this.agentName}] ERROR: ${message}`, error);
  }

  /**
   * Create a success result
   */
  protected success<T>(data: T, metadata?: Record<string, any>): AgentResult<T> {
    return {
      success: true,
      data,
      metadata,
    };
  }

  /**
   * Create an error result
   */
  protected error(
    code: string,
    message: string,
    category: AgentError['category'] = 'system',
    retryable: boolean = false,
    details?: Record<string, any>
  ): AgentResult {
    return {
      success: false,
      data: null,
      error: {
        code,
        message,
        category,
        retryable,
        details,
      },
    };
  }

  /**
   * Read from memory (if available)
   */
  protected async readMemory(key: string): Promise<any> {
    if (!this.memoryManager) {
      return null;
    }
    try {
      return await this.memoryManager.read(key);
    } catch (error) {
      this.logError(`Failed to read memory key: ${key}`, error);
      return null;
    }
  }

  /**
   * Write to memory (if available)
   */
  protected async writeMemory(key: string, value: any, persistent: boolean = false): Promise<void> {
    if (!this.memoryManager) {
      return;
    }
    try {
      await this.memoryManager.write(key, value, persistent);
    } catch (error) {
      this.logError(`Failed to write memory key: ${key}`, error);
    }
  }

  /**
   * Query memory (if available)
   */
  protected async queryMemory(query: string): Promise<any[]> {
    if (!this.memoryManager) {
      return [];
    }
    try {
      return await this.memoryManager.query(query);
    } catch (error) {
      this.logError(`Failed to query memory: ${query}`, error);
      return [];
    }
  }

  /**
   * Validate context has required fields
   */
  protected validateContext(context: AgentContext, requiredFields: string[]): boolean {
    for (const field of requiredFields) {
      if (!(field in context)) {
        this.logError(`Missing required context field: ${field}`, context);
        return false;
      }
    }
    return true;
  }

  /**
   * Get agent name
   */
  getName(): string {
    return this.agentName;
  }
}
