import { BaseAgent } from './BaseAgent';
import { AgentContext, AgentResult, IntentClassification, IntentType, PassiveSignal } from './types';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import { ApiKeyManager } from '../services/apiKeyManager';
import { ModelManager } from '../services/modelManager';
import { executeWithModelAndKeyRotation } from '../services/retryStrategy';
import { 
  makePromptKey, 
  getCachedResponse, 
  setCachedResponse,
  GeminiRequest 
} from '../llm/geminiCache';

/**
 * Intent Classifier Agent
 * 
 * Classifies user input and passive signals (page state, actions) into structured intents.
 * Uses Gemini AI with function calling for classification.
 */
export class IntentClassifier extends BaseAgent {
  private apiKeyManager: ApiKeyManager;
  private modelManager: ModelManager;

  constructor(memoryManager?: any) {
    super('IntentClassifier', memoryManager);
    this.apiKeyManager = ApiKeyManager.getInstance();
    this.modelManager = ModelManager.getInstance();
  }

  /**
   * Classify user intent from input and context
   */
  async execute(context: AgentContext): Promise<AgentResult<IntentClassification>> {
    this.log('Classifying intent', { userInput: context.userInput?.substring(0, 50) });

    try {
      // Detect passive signals from UI state
      const passiveSignals = this.detectPassiveSignals(context);

      // Classify intent using Gemini
      const classification = await this.classifyWithGemini(context, passiveSignals);

      // Store intent in memory for future reference
      await this.writeMemory('last_intent', classification, false);

      return this.success(classification, {
        passiveSignalsDetected: passiveSignals.length,
        timestamp: Date.now(),
      });
    } catch (error: any) {
      this.logError('Intent classification failed', error);
      return this.error(
        'CLASSIFICATION_FAILED',
        `Failed to classify intent: ${error.message}`,
        'system',
        true
      );
    }
  }

  /**
   * Detect passive signals from UI state
   */
  private detectPassiveSignals(context: AgentContext): PassiveSignal[] {
    const signals: PassiveSignal[] = [];
    const now = Date.now();

    // Detect page state
    signals.push({
      type: 'page_state',
      value: {
        stage: context.currentWorkflowStage,
        mode: context.currentMode,
      },
      timestamp: now,
    });

    // Detect form completion state
    const formState = context.currentFormState;
    const filledFields = Object.entries(formState).filter(([_, value]) => 
      value && value.toString().trim() !== ''
    ).length;
    const totalFields = Object.keys(formState).length;
    const completionPercentage = (filledFields / totalFields) * 100;

    if (completionPercentage > 0) {
      signals.push({
        type: 'form_completion',
        value: {
          percentage: completionPercentage,
          filledFields,
          totalFields,
        },
        timestamp: now,
      });
    }

    // Detect if form is complete
    const isComplete = this.isFormComplete(context);
    if (isComplete) {
      signals.push({
        type: 'form_completion',
        value: { complete: true },
        timestamp: now,
      });
    }

    // Detect system events (idle, errors, etc.)
    if (context.isSystemEvent && context.userInput) {
      if (context.userInput.includes('IDLE') || context.userInput.includes('stopped interacting')) {
        signals.push({
          type: 'idle_state',
          value: { duration: 8000 }, // Default idle duration
          timestamp: now,
        });
      }
      if (context.userInput.includes('SUCCESSFUL') || context.userInput.includes('COMPLETE')) {
        signals.push({
          type: 'page_state',
          value: { success: true },
          timestamp: now,
        });
      }
      if (context.userInput.includes('FAILED') || context.userInput.includes('ERROR')) {
        signals.push({
          type: 'error_state',
          value: { hasError: true },
          timestamp: now,
        });
      }
    }

    return signals;
  }

  /**
   * Check if form is complete based on current mode
   */
  private isFormComplete(context: AgentContext): boolean {
    const form = context.currentFormState;
    const mode = context.currentMode;

    if (mode === 'register') {
      return !!(
        form.name?.trim() &&
        form.email?.trim() &&
        form.gender?.trim() &&
        form.location?.trim() &&
        form.password?.trim()
      );
    } else {
      return !!(form.email?.trim() && form.password?.trim());
    }
  }

  /**
   * Classify intent using Gemini AI with retry logic for rate limits
   */
  private async classifyWithGemini(
    context: AgentContext,
    passiveSignals: PassiveSignal[]
  ): Promise<IntentClassification> {
    const classifyIntentFunction: FunctionDeclaration = {
      name: 'classifyIntent',
      description: 'Classify the user intent from their input and context',
      parameters: {
        type: Type.OBJECT,
        properties: {
          intent: {
            type: Type.STRING,
            description: 'The classified intent type',
            enum: [
              'REGISTER_INTENT',
              'LOGIN_INTENT',
              'HELP_INTENT',
              'NAVIGATE_INTENT',
              'UPDATE_FIELD_INTENT',
              'SUBMIT_FORM_INTENT',
              'SWITCH_MODE_INTENT',
              'REQUEST_ASSISTANCE_INTENT',
              'REQUEST_SENSORS_INTENT',
              'CREATE_TASK_INTENT',
              'REVIEW_TASK_INTENT',
              'APPROVE_TASK_INTENT',
              'EXECUTE_TASK_INTENT',
              'REJECT_TASK_INTENT',
              'VIEW_TASKS_INTENT',
              'UNKNOWN_INTENT',
            ],
          },
          confidence: {
            type: Type.NUMBER,
            description: 'Confidence score between 0 and 1',
          },
          entities: {
            type: Type.OBJECT,
            description: 'Extracted entities from the input (field names, values, etc.)',
          },
          requiresClarification: {
            type: Type.BOOLEAN,
            description: 'Whether the intent is ambiguous and needs clarification',
          },
          clarificationQuestion: {
            type: Type.STRING,
            description: 'Question to ask if clarification is needed',
          },
        },
        required: ['intent', 'confidence'],
      },
    };

    const systemInstruction = `
      You are an Intent Classifier for a user authentication system.
      
      Your job is to classify user input and passive signals into structured intents.
      
      **Available Intents:**
      - REGISTER_INTENT: User wants to create a new account
      - LOGIN_INTENT: User wants to sign in
      - HELP_INTENT: User needs help or has questions
      - NAVIGATE_INTENT: User wants to navigate to a different stage
      - UPDATE_FIELD_INTENT: User wants to update a form field
      - SUBMIT_FORM_INTENT: User wants to submit the form
      - SWITCH_MODE_INTENT: User wants to switch between login/register modes
      - REQUEST_ASSISTANCE_INTENT: User wants assistance (magic fill, explanations, etc.)
      - REQUEST_SENSORS_INTENT: User wants to activate camera/location sensors
      - CREATE_TASK_INTENT: User wants to create a new task (e.g., "create purchase order", "adjust inventory")
      - REVIEW_TASK_INTENT: User wants to review tasks (e.g., "show me my tasks", "what tasks do I have")
      - APPROVE_TASK_INTENT: User wants to approve a task (e.g., "approve task #123", "approve this purchase order")
      - EXECUTE_TASK_INTENT: User wants to execute a task (e.g., "execute task", "run this task")
      - REJECT_TASK_INTENT: User wants to reject a task (e.g., "reject task", "deny this request")
      - VIEW_TASKS_INTENT: User wants to view their tasks (e.g., "show tasks", "list my tasks")
      - UNKNOWN_INTENT: Intent cannot be determined
      
      **Context:**
      - Current Stage: ${context.currentWorkflowStage}
      - Current Mode: ${context.currentMode}
      - Form State: ${JSON.stringify(context.currentFormState)}
      - Passive Signals: ${JSON.stringify(passiveSignals)}
      
      **Rules:**
      1. If user input is empty but there are passive signals (like form complete, idle state), infer intent from signals
      2. System events (marked with [SYSTEM_NOTICE]) should be classified based on their content
      3. If intent is ambiguous (confidence < 0.7), set requiresClarification to true
      4. Extract relevant entities (field names, values, stage names) from the input
      5. Be proactive - if form is complete, suggest SUBMIT_FORM_INTENT
      6. If user is idle, suggest HELP_INTENT or REQUEST_ASSISTANCE_INTENT
      
      **Examples:**
      - "I want to register" → REGISTER_INTENT (confidence: 0.95)
      - "Sign me in" → LOGIN_INTENT (confidence: 0.9)
      - "Fill in my email" → UPDATE_FIELD_INTENT (confidence: 0.85, entities: {field: "email"})
      - System event: "REGISTRATION SUCCESSFUL" → NAVIGATE_INTENT (confidence: 0.9, entities: {targetStage: "login"})
      - "Create a purchase order for 100 units" → CREATE_TASK_INTENT (confidence: 0.9, entities: {taskType: "PURCHASE_ORDER_CREATE", quantity: 100})
      - "Show me my tasks" → VIEW_TASKS_INTENT (confidence: 0.95)
      - "Approve task #123" → APPROVE_TASK_INTENT (confidence: 0.9, entities: {taskId: "123"})
      - "Review pending tasks" → REVIEW_TASK_INTENT (confidence: 0.85)
    `;

    const userMessage = context.isSystemEvent
      ? `[SYSTEM_NOTICE]: ${context.userInput}`
      : context.userInput || 'No user input provided. Classify based on passive signals.';

    const parts: any[] = [{ text: userMessage }];
    
    if (context.imageData) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: context.imageData,
        },
      });
    }

    // Check cache first (only if no image data)
    if (!context.imageData) {
      const cacheRequest: GeminiRequest = {
        userMessage,
        systemInstruction,
        history: context.conversationHistory,
        tools: [{ name: 'classifyIntent' }],
      };
      
      const cacheKey = makePromptKey(cacheRequest);
      const cachedResponse = getCachedResponse(cacheKey);
      
      if (cachedResponse !== null) {
        console.log('[IntentClassifier] Using cached response for intent classification');
        return cachedResponse;
      }
    }

    // Cache miss or has image - call Gemini API
    const classification = await executeWithModelAndKeyRotation(
      async (apiKey: string, modelName: string) => {
        const ai = new GoogleGenAI({ apiKey });
        const chat = ai.chats.create({
          model: modelName,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: [classifyIntentFunction] }],
          },
          history: context.conversationHistory,
        });

        const result = await chat.sendMessage({ message: parts });

        // Extract function call result
        const functionCalls = result.functionCalls || [];
        if (functionCalls.length > 0 && functionCalls[0].name === 'classifyIntent') {
          const args = functionCalls[0].args as any;
          return {
            intent: args.intent as IntentType,
            confidence: args.confidence as number,
            entities: args.entities || {},
            requiresClarification: args.requiresClarification || false,
            clarificationQuestion: args.clarificationQuestion,
            passiveSignals,
          };
        }

        // Fallback: try to extract from text response
        const textResponse = result.text || '';
        return this.fallbackClassification(textResponse, passiveSignals);
      },
      this.apiKeyManager,
      this.modelManager,
      'IntentClassifier'
    );

    // Cache the response (only if no image)
    if (!context.imageData && classification) {
      const cacheRequest: GeminiRequest = {
        userMessage,
        systemInstruction,
        history: context.conversationHistory,
        tools: [{ name: 'classifyIntent' }],
      };
      const cacheKey = makePromptKey(cacheRequest);
      setCachedResponse(cacheKey, classification, 30 * 60 * 1000); // 30 minutes TTL
    }

    return classification;
  }


  /**
   * Fallback classification when function calling fails
   */
  private fallbackClassification(
    textResponse: string,
    passiveSignals: PassiveSignal[]
  ): IntentClassification {
    const lowerText = textResponse.toLowerCase();
    
    // Check for explicit intents in response
    if (lowerText.includes('register') || lowerText.includes('sign up') || lowerText.includes('create account')) {
      return {
        intent: 'REGISTER_INTENT',
        confidence: 0.8,
        entities: {},
        requiresClarification: false,
        passiveSignals,
      };
    }
    
    if (lowerText.includes('login') || lowerText.includes('sign in')) {
      return {
        intent: 'LOGIN_INTENT',
        confidence: 0.8,
        entities: {},
        requiresClarification: false,
        passiveSignals,
      };
    }

    // Check passive signals
    const formCompleteSignal = passiveSignals.find(s => 
      s.type === 'form_completion' && s.value?.complete === true
    );
    if (formCompleteSignal) {
      return {
        intent: 'SUBMIT_FORM_INTENT',
        confidence: 0.7,
        entities: {},
        requiresClarification: false,
        passiveSignals,
      };
    }

    // Default to unknown
    return {
      intent: 'UNKNOWN_INTENT',
      confidence: 0.5,
      entities: {},
      requiresClarification: true,
      clarificationQuestion: 'Could you clarify what you\'d like to do?',
      passiveSignals,
    };
  }
}
