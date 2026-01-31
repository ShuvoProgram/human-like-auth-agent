/**
 * Task Progress Indicator Component
 * 
 * Shows progress bars and step completion status for tasks
 */

import React from 'react';
import { Task } from '../types/task';
import { incompleteTaskService } from '../services/incompleteTaskService';
import { CheckCircle, Circle, Clock } from 'lucide-react';

interface TaskProgressIndicatorProps {
  task: Task;
  showSteps?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const TaskProgressIndicator: React.FC<TaskProgressIndicatorProps> = ({
  task,
  showSteps = false,
  size = 'md',
}) => {
  const progressPercentage = incompleteTaskService.getProgressPercentage(task);
  const progress = task.progress;
  const executionPlan = task.executionPlan;

  if (!progress || !executionPlan) {
    return null;
  }

  const sizeClasses = {
    sm: 'h-1 text-xs',
    md: 'h-2 text-sm',
    lg: 'h-3 text-base',
  };

  const getStepStatus = (stepId: string) => {
    if (progress.completedSteps.includes(stepId)) {
      return 'completed';
    }
    if (progress.currentStep === stepId) {
      return 'current';
    }
    return 'pending';
  };

  return (
    <div className="space-y-2">
      {/* Progress Bar */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className={`text-gray-600 ${sizeClasses[size]}`}>
            Progress
          </span>
          <span className={`font-medium text-gray-900 ${sizeClasses[size]}`}>
            {progressPercentage}%
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full overflow-hidden">
          <div
            className={`bg-blue-600 transition-all duration-300 ${sizeClasses[size]}`}
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </div>

      {/* Steps List */}
      {showSteps && executionPlan.steps && executionPlan.steps.length > 0 && (
        <div className="space-y-2">
          {executionPlan.steps
            .sort((a, b) => a.order - b.order)
            .map((step) => {
              const status = getStepStatus(step.id);
              return (
                <div
                  key={step.id}
                  className={`flex items-start space-x-2 p-2 rounded-lg ${
                    status === 'current'
                      ? 'bg-blue-50 border border-blue-200'
                      : status === 'completed'
                      ? 'bg-green-50'
                      : 'bg-gray-50'
                  }`}
                >
                  <div className="flex-shrink-0 mt-0.5">
                    {status === 'completed' ? (
                      <CheckCircle className="text-green-600" size={16} />
                    ) : status === 'current' ? (
                      <Clock className="text-blue-600" size={16} />
                    ) : (
                      <Circle className="text-gray-400" size={16} />
                    )}
                  </div>
                  <div className="flex-1">
                    <p
                      className={`text-sm font-medium ${
                        status === 'current'
                          ? 'text-blue-900'
                          : status === 'completed'
                          ? 'text-green-900'
                          : 'text-gray-600'
                      }`}
                    >
                      {step.name}
                    </p>
                    {status === 'current' && (
                      <p className="text-xs text-blue-600 mt-0.5">
                        Continue from here
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* Last Activity */}
      {progress.lastActivityAt && (
        <div className="flex items-center space-x-1 text-xs text-gray-500">
          <Clock size={12} />
          <span>
            Last activity:{' '}
            {new Date(progress.lastActivityAt).toLocaleString()}
          </span>
        </div>
      )}
    </div>
  );
};
