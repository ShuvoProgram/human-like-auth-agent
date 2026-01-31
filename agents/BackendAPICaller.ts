import { BaseAgent } from './BaseAgent';
import { AgentContext, AgentResult, APICallResult, Action } from './types';
import { RetryStrategy } from '../utils/RetryStrategy';
import { apiService } from '../services/apiService';

/**
 * Backend API Caller Agent
 * 
 * Executes secure API calls (mock or real).
 * Handles retries and error recovery.
 */
export class BackendAPICaller extends BaseAgent {
  private retryStrategy: RetryStrategy;

  constructor(memoryManager?: any) {
    super('BackendAPICaller', memoryManager);
    this.retryStrategy = new RetryStrategy({
      maxRetries: 3,
      initialDelay: 1000,
      maxDelay: 10000,
      backoffMultiplier: 2,
    });
  }

  /**
   * Execute API calls from action plan
   */
  async execute(context: AgentContext): Promise<AgentResult<APICallResult[]>> {
    this.log('Executing API calls');

    try {
      const planResult = context.previousResults?.plan as any;
      if (!planResult || !planResult.actions) {
        // No API calls needed
        return this.success([], {
          message: 'No API calls required',
        });
      }

      const actions = planResult.actions as Action[];
      const apiActions = actions.filter(action => action.type === 'CALL_API' || action.type === 'SUBMIT_FORM');

      if (apiActions.length === 0) {
        return this.success([], {
          message: 'No API actions in plan',
        });
      }

      const results: APICallResult[] = [];

      // Execute API calls (sequential for now, can be parallelized later)
      for (const action of apiActions) {
        const result = await this.executeAPICall(action, context);
        results.push(result);

        // Store result in memory
        await this.writeMemory(`api_result_${action.name}`, result, false);

        // If critical action failed and not retryable, stop execution
        if (!result.success && !action.retryable) {
          this.log(`Critical API call failed: ${action.name}`);
          break;
        }
      }

      return this.success(results, {
        totalCalls: apiActions.length,
        successfulCalls: results.filter(r => r.success).length,
        failedCalls: results.filter(r => !r.success).length,
      });
    } catch (error: any) {
      this.logError('API execution failed', error);
      return this.error(
        'API_EXECUTION_FAILED',
        `Failed to execute API calls: ${error.message}`,
        'network',
        true
      );
    }
  }

  /**
   * Execute a single API call with retry logic
   */
  private async executeAPICall(
    action: Action,
    context: AgentContext
  ): Promise<APICallResult> {
    const startTime = Date.now();
    let lastError: any = null;
    let retries = 0;

    const execute = async (): Promise<APICallResult> => {
      try {
        // Determine API endpoint and method based on action
        const apiCall = this.mapActionToAPICall(action, context);

        // Execute API call
        const response = await apiService.call(apiCall.endpoint, apiCall.method, apiCall.data);

        const duration = Date.now() - startTime;

        return {
          success: true,
          data: response,
          retries,
          duration,
          statusCode: 200,
        };
      } catch (error: any) {
        lastError = error;
        retries++;

        // Check if retryable
        if (!action.retryable || retries >= this.retryStrategy.getMaxRetries()) {
          const duration = Date.now() - startTime;
          return {
            success: false,
            data: null,
            error: error.message || 'API call failed',
            retries,
            duration,
            statusCode: error.statusCode || 500,
          };
        }

        // Wait before retry
        const delay = this.retryStrategy.getDelay(retries);
        await this.sleep(delay);

        // Retry
        return execute();
      }
    };

    return execute();
  }

  /**
   * Map action to API call configuration
   */
  private mapActionToAPICall(
    action: Action,
    context: AgentContext
  ): { endpoint: string; method: 'GET' | 'POST' | 'PUT' | 'DELETE'; data?: any } {
    const formState = context.currentFormState;
    const currentMode = context.currentMode;

    switch (action.type) {
      case 'SUBMIT_FORM':
        if (currentMode === 'register') {
          return {
            endpoint: '/api/auth/register',
            method: 'POST',
            data: {
              name: formState.name,
              email: formState.email,
              password: formState.password,
              gender: formState.gender,
              location: formState.location,
            },
          };
        } else {
          return {
            endpoint: '/api/auth/login',
            method: 'POST',
            data: {
              email: formState.email,
              password: formState.password,
            },
          };
        }

      case 'CALL_API':
        // Generic API call from action parameters
        return {
          endpoint: action.parameters.endpoint || '/api/unknown',
          method: (action.parameters.method as 'GET' | 'POST' | 'PUT' | 'DELETE') || 'POST',
          data: action.parameters.data,
        };

      default:
        throw new Error(`Unknown action type for API call: ${action.type}`);
    }
  }

  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
