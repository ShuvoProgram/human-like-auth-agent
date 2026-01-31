import { MemoryEntry, MemoryQuery } from './types';

/**
 * Session Memory
 * 
 * In-memory store for current session.
 * Stores: conversation history, current context, temporary state.
 * Eviction: Cleared on page refresh or explicit reset.
 */
export class SessionMemory {
  private store: Map<string, MemoryEntry>;
  private maxSize: number;

  constructor(maxSize: number = 1000) {
    this.store = new Map();
    this.maxSize = maxSize;
  }

  /**
   * Add or update a memory entry
   */
  add(key: string, value: any, persistent: boolean = false): void {
    const now = Date.now();
    const existing = this.store.get(key);

    const entry: MemoryEntry = {
      key,
      value,
      timestamp: existing?.timestamp || now,
      persistent,
      accessCount: existing ? existing.accessCount + 1 : 0,
      lastAccessed: now,
    };

    this.store.set(key, entry);

    // Evict oldest non-persistent entries if over limit
    if (this.store.size > this.maxSize) {
      this.evictOldest();
    }
  }

  /**
   * Get a memory entry
   */
  get(key: string): any | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }

    // Update access metadata
    entry.accessCount++;
    entry.lastAccessed = Date.now();

    return entry.value;
  }

  /**
   * Check if key exists
   */
  has(key: string): boolean {
    return this.store.has(key);
  }

  /**
   * Remove a memory entry
   */
  remove(key: string): boolean {
    return this.store.delete(key);
  }

  /**
   * Get all entries matching query
   */
  query(query: MemoryQuery): MemoryEntry[] {
    const results: MemoryEntry[] = [];

    for (const entry of this.store.values()) {
      // Filter by pattern
      if (query.pattern && !entry.key.includes(query.pattern)) {
        continue;
      }

      // Filter by persistent flag
      if (query.persistent !== undefined && entry.persistent !== query.persistent) {
        continue;
      }

      // Filter by timestamp
      if (query.since && entry.timestamp < query.since) {
        continue;
      }

      results.push(entry);
    }

    // Sort by last accessed (most recent first)
    results.sort((a, b) => b.lastAccessed - a.lastAccessed);

    // Apply limit
    if (query.limit) {
      return results.slice(0, query.limit);
    }

    return results;
  }

  /**
   * Get conversation history
   */
  getConversationHistory(): Array<{ role: string; parts: any[] }> {
    const historyEntry = this.get('conversation_history');
    return historyEntry || [];
  }

  /**
   * Add message to conversation history
   */
  addMessage(role: string, parts: any[]): void {
    const history = this.getConversationHistory();
    history.push({ role, parts });
    this.add('conversation_history', history, false);
  }

  /**
   * Get current context
   */
  getContext(): Record<string, any> {
    const contextEntry = this.get('current_context');
    return contextEntry || {};
  }

  /**
   * Update context
   */
  updateContext(updates: Record<string, any>): void {
    const context = this.getContext();
    const newContext = { ...context, ...updates };
    this.add('current_context', newContext, false);
  }

  /**
   * Clear all non-persistent entries
   */
  clear(): void {
    const persistentEntries = new Map<string, MemoryEntry>();
    
    for (const [key, entry] of this.store.entries()) {
      if (entry.persistent) {
        persistentEntries.set(key, entry);
      }
    }

    this.store = persistentEntries;
  }

  /**
   * Clear all entries (including persistent)
   */
  clearAll(): void {
    this.store.clear();
  }

  /**
   * Get size
   */
  size(): number {
    return this.store.size;
  }

  /**
   * Evict oldest non-persistent entries
   */
  private evictOldest(): void {
    const nonPersistent: MemoryEntry[] = [];
    
    for (const entry of this.store.values()) {
      if (!entry.persistent) {
        nonPersistent.push(entry);
      }
    }

    // Sort by last accessed (oldest first)
    nonPersistent.sort((a, b) => a.lastAccessed - b.lastAccessed);

    // Remove oldest 10% or at least 1
    const toRemove = Math.max(1, Math.floor(nonPersistent.length * 0.1));
    for (let i = 0; i < toRemove; i++) {
      this.store.delete(nonPersistent[i].key);
    }
  }
}
