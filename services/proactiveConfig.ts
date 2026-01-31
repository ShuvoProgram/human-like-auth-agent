/**
 * Proactive Agent Configuration Service
 * 
 * Manages the proactive behavior toggle for the AI agent.
 * When disabled, the agent only responds to explicit user interactions.
 */

const PROACTIVE_ENABLED_KEY = 'proactive_agent_enabled';

class ProactiveConfig {
  /**
   * Check if proactive behavior is enabled
   * Defaults to false (disabled)
   */
  isProactiveEnabled(): boolean {
    try {
      const stored = localStorage.getItem(PROACTIVE_ENABLED_KEY);
      if (stored === null) {
        // Default to false (disabled)
        return false;
      }
      return stored === 'true';
    } catch (error) {
      console.warn('Failed to read proactive config from localStorage:', error);
      // Default to false on error
      return false;
    }
  }

  /**
   * Set proactive behavior enabled/disabled
   */
  setProactiveEnabled(enabled: boolean): void {
    try {
      localStorage.setItem(PROACTIVE_ENABLED_KEY, enabled.toString());
    } catch (error) {
      console.error('Failed to save proactive config to localStorage:', error);
    }
  }

  /**
   * Reset to default (disabled)
   */
  reset(): void {
    try {
      localStorage.removeItem(PROACTIVE_ENABLED_KEY);
    } catch (error) {
      console.error('Failed to reset proactive config:', error);
    }
  }
}

// Export singleton instance
export const proactiveConfig = new ProactiveConfig();
