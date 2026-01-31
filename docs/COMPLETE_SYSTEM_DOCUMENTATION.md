# Human-Like Auth Agent - Complete System Documentation

## 1. System Overview

### Purpose
A proactive, multi-agent AI system that guides non-technical users through authentication workflows (login/registration) and task management. The system uses Google Gemini AI to provide human-like assistance, automatically filling forms, detecting user needs, and managing role-based tasks.

### Key Features
- **Proactive AI Assistant**: Detects user needs and offers help automatically
- **Multi-Agent Pipeline**: Sequential agents process user input through classification, analysis, planning, and execution
- **Memory Management**: Short-term (session) and long-term (persistent) memory for context retention
- **Task Management**: Role-based task prioritization, approval workflow, and incomplete task tracking
- **Magic Fill**: Camera and location sensors for auto-filling registration forms
- **Event-Driven UI**: Optimistic updates via event stream

### Technology Stack
- **Frontend**: React 19, TypeScript, Vite
- **AI**: Google Gemini 2.5 Flash (via @google/genai)
- **Storage**: localStorage (persistent memory), sessionStorage (session memory)
- **UI**: Tailwind CSS, Lucide React icons

## 2. System Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        User Interface                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   App.tsx    │  │  Components  │  │    Hooks    │      │
│  └──────┬───────┘  └──────┬────────┘  └──────┬───────┘      │
└─────────┼──────────────────┼──────────────────┼─────────────┘
          │                  │                  │
          ▼                  ▼                  ▼
┌─────────────────────────────────────────────────────────────┐
│                    Gemini Service Layer                      │
│  ┌──────────────────────────────────────────────────────┐   │
│  │         geminiService.processUserMessage()           │   │
│  │  (Function calling, conversation management)         │   │
│  └───────────────────────┬────────────────────────────┘   │
└──────────────────────────┼────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    Pipeline Engine                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │ Intent   │→ │Business  │→ │  Action  │→ │   API    │   │
│  │Classifier│  │ Analyzer │  │ Planner  │  │ Caller   │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐                      │
│  │Task Creation │  │Task Execution│                      │
│  │   Agent      │  │    Agent     │                      │
│  └──────────────┘  └──────────────┘                      │
└──────────────────────────┬─────────────────────────────────┘
                            │
          ┌─────────────────┼─────────────────┐
          ▼                 ▼                 ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│   Memory     │  │   Event      │  │   Services   │
│   Manager    │  │   Stream     │  │   (Tasks,    │
│              │  │              │  │    API, etc) │
└──────────────┘  └──────────────┘  └──────────────┘
```

### Component Layers

1. **Presentation Layer** (`components/`, `App.tsx`)
   - React components for UI rendering
   - Form displays, chat interface, dashboards
   - User interaction handlers

2. **Service Layer** (`services/`)
   - Gemini AI integration
   - API service (mock/real)
   - Task management services
   - Task priority engine
   - Progress tracking

3. **Agent Layer** (`agents/`)
   - Intent classification
   - Business logic analysis
   - Action planning
   - Task creation/execution
   - API calling

4. **Pipeline Layer** (`pipeline/`)
   - Pipeline orchestration
   - Event streaming
   - Context management

5. **Memory Layer** (`memory/`)
   - Session memory (temporary)
   - Persistent memory (localStorage)
   - Memory manager (orchestration)

6. **Data Layer** (`mock/data/`)
   - Mock data for users, roles, permissions
   - Tasks, purchase orders, inventory
   - JSON files loaded at runtime

## 3. Data Flow & User Journey

### Complete User Flow

```
User Opens App
    ↓
Welcome Screen (WorkflowStage: 'welcome')
    ↓
User Clicks "Create Account" or "Sign In"
    ↓
Registration/Login Form (WorkflowStage: 'registration'/'login')
    ↓
[Agent Proactively Offers Magic Fill]
    ↓
User Fills Form (Agent Updates Fields via Function Calls)
    ↓
User Submits Form
    ↓
[Pipeline Processes: Intent → Analysis → Planning → API Call]
    ↓
Success → Dashboard (WorkflowStage: 'dashboard')
    ↓
[Task Management System Loads]
    ↓
User Views/Approves/Executes Tasks
    ↓
[Incomplete Tasks Tracked for Resumption]
```

### Message Processing Flow

```
User Types Message or UI Event Occurs
    ↓
App.tsx.processMessage()
    ↓
geminiService.processUserMessage()
    ├─ Builds conversation history
    ├─ Adds function declarations
    ├─ Calls Gemini API
    └─ Returns response with tool calls
    ↓
App.tsx Handles Tool Calls
    ├─ updateForm → setFormState()
    ├─ switchMode → setAuthMode()
    ├─ submitForm → handleFormSubmit()
    ├─ navigateToStage → setWorkflowStage()
    ├─ requestSensors → startMagicFill()
    └─ offerAssistance → UI updates
    ↓
Agent Response Text → Chat UI
```

### Pipeline Execution Flow

```
PipelineEngine.execute(context)
    ↓
Stage 1: IntentClassifier
    ├─ Detects passive signals (UI state, form completion)
    ├─ Calls Gemini with function declaration
    └─ Returns IntentClassification
    ↓
Stage 2: BusinessLogicAnalyzer
    ├─ Validates intent against workflow stage
    ├─ Checks business rules
    └─ Returns BusinessLogicAnalysis
    ↓
Stage 2.5: TaskCreationAgent (if CREATE_TASK_INTENT)
    ├─ Generates task from intent
    └─ Returns Task object
    ↓
Stage 3: ActionPlanner
    ├─ Creates action sequence
    ├─ Handles dependencies
    └─ Returns ActionPlan
    ↓
Stage 3.5: TaskExecutionAgent (if EXECUTE_TASK_INTENT)
    ├─ Executes task steps
    └─ Returns TaskExecutionResult
    ↓
Stage 4: BackendAPICaller (if API actions)
    ├─ Executes API calls
    ├─ Retries on failure
    └─ Returns APICallResult[]
    ↓
PipelineResult Returned
    ├─ Success: Actions executed, UI updated
    └─ Error: Error details, user notified
```

## 4. Agent Pipeline Deep Dive

### Agent Base Class (`agents/BaseAgent.ts`)

All agents extend `BaseAgent` which provides:
- Memory access (`readMemory`, `writeMemory`, `queryMemory`)
- Error handling (`success`, `error`)
- Logging (`log`, `logError`)
- Context validation

### 4.1 Intent Classifier (`agents/IntentClassifier.ts`)

**Purpose**: Classify user input and UI state into structured intents.

**Process**:
1. Detects passive signals from UI state:
   - Page state (workflow stage, auth mode)
   - Form completion percentage
   - Error states
   - Idle states
   - Field focus

2. Calls Gemini AI with:
   - Conversation history
   - Current form state
   - Workflow stage
   - Function declaration for intent classification

3. Returns `IntentClassification`:
   ```typescript
   {
     intent: 'UPDATE_FIELD_INTENT' | 'SUBMIT_FORM_INTENT' | ...
     confidence: 0.95,
     entities: { field: 'email', value: 'user@example.com' },
     requiresClarification: false,
     passiveSignals: [...]
   }
   ```

**Key Intents**:
- `REGISTER_INTENT`: User wants to create account
- `LOGIN_INTENT`: User wants to sign in
- `UPDATE_FIELD_INTENT`: Update form field
- `SUBMIT_FORM_INTENT`: Submit form
- `NAVIGATE_INTENT`: Navigate to different stage
- `REQUEST_ASSISTANCE_INTENT`: User needs help
- `REQUEST_SENSORS_INTENT`: Activate camera/location
- `CREATE_TASK_INTENT`: Create new task
- `APPROVE_TASK_INTENT`: Approve task
- `EXECUTE_TASK_INTENT`: Execute task

### 4.2 Business Logic Analyzer (`agents/BusinessLogicAnalyzer.ts`)

**Purpose**: Validate intents against business rules and workflow constraints.

**Process**:
1. Receives intent classification
2. Validates against current workflow stage:
   - Can't submit incomplete form
   - Can't navigate to invalid stage
   - Sensors only available during registration

3. Checks business rules:
   - Required fields for registration: name, email, gender, location, password
   - Required fields for login: email, password
   - Email format validation
   - Password strength requirements

4. Returns `BusinessLogicAnalysis`:
   ```typescript
   {
     valid: true,
     requiredData: ['email', 'password'],
     constraints: [...],
     nextStage: 'dashboard',
     validationErrors: []
   }
   ```

### 4.3 Action Planner (`agents/ActionPlanner.ts`)

**Purpose**: Generate action sequences from validated intents.

**Process**:
1. Receives intent and business analysis
2. Generates actions based on intent type:
   - `UPDATE_FIELD_INTENT` → `UPDATE_FIELD` action
   - `SUBMIT_FORM_INTENT` → `SUBMIT_FORM` action
   - `NAVIGATE_INTENT` → `NAVIGATE_STAGE` action
   - etc.

3. Handles action dependencies and ordering
4. Determines parallel vs sequential execution
5. Estimates execution time

**Returns** `ActionPlan`:
```typescript
{
  actions: [
    { type: 'UPDATE_FIELD', name: 'Update Email', parameters: {...} },
    { type: 'NAVIGATE_STAGE', name: 'Go to Dashboard', parameters: {...} }
  ],
  sequence: 'sequential',
  estimatedTime: 500
}
```

### 4.4 Task Creation Agent (`agents/TaskCreationAgent.ts`)

**Purpose**: Create tasks from user intent and business logic.

**Process**:
1. Receives `CREATE_TASK_INTENT`
2. Determines task type from intent:
   - Purchase order operations
   - Inventory adjustments
   - Stock transfers
   - User management
   - etc.

3. Generates task details:
   - Title and description
   - Required permissions
   - Business logic context
   - Execution plan with steps

4. Returns `Task` object with execution plan

### 4.5 Task Execution Agent (`agents/TaskExecutionAgent.ts`)

**Purpose**: Execute approved tasks according to their execution plan.

**Process**:
1. Receives `EXECUTE_TASK_INTENT`
2. Validates task status (must be APPROVED)
3. Validates user permissions
4. Executes steps in order:
   - Tracks progress (current step, completed steps)
   - Handles dependencies
   - Retries on failure (if retryable)
   - Marks as incomplete if interrupted

5. Updates task status:
   - `EXECUTING` → `COMPLETED` (on success)
   - `EXECUTING` → Incomplete (on failure/interruption)

### 4.6 Backend API Caller (`agents/BackendAPICaller.ts`)

**Purpose**: Execute API calls with retry logic.

**Process**:
1. Receives action plan with `CALL_API` actions
2. Executes API calls:
   - Mock API by default (`services/apiService.ts`)
   - Real API if configured
   - Retries with exponential backoff
   - Handles errors gracefully

3. Returns `APICallResult[]`:
```typescript
{
  success: true,
  data: {...},
  retries: 0,
  duration: 150,
  statusCode: 200
}
```

## 5. Memory Management System

### Architecture

```
MemoryManager (Orchestrator)
    ├─ SessionMemory (Temporary, in-memory)
    │   ├─ Conversation history
    │   ├─ Current context
    │   └─ Temporary state
    │
    └─ PersistentMemory (localStorage)
        ├─ User preferences
        ├─ Past outcomes
        ├─ Incomplete tasks
        └─ Behavior patterns
```

### Memory Strategies

**Write-Through**: Critical data written to both session and persistent memory immediately
- User preferences
- Task progress
- Workflow state

**Write-Back**: Data written to session first, persisted later
- Conversation history (persisted periodically)
- Temporary context

**Read Strategy**: Check session first, then persistent
- Session memory acts as cache
- Reduces localStorage access

### Memory Manager Methods

- `read(key)`: Read from session → persistent
- `write(key, value, persistent)`: Write to memory
- `query(query)`: Query across both memories
- `getConversationHistory()`: Get chat history
- `getUserPreferences()`: Get user preferences
- `saveIncompleteTask()`: Save incomplete task
- `getIncompleteTasks()`: Get incomplete tasks

## 6. Task Management System

### Task Lifecycle

```
Task Created (PENDING)
    ↓
User Reviews Task (IN_REVIEW)
    ↓
User Approves (APPROVED) OR Rejects (REJECTED)
    ↓
[If Approved] Agent Executes (EXECUTING)
    ↓
Success → COMPLETED OR Failure → Incomplete
```

### Task Prioritization (`services/taskPriorityEngine.ts`)

Tasks are prioritized based on:
1. **Permission Match**: User has required permissions
2. **Role Relevance**: Task aligns with user roles
3. **Urgency**: Due date proximity
4. **Department Alignment**: Task matches user department

Priority score: 0-100 (higher = more important)

### Incomplete Task Tracking

**When Task Becomes Incomplete**:
- User starts working on task but doesn't complete
- Task execution interrupted
- User logs out before completion

**Progress Tracking**:
- Steps completed
- Current step
- Data entered
- Last activity time

**Resume Functionality**:
- Tasks saved to persistent memory
- Loaded on login
- Displayed prominently
- User can resume from last step

## 7. UI Components & React Integration

### Component Hierarchy

```
App.tsx (Root)
    ├─ WorkspaceLayout (Post-login)
    │   ├─ ModuleContainer
    │   │   ├─ Dashboard
    │   │   ├─ TaskDashboard
    │   │   ├─ IncompleteTasksSection
    │   │   └─ TaskReviewModal
    │   └─ ChatPopup
    │
    └─ FormDisplay (Pre-login)
        └─ ChatPopup
```

### Key Components

**App.tsx**:
- Main application component
- Manages form state, workflow stage, auth mode
- Handles message processing
- Integrates Gemini service
- Manages user session

**ModuleContainer.tsx**:
- Switches between dashboard and task views
- Handles task actions (approve, reject, execute, resume)
- Displays incomplete tasks section

**TaskDashboard.tsx**:
- Lists tasks with filters
- Shows incomplete tasks prominently
- Provides action buttons

**TaskReviewModal.tsx**:
- Shows task details
- Displays execution plan
- Shows progress indicators
- Handles approval/rejection

**IncompleteTasksSection.tsx**:
- Prominently displays incomplete tasks
- Shows progress bars
- Provides resume functionality

### React Hooks

**useWorkflowEngine**:
- Tracks workflow stage changes
- Calculates form completion progress
- Detects idle states
- Proactively triggers agent messages

**useTaskLoader**:
- Loads tasks for current user
- Filters by role and permissions
- Prioritizes tasks
- Loads incomplete tasks separately

**useTaskProgress**:
- Tracks task interactions
- Monitors step completion
- Saves progress data
- Auto-saves periodically

## 8. Services & Utilities

### Gemini Service (`services/geminiService.ts`)

**Function Declarations**:
- `updateForm`: Fill form field
- `switchMode`: Switch login/register mode
- `submitForm`: Submit form
- `navigateToStage`: Navigate workflow stage
- `offerAssistance`: Offer help to user
- `requestSensors`: Activate camera/location
- `createTask`: Create new task
- `approveTask`: Approve task
- `executeTask`: Execute task

**Process Flow**:
1. Build conversation history
2. Add function declarations
3. Add system instructions
4. Call Gemini API
5. Parse response (text + tool calls)
6. Return structured response

### API Service (`services/apiService.ts`)

**Mock API by Default**:
- Simulates API calls
- Returns mock data
- Configurable delays

**Real API Support**:
- Environment variable configuration
- Retry logic
- Error handling

### Task Service (`services/taskService.ts`)

**CRUD Operations**:
- `createTask()`: Create new task
- `getTasksForUser()`: Get tasks filtered by user
- `updateTaskStatus()`: Update task status
- `approveTask()`: Approve/reject task
- `executeTask()`: Execute task

**Incomplete Task Methods**:
- `getIncompleteTasksForUser()`: Get incomplete tasks
- `updateTaskProgress()`: Update progress
- `markTaskInProgress()`: Mark as in progress

### Task Progress Tracker (`services/taskProgressTracker.ts`)

**Tracks**:
- Task start time
- Step completion
- Current step
- Data entered
- Last activity

**Auto-Save**:
- Saves progress every 30 seconds
- Saves on logout
- Saves on step completion

## 9. Technical Implementation Details

### Event Stream (`pipeline/EventStream.ts`)

**Purpose**: Emit events for optimistic UI updates

**Events**:
- `intent-classified`: Intent classification complete
- `analyzing`: Business logic analysis in progress
- `planning`: Action planning in progress
- `executing`: API calls in progress
- `complete`: Pipeline execution complete
- `error`: Error occurred
- `streaming-chunk`: Chunk of streaming response

**Subscribers**: UI components can subscribe to events for real-time updates

### Pipeline Context (`pipeline/PipelineContext.ts`)

**Maintains**:
- Agent context
- Execution history
- Previous results
- Current stage
- Errors

**Methods**:
- `getContext()`: Get current context
- `updateContext()`: Update context
- `addResult()`: Add stage result
- `addError()`: Add error

### Error Handling (`utils/ErrorHandler.ts`)

**Error Categories**:
- `network`: API failures, retryable
- `validation`: Invalid input, not retryable
- `business_logic`: Rule violations, not retryable
- `system`: Unexpected errors, may be retryable

**Retry Strategy**:
- Exponential backoff (1s → 10s max)
- Max 3 retries
- Circuit breaker pattern

## 10. Extension Points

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

### Adding New Intents

1. Add intent type to `IntentType` in `agents/types.ts`
2. Update `IntentClassifier` function declaration
3. Add handling in `BusinessLogicAnalyzer`
4. Add action planning in `ActionPlanner`

### Custom Memory Strategies

1. Extend `SessionMemory` or `PersistentMemory`
2. Implement custom eviction logic
3. Update `MemoryManager` to use custom strategy

## 11. File Structure Reference

```
human-like-auth-agent/
├── agents/              # AI agents (Intent, Business, Action, Task, API)
├── components/          # React UI components
├── hooks/              # React hooks (workflow, tasks, progress)
├── memory/             # Memory management (session, persistent)
├── pipeline/           # Pipeline orchestration (engine, events, context)
├── services/           # Business services (Gemini, API, tasks)
├── types/              # TypeScript type definitions
├── utils/              # Utilities (error handling, retry)
├── mock/               # Mock data (users, roles, tasks)
└── App.tsx             # Main application component
```

## 12. Key Design Patterns

1. **Pipeline Pattern**: Sequential agent execution
2. **Strategy Pattern**: Different memory strategies
3. **Observer Pattern**: Event stream subscriptions
4. **Factory Pattern**: Agent creation
5. **Singleton Pattern**: Memory manager, API key manager
6. **Repository Pattern**: Task service, memory manager

## 13. Performance Considerations

- **Memory Eviction**: LRU eviction prevents memory bloat
- **Parallel Actions**: Actions without dependencies run in parallel
- **Streaming**: Chunked responses for better UX
- **Caching**: Session memory caches persistent data
- **Lazy Loading**: Tasks loaded on demand

## 14. Security Considerations

- **API Keys**: Stored in environment variables
- **Sensitive Data**: Not stored in persistent memory
- **Input Validation**: All inputs validated before processing
- **Error Messages**: User-friendly, no sensitive data leaked

## 15. Getting Started

### Prerequisites
- Node.js installed
- Gemini API key

### Setup
1. Install dependencies: `npm install`
2. Set `GEMINI_API_KEY` in `.env.local`
3. Run development server: `npm run dev`

### Key Files to Understand
- `App.tsx`: Main application entry point
- `services/geminiService.ts`: AI integration
- `pipeline/PipelineEngine.ts`: Agent orchestration
- `agents/IntentClassifier.ts`: Intent classification
- `memory/MemoryManager.ts`: Memory management

## 16. Common Workflows

### User Registration Flow
1. User clicks "Create Account"
2. Agent proactively offers Magic Fill
3. User fills form (agent assists)
4. User submits form
5. Pipeline processes registration
6. Success → Dashboard

### Task Management Flow
1. User logs in → Tasks loaded
2. User views tasks (filtered by role/permissions)
3. User reviews task → Opens TaskReviewModal
4. User approves → Task status → APPROVED
5. User executes → TaskExecutionAgent runs
6. Task completes → Status → COMPLETED

### Incomplete Task Resume Flow
1. User starts working on task
2. Progress tracked automatically
3. User logs out → Progress saved
4. User logs in again → Incomplete tasks loaded
5. User clicks "Resume" → Task opens with progress
6. User continues from last step

This documentation provides a complete understanding of how the system works from scratch, covering all layers, components, and data flows.
