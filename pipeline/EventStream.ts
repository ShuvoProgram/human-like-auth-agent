import { PipelineEvent, PipelineEventType, EventHandler } from './types';

/**
 * Event Streaming System
 * 
 * Simulates streaming with chunked responses.
 * Emits events for optimistic UI updates.
 */
export class EventStream {
  private subscribers: Map<string, EventHandler>;
  private eventHistory: PipelineEvent[];
  private maxHistorySize: number;

  constructor(maxHistorySize: number = 100) {
    this.subscribers = new Map();
    this.eventHistory = [];
    this.maxHistorySize = maxHistorySize;
  }

  /**
   * Subscribe to events
   */
  subscribe(handler: EventHandler): string {
    const id = `sub_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    this.subscribers.set(id, handler);
    return id;
  }

  /**
   * Unsubscribe from events
   */
  unsubscribe(id: string): void {
    this.subscribers.delete(id);
  }

  /**
   * Emit an event to all subscribers
   */
  emit(type: PipelineEventType, data: any, pipelineId: string = 'default'): void {
    const event: PipelineEvent = {
      type,
      data,
      timestamp: Date.now(),
      pipelineId,
    };

    // Add to history
    this.eventHistory.push(event);
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }

    // Notify all subscribers
    for (const handler of this.subscribers.values()) {
      try {
        handler(event);
      } catch (error) {
        console.error('[EventStream] Error in event handler:', error);
      }
    }
  }

  /**
   * Simulate streaming by emitting chunks
   */
  async streamChunks(
    data: string,
    pipelineId: string,
    chunkSize: number = 10,
    delay: number = 50
  ): Promise<void> {
    const chunks = this.chunkString(data, chunkSize);
    
    for (let i = 0; i < chunks.length; i++) {
      this.emit('streaming-chunk', {
        chunk: chunks[i],
        index: i,
        total: chunks.length,
        isComplete: i === chunks.length - 1,
      }, pipelineId);

      // Wait before next chunk (except for last)
      if (i < chunks.length - 1) {
        await this.sleep(delay);
      }
    }
  }

  /**
   * Split string into chunks
   */
  private chunkString(str: string, size: number): string[] {
    const chunks: string[] = [];
    for (let i = 0; i < str.length; i += size) {
      chunks.push(str.slice(i, i + size));
    }
    return chunks;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get event history
   */
  getHistory(limit?: number): PipelineEvent[] {
    if (limit) {
      return this.eventHistory.slice(-limit);
    }
    return [...this.eventHistory];
  }

  /**
   * Clear event history
   */
  clearHistory(): void {
    this.eventHistory = [];
  }

  /**
   * Get subscriber count
   */
  getSubscriberCount(): number {
    return this.subscribers.size;
  }
}
