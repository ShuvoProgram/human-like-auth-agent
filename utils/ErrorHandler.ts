import { AgentError } from '../agents/types';
import { ApiKeyManager } from '../services/apiKeyManager';

/**
 * Error Handler Utility
 * 
 * Centralized error handling with categorization and user-friendly messages.
 */

export type ErrorCategory = 'network' | 'validation' | 'business_logic' | 'system' | 'rate_limit';

export interface ErrorDetails {
  code: string;
  message: string;
  userMessage: string;
  category: ErrorCategory;
  retryable: boolean;
  statusCode?: number;
}

/**
 * Error Handler class
 */
export class ErrorHandler {
  /**
   * Create a standardized error from various error types
   */
  static createError(
    error: any,
    context?: string
  ): AgentError {
    // Rate limit errors (check first, as they're a specific type of API error)
    if (ApiKeyManager.isRateLimitError(error)) {
      return {
        code: 'RATE_LIMIT_ERROR',
        message: error.message || 'API rate limit exceeded',
        category: 'rate_limit',
        retryable: true,
        details: { context, originalError: error, statusCode: error.statusCode || error.status || 429 },
      };
    }

    // Network errors
    if (error.code === 'NETWORK_ERROR' || error.message?.includes('fetch')) {
      return {
        code: 'NETWORK_ERROR',
        message: error.message || 'Network request failed',
        category: 'network',
        retryable: true,
        details: { context, originalError: error },
      };
    }

    // Validation errors
    if (error.code === 'VALIDATION_ERROR' || error.message?.includes('validation')) {
      return {
        code: 'VALIDATION_ERROR',
        message: error.message || 'Validation failed',
        category: 'validation',
        retryable: false,
        details: { context, originalError: error },
      };
    }

    // Business logic errors
    if (error.code === 'BUSINESS_LOGIC_ERROR' || error.message?.includes('business')) {
      return {
        code: 'BUSINESS_LOGIC_ERROR',
        message: error.message || 'Business rule violation',
        category: 'business_logic',
        retryable: false,
        details: { context, originalError: error },
      };
    }

    // API errors
    if (error.statusCode || error.response) {
      const statusCode = error.statusCode || error.response?.status;
      
      // Special handling for 429 (rate limit) even if not caught above
      if (statusCode === 429) {
        return {
          code: 'RATE_LIMIT_ERROR',
          message: error.message || 'API rate limit exceeded',
          category: 'rate_limit',
          retryable: true,
          details: { context, statusCode, originalError: error },
        };
      }
      
      return {
        code: `API_ERROR_${statusCode}`,
        message: error.message || `API request failed with status ${statusCode}`,
        category: statusCode >= 500 ? 'network' : 'validation',
        retryable: statusCode >= 500,
        details: { context, statusCode, originalError: error },
      };
    }

    // Default system error
    return {
      code: 'SYSTEM_ERROR',
      message: error.message || 'An unexpected error occurred',
      category: 'system',
      retryable: false,
      details: { context, originalError: error },
    };
  }

  /**
   * Get user-friendly error message
   */
  static getUserMessage(error: AgentError): string {
    const messages: Record<string, string> = {
      NETWORK_ERROR: 'Connection problem. Please check your internet and try again.',
      VALIDATION_ERROR: 'Please check your input and try again.',
      BUSINESS_LOGIC_ERROR: 'This action cannot be completed. Please check the requirements.',
      RATE_LIMIT_ERROR: 'Service is busy. Please try again in a moment.',
      API_ERROR_400: 'Invalid request. Please check your input.',
      API_ERROR_401: 'Authentication failed. Please sign in again.',
      API_ERROR_403: 'You don\'t have permission to perform this action.',
      API_ERROR_404: 'The requested resource was not found.',
      API_ERROR_429: 'Too many requests. Please try again in a moment.',
      API_ERROR_500: 'Server error. Please try again later.',
      SYSTEM_ERROR: 'Something went wrong. Please try again or contact support.',
    };

    return messages[error.code] || error.message || 'An error occurred. Please try again.';
  }

  /**
   * Check if error is retryable
   */
  static isRetryable(error: AgentError): boolean {
    return error.retryable;
  }

  /**
   * Log error with context
   */
  static logError(error: AgentError, context?: Record<string, any>): void {
    console.error(`[ErrorHandler] ${error.code}: ${error.message}`, {
      category: error.category,
      retryable: error.retryable,
      context,
      details: error.details,
    });
  }
}
