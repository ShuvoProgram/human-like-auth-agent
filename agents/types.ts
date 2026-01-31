import { FormState, AuthMode, WorkflowStage } from '../types';
import { Task } from '../types/task';

/**
 * Core types for the multi-agent pipeline system
 */

/**
 * Context passed to each agent in the pipeline
 */
export interface AgentContext {
  // User input and UI state
  userInput?: string;
  isSystemEvent: boolean;
  currentFormState: FormState;
  currentMode: AuthMode;
  currentWorkflowStage: WorkflowStage;
  imageData?: string; // Base64 image data if available
  
  // Manual input tracking (to prevent auto-fill override)
  editingFields?: Set<string>; // Fields currently being edited by user
  recentlyEditedFields?: Record<string, number>; // Field -> timestamp of last manual edit
  
  // Conversation history
  conversationHistory: Array<{ role: string; parts: any[] }>;
  
  // Pipeline state
  pipelineId: string;
  timestamp: number;
  
  // Previous agent outputs (for chaining)
  previousResults?: Record<string, any>;
  
  // Task management context
  currentUser?: {
    id: string;
    roleIds: string[];
    permissions: string[];
    department?: string;
  };
  currentTasks?: Task[];
  taskContext?: {
    activeTask?: Task;
    taskHistory?: Task[];
  };
}

/**
 * Standard result structure from any agent
 */
export interface AgentResult<T = any> {
  success: boolean;
  data: T;
  confidence?: number;
  error?: AgentError;
  metadata?: Record<string, any>;
  requiresClarification?: boolean;
  clarificationQuestion?: string;
  dashboardUpdate?: import('../pipeline/types').DashboardUpdate;
}

/**
 * Standardized error structure
 */
export interface AgentError {
  code: string;
  message: string;
  category: 'network' | 'validation' | 'business_logic' | 'system';
  retryable: boolean;
  details?: Record<string, any>;
}

/**
 * Intent classification result
 */
export interface IntentClassification {
  intent: IntentType;
  confidence: number;
  entities: Record<string, any>;
  requiresClarification: boolean;
  clarificationQuestion?: string;
  passiveSignals?: PassiveSignal[];
}

/**
 * Intent types that the system can classify
 */
export type IntentType =
  | 'REGISTER_INTENT'
  | 'LOGIN_INTENT'
  | 'HELP_INTENT'
  | 'NAVIGATE_INTENT'
  | 'UPDATE_FIELD_INTENT'
  | 'SUBMIT_FORM_INTENT'
  | 'SWITCH_MODE_INTENT'
  | 'REQUEST_ASSISTANCE_INTENT'
  | 'REQUEST_SENSORS_INTENT'
  | 'CREATE_TASK_INTENT'
  | 'REVIEW_TASK_INTENT'
  | 'APPROVE_TASK_INTENT'
  | 'EXECUTE_TASK_INTENT'
  | 'REJECT_TASK_INTENT'
  | 'VIEW_TASKS_INTENT'
  | 'UNKNOWN_INTENT';

/**
 * Passive signals detected from UI state
 */
export interface PassiveSignal {
  type: 'page_state' | 'form_completion' | 'error_state' | 'idle_state' | 'field_focus';
  value: any;
  timestamp: number;
}

/**
 * Business logic analysis result
 */
export interface BusinessLogicAnalysis {
  valid: boolean;
  requiredData: string[];
  constraints: BusinessConstraint[];
  nextStage?: WorkflowStage;
  validationErrors?: string[];
  dependencies?: string[];
}

/**
 * Business rule constraint
 */
export interface BusinessConstraint {
  type: 'required_field' | 'field_format' | 'workflow_stage' | 'data_dependency';
  field?: string;
  rule: string;
  message: string;
}

/**
 * Action to be executed
 */
export interface Action {
  type: ActionType;
  name: string;
  parameters: Record<string, any>;
  dependencies?: string[]; // IDs of actions that must complete first
  priority?: number; // Higher priority executes first
  retryable?: boolean;
}

/**
 * Action types
 */
export type ActionType =
  | 'UPDATE_FIELD'
  | 'SWITCH_MODE'
  | 'SUBMIT_FORM'
  | 'NAVIGATE_STAGE'
  | 'OFFER_ASSISTANCE'
  | 'REQUEST_SENSORS'
  | 'ASK_QUESTION'
  | 'CALL_API'
  | 'UPDATE_UI'
  | 'CREATE_TASK'
  | 'LOAD_TASKS'
  | 'APPROVE_TASK'
  | 'EXECUTE_TASK'
  | 'REJECT_TASK';

/**
 * Action plan result
 */
export interface ActionPlan {
  actions: Action[];
  sequence: 'parallel' | 'sequential';
  estimatedTime: number; // milliseconds
  canOptimize?: boolean;
}

/**
 * API call result
 */
export interface APICallResult {
  success: boolean;
  data: any;
  error?: string;
  retries: number;
  duration: number; // milliseconds
  statusCode?: number;
}

/**
 * Pipeline execution state
 */
export type PipelineStage =
  | 'idle'
  | 'classifying'
  | 'analyzing'
  | 'planning'
  | 'executing'
  | 'complete'
  | 'error';

/**
 * Pipeline execution result
 */
export interface PipelineResult {
  success: boolean;
  stage: PipelineStage;
  results: {
    intent?: IntentClassification;
    analysis?: BusinessLogicAnalysis;
    plan?: ActionPlan;
    apiResults?: APICallResult[];
    task?: any;
    taskExecution?: any;
  };
  finalActions: Action[];
  error?: AgentError;
  duration: number;
  dashboardUpdate?: import('../pipeline/types').DashboardUpdate;
}
