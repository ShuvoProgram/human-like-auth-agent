/**
 * Pipeline types
 */

export type PipelineEventType =
  | 'intent-classified'
  | 'analyzing'
  | 'planning'
  | 'executing'
  | 'complete'
  | 'error'
  | 'streaming-chunk'
  | 'task-creating'
  | 'task-executing';

export interface PipelineEvent {
  type: PipelineEventType;
  data: any;
  timestamp: number;
  pipelineId: string;
}

export type EventHandler = (event: PipelineEvent) => void;

/**
 * Dashboard-related types for agent-driven UI updates
 */

export type DashboardSection = 'today' | 'incomplete' | 'insights' | 'history';

export interface DashboardTaskSummary {
  id: string;
  title: string;
  status: string;
  dueDate?: string;
  priority: number;
  type: string;
  description?: string;
}

export interface DashboardState {
  sections: {
    today?: DashboardTaskSummary[];
    incomplete?: DashboardTaskSummary[];
    insights?: string[];
    history?: any[];
  };
  lastUpdatedFromMessageId?: string;
  lastUpdatedAt: number;
}

export interface DashboardUpdate {
  todayTasks?: string[]; // Task IDs
  incompleteTasks?: string[]; // Task IDs
  insights?: string[];
  clearSections?: DashboardSection[];
}

/**
 * Field descriptor for auto-fill extraction
 */
export interface FieldDescriptor {
  id: string;
  label: string;
  type: 'text' | 'email' | 'password' | 'date' | 'number' | 'select' | 'textarea';
  required: boolean;
  examples?: string[];
  validation?: {
    pattern?: string;
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
  };
  description?: string;
}

/**
 * Extracted field value with metadata
 */
export interface ExtractedFieldValue {
  value: any;
  confidence: number; // 0-1
  sourceSpan?: string; // Original text span from message
  fieldId: string;
}

/**
 * Generic form data structure
 */
export interface GenericFormData {
  [fieldId: string]: ExtractedFieldValue;
}

/**
 * Field extraction result
 */
export interface FieldExtractionResult {
  extractedFields: GenericFormData;
  allRequiredFieldsPresent: boolean;
  missingFields: string[];
  averageConfidence: number;
}
