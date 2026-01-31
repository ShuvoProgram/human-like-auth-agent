import React, { useState } from 'react';
import { FormState, AuthMode, WorkflowStage } from '../types';
import { FormDisplay } from './FormDisplay';
import { Dashboard } from './Dashboard';
import { TaskDashboard } from './TaskDashboard';
import { TaskReviewModal } from './TaskReviewModal';
import { IncompleteTasksSection } from './IncompleteTasksSection';
import { Task } from '../types/task';
import { taskService } from '../services/taskService';
import { incompleteTaskService } from '../services/incompleteTaskService';
import { taskProgressTracker } from '../services/taskProgressTracker';
import { DashboardState } from '../pipeline/types';
import { 
  LayoutDashboard, 
  Users, 
  Settings, 
  FileText, 
  BarChart3,
  ChevronRight,
  Plus
} from 'lucide-react';

interface ModuleContainerProps {
  workflowStage: WorkflowStage;
  formState: FormState;
  authMode: AuthMode;
  onFieldChange: (field: keyof FormState, value: string) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  onLogout?: () => void;
  tasks?: Task[];
  incompleteTasks?: Task[];
  taskCount?: number;
  onTasksRefresh?: () => void;
  userId?: string;
  roleIds?: string[];
  permissions?: string[];
  dashboardState?: DashboardState | null;
}

export const ModuleContainer: React.FC<ModuleContainerProps> = ({
  workflowStage,
  formState,
  authMode,
  onFieldChange,
  onSubmit,
  isSubmitting,
  onLogout,
  tasks = [],
  incompleteTasks = [],
  taskCount = 0,
  onTasksRefresh,
  userId,
  roleIds = [],
  permissions = [],
  dashboardState = null,
}) => {
  const [showTaskDashboard, setShowTaskDashboard] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleTaskClick = (task: Task) => {
    setSelectedTask(task);
    setIsModalOpen(true);
  };

  const handleApprove = async (taskId: string, reason?: string) => {
    if (userId) {
      await taskService.approveTask({ taskId, approved: true, reason, comments: reason }, userId);
      onTasksRefresh?.();
      setIsModalOpen(false);
    }
  };

  const handleReject = async (taskId: string, reason: string) => {
    if (userId) {
      await taskService.approveTask({ taskId, approved: false, reason, comments: reason }, userId);
      onTasksRefresh?.();
      setIsModalOpen(false);
    }
  };

  const handleExecute = async (taskId: string) => {
    await taskService.executeTask(taskId);
    onTasksRefresh?.();
    setIsModalOpen(false);
  };

  const handleResume = async (task: Task) => {
    if (userId) {
      // Resume the task
      await incompleteTaskService.resumeTask(task.id, userId);
      
      // Start tracking progress
      await taskProgressTracker.startTracking(task.id, userId);
      
      // Open task review modal
      setSelectedTask(task);
      setIsModalOpen(true);
    }
  };

  const highPriorityTasks = tasks.filter(t => t.priority >= 70).slice(0, 3);

  // Check if dashboard has any agent-provided content
  const hasAgentContent = dashboardState && (
    (dashboardState.sections.today && dashboardState.sections.today.length > 0) ||
    (dashboardState.sections.incomplete && dashboardState.sections.incomplete.length > 0) ||
    (dashboardState.sections.insights && dashboardState.sections.insights.length > 0)
  );

  // Dashboard workspace modules
  if (workflowStage === 'dashboard') {
    if (showTaskDashboard) {
      return (
        <div className="space-y-6">
          <button
            onClick={() => setShowTaskDashboard(false)}
            className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 transition-colors"
          >
            <ChevronRight className="rotate-180" size={16} />
            <span>Back to Dashboard</span>
          </button>
          <TaskDashboard
            tasks={tasks}
            incompleteTasks={incompleteTasks}
            onTaskClick={handleTaskClick}
            onApprove={handleApprove}
            onReject={handleReject}
            onExecute={handleExecute}
            onResume={handleResume}
            onRefresh={onTasksRefresh}
          />
          <TaskReviewModal
            task={selectedTask}
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            onApprove={handleApprove}
            onReject={handleReject}
            onExecute={handleExecute}
          />
        </div>
      );
    }

    // Only show predefined content if agent has provided dashboard state with content
    // Otherwise, stay empty to let AgentDashboard be the primary display
    if (!hasAgentContent) {
      return null; // Empty - AgentDashboard will show empty state
    }

    // Only show IncompleteTasksSection if agent explicitly provided it via dashboardState
    // or if it's available and agent has provided other content
    const shouldShowIncomplete = dashboardState?.sections.incomplete && dashboardState.sections.incomplete.length > 0;

    return (
      <div className="space-y-6">
        {/* Incomplete Tasks Section - only if agent provided it */}
        {shouldShowIncomplete && incompleteTasks.length > 0 && (
          <IncompleteTasksSection
            tasks={incompleteTasks}
            onResume={handleResume}
            onTaskClick={handleTaskClick}
          />
        )}

        {/* Task Management UI - only show when agent explicitly requests it via dashboardState */}
        {/* All predefined content (Dashboard component, Quick Stats, Recent Activity, Quick Actions) removed */}
        {/* These will only appear if agent provides them via dashboardUpdate */}
      </div>
    );
  }

  // Login/Register form centered
  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-120px)]">
      <div className="w-full max-w-md">
        <FormDisplay
          formState={formState}
          mode={authMode}
          onFieldChange={onFieldChange}
          onSubmit={onSubmit}
          isSubmitting={isSubmitting}
        />
      </div>
    </div>
  );
};
