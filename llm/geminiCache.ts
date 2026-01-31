/**
 * Gemini Response Cache
 * 
 * Caches Gemini API responses in browser localStorage to optimize token usage.
 * Uses normalized prompt keys and TTL-based expiration.
 */

const CACHE_STORAGE_KEY = 'gemini_cache_v1';
const DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 100;

export interface GeminiCacheEntry {
  key: string;
  promptHash: string;
  response: any;
  createdAt: number;
  expiresAt: number;
}

export interface GeminiRequest {
  userMessage: string;
  systemInstruction?: string;
  history?: Array<{ role: string; parts: any[] }>;
  tools?: any[];
  taskIds?: string[];
  [key: string]: any;
}

/**
 * Normalize prompt text for consistent caching
 */
function normalizePrompt(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ') // Normalize whitespace
    .replace(/[^\w\s]/g, '') // Remove punctuation
    .substring(0, 500); // Limit length
}

/**
 * Simple hash function for prompt keys
 */
function computeHash(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36);
}

/**
 * Create a cache key from a Gemini request
 */
export function makePromptKey(request: GeminiRequest): string {
  const parts: string[] = [];

  // Normalize user message
  if (request.userMessage) {
    parts.push(`msg:${normalizePrompt(request.userMessage)}`);
  }

  // Include system instruction (normalized)
  if (request.systemInstruction) {
    parts.push(`sys:${normalizePrompt(request.systemInstruction)}`);
  }

  // Include task IDs if present (for task-related queries)
  if (request.taskIds && request.taskIds.length > 0) {
    parts.push(`tasks:${request.taskIds.sort().join(',')}`);
  }

  // Include tools signature (just names, not full definitions)
  if (request.tools && request.tools.length > 0) {
    const toolNames = request.tools
      .map((t: any) => t.name || t.functionDeclarations?.[0]?.name || '')
      .filter(Boolean)
      .sort()
      .join(',');
    if (toolNames) {
      parts.push(`tools:${toolNames}`);
    }
  }

  // Include history length (not full history to keep key small)
  if (request.history && request.history.length > 0) {
    parts.push(`hist:${request.history.length}`);
  }

  const keyString = parts.join('|');
  return computeHash(keyString);
}

/**
 * Get cached response if available and not expired
 */
export function getCachedResponse(promptKey: string): any | null {
  try {
    const cacheData = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!cacheData) {
      return null;
    }

    const cache: Record<string, GeminiCacheEntry> = JSON.parse(cacheData);
    const entry = cache[promptKey];

    if (!entry) {
      return null;
    }

    // Check expiration
    if (Date.now() > entry.expiresAt) {
      // Remove expired entry
      delete cache[promptKey];
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache));
      return null;
    }

    return entry.response;
  } catch (error) {
    console.warn('[GeminiCache] Error reading cache:', error);
    return null;
  }
}

/**
 * Set cached response with TTL
 */
export function setCachedResponse(
  promptKey: string,
  response: any,
  ttlMs: number = DEFAULT_TTL_MS
): void {
  try {
    const cacheData = localStorage.getItem(CACHE_STORAGE_KEY);
    const cache: Record<string, GeminiCacheEntry> = cacheData 
      ? JSON.parse(cacheData) 
      : {};

    const now = Date.now();
    const entry: GeminiCacheEntry = {
      key: promptKey,
      promptHash: promptKey, // Using key as hash for simplicity
      response,
      createdAt: now,
      expiresAt: now + ttlMs,
    };

    cache[promptKey] = entry;

    // Prune old entries if cache is too large
    const entries = Object.keys(cache);
    if (entries.length > MAX_CACHE_ENTRIES) {
      pruneExpiredEntries();
      
      // If still too large, remove oldest entries
      const remainingEntries = Object.keys(cache);
      if (remainingEntries.length > MAX_CACHE_ENTRIES) {
        const sortedEntries = remainingEntries
          .map(key => ({ key, createdAt: cache[key].createdAt }))
          .sort((a, b) => a.createdAt - b.createdAt);
        
        const toRemove = sortedEntries.slice(0, remainingEntries.length - MAX_CACHE_ENTRIES);
        toRemove.forEach(({ key }) => delete cache[key]);
      }
    }

    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn('[GeminiCache] Error writing cache:', error);
    // If storage quota exceeded, clear old entries and retry
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      pruneExpiredEntries();
      try {
        const cacheData = localStorage.getItem(CACHE_STORAGE_KEY);
        const cache: Record<string, GeminiCacheEntry> = cacheData 
          ? JSON.parse(cacheData) 
          : {};
        cache[promptKey] = {
          key: promptKey,
          promptHash: promptKey,
          response,
          createdAt: Date.now(),
          expiresAt: Date.now() + ttlMs,
        };
        localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache));
      } catch (retryError) {
        console.error('[GeminiCache] Failed to write cache after cleanup:', retryError);
      }
    }
  }
}

/**
 * Prune expired entries from cache
 */
export function pruneExpiredEntries(): void {
  try {
    const cacheData = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!cacheData) {
      return;
    }

    const cache: Record<string, GeminiCacheEntry> = JSON.parse(cacheData);
    const now = Date.now();
    let pruned = false;

    for (const key in cache) {
      if (now > cache[key].expiresAt) {
        delete cache[key];
        pruned = true;
      }
    }

    if (pruned) {
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache));
    }
  } catch (error) {
    console.warn('[GeminiCache] Error pruning cache:', error);
  }
}

/**
 * Clear all cache entries
 */
export function clearCache(): void {
  try {
    localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch (error) {
    console.warn('[GeminiCache] Error clearing cache:', error);
  }
}

/**
 * Get cache statistics
 */
export function getCacheStats(): {
  totalEntries: number;
  expiredEntries: number;
  validEntries: number;
  oldestEntry: number | null;
  newestEntry: number | null;
} {
  try {
    const cacheData = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!cacheData) {
      return {
        totalEntries: 0,
        expiredEntries: 0,
        validEntries: 0,
        oldestEntry: null,
        newestEntry: null,
      };
    }

    const cache: Record<string, GeminiCacheEntry> = JSON.parse(cacheData);
    const now = Date.now();
    let expiredCount = 0;
    let oldest: number | null = null;
    let newest: number | null = null;

    for (const key in cache) {
      const entry = cache[key];
      if (now > entry.expiresAt) {
        expiredCount++;
      }
      if (oldest === null || entry.createdAt < oldest) {
        oldest = entry.createdAt;
      }
      if (newest === null || entry.createdAt > newest) {
        newest = entry.createdAt;
      }
    }

    return {
      totalEntries: Object.keys(cache).length,
      expiredEntries: expiredCount,
      validEntries: Object.keys(cache).length - expiredCount,
      oldestEntry: oldest,
      newestEntry: newest,
    };
  } catch (error) {
    console.warn('[GeminiCache] Error getting cache stats:', error);
    return {
      totalEntries: 0,
      expiredEntries: 0,
      validEntries: 0,
      oldestEntry: null,
      newestEntry: null,
    };
  }
}
