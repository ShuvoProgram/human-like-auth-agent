import { BaseAgent } from './BaseAgent';
import { AgentContext, AgentResult, BusinessLogicAnalysis, BusinessConstraint, IntentClassification } from './types';
import { WorkflowStage, AuthMode } from '../types';
import { IntentType } from './types';
import { extractFieldsFromMessage } from '../utils/fieldExtractor';
import { getFieldsForWorkflowStage, looksLikeCompleteData } from '../utils/fieldRegistry';
import { ApiKeyManager } from '../services/apiKeyManager';
import { isAutoFillEnabled, getConfidenceThreshold } from '../utils/autoFillConfig';

/**
 * Business Logic Analyzer Agent
 * 
 * Maps intents to business rules and constraints.
 * Validates against current workflow stage and determines required data.
 */
export class BusinessLogicAnalyzer extends BaseAgent {
  private apiKeyManager: ApiKeyManager;

  constructor(memoryManager?: any) {
    super('BusinessLogicAnalyzer', memoryManager);
    this.apiKeyManager = ApiKeyManager.getInstance();
  }

  /**
   * Analyze business logic for the given intent
   */
  async execute(context: AgentContext): Promise<AgentResult<BusinessLogicAnalysis>> {
    this.log('Analyzing business logic', { 
      intent: (context.previousResults?.intent as IntentClassification)?.intent 
    });

    try {
      const intentResult = context.previousResults?.intent as IntentClassification;
      if (!intentResult) {
        return this.error(
          'MISSING_INTENT',
          'Intent classification result not found in context',
          'system',
          false
        );
      }

      // Check if we should attempt auto-fill extraction
      const shouldExtract = this.shouldAttemptAutoFill(context, intentResult);
      let extractedFields: any = null;

      if (shouldExtract) {
        try {
          extractedFields = await this.attemptAutoFill(context);
          if (extractedFields && extractedFields.allRequiredFieldsPresent) {
            this.log('Auto-fill successful - all required fields extracted', {
              fields: Object.keys(extractedFields.extractedFields),
              averageConfidence: extractedFields.averageConfidence,
            });
          }
        } catch (extractError: any) {
          this.logError('Auto-fill extraction failed (non-fatal)', extractError);
          // Continue with normal analysis - extraction failure is not fatal
        }
      }

      const analysis = await this.analyzeIntent(intentResult, context, extractedFields);

      // Store analysis in memory
      await this.writeMemory('last_analysis', analysis, false);

      // Store extracted fields in context for ActionPlanner to use
      if (extractedFields?.extractedFields) {
        context.previousResults = {
          ...context.previousResults,
          extractedFields: extractedFields.extractedFields,
        };
      }

      return this.success(analysis, {
        intent: intentResult.intent,
        timestamp: Date.now(),
        extractedFields: extractedFields?.extractedFields || null,
        autoFillAttempted: shouldExtract,
      });
    } catch (error: any) {
      this.logError('Business logic analysis failed', error);
      return this.error(
        'ANALYSIS_FAILED',
        `Failed to analyze business logic: ${error.message}`,
        'business_logic',
        false
      );
    }
  }

  /**
   * Determine if we should attempt auto-fill extraction
   */
  private shouldAttemptAutoFill(
    context: AgentContext,
    intent: IntentClassification
  ): boolean {
    // Check if auto-fill is enabled globally
    if (!isAutoFillEnabled()) {
      return false;
    }

    // Only attempt for certain intents
    const autoFillIntents: IntentType[] = [
      'REGISTER_INTENT',
      'LOGIN_INTENT',
      'UPDATE_FIELD_INTENT',
      'UNKNOWN_INTENT',
    ];

    if (!autoFillIntents.includes(intent.intent)) {
      return false;
    }

    // Check if message looks like complete data
    if (!context.userInput || !looksLikeCompleteData(context.userInput)) {
      return false;
    }

    // Check if we're in a stage that supports auto-fill
    const supportedStages: WorkflowStage[] = ['registration', 'login', 'welcome'];
    if (!supportedStages.includes(context.currentWorkflowStage)) {
      return false;
    }

    // Don't extract if form is already complete
    const requiredFields = getFieldsForWorkflowStage(
      context.currentWorkflowStage,
      context.currentMode
    );
    const allFieldsPresent = requiredFields.every(field => {
      const value = context.currentFormState[field.id as keyof typeof context.currentFormState];
      return value && value.toString().trim() !== '';
    });

    if (allFieldsPresent) {
      return false; // Already complete, no need to extract
    }

    return true;
  }

  /**
   * Attempt to extract fields from user message
   */
  private async attemptAutoFill(context: AgentContext): Promise<any> {
    const fieldDescriptors = getFieldsForWorkflowStage(
      context.currentWorkflowStage,
      context.currentMode
    );

    if (fieldDescriptors.length === 0) {
      return null;
    }

    const extractionResult = await extractFieldsFromMessage(
      context.userInput || '',
      fieldDescriptors,
      this.apiKeyManager,
      undefined, // ModelManager is used internally
      getConfidenceThreshold()
    );

    return extractionResult;
  }

  /**
   * Analyze intent against business rules
   */
  private async analyzeIntent(
    intent: IntentClassification,
    context: AgentContext,
    extractedFields?: any
  ): Promise<BusinessLogicAnalysis> {
    const currentStage = context.currentWorkflowStage;
    const currentMode = context.currentMode;
    const formState = context.currentFormState;

    // Merge extracted fields into form state for analysis
    const mergedFormState = { ...formState };
    if (extractedFields?.extractedFields) {
      for (const [fieldId, fieldValue] of Object.entries(extractedFields.extractedFields)) {
        if (fieldValue && typeof fieldValue === 'object' && 'value' in fieldValue) {
          mergedFormState[fieldId] = (fieldValue as any).value;
        }
      }
    }

    switch (intent.intent) {
      case 'REGISTER_INTENT':
        return this.analyzeRegisterIntent(currentStage, mergedFormState, extractedFields);

      case 'LOGIN_INTENT':
        return this.analyzeLoginIntent(currentStage, mergedFormState, extractedFields);

      case 'UPDATE_FIELD_INTENT':
        return this.analyzeUpdateFieldIntent(intent, currentMode, formState);

      case 'SUBMIT_FORM_INTENT':
        return this.analyzeSubmitIntent(currentMode, formState);

      case 'SWITCH_MODE_INTENT':
        return this.analyzeSwitchModeIntent(currentStage, currentMode);

      case 'NAVIGATE_INTENT':
        return this.analyzeNavigateIntent(intent, currentStage);

      case 'REQUEST_ASSISTANCE_INTENT':
        return this.analyzeAssistanceIntent(currentMode, formState);

      case 'REQUEST_SENSORS_INTENT':
        return this.analyzeSensorsIntent(currentMode, currentStage);

      case 'HELP_INTENT':
        return this.analyzeHelpIntent(currentStage, currentMode);

      case 'CREATE_TASK_INTENT':
        return this.analyzeCreateTaskIntent(intent, context);

      case 'VIEW_TASKS_INTENT':
      case 'REVIEW_TASK_INTENT':
        return this.analyzeViewTasksIntent(context);

      case 'APPROVE_TASK_INTENT':
        return this.analyzeApproveTaskIntent(intent, context);

      case 'EXECUTE_TASK_INTENT':
        return this.analyzeExecuteTaskIntent(intent, context);

      case 'REJECT_TASK_INTENT':
        return this.analyzeRejectTaskIntent(intent, context);

      default:
        return {
          valid: false,
          requiredData: [],
          constraints: [{
            type: 'workflow_stage',
            rule: 'unknown_intent',
            message: 'Unknown intent - cannot determine business rules',
          }],
        };
    }
  }

  /**
   * Analyze register intent
   */
  private analyzeRegisterIntent(
    currentStage: WorkflowStage,
    formState: any,
    extractedFields?: any
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];
    const requiredData: string[] = ['name', 'email', 'gender', 'location', 'password'];

    // Check if already in registration stage
    if (currentStage !== 'registration' && currentStage !== 'welcome') {
      constraints.push({
        type: 'workflow_stage',
        rule: 'stage_transition',
        message: 'Must navigate to registration stage first',
      });
    }

    // Check required fields
    const missingFields = requiredData.filter(field => {
      const value = formState[field];
      return !value || value.toString().trim() === '';
    });

    if (missingFields.length > 0) {
      constraints.push({
        type: 'required_field',
        rule: 'missing_fields',
        message: `Missing required fields: ${missingFields.join(', ')}`,
      });
    }

    // If auto-fill was successful and all fields are present, mark as ready to auto-advance
    const shouldAutoAdvance = extractedFields?.allRequiredFieldsPresent && missingFields.length === 0;

    return {
      valid: constraints.length === 0,
      requiredData: missingFields,
      constraints,
      nextStage: shouldAutoAdvance ? 'registration' : (currentStage === 'welcome' ? 'registration' : undefined),
      dependencies: [],
    };
  }

  /**
   * Analyze login intent
   */
  private analyzeLoginIntent(
    currentStage: WorkflowStage,
    formState: any,
    extractedFields?: any
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];
    const requiredData: string[] = ['email', 'password'];

    // Check if already in login stage
    if (currentStage !== 'login' && currentStage !== 'welcome') {
      constraints.push({
        type: 'workflow_stage',
        rule: 'stage_transition',
        message: 'Must navigate to login stage first',
      });
    }

    // Check required fields
    const missingFields = requiredData.filter(field => {
      const value = formState[field];
      return !value || value.toString().trim() === '';
    });

    if (missingFields.length > 0) {
      constraints.push({
        type: 'required_field',
        rule: 'missing_fields',
        message: `Missing required fields: ${missingFields.join(', ')}`,
      });
    }

    // If auto-fill was successful and all fields are present, mark as ready to auto-advance
    const shouldAutoAdvance = extractedFields?.allRequiredFieldsPresent && missingFields.length === 0;

    return {
      valid: constraints.length === 0,
      requiredData: missingFields,
      constraints,
      nextStage: shouldAutoAdvance ? 'login' : (currentStage === 'welcome' ? 'login' : undefined),
      dependencies: [],
    };
  }

  /**
   * Analyze update field intent
   */
  private analyzeUpdateFieldIntent(
    intent: IntentClassification,
    currentMode: AuthMode,
    formState: any
  ): BusinessLogicAnalysis {
    const field = intent.entities?.field as string;
    const constraints: BusinessConstraint[] = [];

    if (!field) {
      constraints.push({
        type: 'required_field',
        rule: 'missing_field_name',
        message: 'Field name not specified in intent',
      });
      return {
        valid: false,
        requiredData: [],
        constraints,
      };
    }

    // Validate field exists for current mode
    const validFields = currentMode === 'register'
      ? ['name', 'email', 'password', 'gender', 'location', 'confirmPassword']
      : ['email', 'password'];

    if (!validFields.includes(field)) {
      constraints.push({
        type: 'field_format',
        field,
        rule: 'invalid_field_for_mode',
        message: `Field '${field}' is not valid for ${currentMode} mode`,
      });
    }

    return {
      valid: constraints.length === 0,
      requiredData: field ? [field] : [],
      constraints,
    };
  }

  /**
   * Analyze submit intent
   */
  private analyzeSubmitIntent(
    currentMode: AuthMode,
    formState: any
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];
    const requiredFields = currentMode === 'register'
      ? ['name', 'email', 'gender', 'location', 'password']
      : ['email', 'password'];

    const missingFields = requiredFields.filter(field => {
      const value = formState[field];
      return !value || value.toString().trim() === '';
    });

    if (missingFields.length > 0) {
      constraints.push({
        type: 'required_field',
        rule: 'incomplete_form',
        message: `Cannot submit: missing fields ${missingFields.join(', ')}`,
      });
    }

    // Validate email format if present
    if (formState.email && !this.isValidEmail(formState.email)) {
      constraints.push({
        type: 'field_format',
        field: 'email',
        rule: 'invalid_email_format',
        message: 'Email format is invalid',
      });
    }

    // Validate password length if present
    if (formState.password && formState.password.length < 6) {
      constraints.push({
        type: 'field_format',
        field: 'password',
        rule: 'password_too_short',
        message: 'Password must be at least 6 characters',
      });
    }

    return {
      valid: constraints.length === 0,
      requiredData: missingFields,
      constraints,
      nextStage: currentMode === 'register' ? 'login' : 'dashboard',
    };
  }

  /**
   * Analyze switch mode intent
   */
  private analyzeSwitchModeIntent(
    currentStage: WorkflowStage,
    currentMode: AuthMode
  ): BusinessLogicAnalysis {
    return {
      valid: true,
      requiredData: [],
      constraints: [],
      nextStage: currentMode === 'login' ? 'registration' : 'login',
    };
  }

  /**
   * Analyze navigate intent
   */
  private analyzeNavigateIntent(
    intent: IntentClassification,
    currentStage: WorkflowStage
  ): BusinessLogicAnalysis {
    const targetStage = intent.entities?.targetStage || intent.entities?.stage;
    
    if (!targetStage) {
      return {
        valid: false,
        requiredData: [],
        constraints: [{
          type: 'workflow_stage',
          rule: 'missing_target_stage',
          message: 'Target stage not specified',
        }],
      };
    }

    return {
      valid: true,
      requiredData: [],
      constraints: [],
      nextStage: targetStage as WorkflowStage,
    };
  }

  /**
   * Analyze assistance intent
   */
  private analyzeAssistanceIntent(
    currentMode: AuthMode,
    formState: any
  ): BusinessLogicAnalysis {
    const requiredFields = currentMode === 'register'
      ? ['name', 'email', 'gender', 'location', 'password']
      : ['email', 'password'];

    const missingFields = requiredFields.filter(field => {
      const value = formState[field];
      return !value || value.toString().trim() === '';
    });

    return {
      valid: true,
      requiredData: missingFields,
      constraints: [],
    };
  }

  /**
   * Analyze sensors intent
   */
  private analyzeSensorsIntent(
    currentMode: AuthMode,
    currentStage: WorkflowStage
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];

    // Sensors only make sense in registration mode
    if (currentMode !== 'register' || currentStage !== 'registration') {
      constraints.push({
        type: 'workflow_stage',
        rule: 'sensors_only_for_registration',
        message: 'Sensors (camera/location) are only available during registration',
      });
    }

    return {
      valid: constraints.length === 0,
      requiredData: [],
      constraints,
    };
  }

  /**
   * Analyze help intent
   */
  private analyzeHelpIntent(
    currentStage: WorkflowStage,
    currentMode: AuthMode
  ): BusinessLogicAnalysis {
    return {
      valid: true,
      requiredData: [],
      constraints: [],
    };
  }

  /**
   * Validate email format
   */
  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  /**
   * Analyze create task intent
   */
  private analyzeCreateTaskIntent(
    intent: IntentClassification,
    context: AgentContext
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];
    const requiredData: string[] = [];
    const user = context.currentUser;

    // Check if user is logged in (should be in dashboard)
    if (context.currentWorkflowStage !== 'dashboard') {
      constraints.push({
        type: 'workflow_stage',
        rule: 'must_be_in_dashboard',
        message: 'Must be logged in and in dashboard to create tasks',
      });
    }

    // Check if user has permissions
    if (!user || !user.permissions || user.permissions.length === 0) {
      constraints.push({
        type: 'data_dependency',
        rule: 'user_permissions_required',
        message: 'User permissions are required to create tasks',
      });
    }

    // Validate task type
    const taskType = intent.entities?.taskType;
    if (!taskType) {
      requiredData.push('taskType');
      constraints.push({
        type: 'required_field',
        rule: 'missing_task_type',
        message: 'Task type must be specified',
      });
    }

    // Validate title
    if (!intent.entities?.title) {
      requiredData.push('title');
      constraints.push({
        type: 'required_field',
        rule: 'missing_title',
        message: 'Task title is required',
      });
    }

    return {
      valid: constraints.length === 0,
      requiredData,
      constraints,
    };
  }

  /**
   * Analyze view tasks intent
   */
  private analyzeViewTasksIntent(
    context: AgentContext
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];

    // Check if user is logged in
    if (context.currentWorkflowStage !== 'dashboard') {
      constraints.push({
        type: 'workflow_stage',
        rule: 'must_be_in_dashboard',
        message: 'Must be logged in to view tasks',
      });
    }

    // Check if user context is available
    if (!context.currentUser) {
      constraints.push({
        type: 'data_dependency',
        rule: 'user_context_required',
        message: 'User context is required to load tasks',
      });
    }

    return {
      valid: constraints.length === 0,
      requiredData: [],
      constraints,
    };
  }

  /**
   * Analyze approve task intent
   */
  private analyzeApproveTaskIntent(
    intent: IntentClassification,
    context: AgentContext
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];
    const requiredData: string[] = [];
    const user = context.currentUser;

    // Check if user is logged in
    if (context.currentWorkflowStage !== 'dashboard') {
      constraints.push({
        type: 'workflow_stage',
        rule: 'must_be_in_dashboard',
        message: 'Must be logged in to approve tasks',
      });
    }

    // Check if task ID is provided
    const taskId = intent.entities?.taskId || intent.entities?.task?.id;
    if (!taskId) {
      requiredData.push('taskId');
      constraints.push({
        type: 'required_field',
        rule: 'missing_task_id',
        message: 'Task ID is required to approve a task',
      });
    }

    // Check if user has approval permissions
    if (user && taskId) {
      // Find task in context
      const task = context.currentTasks?.find(t => t.id === taskId);
      if (task) {
        const hasPermission = task.requiredPermissions.some(perm =>
          user.permissions.includes(perm)
        );
        if (!hasPermission) {
          constraints.push({
            type: 'data_dependency',
            rule: 'insufficient_permissions',
            message: 'User does not have required permissions to approve this task',
          });
        }

        // Check if task is in reviewable state
        if (task.status !== 'IN_REVIEW' && task.status !== 'PENDING') {
          constraints.push({
            type: 'workflow_stage',
            rule: 'invalid_task_status',
            message: `Task cannot be approved. Current status: ${task.status}`,
          });
        }
      }
    }

    return {
      valid: constraints.length === 0,
      requiredData,
      constraints,
    };
  }

  /**
   * Analyze execute task intent
   */
  private analyzeExecuteTaskIntent(
    intent: IntentClassification,
    context: AgentContext
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];
    const requiredData: string[] = [];
    const user = context.currentUser;

    // Check if user is logged in
    if (context.currentWorkflowStage !== 'dashboard') {
      constraints.push({
        type: 'workflow_stage',
        rule: 'must_be_in_dashboard',
        message: 'Must be logged in to execute tasks',
      });
    }

    // Check if task ID is provided
    const taskId = intent.entities?.taskId || intent.entities?.task?.id;
    if (!taskId) {
      requiredData.push('taskId');
      constraints.push({
        type: 'required_field',
        rule: 'missing_task_id',
        message: 'Task ID is required to execute a task',
      });
    }

    // Check if task is approved
    if (taskId) {
      const task = context.currentTasks?.find(t => t.id === taskId);
      if (task) {
        if (task.status !== 'APPROVED') {
          constraints.push({
            type: 'workflow_stage',
            rule: 'task_not_approved',
            message: `Task must be approved before execution. Current status: ${task.status}`,
          });
        }

        // Check if user has execution permissions
        if (user) {
          const hasPermission = task.requiredPermissions.some(perm =>
            user.permissions.includes(perm)
          );
          if (!hasPermission) {
            constraints.push({
              type: 'data_dependency',
              rule: 'insufficient_permissions',
              message: 'User does not have required permissions to execute this task',
            });
          }
        }
      }
    }

    return {
      valid: constraints.length === 0,
      requiredData,
      constraints,
    };
  }

  /**
   * Analyze reject task intent
   */
  private analyzeRejectTaskIntent(
    intent: IntentClassification,
    context: AgentContext
  ): BusinessLogicAnalysis {
    const constraints: BusinessConstraint[] = [];
    const requiredData: string[] = [];

    // Check if user is logged in
    if (context.currentWorkflowStage !== 'dashboard') {
      constraints.push({
        type: 'workflow_stage',
        rule: 'must_be_in_dashboard',
        message: 'Must be logged in to reject tasks',
      });
    }

    // Check if task ID is provided
    const taskId = intent.entities?.taskId || intent.entities?.task?.id;
    if (!taskId) {
      requiredData.push('taskId');
      constraints.push({
        type: 'required_field',
        rule: 'missing_task_id',
        message: 'Task ID is required to reject a task',
      });
    }

    // Check if task is in rejectable state
    if (taskId) {
      const task = context.currentTasks?.find(t => t.id === taskId);
      if (task) {
        if (task.status === 'COMPLETED' || task.status === 'EXECUTING') {
          constraints.push({
            type: 'workflow_stage',
            rule: 'cannot_reject_executed_task',
            message: 'Cannot reject a task that is already executing or completed',
          });
        }
      }
    }

    return {
      valid: constraints.length === 0,
      requiredData,
      constraints,
    };
  }
}
