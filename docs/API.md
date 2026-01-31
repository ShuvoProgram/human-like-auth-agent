# API Documentation

## Agent Interfaces

### BaseAgent

All agents extend the `BaseAgent` class which provides common functionality.

```typescript
abstract class BaseAgent {
  protected agentName: string;
  protected memoryManager?: MemoryManager;

  abstract execute(context: AgentContext): Promise<AgentResult>;
  
  protected success<T>(data: T, metadata?: Record<string, any>): AgentResult<T>;
  protected error(code: string, message: string, category: AgentError['category'], retryable: boolean, details?: Record<string, any>): AgentResult;
  protected readMemory(key: string): Promise<any>;
  protected writeMemory(key: string, value: any, persistent?: boolean): Promise<void>;
  protected queryMemory(query: string): Promise<any[]>;
}
```

### AgentContext

Context passed to each agent:

```typescript
interface AgentContext {
  userInput?: string;
  isSystemEvent: boolean;
  currentFormState: FormState;
  currentMode: AuthMode;
  currentWorkflowStage: WorkflowStage;
  imageData?: string;
  conversationHistory: Array<{ role: string; parts: any[] }>;
  pipelineId: string;
  timestamp: number;
  previousResults?: Record<string, any>;
}
```

### AgentResult

Standard result structure:

```typescript
interface AgentResult<T = any> {
  success: boolean;
  data: T;
  confidence?: number;
  error?: AgentError;
  metadata?: Record<string, any>;
  requiresClarification?: boolean;
  clarificationQuestion?: string;
}
```

## Pipeline API

### PipelineEngine

Main pipeline orchestrator:

```typescript
class PipelineEngine {
  constructor(memoryManager?: MemoryManager, eventStream?: EventStream);
  
  async execute(context: AgentContext): Promise<PipelineResult>;
  getEventStream(): EventStream;
  getMemoryManager(): MemoryManager;
}
```

### PipelineResult

Result from pipeline execution:

```typescript
interface PipelineResult {
  success: boolean;
  stage: PipelineStage;
  results: {
    intent?: IntentClassification;
    analysis?: BusinessLogicAnalysis;
    plan?: ActionPlan;
    apiResults?: APICallResult[];
  };
  finalActions: Action[];
  error?: AgentError;
  duration: number;
}
```

## Memory API

### MemoryManager

Unified interface for memory operations:

```typescript
class MemoryManager {
  async read(key: string): Promise<any>;
  async write(key: string, value: any, persistent?: boolean): Promise<void>;
  async query(query: MemoryQuery): Promise<any[]>;
  
  getConversationHistory(): Array<{ role: string; parts: any[] }>;
  addMessage(role: string, parts: any[]): void;
  getContext(): Record<string, any>;
  updateContext(updates: Record<string, any>): void;
  
  getUserPreferences(): Record<string, any>;
  saveUserPreferences(preferences: Record<string, any>): void;
  getPastOutcomes(): any[];
  addPastOutcome(outcome: any): void;
  
  clearSession(): void;
  clearAll(): void;
  getStats(): { sessionSize: number; persistentSize: number; totalSize: number };
}
```

### MemoryQuery

Query structure for memory:

```typescript
interface MemoryQuery {
  pattern?: string;
  persistent?: boolean;
  since?: number; // timestamp
  limit?: number;
}
```

## Event Stream API

### EventStream

Event subscription and emission:

```typescript
class EventStream {
  subscribe(handler: EventHandler): string;
  unsubscribe(id: string): void;
  emit(type: PipelineEventType, data: any, pipelineId?: string): void;
  async streamChunks(data: string, pipelineId: string, chunkSize?: number, delay?: number): Promise<void>;
  getHistory(limit?: number): PipelineEvent[];
  clearHistory(): void;
  getSubscriberCount(): number;
}
```

### Event Types

```typescript
type PipelineEventType =
  | 'intent-classified'
  | 'analyzing'
  | 'planning'
  | 'executing'
  | 'complete'
  | 'error'
  | 'streaming-chunk';
```

### Event Handler

```typescript
type EventHandler = (event: PipelineEvent) => void;

interface PipelineEvent {
  type: PipelineEventType;
  data: any;
  timestamp: number;
  pipelineId: string;
}
```

## API Service

### apiService

Abstraction for API calls:

```typescript
class APIService {
  async call(
    endpoint: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    data?: any,
    headers?: Record<string, string>
  ): Promise<any>;
}
```

**Configuration**:
- Default: Mock API (simulated responses)
- Real API: Set `VITE_USE_REAL_API=true` and `VITE_API_BASE_URL`

## Error Handling API

### ErrorHandler

Centralized error handling:

```typescript
class ErrorHandler {
  static createError(error: any, context?: string): AgentError;
  static getUserMessage(error: AgentError): string;
  static isRetryable(error: AgentError): boolean;
  static logError(error: AgentError, context?: Record<string, any>): void;
}
```

### RetryStrategy

Retry logic with exponential backoff:

```typescript
class RetryStrategy {
  constructor(config?: Partial<RetryConfig>);
  
  getDelay(retryAttempt: number): number;
  getMaxRetries(): number;
  shouldRetry(attempt: number): boolean;
  async executeWithRetry<T>(fn: () => Promise<T>, onRetry?: (attempt: number, error: any) => void): Promise<T>;
}
```

## Gemini Service API

### GeminiService

Main service interface (backward compatible):

```typescript
class GeminiService {
  async processUserMessage(
    userMessage: string,
    currentFormState: FormState,
    currentMode: AuthMode,
    history: { role: string; parts: any[] }[],
    isSystemEvent?: boolean,
    imageData?: string,
    workflowStage?: WorkflowStage
  ): Promise<{
    text: string | null;
    toolCalls: any[];
  } | null>;
}
```

**Internal Implementation**:
- Uses `PipelineEngine` for multi-agent processing
- Falls back to legacy implementation on error
- Maintains backward compatibility

## Type Definitions

### Intent Types

```typescript
type IntentType =
  | 'REGISTER_INTENT'
  | 'LOGIN_INTENT'
  | 'HELP_INTENT'
  | 'NAVIGATE_INTENT'
  | 'UPDATE_FIELD_INTENT'
  | 'SUBMIT_FORM_INTENT'
  | 'SWITCH_MODE_INTENT'
  | 'REQUEST_ASSISTANCE_INTENT'
  | 'REQUEST_SENSORS_INTENT'
  | 'UNKNOWN_INTENT';
```

### Action Types

```typescript
type ActionType =
  | 'UPDATE_FIELD'
  | 'SWITCH_MODE'
  | 'SUBMIT_FORM'
  | 'NAVIGATE_STAGE'
  | 'OFFER_ASSISTANCE'
  | 'REQUEST_SENSORS'
  | 'ASK_QUESTION'
  | 'CALL_API'
  | 'UPDATE_UI';
```

### Pipeline Stages

```typescript
type PipelineStage =
  | 'idle'
  | 'classifying'
  | 'analyzing'
  | 'planning'
  | 'executing'
  | 'complete'
  | 'error';
```

## Usage Examples

### Subscribing to Events

```typescript
const eventStream = pipelineEngine.getEventStream();
const subscriberId = eventStream.subscribe((event) => {
  console.log('Pipeline event:', event.type, event.data);
  
  if (event.type === 'intent-classified') {
    // Update UI with intent
  } else if (event.type === 'complete') {
    // Handle completion
  }
});

// Later, unsubscribe
eventStream.unsubscribe(subscriberId);
```

### Using Memory Manager

```typescript
const memoryManager = new MemoryManager();

// Write to memory
await memoryManager.write('user_preference', { theme: 'dark' }, true);

// Read from memory
const preference = await memoryManager.read('user_preference');

// Query memory
const recentOutcomes = await memoryManager.query({
  pattern: 'outcome',
  since: Date.now() - 86400000, // Last 24 hours
  limit: 10
});
```

### Custom Agent

```typescript
class CustomAgent extends BaseAgent {
  constructor(memoryManager?: MemoryManager) {
    super('CustomAgent', memoryManager);
  }

  async execute(context: AgentContext): Promise<AgentResult> {
    // Read from memory
    const previousData = await this.readMemory('previous_data');
    
    // Process context
    const result = this.process(context, previousData);
    
    // Write to memory
    await this.writeMemory('custom_result', result, false);
    
    return this.success(result);
  }
}
```

### Error Handling

```typescript
try {
  const result = await pipelineEngine.execute(context);
  if (!result.success) {
    const userMessage = ErrorHandler.getUserMessage(result.error!);
    // Show user-friendly error
  }
} catch (error) {
  const agentError = ErrorHandler.createError(error, 'Pipeline execution');
  ErrorHandler.logError(agentError);
}
```

## Configuration

### Environment Variables

- `VITE_GEMINI_API_KEY`: Gemini API key
- `VITE_USE_REAL_API`: Set to `true` to use real API (default: false)
- `VITE_API_BASE_URL`: Base URL for real API

### Memory Configuration

- **Session Memory**: Max 1000 entries (configurable)
- **Persistent Memory**: Max 1MB (configurable)
- **Eviction**: LRU for persistent, oldest-first for session

### Retry Configuration

- **Max Retries**: 3 (configurable)
- **Initial Delay**: 1000ms (configurable)
- **Max Delay**: 10000ms (configurable)
- **Backoff Multiplier**: 2 (configurable)

## Extension Points

### Adding Custom Intent

1. Add intent type to `IntentType` union
2. Update `IntentClassifier` to recognize new intent
3. Add business logic in `BusinessLogicAnalyzer`
4. Add action planning in `ActionPlanner`

### Adding Custom Action

1. Add action type to `ActionType` union
2. Add planning logic in `ActionPlanner`
3. Add execution logic in `BackendAPICaller` or UI handler
4. Update tool call mapping in `GeminiService`

### Custom Memory Backend

1. Implement `SessionMemory` or `PersistentMemory` interface
2. Update `MemoryManager` to use custom backend
3. Maintain compatibility with existing API
