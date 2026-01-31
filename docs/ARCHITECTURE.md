# Multi-Agent AI System Architecture

## Overview

This document describes the architecture of the proactive, multi-agent AI system that guides non-technical users through step-by-step workflows. The system is built with a clear pipeline structure, memory management, and event-driven updates.

## System Architecture

### High-Level Flow

```
User Input/UI Event
    ↓
Intent Classifier Agent
    ↓
Business Logic Analyzer Agent
    ↓
Action Planner Agent
    ↓
Backend API Caller Agent
    ↓
UI Update/Response
```

Each stage in the pipeline:
1. Receives context from previous stages
2. Accesses shared memory for context
3. Produces structured output
4. Emits events for optimistic UI updates

## Agent Responsibilities

### 1. Intent Classifier Agent (`agents/IntentClassifier.ts`)

**Purpose**: Classify user input and passive signals into structured intents.

**Responsibilities**:
- Analyze user messages for explicit intents
- Detect passive signals from UI state (page, form completion, errors)
- Output structured intent with confidence scores
- Handle ambiguous inputs by asking clarifying questions

**Input**: User message, UI state, conversation history
**Output**: `IntentClassification` with intent type, confidence, entities

**Key Intents**:
- `REGISTER_INTENT`: User wants to create account
- `LOGIN_INTENT`: User wants to sign in
- `UPDATE_FIELD_INTENT`: User wants to update form field
- `SUBMIT_FORM_INTENT`: User wants to submit form
- `NAVIGATE_INTENT`: User wants to navigate to different stage
- `REQUEST_ASSISTANCE_INTENT`: User needs help
- `REQUEST_SENSORS_INTENT`: User wants to activate sensors

### 2. Business Logic Analyzer Agent (`agents/BusinessLogicAnalyzer.ts`)

**Purpose**: Map intents to business rules and validate constraints.

**Responsibilities**:
- Validate intent against current workflow stage
- Check business rules and constraints
- Determine required data and dependencies
- Identify validation errors

**Input**: Intent classification, current workflow state
**Output**: `BusinessLogicAnalysis` with validation results, required data, constraints

**Business Rules**:
- Registration requires: name, email, gender, location, password
- Login requires: email, password
- Sensors only available during registration
- Form validation (email format, password length)

### 3. Action Planner Agent (`agents/ActionPlanner.ts`)

**Purpose**: Create action sequences from business logic analysis.

**Responsibilities**:
- Generate action sequences based on intent and analysis
- Handle action dependencies and ordering
- Determine parallel vs sequential execution
- Estimate execution time

**Input**: Intent classification, business logic analysis
**Output**: `ActionPlan` with ordered actions, execution strategy

**Action Types**:
- `UPDATE_FIELD`: Update form field
- `SWITCH_MODE`: Switch login/register mode
- `SUBMIT_FORM`: Submit form
- `NAVIGATE_STAGE`: Navigate to workflow stage
- `OFFER_ASSISTANCE`: Offer help to user
- `REQUEST_SENSORS`: Activate camera/location sensors
- `ASK_QUESTION`: Ask user for clarification
- `CALL_API`: Make API call

### 4. Backend API Caller Agent (`agents/BackendAPICaller.ts`)

**Purpose**: Execute secure API calls with retry logic.

**Responsibilities**:
- Execute API calls (mock or real)
- Handle retries with exponential backoff
- Return structured results
- Manage error recovery

**Input**: Action plan with API actions
**Output**: `APICallResult[]` with success status, data, errors

**Features**:
- Mock API by default (configurable)
- Real API support via environment variables
- Automatic retry with exponential backoff
- Error categorization and handling

## Memory Management

### Short-Term Memory (`memory/SessionMemory.ts`)

**Purpose**: Store session-specific context.

**Stores**:
- Conversation history
- Current context (form state, workflow stage)
- Temporary state

**Eviction**: Cleared on page refresh or explicit reset

**Methods**:
- `add(key, value, persistent)`: Add/update entry
- `get(key)`: Retrieve entry
- `query(query)`: Query entries
- `clear()`: Clear non-persistent entries

### Long-Term Memory (`memory/PersistentMemory.ts`)

**Purpose**: Persist user data across sessions.

**Stores**:
- User preferences
- Past outcomes
- Behavior patterns

**Eviction**: LRU with configurable max size (default 1MB)

**Methods**:
- `save(key, value)`: Save entry
- `load(key)`: Load entry
- `evict(key)`: Remove entry
- `getUserPreferences()`: Get user preferences
- `addPastOutcome(outcome)`: Record outcome

### Memory Manager (`memory/MemoryManager.ts`)

**Purpose**: Orchestrate short-term and long-term memory.

**Strategy**:
- **Write-through**: Critical data written to both session and persistent
- **Write-back**: Preferences written to persistent only
- **Read**: Check session first, then persistent

**Methods**:
- `read(key)`: Read from memory (session → persistent)
- `write(key, value, persistent)`: Write to memory
- `query(query)`: Query across both memories
- `getConversationHistory()`: Get chat history
- `getUserPreferences()`: Get preferences
- `addPastOutcome(outcome)`: Record outcome

## Pipeline Orchestration

### Pipeline Engine (`pipeline/PipelineEngine.ts`)

**Purpose**: Orchestrate agent execution in sequence.

**Responsibilities**:
- Execute agents in order
- Pass context between stages
- Handle error propagation
- Emit events for UI updates

**Execution Flow**:
1. Create pipeline context
2. Execute Intent Classifier
3. Execute Business Logic Analyzer
4. Execute Action Planner
5. Execute Backend API Caller (if needed)
6. Return final result

**Error Handling**:
- Errors at any stage stop pipeline
- Error details included in result
- Events emitted for error state

### Event Stream (`pipeline/EventStream.ts`)

**Purpose**: Emit events for optimistic UI updates.

**Events**:
- `intent-classified`: Intent classification complete
- `analyzing`: Business logic analysis in progress
- `planning`: Action planning in progress
- `executing`: API calls in progress
- `complete`: Pipeline execution complete
- `error`: Error occurred
- `streaming-chunk`: Chunk of streaming response

**Methods**:
- `subscribe(handler)`: Subscribe to events
- `unsubscribe(id)`: Unsubscribe
- `emit(type, data, pipelineId)`: Emit event
- `streamChunks(data, pipelineId)`: Simulate streaming

### Pipeline Context (`pipeline/PipelineContext.ts`)

**Purpose**: Maintain state across pipeline execution.

**Stores**:
- Agent context
- Execution history
- Previous results
- Current stage

**Methods**:
- `getContext()`: Get current context
- `updateContext(updates)`: Update context
- `addResult(stage, result)`: Add stage result
- `addError(stage, error)`: Add error
- `getExecutionHistory()`: Get execution history

## Data Flow

### Request Flow

1. **User Input** → `App.tsx` → `processMessage()`
2. **Context Creation** → Agent context with form state, workflow stage
3. **Pipeline Execution** → `PipelineEngine.execute()`
4. **Intent Classification** → Intent with confidence
5. **Business Analysis** → Validation and constraints
6. **Action Planning** → Action sequence
7. **API Execution** → API results (if needed)
8. **Response** → Tool calls and text response
9. **UI Update** → Form updates, navigation, messages

### Memory Flow

1. **Write**: Agents write to memory via `MemoryManager`
2. **Read**: Agents read from memory for context
3. **Query**: Agents query memory for patterns
4. **Persistence**: Critical data persisted to localStorage

## State Transitions

```
[Idle] 
  → [Classifying] (user input/event)
  → [Analyzing] (intent classified)
  → [Planning] (business rules validated)
  → [Executing] (actions planned)
  → [Complete] (API success) OR [Error] (API failure)
  → [Idle] (response sent)
```

## Error Handling

### Error Categories

1. **Network Errors**: API call failures, retryable
2. **Validation Errors**: Invalid input, not retryable
3. **Business Logic Errors**: Rule violations, not retryable
4. **System Errors**: Unexpected errors, may be retryable

### Retry Strategy

- **Exponential Backoff**: Initial delay 1s, max 10s
- **Max Retries**: 3 attempts
- **Circuit Breaker**: Stop retrying after repeated failures

### Error Propagation

- Errors at any stage stop pipeline
- Error details included in result
- User-friendly messages via `ErrorHandler`

## Extension Points

### Adding New Agents

1. Extend `BaseAgent` class
2. Implement `execute(context)` method
3. Add to pipeline in `PipelineEngine`
4. Update types in `agents/types.ts`

### Adding New Actions

1. Define action type in `agents/types.ts`
2. Add action planning logic in `ActionPlanner`
3. Add execution logic in `BackendAPICaller` (if API needed)
4. Update UI handlers in `App.tsx`

### Custom Memory Strategies

1. Extend `SessionMemory` or `PersistentMemory`
2. Implement custom eviction logic
3. Update `MemoryManager` to use custom strategy

## Performance Considerations

- **Memory Eviction**: LRU eviction prevents memory bloat
- **Parallel Actions**: Actions without dependencies run in parallel
- **Streaming**: Chunked responses for better UX
- **Caching**: Session memory caches persistent data

## Security Considerations

- **API Keys**: Stored in environment variables
- **Sensitive Data**: Not stored in persistent memory
- **Input Validation**: All inputs validated before processing
- **Error Messages**: User-friendly, no sensitive data leaked

## Testing Strategy

- **Unit Tests**: Each agent tested in isolation
- **Integration Tests**: Pipeline execution tested end-to-end
- **Memory Tests**: Persistence and eviction tested
- **Error Tests**: Error handling and retries tested

## Future Enhancements

- **Real Streaming**: Replace simulated streaming with real SSE/WebSocket
- **IndexedDB**: Migrate from localStorage to IndexedDB for larger storage
- **Agent Plugins**: Plugin system for custom agents
- **Analytics**: Track agent performance and user behavior
- **A/B Testing**: Test different agent strategies
