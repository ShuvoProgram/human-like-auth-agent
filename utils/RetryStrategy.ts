/**
 * Retry Strategy Utility
 * 
 * Implements exponential backoff and configurable retry logic.
 */

export interface RetryConfig {
  maxRetries: number;
  initialDelay: number; // milliseconds
  maxDelay: number; // milliseconds
  backoffMultiplier: number;
}

export class RetryStrategy {
  private config: RetryConfig;

  constructor(config: Partial<RetryConfig> = {}) {
    this.config = {
      maxRetries: config.maxRetries ?? 3,
      initialDelay: config.initialDelay ?? 1000,
      maxDelay: config.maxDelay ?? 10000,
      backoffMultiplier: config.backoffMultiplier ?? 2,
    };
  }

  /**
   * Get delay for a specific retry attempt
   */
  getDelay(retryAttempt: number): number {
    const delay = this.config.initialDelay * Math.pow(this.config.backoffMultiplier, retryAttempt - 1);
    return Math.min(delay, this.config.maxDelay);
  }

  /**
   * Get maximum number of retries
   */
  getMaxRetries(): number {
    return this.config.maxRetries;
  }

  /**
   * Check if should retry based on attempt number
   */
  shouldRetry(attempt: number): boolean {
    return attempt <= this.config.maxRetries;
  }

  /**
   * Execute a function with retry logic
   */
  async executeWithRetry<T>(
    fn: () => Promise<T>,
    onRetry?: (attempt: number, error: any) => void
  ): Promise<T> {
    let lastError: any;
    
    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        
        if (onRetry) {
          onRetry(attempt, error);
        }

        if (attempt < this.config.maxRetries) {
          const delay = this.getDelay(attempt);
          await this.sleep(delay);
        }
      }
    }

    throw lastError;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
