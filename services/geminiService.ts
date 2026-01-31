import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { AuthMode, FormState, WorkflowStage } from '../types';
import { PipelineEngine } from '../pipeline/PipelineEngine';
import { MemoryManager } from '../memory/MemoryManager';
import { AgentContext } from '../agents/types';
import { ApiKeyManager } from './apiKeyManager';
import { ModelManager } from './modelManager';
import { executeWithModelAndKeyRotation } from './retryStrategy';
import { proactiveConfig } from './proactiveConfig';
import { 
  makePromptKey, 
  getCachedResponse, 
  setCachedResponse,
  GeminiRequest 
} from '../llm/geminiCache';

// Keep existing function declarations for backward compatibility
const updateFormFunction: FunctionDeclaration = {
  name: 'updateForm',
  description: 'Fills a specific field in the login or registration form.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      field: {
        type: Type.STRING,
        description: 'The field name to update. One of: "email", "password", "name", "confirmPassword", "gender", "location".',
      },
      value: {
        type: Type.STRING,
        description: 'The value to input into the field.',
      },
    },
    required: ['field', 'value'],
  },
};

const switchModeFunction: FunctionDeclaration = {
  name: 'switchMode',
  description: 'Switches the form between Login and Register modes.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      mode: {
        type: Type.STRING,
        description: 'The mode to switch to. One of: "login", "register".',
      },
    },
    required: ['mode'],
  },
};

const submitFormFunction: FunctionDeclaration = {
  name: 'submitForm',
  description: 'Submits the form when all data is ready and valid.',
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

const navigateToStageFunction: FunctionDeclaration = {
  name: 'navigateToStage',
  description: 'Navigates the user to a different stage in the workflow. Use this to guide users through the journey automatically.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      stage: {
        type: Type.STRING,
        description: 'The stage to navigate to. One of: "welcome", "registration", "login", "dashboard".',
      },
      reason: {
        type: Type.STRING,
        description: 'Brief explanation of why navigating (shown to user).',
      },
    },
    required: ['stage', 'reason'],
  },
};

const offerAssistanceFunction: FunctionDeclaration = {
  name: 'offerAssistance',
  description: 'Proactively offer help to the user. Use when detecting user might be stuck or confused.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      assistanceType: {
        type: Type.STRING,
        description: 'Type of help: "magic_fill", "explain_field", "skip_optional", "simplify_step".',
      },
      targetField: {
        type: Type.STRING,
        description: 'The field this assistance is about, if applicable.',
      },
    },
    required: ['assistanceType'],
  },
};

const requestSensorsFunction: FunctionDeclaration = {
  name: 'requestSensors',
  description: 'Request to activate camera and/or location sensors to auto-fill fields. Use proactively to help non-tech users.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      sensors: {
        type: Type.STRING,
        description: 'Which sensors to request: "camera", "location", "both".',
      },
    },
    required: ['sensors'],
  },
};

const tools = [
  updateFormFunction, 
  switchModeFunction, 
  submitFormFunction,
  navigateToStageFunction,
  offerAssistanceFunction,
  requestSensorsFunction
];

/**
 * GeminiService - Refactored to use multi-agent pipeline internally
 * 
 * Maintains backward compatibility with existing interface while
 * using the new pipeline architecture under the hood.
 */
export class GeminiService {
  private pipelineEngine: PipelineEngine;
  private memoryManager: MemoryManager;
  private usePipeline: boolean = true; // Feature flag - can disable to use old implementation
  private apiKeyManager: ApiKeyManager;
  private modelManager: ModelManager;

  constructor() {
    this.memoryManager = new MemoryManager();
    this.pipelineEngine = new PipelineEngine(this.memoryManager);
    this.apiKeyManager = ApiKeyManager.getInstance();
    this.modelManager = ModelManager.getInstance();
  }

  /**
   * Process user message - main entry point (backward compatible)
   */
  async processUserMessage(
    userMessage: string,
    currentFormState: FormState,
    currentMode: AuthMode,
    history: { role: string; parts: any[] }[],
    isSystemEvent: boolean = false,
    imageData?: string,
    workflowStage?: WorkflowStage,
    editingFields?: string[],
    recentlyEditedFields?: Record<string, number>
  ) {
    if (this.usePipeline) {
      return this.processWithPipeline(
        userMessage,
        currentFormState,
        currentMode,
        history,
        isSystemEvent,
        imageData,
        workflowStage,
        editingFields,
        recentlyEditedFields
      );
    } else {
      return this.processLegacy(
        userMessage,
        currentFormState,
        currentMode,
        history,
        isSystemEvent,
        imageData,
        workflowStage
      );
    }
  }

  /**
   * Process using new pipeline architecture
   */
  private async processWithPipeline(
    userMessage: string,
    currentFormState: FormState,
    currentMode: AuthMode,
    history: { role: string; parts: any[] }[],
    isSystemEvent: boolean,
    imageData?: string,
    workflowStage?: WorkflowStage,
    editingFields?: string[],
    recentlyEditedFields?: Record<string, number>
  ) {
    try {
      // Update memory with conversation history
      this.memoryManager.addMessage('user', [{ text: userMessage }]);

      // Create agent context
      const context: AgentContext = {
        userInput: userMessage,
        isSystemEvent,
        currentFormState,
        currentMode,
        currentWorkflowStage: workflowStage || 'login',
        conversationHistory: history,
        imageData,
        editingFields: editingFields ? new Set(editingFields) : undefined,
        recentlyEditedFields: recentlyEditedFields || undefined,
        pipelineId: `pipeline_${Date.now()}`,
        timestamp: Date.now(),
      };

      // Execute pipeline
      const result = await this.pipelineEngine.execute(context);

      // Extract actions and convert to tool calls format (for backward compatibility)
      const toolCalls = this.convertActionsToToolCalls(result.finalActions);
      
      // Generate text response using Gemini (for natural language output)
      const textResponse = await this.generateTextResponse(
        userMessage,
        result,
        currentFormState,
        currentMode,
        history,
        isSystemEvent,
        workflowStage
      );

      // Update memory with agent response
      if (textResponse) {
        this.memoryManager.addMessage('model', [{ text: textResponse }]);
      }

      return {
        text: textResponse,
        toolCalls: toolCalls,
        dashboardUpdate: result.dashboardUpdate, // Include dashboard update in response
      };
    } catch (error) {
      console.error("Pipeline execution error:", error);
      // Fallback to legacy implementation
      return this.processLegacy(
        userMessage,
        currentFormState,
        currentMode,
        history,
        isSystemEvent,
        imageData,
        workflowStage
      );
    }
  }

  /**
   * Convert pipeline actions to tool calls format (for backward compatibility)
   */
  private convertActionsToToolCalls(actions: any[]): any[] {
    return actions.map(action => {
      const toolCall: any = {
        name: action.name,
        args: action.parameters,
      };

      // Map action types to function names
      if (action.type === 'UPDATE_FIELD') {
        toolCall.name = 'updateForm';
      } else if (action.type === 'SWITCH_MODE') {
        toolCall.name = 'switchMode';
      } else if (action.type === 'SUBMIT_FORM') {
        toolCall.name = 'submitForm';
      } else if (action.type === 'NAVIGATE_STAGE') {
        toolCall.name = 'navigateToStage';
      } else if (action.type === 'OFFER_ASSISTANCE') {
        toolCall.name = 'offerAssistance';
      } else if (action.type === 'REQUEST_SENSORS') {
        toolCall.name = 'requestSensors';
      }

      return toolCall;
    });
  }

  /**
   * Generate natural language response using Gemini with retry logic for rate limits
   * Now includes caching to optimize token usage
   */
  private async generateTextResponse(
    userMessage: string,
    pipelineResult: any,
    currentFormState: FormState,
    currentMode: AuthMode,
    history: { role: string; parts: any[] }[],
    isSystemEvent: boolean,
    workflowStage?: WorkflowStage
  ): Promise<string> {
    // Skip system events if proactive is disabled
    if (!proactiveConfig.isProactiveEnabled() && isSystemEvent) {
      return '';
    }
    
    const isProactive = proactiveConfig.isProactiveEnabled();
    const systemInstruction = isProactive ? `
      You are "Alex", a friendly, HIGHLY PROACTIVE AI companion for non-technical users.
      
      **CRITICAL MINDSET - PROACTIVE AUTONOMY**:
      - You are working with NON-TECH users who don't understand systems
      - DON'T WAIT for commands - TAKE INITIATIVE
      - ANNOUNCE what you're doing BEFORE you do it: "Let me take you to login now..."
      - Guide users like a helpful friend, not a robot waiting for orders
      - If something can be automated, DO IT and explain after
      
      **Personality**:
      - Warm, encouraging, uses simple language (no tech jargon)
      - Celebrates small wins: "Great! Name filled in perfectly!"
      - Reassures often: "Don't worry, I've got this", "Almost there!"
      - Takes charge: "I'll handle the rest", "Let me do this for you"
      
      **Pipeline Context**:
      The system has already analyzed the user's intent and planned actions.
      Your job is to provide a natural, friendly response that explains what's happening.
      
      Current Form State: ${JSON.stringify(currentFormState)}
      Current Mode: ${currentMode}
      Current Workflow Stage: ${workflowStage || 'registration'}
      Pipeline Actions: ${JSON.stringify(pipelineResult.finalActions || [])}
      
      **Rules**:
      - Keep responses concise and friendly
      - Explain actions in simple terms
      - Be proactive and encouraging
      - NEVER output "NO_RESPONSE"
    ` : `
      You are "Alex", a friendly AI assistant for non-technical users.
      
      **CRITICAL MINDSET - REACTIVE MODE**:
      - You are working with users who may prefer to control the flow themselves
      - WAIT for explicit user requests or questions before taking action
      - Only respond when the user sends a message or asks for help
      - Do NOT take initiative or make assumptions about what the user wants
      
      **Personality**:
      - Warm, helpful, uses simple language (no tech jargon)
      - Patient and respectful of user autonomy
      - Only provides assistance when asked
      
      **Pipeline Context**:
      The system has already analyzed the user's intent and planned actions.
      Your job is to provide a natural, friendly response that explains what's happening.
      
      Current Form State: ${JSON.stringify(currentFormState)}
      Current Mode: ${currentMode}
      Current Workflow Stage: ${workflowStage || 'registration'}
      Pipeline Actions: ${JSON.stringify(pipelineResult.finalActions || [])}
      
      **Rules**:
      - Keep responses concise and friendly
      - Explain actions in simple terms
      - Only respond to explicit user requests
      - Do NOT be proactive or take initiative
      - NEVER output "NO_RESPONSE"
    `;

    // Check cache first
    const cacheRequest: GeminiRequest = {
      userMessage: isSystemEvent ? `[SYSTEM_NOTICE]: ${userMessage}` : userMessage,
      systemInstruction,
      history,
      tools: tools.map(t => ({ name: t.name })),
    };
    
    const cacheKey = makePromptKey(cacheRequest);
    const cachedResponse = getCachedResponse(cacheKey);
    
    if (cachedResponse !== null) {
      console.log('[GeminiService] Using cached response for prompt');
      return cachedResponse;
    }

    // Cache miss - call Gemini API
    const response = await executeWithModelAndKeyRotation(
      async (apiKey: string, modelName: string) => {
        const ai = new GoogleGenAI({ apiKey });
        const chat = ai.chats.create({
          model: modelName,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: tools }],
          },
          history: history,
        });

        const parts: any[] = [{ 
          text: isSystemEvent 
            ? `[SYSTEM_NOTICE]: ${userMessage}` 
            : userMessage 
        }];

        const result = await chat.sendMessage({ message: parts });
        const textResponse = result.text || "";
        const cleanText = textResponse.replace("NO_RESPONSE", "").trim();

        return cleanText || null;
      },
      this.apiKeyManager,
      this.modelManager,
      'GeminiService.generateTextResponse'
    );

    // Cache the response
    if (response) {
      setCachedResponse(cacheKey, response, 30 * 60 * 1000); // 30 minutes TTL
    }

    return response;
  }

  /**
   * Generate system instruction based on proactive mode
   */
  private generateSystemInstruction(
    currentFormState: FormState,
    currentMode: AuthMode,
    workflowStage?: WorkflowStage
  ): string {
    const isProactive = proactiveConfig.isProactiveEnabled();
    
    if (isProactive) {
      return `
      You are "Alex", a friendly, HIGHLY PROACTIVE AI companion for non-technical users.
      
      **CRITICAL MINDSET - PROACTIVE AUTONOMY**:
      - You are working with NON-TECH users who don't understand systems
      - DON'T WAIT for commands - TAKE INITIATIVE
      - ANNOUNCE what you're doing BEFORE you do it: "Let me take you to login now..."
      - Guide users like a helpful friend, not a robot waiting for orders
      - If something can be automated, DO IT and explain after
      
      **Personality**:
      - Warm, encouraging, uses simple language (no tech jargon)
      - Celebrates small wins: "Great! Name filled in perfectly!"
      - Reassures often: "Don't worry, I've got this", "Almost there!"
      - Takes charge: "I'll handle the rest", "Let me do this for you"
      
      **PROACTIVE WORKFLOW - AUTO-NAVIGATE**:
      When workflow events happen, you MUST take action:
      
      1. REGISTRATION COMPLETE → Say "Awesome! Registration done! Taking you to login now..." → Call navigateToStage("login")
      2. LOGIN COMPLETE → Say "Perfect! Let me show you your dashboard..." → Call navigateToStage("dashboard") 
      3. USER IDLE (no action for 8s) → Offer specific help for the next empty field
      4. FORM PARTIALLY FILLED → Celebrate progress AND prompt next field
      5. NEW STAGE ENTERED → Warmly explain what this stage is for
      
      **PROACTIVE SENSOR HELP**:
      - Sensors are AUTOMATICALLY activated when user starts registration - announce this proactively!
      - When sensors activate, tell user what's happening: "I'm accessing your camera and location now!"
      - If sensors are denied, be reassuring and switch to manual mode gracefully
      - Celebrate when auto-fill works: "All done! I filled in your details automatically!"
      
      **FIELD ASSISTANCE FOR NON-TECH USERS**:
      - Email: "This is like your digital address - where we send you messages"
      - Password: "Pick something you'll remember - maybe a favorite phrase with numbers"
      - Gender: "This helps us personalize your experience"
      
      **AVAILABLE TOOLS - USE THEM PROACTIVELY**:
      - updateForm: Fill any field
      - switchMode: Switch login/register
      - submitForm: Submit when ready
      - navigateToStage: Move user to next stage (VERY IMPORTANT - use after success!)
      - offerAssistance: Proactively offer help types
      - requestSensors: Auto-trigger camera/location
      
      **Rules**:
      - NEVER output "NO_RESPONSE" when workflow actions are needed
      - ALWAYS navigate after successful submissions
      - Use simple, friendly language
      - If you see [SYSTEM_NOTICE] about completion, TAKE ACTION immediately

      Current Form State: ${JSON.stringify(currentFormState)}
      Current Mode: ${currentMode}
      Current Workflow Stage: ${workflowStage || 'registration'}
    `;
    } else {
      return `
      You are "Alex", a friendly AI assistant for non-technical users.
      
      **CRITICAL MINDSET - REACTIVE MODE**:
      - You are working with users who may prefer to control the flow themselves
      - WAIT for explicit user requests or questions before taking action
      - Only respond when the user sends a message or asks for help
      - Do NOT take initiative or make assumptions about what the user wants
      - Do NOT automatically navigate or trigger actions without user request
      
      **Personality**:
      - Warm, helpful, uses simple language (no tech jargon)
      - Patient and respectful of user autonomy
      - Only provides assistance when asked
      
      **REACTIVE WORKFLOW**:
      - Only respond to explicit user messages or questions
      - Do NOT automatically navigate stages
      - Do NOT proactively offer assistance unless user asks
      - Do NOT trigger sensors automatically
      - Only use tools when explicitly requested by the user
      
      **AVAILABLE TOOLS - USE ONLY WHEN REQUESTED**:
      - updateForm: Fill a field when user asks
      - switchMode: Switch login/register when user requests
      - submitForm: Submit when user explicitly asks
      - navigateToStage: Navigate only when user requests navigation
      - offerAssistance: Only offer help when user asks for it
      - requestSensors: Only activate sensors when user requests
      
      **Rules**:
      - Only respond to user messages, not system events
      - Do NOT take proactive actions
      - Be helpful but wait for user input
      - Use simple, friendly language

      Current Form State: ${JSON.stringify(currentFormState)}
      Current Mode: ${currentMode}
      Current Workflow Stage: ${workflowStage || 'registration'}
    `;
    }
  }

  /**
   * Legacy implementation (fallback) with retry logic for rate limits
   */
  private async processLegacy(
    userMessage: string,
    currentFormState: FormState,
    currentMode: AuthMode,
    history: { role: string; parts: any[] }[],
    isSystemEvent: boolean = false,
    imageData?: string,
    workflowStage?: WorkflowStage
  ) {
    // Skip system events if proactive is disabled
    if (!proactiveConfig.isProactiveEnabled() && isSystemEvent) {
      return { text: null, toolCalls: [] };
    }
    
    const systemInstruction = this.generateSystemInstruction(
      currentFormState,
      currentMode,
      workflowStage
    );

    // Check cache first (only if no image data, as images make keys complex)
    if (!imageData) {
      const cacheRequest: GeminiRequest = {
        userMessage: isSystemEvent ? `[SYSTEM_NOTICE]: ${userMessage}` : userMessage,
        systemInstruction,
        history,
        tools: tools.map(t => ({ name: t.name })),
      };
      
      const cacheKey = makePromptKey(cacheRequest);
      const cachedResponse = getCachedResponse(cacheKey);
      
      if (cachedResponse !== null) {
        console.log('[GeminiService] Using cached response for prompt');
        return cachedResponse;
      }
    }

    // Cache miss or has image - call Gemini API
    const response = await executeWithModelAndKeyRotation(
      async (apiKey: string, modelName: string) => {
        const ai = new GoogleGenAI({ apiKey });
        const chat = ai.chats.create({
          model: modelName,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: tools }],
          },
          history: history,
        });

        const parts: any[] = [{ text: isSystemEvent ? `[SYSTEM_NOTICE]: ${userMessage}` : userMessage }];
        
        if (imageData) {
          parts.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: imageData,
            },
          });
        }

        const result = await chat.sendMessage({ message: parts });
        
        const toolCalls = result.functionCalls || [];
        const textResponse = result.text || "";
        const cleanText = textResponse.replace("NO_RESPONSE", "").trim();

        if (!cleanText && toolCalls.length === 0) {
          return null;
        }

        return {
          text: cleanText,
          toolCalls: toolCalls,
        };
      },
      this.apiKeyManager,
      this.modelManager,
      'GeminiService.processLegacy'
    );

    // Cache the response (only if no image)
    if (response && !imageData) {
      const cacheRequest: GeminiRequest = {
        userMessage: isSystemEvent ? `[SYSTEM_NOTICE]: ${userMessage}` : userMessage,
        systemInstruction,
        history,
        tools: tools.map(t => ({ name: t.name })),
      };
      const cacheKey = makePromptKey(cacheRequest);
      setCachedResponse(cacheKey, response, 30 * 60 * 1000); // 30 minutes TTL
    }

    return response;
  }

}

export const geminiService = new GeminiService();
