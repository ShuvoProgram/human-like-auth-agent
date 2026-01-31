/**
 * API Key Manager
 * 
 * Manages multiple Gemini API keys with automatic failover when rate limits are encountered.
 * Supports comma-separated keys in environment variables.
 */

export class ApiKeyManager {
  private static instance: ApiKeyManager;
  private keys: string[] = [];
  private rateLimitedKeys: Set<string> = new Set();
  private currentKeyIndex: number = 0;

  private constructor() {
    this.loadKeys();
  }

  /**
   * Get singleton instance
   */
  static getInstance(): ApiKeyManager {
    if (!ApiKeyManager.instance) {
      ApiKeyManager.instance = new ApiKeyManager();
    }
    return ApiKeyManager.instance;
  }

  /**
   * Load API keys from environment variables
   */
  private loadKeys(): void {
    let keyString: string | undefined;

    // Try multiple ways to get API key
    if (typeof process !== 'undefined' && process.env?.API_KEY) {
      keyString = process.env.API_KEY;
    }
    // @ts-ignore - Vite environment variable
    if (!keyString && typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) {
      // @ts-ignore
      keyString = import.meta.env.VITE_GEMINI_API_KEY;
    }

    if (!keyString) {
      throw new Error('Gemini API key not found. Set VITE_GEMINI_API_KEY or API_KEY environment variable.');
    }

    // Parse comma-separated keys
    this.keys = keyString
      .split(',')
      .map(key => key.trim())
      .filter(key => key.length > 0);

    if (this.keys.length === 0) {
      throw new Error('No valid API keys found. Provide at least one key.');
    }

    console.log(`[ApiKeyManager] Loaded ${this.keys.length} API key(s)`);
  }

  /**
   * Get the next available API key
   * Returns the first non-rate-limited key, cycling through available keys
   */
  getNextAvailableKey(): string {
    if (this.keys.length === 0) {
      throw new Error('No API keys available.');
    }

    // If all keys are rate-limited, reset and try again (no cooldown per user requirement)
    if (this.rateLimitedKeys.size >= this.keys.length) {
      console.warn('[ApiKeyManager] All keys are rate-limited. Resetting and retrying...');
      this.resetRateLimitedKeys();
    }

    // Find next available key
    let attempts = 0;
    while (attempts < this.keys.length) {
      const key = this.keys[this.currentKeyIndex];
      
      // Move to next key for next call
      this.currentKeyIndex = (this.currentKeyIndex + 1) % this.keys.length;

      // If this key is not rate-limited, return it
      if (!this.rateLimitedKeys.has(key)) {
        return key;
      }

      attempts++;
    }

    // Fallback: return first key if somehow all are rate-limited
    console.warn('[ApiKeyManager] All keys appear rate-limited, returning first key as fallback');
    return this.keys[0];
  }

  /**
   * Mark a key as rate-limited
   */
  markKeyAsRateLimited(key: string): void {
    if (this.keys.includes(key)) {
      this.rateLimitedKeys.add(key);
      console.warn(`[ApiKeyManager] Key marked as rate-limited (${this.rateLimitedKeys.size}/${this.keys.length} keys rate-limited)`);
    }
  }

  /**
   * Check if there are any available keys
   */
  hasAvailableKeys(): boolean {
    return this.rateLimitedKeys.size < this.keys.length;
  }

  /**
   * Reset all rate-limited keys (for recovery)
   */
  resetRateLimitedKeys(): void {
    const count = this.rateLimitedKeys.size;
    this.rateLimitedKeys.clear();
    console.log(`[ApiKeyManager] Reset ${count} rate-limited key(s)`);
  }

  /**
   * Get total number of keys
   */
  getTotalKeys(): number {
    return this.keys.length;
  }

  /**
   * Get number of rate-limited keys
   */
  getRateLimitedCount(): number {
    return this.rateLimitedKeys.size;
  }

  /**
   * Get all available (non-rate-limited) keys
   */
  getAvailableKeys(): string[] {
    return this.keys.filter(key => !this.rateLimitedKeys.has(key));
  }

  /**
   * Check if an error is a rate limit error
   * Handles various error structures from Google GenAI SDK and HTTP responses
   */
  static isRateLimitError(error: any): boolean {
    // Check HTTP status code (most common)
    if (error.statusCode === 429 || error.status === 429) {
      return true;
    }

    // Check error name/constructor (for SDK error classes like RateLimitError)
    const errorName = error.name || error.constructor?.name || '';
    if (errorName.toLowerCase().includes('ratelimit') || errorName === 'RateLimitError') {
      return true;
    }

    // Check error message for rate limit indicators
    const errorMessage = (error.message || error.toString() || '').toLowerCase();
    const rateLimitIndicators = [
      'rate limit',
      'rate_limit',
      'quota',
      'too many requests',
      '429',
      'resource exhausted',
      'quota exceeded',
    ];

    if (rateLimitIndicators.some(indicator => errorMessage.includes(indicator))) {
      return true;
    }

    // Check error code
    if (error.code === 'RATE_LIMIT_EXCEEDED' || error.code === '429') {
      return true;
    }

    // Check response data
    if (error.response?.status === 429) {
      return true;
    }

    // Check Gemini API specific error structure
    if (error.response?.data?.error?.status === 'RESOURCE_EXHAUSTED') {
      return true;
    }

    // Check nested error structures
    if (error.cause && this.isRateLimitError(error.cause)) {
      return true;
    }

    return false;
  }
}
