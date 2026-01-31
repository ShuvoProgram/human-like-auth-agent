/**
 * Memory management types
 */

export interface MemoryEntry {
  key: string;
  value: any;
  timestamp: number;
  persistent: boolean;
  accessCount: number;
  lastAccessed: number;
}

export interface MemoryQuery {
  pattern?: string;
  persistent?: boolean;
  since?: number; // timestamp
  limit?: number;
}
