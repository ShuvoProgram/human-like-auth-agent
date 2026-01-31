import React, { useState, useEffect, useRef, useCallback } from 'react';
import { FormDisplay } from './components/FormDisplay';
import { ChatPopup } from './components/ChatPopup';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { ModuleContainer } from './components/ModuleContainer';
import { AgentDashboard } from './components/AgentDashboard';
import { geminiService } from './services/geminiService';
import { FormState, AuthMode, ChatMessage, WorkflowStage, WorkflowEvent } from './types';
import { useWorkflowEngine } from './hooks/useWorkflowEngine';
import { useTaskLoader } from './hooks/useTaskLoader';
import { CheckCircle, Eye, Camera, MapPin, Sparkles, LogIn, UserPlus } from 'lucide-react';
import { MemoryManager } from './memory/MemoryManager';
import { PipelineEvent, DashboardState } from './pipeline/types';
import { Task } from './types/task';
import { apiService } from './services/apiService';
import { taskProgressTracker } from './services/taskProgressTracker';
import { proactiveConfig } from './services/proactiveConfig';
import { mergeDashboardState } from './dashboard/adapter';
import { getTasksByIds } from './tasks/utils';
import * as mock from './mock';
import { ErrorHandler } from './utils/ErrorHandler';

const INITIAL_FORM_STATE: FormState = {
  email: '',
  password: '',
  name: '',
  confirmPassword: '',
  gender: '',
  location: '',
};

const App: React.FC = () => {
  const [formState, setFormState] = useState<FormState>(INITIAL_FORM_STATE);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [workflowStage, setWorkflowStage] = useState<WorkflowStage>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'agent',
      text: "Hi! I'm Alex 👋 I'll help you get started. Already have an account? Just sign in! New here? Click 'Create Account' and I'll guide you through!",
    },
  ]);
  const [isAgentProcessing, setIsAgentProcessing] = useState(false);
  const [isSensorActive, setIsSensorActive] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    roleIds: string[];
    permissions: string[];
    department?: string;
  } | null>(null);
  const [dashboardState, setDashboardState] = useState<DashboardState | null>(null);

  // Memory Manager and Event Stream integration
  const memoryManagerRef = useRef<MemoryManager>(new MemoryManager());
  const eventStreamSubscriberIdRef = useRef<string | null>(null);

  // Task loading
  const { tasks, incompleteTasks, loading: tasksLoading, refresh: refreshTasks } = useTaskLoader({
    userId: currentUser?.id,
    roleIds: currentUser?.roleIds || [],
    permissions: currentUser?.permissions || [],
    department: currentUser?.department,
    autoRefresh: workflowStage === 'dashboard',
    refreshInterval: 30000,
  });

  // Initialize task progress tracker on mount
  useEffect(() => {
    // Progress tracker is already initialized as singleton
    // Just ensure it's ready
    return () => {
      // Cleanup on unmount - save all active tasks
      if (currentUser) {
        taskProgressTracker.cleanup(currentUser.id);
      }
    };
  }, []);

  const formStateRef = useRef(formState);
  const authModeRef = useRef(authMode);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const idleTimerRef = useRef<NodeJS.Timeout | null>(null);
  
  // Track fields being manually edited (to prevent auto-fill override)
  const [editingFields, setEditingFields] = useState<Set<string>>(new Set());
  const recentlyEditedFieldsRef = useRef<Record<string, number>>({});
  const EDIT_TIMEOUT_MS = 3000; // Consider field "recently edited" for 3 seconds
  
  // Track which fields were auto-filled (for visual feedback)
  const [autoFilledFields, setAutoFilledFields] = useState<Set<string>>(new Set());
  
  const historyRef = useRef<{ role: string; parts: any[] }[]>([
      {
          role: 'user',
          parts: [{ text: 'Hello' }]
      },
      {
          role: 'model',
          parts: [{ text: "Hi! I'm Alex 👋 I'll help you get started. Already have an account? Just sign in! New here? Click 'Create Account' and I'll guide you through!" }]
      }
  ]);
  
  const workflowStageRef = useRef(workflowStage);

  // Subscribe to pipeline events for optimistic UI updates
  useEffect(() => {
    // Get event stream from geminiService (via pipeline engine)
    // Note: This is a simplified integration - in production, you'd expose the event stream
    // For now, events are handled internally by the pipeline
    
    // Load user preferences from memory on mount
    const preferences = memoryManagerRef.current.getUserPreferences();
    if (preferences.lastWorkflowStage) {
      // Optionally restore last stage
    }

    return () => {
      // Cleanup if needed
    };
  }, []);

  useEffect(() => {
    formStateRef.current = formState;
    authModeRef.current = authMode;
    workflowStageRef.current = workflowStage;
    resetIdleTimer();
  }, [formState, authMode, workflowStage]);

  const addAgentMessage = useCallback((text: string) => {
    if (!text) return;
    const newMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'agent',
      text,
    };
    setMessages((prev) => [...prev, newMessage]);
    historyRef.current.push({ role: 'model', parts: [{ text }] });
    
    // Store in memory
    memoryManagerRef.current.addMessage('model', [{ text }]);
  }, []);

  const captureFrame = (): string | undefined => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
      }
    }
    return undefined;
  };

  const processMessage = useCallback(async (text: string, isSystemEvent: boolean = false, withImage: boolean = false) => {
    if (!text) return;
    setIsAgentProcessing(true);
    
    let imageData: string | undefined = undefined;
    if (withImage) {
      imageData = captureFrame();
    }

    if (!isSystemEvent) {
        setMessages((prev) => [...prev, { id: Date.now().toString(), role: 'user', text }]);
        historyRef.current.push({ role: 'user', parts: [{ text }] });
        // Store in memory
        memoryManagerRef.current.addMessage('user', [{ text }]);
    } else {
        // Log system events to history but don't show in UI
        historyRef.current.push({ role: 'user', parts: [{ text: `[SYSTEM_NOTICE]: ${text}` }] });
    }
    
    // Update memory context
    memoryManagerRef.current.updateContext({
      currentFormState: formStateRef.current,
      currentMode: authModeRef.current,
      currentWorkflowStage: workflowStageRef.current,
    });

    try {
      // Convert editing fields Set to array for serialization
      const editingFieldsArray = Array.from(editingFields);
      const recentlyEditedFields = { ...recentlyEditedFieldsRef.current };
      
      const response = await geminiService.processUserMessage(
        text,
        formStateRef.current,
        authModeRef.current,
        historyRef.current,
        isSystemEvent,
        imageData,
        workflowStageRef.current, // Pass current workflow stage
        editingFieldsArray, // Pass editing fields
        recentlyEditedFields // Pass recently edited fields with timestamps
      );

      if (response) {
        // Handle dashboard update
        if (response.dashboardUpdate) {
          try {
            // Load all tasks for dashboard adapter
            const tasksModule = await import('./mock/data/tasks.json');
            const allTasks = (tasksModule.default || tasksModule) as Task[];
            
            // Update dashboard state
            setDashboardState(prev => {
              if (!prev) {
                // Create initial state
                const newState = mergeDashboardState(
                  {
                    sections: {},
                    lastUpdatedAt: Date.now(),
                  },
                  response.dashboardUpdate!,
                  allTasks
                );
                return newState;
              } else {
                return mergeDashboardState(prev, response.dashboardUpdate!, allTasks);
              }
            });
          } catch (error) {
            console.warn('[App] Failed to update dashboard:', error);
          }
        }

        if (response.toolCalls && response.toolCalls.length > 0) {
          for (const call of response.toolCalls) {
              const args = call.args as any;
              if (call.name === 'updateForm') {
                  // Check if this is an auto-fill (not a manual edit)
                  const fieldName = args.field;
                  const isManualEdit = editingFields.has(fieldName) || 
                    (recentlyEditedFieldsRef.current[fieldName] && 
                     (Date.now() - recentlyEditedFieldsRef.current[fieldName]) < EDIT_TIMEOUT_MS);
                  
                  if (!isManualEdit) {
                    // Mark as auto-filled
                    setAutoFilledFields(prev => {
                      const newSet = new Set(prev);
                      newSet.add(fieldName);
                      return newSet;
                    });
                    
                    // Clear auto-filled indicator after 5 seconds
                    setTimeout(() => {
                      setAutoFilledFields(prev => {
                        const newSet = new Set(prev);
                        newSet.delete(fieldName);
                        return newSet;
                      });
                    }, 5000);
                  }
                  
                  setFormState(prev => ({ ...prev, [args.field]: args.value }));
              } else if (call.name === 'switchMode') {
                  const newMode = args.mode as AuthMode;
                  setAuthMode(newMode);
                  // Also update workflow stage when switching mode
                  setWorkflowStage(newMode === 'register' ? 'registration' : 'login');
              } else if (call.name === 'submitForm') {
                  handleFormSubmit();
              } else if (call.name === 'navigateToStage') {
                  // NEW: Handle stage navigation
                  const newStage = args.stage as WorkflowStage;
                  setWorkflowStage(newStage);
                  // Reset form if going back to registration
                  if (newStage === 'registration') {
                    setFormState(INITIAL_FORM_STATE);
                    setAuthMode('register');
                  } else if (newStage === 'login') {
                    // Keep email, clear password for login
                    setFormState(prev => ({ ...prev, password: '' }));
                    setAuthMode('login');
                  }
                  // Store workflow stage in persistent memory
                  memoryManagerRef.current.saveUserPreferences({
                    lastWorkflowStage: newStage,
                    lastMode: authModeRef.current,
                  });
              } else if (call.name === 'requestSensors') {
                  // NEW: Auto-trigger Magic Fill
                  startMagicFill();
              } else if (call.name === 'offerAssistance') {
                  // Handle assistance offers - usually just results in a message
                  if (args.assistanceType === 'magic_fill') {
                    // Highlight the magic fill button or auto-trigger
                    setIsSensorActive(true);
                  }
              }
          }
        }
        if (response.text) addAgentMessage(response.text);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsAgentProcessing(false);
      resetIdleTimer();
    }
  }, [addAgentMessage]);

  const resetIdleTimer = () => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    
    // Skip idle timer if proactive behavior is disabled
    if (!proactiveConfig.isProactiveEnabled()) return;
    
    // If the form is already submitting or the agent is processing, don't nag
    if (isSubmitting || isAgentProcessing) return;

    idleTimerRef.current = setTimeout(() => {
      checkMissingFields();
    }, 8000); // 8 seconds of inactivity triggers a human-like "nag"
  };

  const checkMissingFields = () => {
    // Only check missing fields if proactive behavior is enabled
    if (!proactiveConfig.isProactiveEnabled()) return;
    
    const s = formStateRef.current;
    const mode = authModeRef.current;
    let missing: string[] = [];

    if (mode === 'register') {
      if (!s.name) missing.push('name');
      if (!s.email) missing.push('email');
      if (!s.gender) missing.push('gender');
      if (!s.location) missing.push('location');
      if (!s.password) missing.push('password');
    } else {
      if (!s.email) missing.push('email');
      if (!s.password) missing.push('password');
    }

    if (missing.length > 0) {
      processMessage(`User has stopped interacting. Missing fields: ${missing.join(', ')}. Remind them to fill these in, one at a time, like a helpful human assistant.`, true);
    }
  };

  const startMagicFill = async () => {
    setIsSensorActive(true);
    let locationInfo = "Unknown Location";

    // First, tell user what's happening
    addAgentMessage("Perfect! Let me access your camera and location to make this super easy... 📸📍");

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          locationInfo = `Coords: ${pos.coords.latitude}, ${pos.coords.longitude}`;
          addAgentMessage("Got your location! Now checking the camera...");
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
              videoRef.current.onloadedmetadata = () => {
                setTimeout(() => {
                  addAgentMessage("Camera active! Analyzing your image and filling in the details...");
                  processMessage(
                    `Sensors activated successfully. Location: ${locationInfo}. Detect gender from camera image and fill location field with the coordinates. Be excited about helping!`,
                    true,
                    true
                  );
                }, 1000);
              };
            }
          } catch (err) {
            addAgentMessage("Camera access denied, but no worries! I got your location. Let me help you fill in the rest manually.");
            processMessage(`Camera denied but location obtained: ${locationInfo}. Fill location field and ask user to tell you their gender instead.`, true);
          }
        },
        (err) => {
          addAgentMessage("Hmm, location access was denied. That's okay! I can still help you fill everything out manually. What's your name?");
          processMessage(`Both sensors denied. Fallback to manual entry. Be encouraging and ask for name first.`, true);
        }
      );
    }
  };

  const handleFieldChange = (field: keyof FormState, value: string) => {
    // Mark field as manually edited
    const fieldName = String(field);
    const now = Date.now();
    
    setEditingFields((prev) => {
      const newSet = new Set(prev);
      newSet.add(fieldName);
      return newSet;
    });
    
    // Track timestamp of manual edit
    recentlyEditedFieldsRef.current[fieldName] = now;
    
    // Clear editing flag after timeout
    setTimeout(() => {
      setEditingFields((prev) => {
        const newSet = new Set(prev);
        newSet.delete(fieldName);
        return newSet;
      });
    }, EDIT_TIMEOUT_MS);
    
    setFormState((prev) => ({ ...prev, [field]: value }));
  };

  const handleFormSubmit = async () => {
    setIsSubmitting(true);
    setSubmitStatus('idle');
    
    setTimeout(async () => {
      setIsSubmitting(false);
      const current = formStateRef.current;
      if (!current.email || !current.password) {
          setSubmitStatus('error');
          processMessage(`Submit failed. Information incomplete. Prompt user to fix it.`, true);
          return;
      }
      
      // Trigger workflow engine to handle post-submit navigation
      const currentMode = authModeRef.current;
      if (currentMode === 'register') {
        // After registration success, agent will auto-navigate to login (only if proactive enabled)
        setSubmitStatus('success');
        if (proactiveConfig.isProactiveEnabled()) {
          processMessage(`REGISTRATION SUCCESSFUL! User "${current.name || 'User'}" just completed registration with email "${current.email}". Celebrate warmly, then IMMEDIATELY use navigateToStage to take them to login. Say something like "Awesome! You're registered! Let me take you to login now..."`, true);
        }
      } else {
        // After login success, load user data and tasks
        try {
          const loginResult = await apiService.call('/auth/login', 'POST', {
            email: current.email,
            password: current.password,
          });

          // Check if login was successful
          if (!loginResult.success || !loginResult.user) {
            setSubmitStatus('error');
            const error = ErrorHandler.createError({
              statusCode: 401,
              message: loginResult.message || 'Login failed. Please check your credentials.',
            }, 'login');
            const userMessage = ErrorHandler.getUserMessage(error);
            processMessage(`Login failed: ${userMessage}. Please check your email and password and try again.`, true);
            return;
          }

          // Get user details from mock data
          const user = mock.users.find(u => u.email === current.email);
          
          if (!user) {
            setSubmitStatus('error');
            const error = ErrorHandler.createError({
              code: 'SYSTEM_ERROR',
              message: 'User data not found after successful login.',
            }, 'login');
            const userMessage = ErrorHandler.getUserMessage(error);
            processMessage(`Login error: ${userMessage}. Please contact support.`, true);
            console.error('User not found in mock data after successful login:', current.email);
            return;
          }

          // Get roles and permissions
          const userRoles = mock.roles.filter(r => user.roleIds.includes(r.id));
          const allPermissions = new Set<string>();
          userRoles.forEach(role => {
            role.permissionIds.forEach(permId => allPermissions.add(permId));
          });

          setCurrentUser({
            id: user.id,
            roleIds: user.roleIds,
            permissions: Array.from(allPermissions),
            department: user.department,
          });

          // Store user in memory
          await memoryManagerRef.current.write('current_user', {
            id: user.id,
            roleIds: user.roleIds,
            permissions: Array.from(allPermissions),
            department: user.department,
          }, true);

          // Load incomplete tasks on login
          try {
            const { incompleteTaskService } = await import('./services/incompleteTaskService');
            const incomplete = await incompleteTaskService.getIncompleteTasksForUser(user.id);
            if (incomplete.length > 0) {
              // Incomplete tasks are already loaded by useTaskLoader
              // Just log for debugging
              console.log(`Loaded ${incomplete.length} incomplete tasks for user ${user.id}`);
            }
          } catch (error) {
            console.error('Failed to load incomplete tasks:', error);
            // Don't fail login if incomplete tasks fail to load
          }

          // Set success status only after all operations complete successfully
          setSubmitStatus('success');

          // Directly navigate to dashboard after successful login
          setWorkflowStage('dashboard');

          // Optional: Send greeting message to agent (can be conditional on proactive mode)
          if (proactiveConfig.isProactiveEnabled()) {
            processMessage(`LOGIN SUCCESSFUL! User just logged in with email "${current.email}". Celebrate, then IMMEDIATELY use navigateToStage to take them to dashboard. Say "Perfect! Welcome back! Let me show you your dashboard..."`, true);
          }
        } catch (error: any) {
          // Handle API errors
          setSubmitStatus('error');
          const standardizedError = ErrorHandler.createError(error, 'login');
          const userMessage = ErrorHandler.getUserMessage(standardizedError);
          
          // Provide specific error messages based on error type
          let errorMessage = userMessage;
          if (error.statusCode === 401) {
            errorMessage = 'Invalid email or password. Please check your credentials and try again.';
          } else if (error.statusCode === 403) {
            errorMessage = error.message || 'Your account is inactive. Please contact administrator.';
          } else if (error.statusCode === 400) {
            errorMessage = error.message || 'Invalid request. Please check your input.';
          } else if (error.code === 'NETWORK_ERROR' || !error.statusCode) {
            errorMessage = 'Connection problem. Please check your internet and try again.';
          }
          
          processMessage(`Login failed: ${errorMessage}`, true);
          console.error('Login error:', error);
        }
      }
    }, 1500);
  };

  // Workflow event handler
  const handleWorkflowEvent = useCallback((event: WorkflowEvent) => {
    console.log('Workflow Event:', event);
    // Events are handled by the workflow engine which triggers processMessage
  }, []);

  // Initialize workflow engine
  const workflowEngine = useWorkflowEngine({
    formState,
    authMode,
    workflowStage,
    onWorkflowEvent: handleWorkflowEvent,
    processMessage,
  });

  // Handle logout from dashboard
  const handleLogout = async () => {
    // Save incomplete tasks before logout
    if (currentUser) {
      try {
        await taskProgressTracker.saveAllActiveTasks();
        await taskProgressTracker.cleanup(currentUser.id);
      } catch (error) {
        console.error('Failed to save incomplete tasks on logout:', error);
      }
    }

    setWorkflowStage('login');
    setFormState(prev => ({ ...prev, password: '' }));
    setAuthMode('login');
    setCurrentUser(null);
    memoryManagerRef.current.write('current_user', null, true);
    addAgentMessage("No problem! I'll take you back to login whenever you're ready to sign in again. 👋");
  };

  // Get current stage display info
  const getStageInfo = () => {
    const stages: Record<WorkflowStage, { title: string; subtitle: string }> = {
      welcome: { title: 'Welcome', subtitle: 'Let\'s get started!' },
      registration: { title: 'Create Account', subtitle: 'I\'ll help you register' },
      login: { title: 'Welcome Back', subtitle: 'Sign in to continue' },
      dashboard: { title: 'Dashboard', subtitle: 'You made it! 🎉' },
    };
    return stages[workflowStage];
  };

  // Switch to registration mode
  const handleSwitchToRegister = () => {
    setAuthMode('register');
    setWorkflowStage('registration');
    setFormState(INITIAL_FORM_STATE);
    // Proactively trigger sensors automatically (only if proactive enabled)
    if (proactiveConfig.isProactiveEnabled()) {
      setTimeout(() => {
        startMagicFill();
      }, 500);
      processMessage('User clicked "Create Account" button. They want to register. Tell them you\'re AUTOMATICALLY activating camera and location to help fill their details. Say something like "Let me help you! I\'m turning on your camera and location right now to auto-fill your info..." Be excited and proactive!', true);
    }
  };

  // Switch to login mode
  const handleSwitchToLogin = () => {
    setAuthMode('login');
    setWorkflowStage('login');
    setFormState(prev => ({ ...prev, password: '' }));
    processMessage('User clicked "Sign In" button. They want to login. Ask for their email to get started.', true);
  };

  // Detect if user is in pre-login state (login or registration screens)
  const isPreDashboard = workflowStage === 'login' || workflowStage === 'registration' || workflowStage === 'welcome';

  // ============================================
  // LAYOUT: Pre-Dashboard (Centered Form + Chat Popup)
  // ============================================
  if (isPreDashboard) {
    return (
      <div 
        className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 flex items-center justify-center p-4 md:p-8 font-sans"
        onClick={resetIdleTimer}
        onKeyDown={resetIdleTimer}
      >
        {/* Hidden video/canvas for Magic Fill */}
        <video ref={videoRef} autoPlay playsInline className="hidden" />
        <canvas ref={canvasRef} className="hidden" />

        {/* Centered Form Container */}
        <div className="w-full max-w-md relative">
          {/* Agent Status Indicator */}
          <div className={`absolute -top-12 left-1/2 -translate-x-1/2 transition-all duration-300 ${
            isAgentProcessing ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
          } flex items-center space-x-2 text-blue-600 bg-white px-4 py-2 rounded-full text-xs font-bold border border-blue-100 shadow-xl z-20`}>
            <Eye size={14} className="animate-pulse" />
            <span>Alex is helping...</span>
          </div>

          {/* Logo/Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
              Auth<span className="text-blue-600">Companion</span>
            </h1>
            <p className="text-gray-500 text-sm mt-2">Guided by AI, powered by you</p>
          </div>

          {/* Mode Toggle Tabs */}
          <div className="flex bg-white rounded-2xl p-1.5 shadow-lg border border-gray-200 mb-6">
            <button
              onClick={handleSwitchToLogin}
              className={`flex-1 flex items-center justify-center space-x-2 py-3 rounded-xl text-sm font-semibold transition-all ${
                authMode === 'login'
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
              }`}
            >
              <LogIn size={16} />
              <span>Sign In</span>
            </button>
            <button
              onClick={handleSwitchToRegister}
              className={`flex-1 flex items-center justify-center space-x-2 py-3 rounded-xl text-sm font-semibold transition-all ${
                authMode === 'register'
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
              }`}
            >
              <UserPlus size={16} />
              <span>Create Account</span>
            </button>
          </div>

          {/* Sensor Status Indicators (for registration) */}
          {authMode === 'register' && (
            <div className="flex justify-center mb-4">
              <div className="flex items-center space-x-3 bg-white border border-gray-200 rounded-xl px-4 py-2.5 shadow-sm">
                <div className="flex items-center space-x-2">
                  <div className={`p-1.5 rounded-lg transition-all ${
                    isSensorActive ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-400'
                  }`}>
                    <Camera size={14} />
                  </div>
                  <span className="text-xs font-medium text-gray-600">Camera</span>
                </div>
                <div className="w-px h-4 bg-gray-200"></div>
                <div className="flex items-center space-x-2">
                  <div className={`p-1.5 rounded-lg transition-all ${
                    isSensorActive ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-400'
                  }`}>
                    <MapPin size={14} />
                  </div>
                  <span className="text-xs font-medium text-gray-600">Location</span>
                </div>
                {isSensorActive && (
                  <>
                    <div className="w-px h-4 bg-gray-200"></div>
                    <div className="flex items-center space-x-1 text-xs text-green-600">
                      <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                      <span className="font-medium">Auto-filling...</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Form Card */}
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
            <FormDisplay
              formState={formState}
              mode={authMode}
              onFieldChange={handleFieldChange}
              onSubmit={handleFormSubmit}
              isSubmitting={isSubmitting}
              autoFilledFields={autoFilledFields}
            />
          </div>

          {/* Progress Indicator */}
          <div className="mt-4 flex justify-center">
            <div className="px-4 py-2 bg-white rounded-full border border-gray-100 shadow-sm flex items-center space-x-2">
              <div className={`w-2 h-2 rounded-full ${
                workflowEngine.calculateProgress() === 100 ? 'bg-green-500' : 'bg-blue-500'
              } animate-pulse`} />
              <span className="text-[10px] text-gray-500 font-medium">
                {workflowEngine.calculateProgress()}% Complete
              </span>
            </div>
          </div>

          {/* Help Text */}
          <p className="text-center text-xs text-gray-400 mt-4">
            Need help? Chat with Alex in the corner →
          </p>
        </div>

        {/* Floating Chat Popup */}
        <ChatPopup
          messages={messages}
          onSendMessage={(text) => processMessage(text, false)}
          isProcessing={isAgentProcessing}
        />
      </div>
    );
  }

  // ============================================
  // LAYOUT: Post-Login (30% Chat / 70% Workspace)
  // ============================================
  return (
    <div onClick={resetIdleTimer} onKeyDown={resetIdleTimer}>
      {/* Hidden video/canvas for Magic Fill */}
      <video ref={videoRef} autoPlay playsInline className="hidden" />
      <canvas ref={canvasRef} className="hidden" />

      <WorkspaceLayout
        messages={messages}
        onSendMessage={(text) => processMessage(text, false)}
        isProcessing={isAgentProcessing}
        userName={formState.name || 'User'}
      >
        <div className="space-y-6">
          {/* Agent Dashboard - shows tasks based on conversation */}
          <AgentDashboard 
            dashboardState={dashboardState}
            isLoading={isAgentProcessing}
          />
          
          {/* Existing Module Container */}
          <ModuleContainer
            workflowStage={workflowStage}
            formState={formState}
            authMode={authMode}
            onFieldChange={handleFieldChange}
            onSubmit={handleFormSubmit}
            isSubmitting={isSubmitting}
            onLogout={handleLogout}
            tasks={tasks}
            incompleteTasks={incompleteTasks}
            taskCount={tasks.length}
            onTasksRefresh={refreshTasks}
            userId={currentUser?.id}
            roleIds={currentUser?.roleIds || []}
            permissions={currentUser?.permissions || []}
            dashboardState={dashboardState}
          />
        </div>
      </WorkspaceLayout>
    </div>
  );
};

export default App;