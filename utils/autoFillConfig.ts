/**
 * Auto-Fill Configuration
 * 
 * Configuration for auto-fill behavior and safety settings.
 */

export interface AutoFillConfig {
  enabled: boolean;
  confidenceThreshold: number; // Minimum confidence (0-1) to auto-fill a field
  minMessageLength: number; // Minimum message length to attempt extraction
  enableAutoSubmit: boolean; // Automatically submit form when all fields are filled
  enableAutoAdvance: boolean; // Automatically advance workflow stage when complete
  respectManualInput: boolean; // Never override manually edited fields (default: true)
  logExtractionAttempts: boolean; // Log all extraction attempts (for debugging)
  logExtractedFields: boolean; // Log extracted field values (may contain sensitive data)
}

const DEFAULT_CONFIG: AutoFillConfig = {
  enabled: true,
  confidenceThreshold: 0.7,
  minMessageLength: 20,
  enableAutoSubmit: true,
  enableAutoAdvance: true,
  respectManualInput: true, // Always respect manual input by default
  logExtractionAttempts: true,
  logExtractedFields: false, // Disabled by default for security
};

let currentConfig: AutoFillConfig = { ...DEFAULT_CONFIG };

/**
 * Get current auto-fill configuration
 */
export function getAutoFillConfig(): AutoFillConfig {
  return { ...currentConfig };
}

/**
 * Update auto-fill configuration
 */
export function setAutoFillConfig(config: Partial<AutoFillConfig>): void {
  currentConfig = { ...currentConfig, ...config };
}

/**
 * Check if auto-fill is enabled
 */
export function isAutoFillEnabled(): boolean {
  return currentConfig.enabled;
}

/**
 * Get confidence threshold
 */
export function getConfidenceThreshold(): number {
  return currentConfig.confidenceThreshold;
}

/**
 * Check if auto-submit is enabled
 */
export function isAutoSubmitEnabled(): boolean {
  return currentConfig.enableAutoSubmit;
}

/**
 * Check if auto-advance is enabled
 */
export function isAutoAdvanceEnabled(): boolean {
  return currentConfig.enableAutoAdvance;
}

/**
 * Check if extraction attempts should be logged
 */
export function shouldLogExtractionAttempts(): boolean {
  return currentConfig.logExtractionAttempts;
}

/**
 * Check if extracted fields should be logged (may contain sensitive data)
 */
export function shouldLogExtractedFields(): boolean {
  return currentConfig.logExtractedFields;
}

/**
 * Check if manual input should be respected (not overridden by auto-fill)
 */
export function shouldRespectManualInput(): boolean {
  return currentConfig.respectManualInput;
}
