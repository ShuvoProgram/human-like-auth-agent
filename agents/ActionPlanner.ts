import { BaseAgent } from './BaseAgent';
import { AgentContext, AgentResult, ActionPlan, Action, ActionType, BusinessLogicAnalysis, IntentClassification } from './types';
import { WorkflowStage, AuthMode } from '../types';
import { shouldRespectManualInput, isAutoSubmitEnabled } from '../utils/autoFillConfig';

/**
 * Action Planner Agent
 * 
 * Creates action sequences from business logic analysis.
 * Handles dependencies and ordering of actions.
 */
export class ActionPlanner extends BaseAgent {
  constructor(memoryManager?: any) {
    super('ActionPlanner', memoryManager);
  }

  /**
   * Plan actions based on analysis
   */
  async execute(context: AgentContext): Promise<AgentResult<ActionPlan>> {
    this.log('Planning actions');

    try {
      const intentResult = context.previousResults?.intent as IntentClassification;
      const analysisResult = context.previousResults?.analysis as BusinessLogicAnalysis;

      if (!intentResult || !analysisResult) {
        return this.error(
          'MISSING_INPUTS',
          'Intent or analysis result not found in context',
          'validation',
          false
        );
      }

      const plan = await this.createActionPlan(intentResult, analysisResult, context);

      // Store plan in memory
      await this.writeMemory('last_plan', plan, false);

      return this.success(plan, {
        intent: intentResult.intent,
        actionCount: plan.actions.length,
        timestamp: Date.now(),
      });
    } catch (error: any) {
      this.logError('Action planning failed', error);
      return this.error(
        'PLANNING_FAILED',
        `Failed to plan actions: ${error.message}`,
        'system',
        false
      );
    }
  }

  /**
   * Create action plan from intent and analysis
   */
  private async createActionPlan(
    intent: IntentClassification,
    analysis: BusinessLogicAnalysis,
    context: AgentContext
  ): Promise<ActionPlan> {
    const actions: Action[] = [];
    const currentStage = context.currentWorkflowStage;
    const currentMode = context.currentMode;

    switch (intent.intent) {
      case 'REGISTER_INTENT':
        actions.push(...(await this.planRegisterActions(analysis, currentStage, currentMode, context)));
        break;

      case 'LOGIN_INTENT':
        actions.push(...(await this.planLoginActions(analysis, currentStage, currentMode, context)));
        break;

      case 'UPDATE_FIELD_INTENT':
        actions.push(...this.planUpdateFieldActions(intent, analysis, context));
        break;

      case 'SUBMIT_FORM_INTENT':
        actions.push(...this.planSubmitActions(analysis, currentMode));
        break;

      case 'SWITCH_MODE_INTENT':
        actions.push(...this.planSwitchModeActions(analysis, currentMode));
        break;

      case 'NAVIGATE_INTENT':
        actions.push(...this.planNavigateActions(analysis, currentStage));
        break;

      case 'REQUEST_ASSISTANCE_INTENT':
        actions.push(...this.planAssistanceActions(analysis, currentMode));
        break;

      case 'REQUEST_SENSORS_INTENT':
        actions.push(...this.planSensorsActions(analysis));
        break;

      case 'HELP_INTENT':
        actions.push(...this.planHelpActions(currentStage, currentMode));
        break;

      case 'CREATE_TASK_INTENT':
        actions.push(...this.planCreateTaskActions(intent, analysis, context));
        break;

      case 'VIEW_TASKS_INTENT':
      case 'REVIEW_TASK_INTENT':
        actions.push(...this.planViewTasksActions(analysis, context));
        break;

      case 'APPROVE_TASK_INTENT':
        actions.push(...this.planApproveTaskActions(intent, analysis, context));
        break;

      case 'EXECUTE_TASK_INTENT':
        actions.push(...this.planExecuteTaskActions(intent, analysis, context));
        break;

      case 'REJECT_TASK_INTENT':
        actions.push(...this.planRejectTaskActions(intent, analysis, context));
        break;

      default:
        // For unknown intents, ask for clarification
        actions.push({
          type: 'ASK_QUESTION',
          name: 'clarifyIntent',
          parameters: {
            question: intent.clarificationQuestion || 'Could you clarify what you\'d like to do?',
          },
          priority: 1,
          retryable: false,
        });
    }

    // Resolve dependencies and order actions
    const orderedActions = this.orderActions(actions);
    const sequence = this.determineSequence(orderedActions);
    const estimatedTime = this.estimateTime(orderedActions, sequence);

    return {
      actions: orderedActions,
      sequence,
      estimatedTime,
      canOptimize: sequence === 'parallel' && orderedActions.length > 1,
    };
  }

  /**
   * Plan actions for register intent
   */
  private async planRegisterActions(
    analysis: BusinessLogicAnalysis,
    currentStage: WorkflowStage,
    currentMode: AuthMode,
    context?: AgentContext
  ): Promise<Action[]> {
    const actions: Action[] = [];

    // Navigate to registration stage if needed
    if (analysis.nextStage && currentStage !== 'registration') {
      actions.push({
        type: 'NAVIGATE_STAGE',
        name: 'navigateToStage',
        parameters: {
          stage: 'registration',
          reason: 'Switching to registration to create new account',
        },
        priority: 1,
        retryable: false,
      });
    }

    // Switch mode if needed
    if (currentMode !== 'register') {
      actions.push({
        type: 'SWITCH_MODE',
        name: 'switchMode',
        parameters: { mode: 'register' },
        priority: 2,
        retryable: false,
        dependencies: actions.length > 0 ? [actions[0].name] : undefined,
      });
    }

    // Check for extracted fields from auto-fill (stored in context by BusinessLogicAnalyzer)
    const extractedFields = context?.previousResults?.extractedFields;
    if (extractedFields && Object.keys(extractedFields).length > 0) {
      // Create UPDATE_FIELD actions for each extracted field
      for (const [fieldId, fieldValue] of Object.entries(extractedFields)) {
        if (fieldValue && typeof fieldValue === 'object' && 'value' in fieldValue) {
          const value = (fieldValue as any).value;
          const confidence = (fieldValue as any).confidence || 0;
          
          // Only add if confidence is high enough
          if (confidence >= 0.7) {
            actions.push({
              type: 'UPDATE_FIELD',
              name: 'updateForm',
              parameters: { field: fieldId, value: String(value) },
              priority: 3,
              retryable: false,
            });
          }
        }
      }
    }

    // Offer assistance if fields are still missing after auto-fill
    if (analysis.requiredData.length > 0) {
      actions.push({
        type: 'OFFER_ASSISTANCE',
        name: 'offerAssistance',
        parameters: {
          assistanceType: 'magic_fill',
          targetField: analysis.requiredData[0],
        },
        priority: 4,
        retryable: false,
      });
    }

    // If all fields are filled and auto-fill was successful, suggest auto-submit
    // Only if auto-submit is enabled and user is not actively editing
    if (extractedFields && analysis.requiredData.length === 0 && analysis.valid) {
      // Check if any fields are being edited
      const hasActiveEdits = editingFields && editingFields.size > 0;
      const hasRecentEdits = recentlyEditedFields && Object.keys(recentlyEditedFields).some(fieldId => {
        const editTime = recentlyEditedFields[fieldId];
        return (Date.now() - editTime) < RECENT_EDIT_THRESHOLD_MS;
      });
      
      // Only auto-submit if no active or recent manual edits
      if (isAutoSubmitEnabled() && !hasActiveEdits && !hasRecentEdits) {
        actions.push({
          type: 'SUBMIT_FORM',
          name: 'submitForm',
          parameters: {},
          priority: 5,
          retryable: true,
        });
      } else if (hasActiveEdits || hasRecentEdits) {
        this.log('Skipping auto-submit - user is actively editing fields');
      }
    }

    return actions;
  }

  /**
   * Plan actions for login intent
   */
  private async planLoginActions(
    analysis: BusinessLogicAnalysis,
    currentStage: WorkflowStage,
    currentMode: AuthMode,
    context?: AgentContext
  ): Promise<Action[]> {
    const actions: Action[] = [];

    // Navigate to login stage if needed
    if (analysis.nextStage && currentStage !== 'login') {
      actions.push({
        type: 'NAVIGATE_STAGE',
        name: 'navigateToStage',
        parameters: {
          stage: 'login',
          reason: 'Switching to login to sign in',
        },
        priority: 1,
        retryable: false,
      });
    }

    // Switch mode if needed
    if (currentMode !== 'login') {
      actions.push({
        type: 'SWITCH_MODE',
        name: 'switchMode',
        parameters: { mode: 'login' },
        priority: 2,
        retryable: false,
        dependencies: actions.length > 0 ? [actions[0].name] : undefined,
      });
    }

    // Check for extracted fields from auto-fill (stored in context by BusinessLogicAnalyzer)
    const extractedFields = context?.previousResults?.extractedFields;
    const editingFields = context?.editingFields;
    const recentlyEditedFields = context?.recentlyEditedFields;
    const respectManual = shouldRespectManualInput();
    const RECENT_EDIT_THRESHOLD_MS = 3000; // 3 seconds
    
    if (extractedFields && Object.keys(extractedFields).length > 0) {
      // Create UPDATE_FIELD actions for each extracted field
      for (const [fieldId, fieldValue] of Object.entries(extractedFields)) {
        if (fieldValue && typeof fieldValue === 'object' && 'value' in fieldValue) {
          const value = (fieldValue as any).value;
          const confidence = (fieldValue as any).confidence || 0;
          
          // Check if field is being manually edited
          const isCurrentlyEditing = editingFields?.has(fieldId) || false;
          const wasRecentlyEdited = recentlyEditedFields?.[fieldId] 
            ? (Date.now() - recentlyEditedFields[fieldId]) < RECENT_EDIT_THRESHOLD_MS
            : false;
          
          // Skip auto-fill if field is being manually edited and we respect manual input
          if (respectManual && (isCurrentlyEditing || wasRecentlyEdited)) {
            this.log(`Skipping auto-fill for field '${fieldId}' - field is being manually edited`);
            continue;
          }
          
          // Only add if confidence is high enough
          if (confidence >= 0.7) {
            actions.push({
              type: 'UPDATE_FIELD',
              name: 'updateForm',
              parameters: { field: fieldId, value: String(value) },
              priority: 3,
              retryable: false,
            });
          }
        }
      }
    }

    // If all fields are filled and auto-fill was successful, suggest auto-submit
    // Only if auto-submit is enabled and user is not actively editing
    if (extractedFields && analysis.requiredData.length === 0 && analysis.valid) {
      // Check if any fields are being edited
      const hasActiveEdits = editingFields && editingFields.size > 0;
      const hasRecentEdits = recentlyEditedFields && Object.keys(recentlyEditedFields).some(fieldId => {
        const editTime = recentlyEditedFields[fieldId];
        return (Date.now() - editTime) < RECENT_EDIT_THRESHOLD_MS;
      });
      
      // Only auto-submit if no active or recent manual edits
      if (isAutoSubmitEnabled() && !hasActiveEdits && !hasRecentEdits) {
        actions.push({
          type: 'SUBMIT_FORM',
          name: 'submitForm',
          parameters: {},
          priority: 4,
          retryable: true,
        });
      } else if (hasActiveEdits || hasRecentEdits) {
        this.log('Skipping auto-submit - user is actively editing fields');
      }
    }

    return actions;
  }

  /**
   * Plan actions for update field intent
   */
  private planUpdateFieldActions(
    intent: IntentClassification,
    analysis: BusinessLogicAnalysis,
    context: AgentContext
  ): Action[] {
    const actions: Action[] = [];
    const field = intent.entities?.field as string;
    const value = intent.entities?.value as string;

    if (field && value) {
      actions.push({
        type: 'UPDATE_FIELD',
        name: 'updateForm',
        parameters: { field, value },
        priority: 1,
        retryable: false,
      });
    } else if (field) {
      // Field specified but no value - ask for it
      actions.push({
        type: 'ASK_QUESTION',
        name: 'askForFieldValue',
        parameters: {
          question: `What value would you like to set for ${field}?`,
          field,
        },
        priority: 1,
        retryable: false,
      });
    }

    return actions;
  }

  /**
   * Plan actions for submit intent
   */
  private planSubmitActions(
    analysis: BusinessLogicAnalysis,
    currentMode: AuthMode
  ): Action[] {
    const actions: Action[] = [];

    // If form is valid, submit
    if (analysis.valid) {
      actions.push({
        type: 'SUBMIT_FORM',
        name: 'submitForm',
        parameters: {},
        priority: 1,
        retryable: true,
      });

      // Plan navigation after successful submit
      if (analysis.nextStage) {
        actions.push({
          type: 'NAVIGATE_STAGE',
          name: 'navigateToStage',
          parameters: {
            stage: analysis.nextStage,
            reason: currentMode === 'register' 
              ? 'Registration complete! Taking you to login...'
              : 'Login successful! Taking you to dashboard...',
          },
          priority: 2,
          retryable: false,
          dependencies: ['submitForm'],
        });
      }
    } else {
      // Form invalid - show errors and ask for missing fields
      const missingFields = analysis.requiredData.join(', ');
      actions.push({
        type: 'ASK_QUESTION',
        name: 'requestMissingFields',
        parameters: {
          question: `Please fill in the following fields: ${missingFields}`,
          missingFields: analysis.requiredData,
        },
        priority: 1,
        retryable: false,
      });
    }

    return actions;
  }

  /**
   * Plan actions for switch mode intent
   */
  private planSwitchModeActions(
    analysis: BusinessLogicAnalysis,
    currentMode: AuthMode
  ): Action[] {
    const actions: Action[] = [];
    const targetMode = currentMode === 'login' ? 'register' : 'login';

    actions.push({
      type: 'SWITCH_MODE',
      name: 'switchMode',
      parameters: { mode: targetMode },
      priority: 1,
      retryable: false,
    });

    // Also navigate to appropriate stage
    if (analysis.nextStage) {
      actions.push({
        type: 'NAVIGATE_STAGE',
        name: 'navigateToStage',
        parameters: {
          stage: analysis.nextStage,
          reason: `Switching to ${targetMode} mode`,
        },
        priority: 2,
        retryable: false,
        dependencies: ['switchMode'],
      });
    }

    return actions;
  }

  /**
   * Plan actions for navigate intent
   */
  private planNavigateActions(
    analysis: BusinessLogicAnalysis,
    currentStage: WorkflowStage
  ): Action[] {
    const actions: Action[] = [];

    if (analysis.nextStage && analysis.nextStage !== currentStage) {
      actions.push({
        type: 'NAVIGATE_STAGE',
        name: 'navigateToStage',
        parameters: {
          stage: analysis.nextStage,
          reason: 'Navigating to next stage',
        },
        priority: 1,
        retryable: false,
      });
    }

    return actions;
  }

  /**
   * Plan actions for assistance intent
   */
  private planAssistanceActions(
    analysis: BusinessLogicAnalysis,
    currentMode: AuthMode
  ): Action[] {
    const actions: Action[] = [];

    // Offer magic fill if in registration mode
    if (currentMode === 'register' && analysis.requiredData.length > 0) {
      actions.push({
        type: 'OFFER_ASSISTANCE',
        name: 'offerAssistance',
        parameters: {
          assistanceType: 'magic_fill',
          targetField: analysis.requiredData[0],
        },
        priority: 1,
        retryable: false,
      });
    } else {
      // General help
      actions.push({
        type: 'OFFER_ASSISTANCE',
        name: 'offerAssistance',
        parameters: {
          assistanceType: 'explain_field',
        },
        priority: 1,
        retryable: false,
      });
    }

    return actions;
  }

  /**
   * Plan actions for sensors intent
   */
  private planSensorsActions(analysis: BusinessLogicAnalysis): Action[] {
    const actions: Action[] = [];

    if (analysis.valid) {
      actions.push({
        type: 'REQUEST_SENSORS',
        name: 'requestSensors',
        parameters: { sensors: 'both' },
        priority: 1,
        retryable: false,
      });
    }

    return actions;
  }

  /**
   * Plan actions for help intent
   */
  private planHelpActions(
    currentStage: WorkflowStage,
    currentMode: AuthMode
  ): Action[] {
    const actions: Action[] = [];

    actions.push({
      type: 'ASK_QUESTION',
      name: 'provideHelp',
      parameters: {
        question: this.getContextualHelp(currentStage, currentMode),
      },
      priority: 1,
      retryable: false,
    });

    return actions;
  }

  /**
   * Get contextual help message
   */
  private getContextualHelp(stage: WorkflowStage, mode: AuthMode): string {
    if (stage === 'registration' || mode === 'register') {
      return 'I can help you register! I can auto-fill your details using your camera and location, or guide you through filling the form manually. What would you like help with?';
    } else if (stage === 'login' || mode === 'login') {
      return 'I can help you sign in! Just provide your email and password, or I can help you recover your account if you\'ve forgotten your credentials.';
    } else if (stage === 'dashboard') {
      return 'You\'re in your dashboard! I can help you navigate, update your profile, or answer any questions about the features.';
    }
    return 'How can I help you today?';
  }

  /**
   * Order actions by priority and dependencies
   */
  private orderActions(actions: Action[]): Action[] {
    // Create a map of action names to actions
    const actionMap = new Map<string, Action>();
    actions.forEach(action => actionMap.set(action.name, action));

    // Topological sort based on dependencies
    const ordered: Action[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (actionName: string) => {
      if (visiting.has(actionName)) {
        // Circular dependency detected - skip
        return;
      }
      if (visited.has(actionName)) {
        return;
      }

      visiting.add(actionName);
      const action = actionMap.get(actionName);
      if (action) {
        // Visit dependencies first
        if (action.dependencies) {
          action.dependencies.forEach(dep => visit(dep));
        }
        visiting.delete(actionName);
        visited.add(actionName);
        ordered.push(action);
      }
    };

    // Visit all actions
    actions.forEach(action => {
      if (!visited.has(action.name)) {
        visit(action.name);
      }
    });

    // Sort by priority (higher priority first)
    return ordered.sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }

  /**
   * Determine if actions can run in parallel or must be sequential
   */
  private determineSequence(actions: Action[]): 'parallel' | 'sequential' {
    // If any action has dependencies, must be sequential
    const hasDependencies = actions.some(action => 
      action.dependencies && action.dependencies.length > 0
    );

    // If actions modify the same state, must be sequential
    const stateModifyingActions = actions.filter(action =>
      ['UPDATE_FIELD', 'SWITCH_MODE', 'NAVIGATE_STAGE', 'SUBMIT_FORM'].includes(action.type)
    );

    if (hasDependencies || stateModifyingActions.length > 1) {
      return 'sequential';
    }

    return 'parallel';
  }

  /**
   * Estimate execution time for actions
   */
  private estimateTime(actions: Action[], sequence: 'parallel' | 'sequential'): number {
    const actionTimes: Record<ActionType, number> = {
      UPDATE_FIELD: 100,
      SWITCH_MODE: 200,
      SUBMIT_FORM: 1500,
      NAVIGATE_STAGE: 300,
      OFFER_ASSISTANCE: 100,
      REQUEST_SENSORS: 2000,
      ASK_QUESTION: 100,
      CALL_API: 1000,
      UPDATE_UI: 100,
      CREATE_TASK: 800,
      LOAD_TASKS: 500,
      APPROVE_TASK: 600,
      EXECUTE_TASK: 2000,
      REJECT_TASK: 400,
    };

    if (sequence === 'parallel') {
      // Parallel: take the longest action
      return Math.max(...actions.map(action => actionTimes[action.type] || 500));
    } else {
      // Sequential: sum all actions
      return actions.reduce((sum, action) => sum + (actionTimes[action.type] || 500), 0);
    }
  }

  /**
   * Plan actions for create task intent
   */
  private planCreateTaskActions(
    intent: IntentClassification,
    analysis: BusinessLogicAnalysis,
    context: AgentContext
  ): Action[] {
    const actions: Action[] = [];

    // Create task action
    actions.push({
      type: 'CREATE_TASK',
      name: 'createTask',
      parameters: {
        taskType: intent.entities?.taskType,
        title: intent.entities?.title,
        description: intent.entities?.description,
        relatedEntity: intent.entities?.relatedEntity,
        businessLogic: analysis,
      },
      priority: 1,
      retryable: false,
    });

    // Update UI to show task created
    actions.push({
      type: 'UPDATE_UI',
      name: 'updateTaskList',
      parameters: {
        action: 'task_created',
        message: 'Task created successfully. Please review and approve.',
      },
      priority: 2,
      retryable: false,
      dependencies: ['createTask'],
    });

    return actions;
  }

  /**
   * Plan actions for view/review tasks intent
   */
  private planViewTasksActions(
    analysis: BusinessLogicAnalysis,
    context: AgentContext
  ): Action[] {
    const actions: Action[] = [];

    // Load tasks action
    actions.push({
      type: 'LOAD_TASKS',
      name: 'loadTasks',
      parameters: {
        filter: analysis.requiredData || [],
        userId: context.currentUser?.id,
      },
      priority: 1,
      retryable: true,
    });

    // Update UI to show tasks
    actions.push({
      type: 'UPDATE_UI',
      name: 'displayTasks',
      parameters: {
        action: 'show_task_dashboard',
      },
      priority: 2,
      retryable: false,
      dependencies: ['loadTasks'],
    });

    return actions;
  }

  /**
   * Plan actions for approve task intent
   */
  private planApproveTaskActions(
    intent: IntentClassification,
    analysis: BusinessLogicAnalysis,
    context: AgentContext
  ): Action[] {
    const actions: Action[] = [];

    // Approve task action
    actions.push({
      type: 'APPROVE_TASK',
      name: 'approveTask',
      parameters: {
        taskId: intent.entities?.taskId || intent.entities?.task?.id,
        reason: intent.entities?.reason,
        comments: intent.entities?.comments,
      },
      priority: 1,
      retryable: false,
    });

    // Update UI
    actions.push({
      type: 'UPDATE_UI',
      name: 'updateTaskStatus',
      parameters: {
        action: 'task_approved',
        taskId: intent.entities?.taskId || intent.entities?.task?.id,
      },
      priority: 2,
      retryable: false,
      dependencies: ['approveTask'],
    });

    return actions;
  }

  /**
   * Plan actions for execute task intent
   */
  private planExecuteTaskActions(
    intent: IntentClassification,
    analysis: BusinessLogicAnalysis,
    context: AgentContext
  ): Action[] {
    const actions: Action[] = [];

    // Execute task action
    actions.push({
      type: 'EXECUTE_TASK',
      name: 'executeTask',
      parameters: {
        taskId: intent.entities?.taskId || intent.entities?.task?.id,
      },
      priority: 1,
      retryable: true,
    });

    // Update UI
    actions.push({
      type: 'UPDATE_UI',
      name: 'updateTaskStatus',
      parameters: {
        action: 'task_executed',
        taskId: intent.entities?.taskId || intent.entities?.task?.id,
      },
      priority: 2,
      retryable: false,
      dependencies: ['executeTask'],
    });

    return actions;
  }

  /**
   * Plan actions for reject task intent
   */
  private planRejectTaskActions(
    intent: IntentClassification,
    analysis: BusinessLogicAnalysis,
    context: AgentContext
  ): Action[] {
    const actions: Action[] = [];

    // Reject task action (using APPROVE_TASK with approved=false)
    actions.push({
      type: 'APPROVE_TASK',
      name: 'rejectTask',
      parameters: {
        taskId: intent.entities?.taskId || intent.entities?.task?.id,
        approved: false,
        reason: intent.entities?.reason || 'Task rejected by user',
        comments: intent.entities?.comments,
      },
      priority: 1,
      retryable: false,
    });

    // Update UI
    actions.push({
      type: 'UPDATE_UI',
      name: 'updateTaskStatus',
      parameters: {
        action: 'task_rejected',
        taskId: intent.entities?.taskId || intent.entities?.task?.id,
      },
      priority: 2,
      retryable: false,
      dependencies: ['rejectTask'],
    });

    return actions;
  }
}
