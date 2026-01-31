/**
 * Unified Retry Strategy
 * 
 * Implements simplified retry logic: immediately switch API keys on 429 rate limit errors.
 * Since there's only one model, we don't need to iterate through models.
 */

import { ApiKeyManager } from './apiKeyManager';
import { ModelManager } from './modelManager';

/**
 * Execute a function with automatic API key rotation on rate limit errors
 * 
 * Strategy:
 * 1. Try the single model with current API key
 * 2. If 429 rate limit error → immediately mark key as rate-limited and switch to next API key
 * 3. Continue until success or all keys exhausted
 * 4. Throw error when all keys exhausted
 */
export async function executeWithModelAndKeyRotation<T>(
  fn: (apiKey: string, modelName: string) => Promise<T>,
  apiKeyManager: ApiKeyManager,
  modelManager: ModelManager,
  context?: string
): Promise<T> {
  const totalKeys = apiKeyManager.getTotalKeys();
  const modelName = modelManager.getCurrentModel(); // Get the single model
  
  let lastError: any = null;
  let attempt = 0;
  const triedKeys = new Set<string>(); // Track keys we've tried in this cycle
  const maxTotalAttempts = totalKeys * 10; // Prevent infinite loops (10 cycles max)

  const logPrefix = context ? `[RetryStrategy:${context}]` : '[RetryStrategy]';

  // Continue until we succeed or exhaust all keys
  while (attempt < maxTotalAttempts) {
    // Get all currently available keys (not rate-limited)
    let availableKeys = apiKeyManager.getAvailableKeys();
    
    // Filter out keys that have been tried in this cycle
    const keysToTry = availableKeys.filter(key => !triedKeys.has(key));
    
    // If no keys to try, check if we should reset
    if (keysToTry.length === 0) {
      if (availableKeys.length === 0) {
        // All keys are rate-limited, check if ApiKeyManager will reset them
        if (!apiKeyManager.hasAvailableKeys()) {
          console.warn(`${logPrefix} All keys are rate-limited and no keys available`);
          break;
        }
        // Keys were reset by ApiKeyManager, clear our tracking and retry
        triedKeys.clear();
        availableKeys = apiKeyManager.getAvailableKeys();
        continue;
      } else {
        // All available keys have been tried, reset tracking
        console.log(`${logPrefix} All available keys tried, resetting tracking and retrying...`);
        triedKeys.clear();
        continue;
      }
    }

    // Try each available key that hasn't been tried
    for (const apiKey of keysToTry) {
      attempt++;
      const keyIndex = availableKeys.indexOf(apiKey) + 1;
      
      console.log(`${logPrefix} Attempt ${attempt}/${totalKeys}: Trying API key ${keyIndex}/${availableKeys.length} with model '${modelName}'...`);
      
      try {
        const result = await fn(apiKey, modelName);
        
        // Success - log if we switched keys
        if (triedKeys.size > 0 || keyIndex > 1) {
          console.log(`${logPrefix} ✓ Success after switching to API key ${keyIndex}/${availableKeys.length}`);
        }
        
        return result;
      } catch (error: any) {
        lastError = error;
        
        // Check if this is a rate limit error
        if (ApiKeyManager.isRateLimitError(error)) {
          // Immediately mark key as rate-limited and switch to next key
          apiKeyManager.markKeyAsRateLimited(apiKey);
          triedKeys.add(apiKey);
          
          console.warn(`${logPrefix} ⚠ Rate limit 429 detected on API key ${keyIndex}/${availableKeys.length} - immediately switching to next key`);
          
          // Continue to next available key
          continue;
        } else {
          // Non-rate-limit error, don't retry - throw immediately
          console.error(`${logPrefix} ✗ Non-rate-limit error on API key ${keyIndex}, aborting retry:`, error.message);
          throw error;
        }
      }
    }
  }

  // All retries exhausted
  console.error(`${logPrefix} ✗ All retry attempts exhausted after ${attempt} attempts (max: ${maxTotalAttempts})`);
  throw new Error(
    `All retry attempts exhausted (${attempt} attempts): ${lastError?.message || 'Unknown error'}`
  );
}
