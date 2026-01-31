export type AuthMode = 'login' | 'register';

// Workflow stages for proactive navigation
export type WorkflowStage = 'welcome' | 'registration' | 'login' | 'dashboard';

export interface FormState {
  email: string;
  password: string;
  name?: string;
  confirmPassword?: string;
  gender?: string;
  location?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  isThinking?: boolean;
}

export interface AgentAction {
  type: 'UPDATE_FIELD' | 'SWITCH_MODE' | 'SUBMIT' | 'ERROR_GUIDANCE';
  payload: any;
}

export interface SimulationStatus {
  isActive: boolean;
  message: string;
}

// Workflow context for tracking user journey
export interface WorkflowContext {
  stage: WorkflowStage;
  completedStages: WorkflowStage[];
  userData: {
    name?: string;
    email?: string;
  };
  autoAdvanceEnabled: boolean;
  lastAction: string;
  lastActionTime: number;
}

// Events that trigger proactive behavior
export type WorkflowEvent = 
  | { type: 'FORM_COMPLETE' }
  | { type: 'SUBMIT_SUCCESS'; mode: AuthMode }
  | { type: 'SUBMIT_FAILED'; reason: string }
  | { type: 'USER_IDLE'; duration: number }
  | { type: 'STAGE_ENTERED'; stage: WorkflowStage }
  | { type: 'FIELD_FILLED'; field: string; progress: number };