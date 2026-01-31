/**
 * Incomplete Tasks Section Component
 * 
 * Prominently displays incomplete tasks with resume functionality
 */

import React from 'react';
import { Task } from '../types/task';
import { TaskProgressIndicator } from './TaskProgressIndicator';
import { incompleteTaskService } from '../services/incompleteTaskService';
import { getPriorityLabel, getPriorityColor } from '../services/taskPriorityEngine';
import {
  AlertCircle,
  Play,
  Clock,
  FileText,
  ChevronRight,
  X,
} from 'lucide-react';

interface IncompleteTasksSectionProps {
  tasks: Task[];
  onResume?: (task: Task) => void;
  onDismiss?: (taskId: string) => void;
  onTaskClick?: (task: Task) => void;
}

export const IncompleteTasksSection: React.FC<IncompleteTasksSectionProps> = ({
  tasks,
  onResume,
  onDismiss,
  onTaskClick,
}) => {
  if (tasks.length === 0) {
    return null;
  }

  const formatTaskType = (type: string): string => {
    return type
      .split('_')
      .map(word => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ');
  };

  const getTimeAgo = (date: Date): string => {
    const now = Date.now();
    const diff = now - date.getTime();
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (minutes < 60) {
      return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
    } else if (hours < 24) {
      return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
    } else {
      return `${days} day${days !== 1 ? 's' : ''} ago`;
    }
  };

  return (
    <div className="bg-gradient-to-br from-orange-50 to-red-50 rounded-xl p-6 border-2 border-orange-200 shadow-lg mb-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <AlertCircle className="text-orange-600" size={24} />
          <h3 className="text-xl font-bold text-gray-900">
            Incomplete Tasks
          </h3>
          <span className="px-2 py-1 bg-orange-200 text-orange-800 rounded-full text-xs font-bold">
            {tasks.length}
          </span>
        </div>
      </div>

      <p className="text-sm text-gray-600 mb-4">
        You have {tasks.length} incomplete task{tasks.length !== 1 ? 's' : ''} that you can resume and complete.
      </p>

      <div className="space-y-3">
        {tasks.slice(0, 5).map((task) => {
          const progressPercentage = incompleteTaskService.getProgressPercentage(task);
          const lastActivity = task.progress?.lastActivityAt
            ? new Date(task.progress.lastActivityAt)
            : new Date(task.updatedAt);

          return (
            <div
              key={task.id}
              className="bg-white rounded-lg p-4 border border-orange-200 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center space-x-2 mb-2">
                    <h4 className="font-semibold text-gray-900">{task.title}</h4>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(task.priority)}`}>
                      {getPriorityLabel(task.priority).toUpperCase()}
                    </span>
                  </div>

                  <p className="text-sm text-gray-600 mb-3 line-clamp-2">
                    {task.description}
                  </p>

                  {/* Progress Bar */}
                  <div className="mb-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-gray-600">Progress</span>
                      <span className="text-xs font-medium text-gray-900">
                        {progressPercentage}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-orange-500 h-2 transition-all duration-300"
                        style={{ width: `${progressPercentage}%` }}
                      />
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="flex items-center space-x-4 text-xs text-gray-500">
                    <div className="flex items-center space-x-1">
                      <FileText size={12} />
                      <span>{formatTaskType(task.type)}</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <Clock size={12} />
                      <span>Last activity: {getTimeAgo(lastActivity)}</span>
                    </div>
                    {task.resumeCount && task.resumeCount > 0 && (
                      <div className="flex items-center space-x-1">
                        <Play size={12} />
                        <span>Resumed {task.resumeCount} time{task.resumeCount !== 1 ? 's' : ''}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center space-x-2 ml-4">
                  {onResume && (
                    <button
                      onClick={() => onResume(task)}
                      className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors flex items-center space-x-2"
                    >
                      <Play size={16} />
                      <span>Resume</span>
                    </button>
                  )}
                  {onTaskClick && (
                    <button
                      onClick={() => onTaskClick(task)}
                      className="p-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                      title="View Details"
                    >
                      <ChevronRight size={16} />
                    </button>
                  )}
                  {onDismiss && (
                    <button
                      onClick={() => onDismiss(task.id)}
                      className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
                      title="Dismiss"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {tasks.length > 5 && (
        <div className="mt-4 text-center">
          <p className="text-sm text-gray-600">
            And {tasks.length - 5} more incomplete task{tasks.length - 5 !== 1 ? 's' : ''}...
          </p>
        </div>
      )}
    </div>
  );
};
