import { MemoryEntry, MemoryQuery } from './types';

/**
 * Persistent Memory
 * 
 * localStorage-based persistence.
 * Stores: user preferences, past outcomes, behavior patterns.
 * Eviction: LRU with configurable max size (default 1MB).
 */
export class PersistentMemory {
  private storageKey = 'agent_persistent_memory';
  private maxSize: number; // bytes
  private accessOrderKey = 'agent_memory_access_order';

  constructor(maxSizeBytes: number = 1024 * 1024) { // 1MB default
    this.maxSize = maxSizeBytes;
  }

  /**
   * Check if localStorage is available
   */
  private isAvailable(): boolean {
    try {
      const test = '__localStorage_test__';
      localStorage.setItem(test, test);
      localStorage.removeItem(test);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get all entries from storage
   */
  private getAllEntries(): Map<string, MemoryEntry> {
    if (!this.isAvailable()) {
      return new Map();
    }

    try {
      const data = localStorage.getItem(this.storageKey);
      if (!data) {
        return new Map();
      }

      const parsed = JSON.parse(data);
      const entries = new Map<string, MemoryEntry>();

      for (const [key, value] of Object.entries(parsed)) {
        entries.set(key, value as MemoryEntry);
      }

      return entries;
    } catch (error) {
      console.error('[PersistentMemory] Failed to load entries:', error);
      return new Map();
    }
  }

  /**
   * Save all entries to storage
   */
  private saveAllEntries(entries: Map<string, MemoryEntry>): void {
    if (!this.isAvailable()) {
      return;
    }

    try {
      const obj: Record<string, MemoryEntry> = {};
      for (const [key, entry] of entries.entries()) {
        obj[key] = entry;
      }

      const data = JSON.stringify(obj);
      
      // Check size and evict if needed
      if (data.length > this.maxSize) {
        this.evictLRU(entries);
        // Re-serialize after eviction
        const obj2: Record<string, MemoryEntry> = {};
        for (const [key, entry] of entries.entries()) {
          obj2[key] = entry;
        }
        localStorage.setItem(this.storageKey, JSON.stringify(obj2));
      } else {
        localStorage.setItem(this.storageKey, data);
      }

      // Update access order
      this.updateAccessOrder(Array.from(entries.keys()));
    } catch (error) {
      console.error('[PersistentMemory] Failed to save entries:', error);
    }
  }

  /**
   * Add or update a memory entry
   */
  save(key: string, value: any): void {
    const entries = this.getAllEntries();
    const now = Date.now();
    const existing = entries.get(key);

    const entry: MemoryEntry = {
      key,
      value,
      timestamp: existing?.timestamp || now,
      persistent: true,
      accessCount: existing ? existing.accessCount + 1 : 0,
      lastAccessed: now,
    };

    entries.set(key, entry);
    this.saveAllEntries(entries);
  }

  /**
   * Get a memory entry
   */
  load(key: string): any | null {
    const entries = this.getAllEntries();
    const entry = entries.get(key);
    
    if (!entry) {
      return null;
    }

    // Update access metadata
    entry.accessCount++;
    entry.lastAccessed = Date.now();
    entries.set(key, entry);
    this.saveAllEntries(entries);

    return entry.value;
  }

  /**
   * Remove a memory entry
   */
  evict(key: string): boolean {
    const entries = this.getAllEntries();
    const removed = entries.delete(key);
    if (removed) {
      this.saveAllEntries(entries);
    }
    return removed;
  }

  /**
   * Get user preferences
   */
  getUserPreferences(): Record<string, any> {
    return this.load('user_preferences') || {};
  }

  /**
   * Save user preferences
   */
  saveUserPreferences(preferences: Record<string, any>): void {
    this.save('user_preferences', preferences);
  }

  /**
   * Get past outcomes
   */
  getPastOutcomes(): any[] {
    return this.load('past_outcomes') || [];
  }

  /**
   * Add past outcome
   */
  addPastOutcome(outcome: any): void {
    const outcomes = this.getPastOutcomes();
    outcomes.push({
      ...outcome,
      timestamp: Date.now(),
    });
    
    // Keep only last 100 outcomes
    if (outcomes.length > 100) {
      outcomes.shift();
    }

    this.save('past_outcomes', outcomes);
  }

  /**
   * Query entries
   */
  query(query: MemoryQuery): MemoryEntry[] {
    const entries = this.getAllEntries();
    const results: MemoryEntry[] = [];

    for (const entry of entries.values()) {
      // Filter by pattern
      if (query.pattern && !entry.key.includes(query.pattern)) {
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
   * Clear all entries
   */
  clear(): void {
    if (this.isAvailable()) {
      localStorage.removeItem(this.storageKey);
      localStorage.removeItem(this.accessOrderKey);
    }
  }

  /**
   * Get size in bytes
   */
  getSize(): number {
    if (!this.isAvailable()) {
      return 0;
    }

    const data = localStorage.getItem(this.storageKey);
    return data ? new Blob([data]).size : 0;
  }

  /**
   * Evict least recently used entries
   */
  private evictLRU(entries: Map<string, MemoryEntry>): void {
    const sorted = Array.from(entries.values()).sort((a, b) => 
      a.lastAccessed - b.lastAccessed
    );

    // Remove oldest 20% or at least 1
    const toRemove = Math.max(1, Math.floor(sorted.length * 0.2));
    for (let i = 0; i < toRemove; i++) {
      entries.delete(sorted[i].key);
    }
  }

  /**
   * Update access order tracking
   */
  private updateAccessOrder(keys: string[]): void {
    if (!this.isAvailable()) {
      return;
    }

    try {
      localStorage.setItem(this.accessOrderKey, JSON.stringify(keys));
    } catch (error) {
      // Ignore errors for access order
    }
  }
}
