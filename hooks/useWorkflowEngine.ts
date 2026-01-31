import { useCallback, useRef, useEffect } from 'react';
import { FormState, AuthMode, WorkflowStage, WorkflowContext, WorkflowEvent } from '../types';
import { MemoryManager } from '../memory/MemoryManager';
import { proactiveConfig } from '../services/proactiveConfig';

interface UseWorkflowEngineProps {
  formState: FormState;
  authMode: AuthMode;
  workflowStage: WorkflowStage;
  onWorkflowEvent: (event: WorkflowEvent) => void;
  processMessage: (text: string, isSystemEvent: boolean) => void;
  memoryManager?: MemoryManager;
}

export const useWorkflowEngine = ({
  formState,
  authMode,
  workflowStage,
  onWorkflowEvent,
  processMessage,
  memoryManager,
}: UseWorkflowEngineProps) => {
  const prevStageRef = useRef<WorkflowStage>(workflowStage);
  const lastProgressRef = useRef<number>(0);
  const hasOfferedMagicFillRef = useRef<boolean>(false);
  const stageEntryTimeRef = useRef<number>(Date.now());
  const memoryManagerRef = useRef<MemoryManager | undefined>(memoryManager);

  // Calculate form completion progress
  const calculateProgress = useCallback((): number => {
    const requiredFields = authMode === 'register' 
      ? ['name', 'email', 'gender', 'location', 'password']
      : ['email', 'password'];
    
    const filledCount = requiredFields.filter(field => {
      const value = formState[field as keyof FormState];
      return value && value.toString().trim() !== '';
    }).length;

    return Math.round((filledCount / requiredFields.length) * 100);
  }, [formState, authMode]);

  // Check if form is complete
  const isFormComplete = useCallback((): boolean => {
    if (authMode === 'register') {
      return !!(
        formState.name?.trim() &&
        formState.email?.trim() &&
        formState.gender?.trim() &&
        formState.location?.trim() &&
        formState.password?.trim()
      );
    }
    return !!(formState.email?.trim() && formState.password?.trim());
  }, [formState, authMode]);

  // Get missing fields
  const getMissingFields = useCallback((): string[] => {
    const missing: string[] = [];
    if (authMode === 'register') {
      if (!formState.name?.trim()) missing.push('name');
      if (!formState.email?.trim()) missing.push('email');
      if (!formState.gender?.trim()) missing.push('gender');
      if (!formState.location?.trim()) missing.push('location');
      if (!formState.password?.trim()) missing.push('password');
    } else {
      if (!formState.email?.trim()) missing.push('email');
      if (!formState.password?.trim()) missing.push('password');
    }
    return missing;
  }, [formState, authMode]);

  // Proactive: Detect stage changes
  useEffect(() => {
    if (prevStageRef.current !== workflowStage) {
      prevStageRef.current = workflowStage;
      stageEntryTimeRef.current = Date.now();
      hasOfferedMagicFillRef.current = false;
      
      onWorkflowEvent({ type: 'STAGE_ENTERED', stage: workflowStage });
      
      // Store stage in memory
      if (memoryManagerRef.current) {
        memoryManagerRef.current.updateContext({
          currentWorkflowStage: workflowStage,
          lastStageChange: Date.now(),
        });
        memoryManagerRef.current.saveUserPreferences({
          lastWorkflowStage: workflowStage,
        });
      }
      
      // Send proactive welcome message for new stage (only if proactive enabled)
      if (proactiveConfig.isProactiveEnabled()) {
        const stageMessages: Record<WorkflowStage, string> = {
          welcome: 'User has entered the welcome stage. Greet them warmly and ask if they want to register or login.',
          registration: 'User has entered registration. Proactively offer Magic Fill to help them auto-fill fields using camera/location. Be encouraging!',
          login: 'User is now at login. They already have an account. Help them sign in quickly. Ask for email first.',
          dashboard: 'User has reached the dashboard! Celebrate their success warmly. They completed the journey!'
        };
        
        processMessage(stageMessages[workflowStage], true);
      }
    }
  }, [workflowStage, onWorkflowEvent, processMessage]);

  // Proactive: Detect progress changes and celebrate
  useEffect(() => {
    // Skip proactive progress messages if proactive behavior is disabled
    if (!proactiveConfig.isProactiveEnabled()) {
      const currentProgress = calculateProgress();
      lastProgressRef.current = currentProgress;
      return;
    }
    
    const currentProgress = calculateProgress();
    
    if (currentProgress > lastProgressRef.current && currentProgress > 0) {
      // Find which field was just filled
      const previousMissing = getMissingFields();
      
      if (currentProgress === 100 && isFormComplete()) {
        // Form is complete - trigger auto-submit suggestion
        onWorkflowEvent({ type: 'FORM_COMPLETE' });
        
        // Store completion in memory
        if (memoryManagerRef.current) {
          memoryManagerRef.current.addPastOutcome({
            type: 'form_complete',
            stage: workflowStage,
            mode: authMode,
            timestamp: Date.now(),
          });
        }
        
        processMessage(
          `All fields are now complete! The form is ready to submit. Celebrate this achievement and ask if user wants to submit now, or offer to submit for them.`,
          true
        );
      } else if (currentProgress >= 50 && lastProgressRef.current < 50) {
        // Halfway milestone
        processMessage(
          `User is making great progress! ${currentProgress}% complete. Encourage them and mention what's left: ${getMissingFields().join(', ')}`,
          true
        );
      }
      
      // Update progress in memory
      if (memoryManagerRef.current) {
        memoryManagerRef.current.updateContext({
          formProgress: currentProgress,
          lastProgressUpdate: Date.now(),
        });
      }
    }
    
    lastProgressRef.current = currentProgress;
  }, [formState, calculateProgress, isFormComplete, getMissingFields, onWorkflowEvent, processMessage, workflowStage, authMode]);

  // Proactive: Monitor auto-fill success for registration
  useEffect(() => {
    // Skip auto-fill monitoring if proactive behavior is disabled
    if (!proactiveConfig.isProactiveEnabled()) return;
    
    if (authMode === 'register' && !hasOfferedMagicFillRef.current) {
      const timer = setTimeout(() => {
        const missing = getMissingFields();
        // Check if auto-fill didn't work (fields still missing after sensor attempt)
        if (missing.includes('gender') || missing.includes('location')) {
          hasOfferedMagicFillRef.current = true;
          processMessage(
            `Sensors may not have filled all fields. Check what's missing and guide user to fill ${missing[0]} next. Be encouraging and explain what the field is for.`,
            true
          );
        }
      }, 8000); // Check after 8 seconds (after auto-fill attempt)
      
      return () => clearTimeout(timer);
    }
  }, [authMode, getMissingFields, processMessage]);

  // Handle successful form submission - auto advance
  const handleSubmitSuccess = useCallback((mode: AuthMode) => {
    onWorkflowEvent({ type: 'SUBMIT_SUCCESS', mode });
    
    // Only send auto-advance messages if proactive behavior is enabled
    if (!proactiveConfig.isProactiveEnabled()) return;
    
    if (mode === 'register') {
      // After registration, guide to login
      processMessage(
        `REGISTRATION SUCCESSFUL! User just completed registration. Celebrate warmly, then IMMEDIATELY use navigateToStage to take them to login. Say something like "Awesome! You're registered! Let me take you to login now..."`,
        true
      );
    } else {
      // After login, guide to dashboard
      processMessage(
        `LOGIN SUCCESSFUL! User just logged in. Celebrate, then IMMEDIATELY use navigateToStage to take them to dashboard. Say "Perfect! Welcome back! Let me show you your dashboard..."`,
        true
      );
    }
  }, [onWorkflowEvent, processMessage]);

  // Handle failed submission
  const handleSubmitFailed = useCallback((reason: string) => {
    onWorkflowEvent({ type: 'SUBMIT_FAILED', reason });
    processMessage(
      `Submission failed: ${reason}. Don't be technical. Explain simply what's missing and offer to help fix it. Be reassuring - mistakes happen!`,
      true
    );
  }, [onWorkflowEvent, processMessage]);

  // Get contextual guidance for current state
  const getContextualGuidance = useCallback(() => {
    const progress = calculateProgress();
    const missing = getMissingFields();
    
    return {
      progress,
      missingFields: missing,
      isComplete: isFormComplete(),
      currentStage: workflowStage,
      suggestion: missing.length > 0 
        ? `Next field to focus: ${missing[0]}`
        : 'Ready to submit!'
    };
  }, [calculateProgress, getMissingFields, isFormComplete, workflowStage]);

  return {
    calculateProgress,
    isFormComplete,
    getMissingFields,
    handleSubmitSuccess,
    handleSubmitFailed,
    getContextualGuidance,
  };
};
