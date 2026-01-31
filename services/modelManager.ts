/**
 * Model Manager
 * 
 * Manages Gemini model configuration.
 * Provides the configured model for API calls.
 */

export class ModelManager {
  private static instance: ModelManager;
  private models: string[] = ['gemini-2.5-flash-lite'];
  private currentModelIndex: number = 0;

  private constructor() {
    console.log(`[ModelManager] Loaded ${this.models.length} model(s): ${this.models.join(', ')}`);
  }

  /**
   * Get singleton instance
   */
  static getInstance(): ModelManager {
    if (!ModelManager.instance) {
      ModelManager.instance = new ModelManager();
    }
    return ModelManager.instance;
  }

  /**
   * Get the next model, cycling through the list
   */
  getNextModel(): string {
    if (this.models.length === 0) {
      throw new Error('No models available.');
    }

    const model = this.models[this.currentModelIndex];
    
    // Move to next model for next call
    this.currentModelIndex = (this.currentModelIndex + 1) % this.models.length;

    return model;
  }

  /**
   * Get the current model without advancing
   */
  getCurrentModel(): string {
    if (this.models.length === 0) {
      throw new Error('No models available.');
    }

    return this.models[this.currentModelIndex];
  }

  /**
   * Reset to the first model
   */
  resetToFirst(): void {
    this.currentModelIndex = 0;
    console.log('[ModelManager] Reset to first model');
  }

  /**
   * Get total number of models
   */
  getTotalModels(): number {
    return this.models.length;
  }

  /**
   * Get all available models
   */
  getAllModels(): string[] {
    return [...this.models];
  }
}
