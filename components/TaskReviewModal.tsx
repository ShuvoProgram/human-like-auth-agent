/**
 * Task Review Modal Component
 * 
 * Modal for reviewing and approving tasks with execution plan display
 */

import React, { useState, useEffect } from 'react';
import { Task } from '../types/task';
import { getPriorityLabel, getPriorityColor } from '../services/taskPriorityEngine';
import { TaskProgressIndicator } from './TaskProgressIndicator';
import { incompleteTaskService } from '../services/incompleteTaskService';
import {
  X,
  Check,
  XCircle,
  Play,
  Calendar,
  User,
  FileText,
  AlertCircle,
  Clock,
  CheckCircle,
  RotateCcw,
} from 'lucide-react';

interface TaskReviewModalProps {
  task: Task | null;
  isOpen: boolean;
  onClose: () => void;
  onApprove?: (taskId: string, reason?: string) => void;
  onReject?: (taskId: string, reason: string) => void;
  onExecute?: (taskId: string) => void;
}

export const TaskReviewModal: React.FC<TaskReviewModalProps> = ({
  task,
  isOpen,
  onClose,
  onApprove,
  onReject,
  onExecute,
}) => {
  const [approvalReason, setApprovalReason] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [isResuming, setIsResuming] = useState(false);

  // Check if this is a resume scenario
  useEffect(() => {
    if (task && task.progress?.isIncomplete) {
      setIsResuming(true);
      // Pre-fill data from progress
      if (task.progress.progressData) {
        if (task.progress.progressData.approvalReason) {
          setApprovalReason(task.progress.progressData.approvalReason);
        }
        if (task.progress.progressData.rejectionReason) {
          setRejectionReason(task.progress.progressData.rejectionReason);
        }
      }
    } else {
      setIsResuming(false);
    }
  }, [task]);

  if (!isOpen || !task) {
    return null;
  }

  const isIncomplete = task.progress?.isIncomplete || false;
  const progressPercentage = incompleteTaskService.getProgressPercentage(task);

  const formatTaskType = (type: string): string => {
    return type
      .split('_')
      .map(word => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ');
  };

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-green-100 text-green-800';
      case 'APPROVED':
        return 'bg-blue-100 text-blue-800';
      case 'IN_REVIEW':
        return 'bg-yellow-100 text-yellow-800';
      case 'PENDING':
        return 'bg-gray-100 text-gray-800';
      case 'EXECUTING':
        return 'bg-purple-100 text-purple-800';
      case 'REJECTED':
      case 'CANCELLED':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const handleApprove = async () => {
    if (onApprove) {
      // Save progress data before approving
      if (task.progress?.isIncomplete) {
        const { taskProgressTracker } = await import('../services/taskProgressTracker');
        await taskProgressTracker.saveProgressData(task.id, task.progress.userId, {
          approvalReason,
        });
      }
      onApprove(task.id, approvalReason);
      setApprovalReason('');
      onClose();
    }
  };

  const handleReject = async () => {
    if (rejectionReason.trim() && onReject) {
      // Save progress data before rejecting
      if (task.progress?.isIncomplete) {
        const { taskProgressTracker } = await import('../services/taskProgressTracker');
        await taskProgressTracker.saveProgressData(task.id, task.progress.userId, {
          rejectionReason,
        });
      }
      onReject(task.id, rejectionReason);
      setRejectionReason('');
      onClose();
    }
  };

  const handleExecute = () => {
    if (onExecute) {
      onExecute(task.id);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        {/* Background overlay */}
        <div
          className="fixed inset-0 transition-opacity bg-gray-500 bg-opacity-75"
          onClick={onClose}
        />

        {/* Modal panel */}
        <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-3xl sm:w-full">
          {/* Header */}
          <div className="bg-white px-6 py-4 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">Task Review</h3>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-500 transition-colors"
              >
                <X size={24} />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="bg-white px-6 py-4 max-h-[70vh] overflow-y-auto">
            {/* Resume Indicator */}
            {isResuming && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                <div className="flex items-center space-x-2 mb-2">
                  <RotateCcw className="text-blue-600" size={20} />
                  <h5 className="font-semibold text-blue-900">Resuming Task</h5>
                </div>
                <p className="text-sm text-blue-700">
                  You're continuing from where you left off. Your previous progress has been restored.
                </p>
                {task.resumeCount && task.resumeCount > 0 && (
                  <p className="text-xs text-blue-600 mt-1">
                    This task has been resumed {task.resumeCount} time{task.resumeCount !== 1 ? 's' : ''} before.
                  </p>
                )}
              </div>
            )}

            {/* Task Info */}
            <div className="space-y-4">
              <div>
                <h4 className="text-lg font-semibold text-gray-900 mb-2">{task.title}</h4>
                <p className="text-sm text-gray-600">{task.description}</p>
              </div>

              {/* Progress Indicator */}
              {isIncomplete && task.progress && (
                <div className="bg-gray-50 rounded-lg p-4">
                  <h5 className="font-semibold text-gray-900 mb-2">Your Progress</h5>
                  <TaskProgressIndicator task={task} showSteps={true} size="md" />
                </div>
              )}

              {/* Metadata */}
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center space-x-2 text-sm">
                  <FileText className="text-gray-400" size={16} />
                  <span className="text-gray-600">Type:</span>
                  <span className="font-medium">{formatTaskType(task.type)}</span>
                </div>
                <div className="flex items-center space-x-2 text-sm">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(task.status)}`}>
                    {task.status.replace('_', ' ')}
                  </span>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(task.priority)}`}>
                    {getPriorityLabel(task.priority).toUpperCase()}
                  </span>
                </div>
                {task.dueDate && (
                  <div className="flex items-center space-x-2 text-sm">
                    <Calendar className="text-gray-400" size={16} />
                    <span className="text-gray-600">Due:</span>
                    <span className="font-medium">{new Date(task.dueDate).toLocaleDateString()}</span>
                  </div>
                )}
                {task.assignedTo && (
                  <div className="flex items-center space-x-2 text-sm">
                    <User className="text-gray-400" size={16} />
                    <span className="text-gray-600">Assigned To:</span>
                    <span className="font-medium">User {task.assignedTo}</span>
                  </div>
                )}
              </div>

              {/* Business Logic */}
              {task.businessLogic && (
                <div className="bg-gray-50 rounded-lg p-4">
                  <h5 className="font-semibold text-gray-900 mb-2">Business Logic</h5>
                  <div className="space-y-2 text-sm">
                    {task.businessLogic.rules && task.businessLogic.rules.length > 0 && (
                      <div>
                        <span className="font-medium text-gray-700">Rules:</span>
                        <ul className="list-disc list-inside ml-2 text-gray-600">
                          {task.businessLogic.rules.map((rule, idx) => (
                            <li key={idx}>{rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {task.businessLogic.constraints && task.businessLogic.constraints.length > 0 && (
                      <div>
                        <span className="font-medium text-gray-700">Constraints:</span>
                        <ul className="list-disc list-inside ml-2 text-gray-600">
                          {task.businessLogic.constraints.map((constraint, idx) => (
                            <li key={idx}>{constraint}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {task.businessLogic.requiredPermissions && task.businessLogic.requiredPermissions.length > 0 && (
                      <div>
                        <span className="font-medium text-gray-700">Required Permissions:</span>
                        <div className="flex flex-wrap gap-2 mt-1">
                          {task.businessLogic.requiredPermissions.map((perm, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs"
                            >
                              {perm.replace('perm_', '').replace('_', ' ')}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Execution Plan */}
              {task.executionPlan && (
                <div className="bg-blue-50 rounded-lg p-4">
                  <h5 className="font-semibold text-gray-900 mb-2">Execution Plan</h5>
                  {task.executionPlan.executionReason && (
                    <p className="text-sm text-gray-600 mb-3">{task.executionPlan.executionReason}</p>
                  )}
                  <div className="space-y-2">
                    {task.executionPlan.steps
                      .sort((a, b) => a.order - b.order)
                      .map((step, idx) => {
                        const isCompleted = task.progress?.completedSteps.includes(step.id) || false;
                        const isCurrent = task.progress?.currentStep === step.id;
                        
                        return (
                          <div
                            key={step.id}
                            className={`flex items-start space-x-3 p-2 rounded-lg ${
                              isCurrent
                                ? 'bg-blue-100 border border-blue-300'
                                : isCompleted
                                ? 'bg-green-50'
                                : ''
                            }`}
                          >
                            <div
                              className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium ${
                                isCompleted
                                  ? 'bg-green-600 text-white'
                                  : isCurrent
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-gray-300 text-gray-700'
                              }`}
                            >
                              {isCompleted ? <CheckCircle size={14} /> : idx + 1}
                            </div>
                            <div className="flex-1">
                              <p className="font-medium text-gray-900">{step.name}</p>
                              <p className="text-sm text-gray-600">{step.description}</p>
                              {isCurrent && (
                                <p className="text-xs text-blue-600 mt-1 font-medium">
                                  ← Continue from here
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                  {task.executionPlan.estimatedDuration && (
                    <div className="mt-3 flex items-center space-x-2 text-sm text-gray-600">
                      <Clock size={14} />
                      <span>Estimated duration: {Math.round(task.executionPlan.estimatedDuration / 1000)}s</span>
                    </div>
                  )}
                </div>
              )}

              {/* Comments */}
              {task.comments && task.comments.length > 0 && (
                <div className="border-t border-gray-200 pt-4">
                  <h5 className="font-semibold text-gray-900 mb-2">Comments</h5>
                  <div className="space-y-2">
                    {task.comments.map((comment) => (
                      <div key={comment.id} className="bg-gray-50 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-medium text-sm text-gray-900">{comment.userName}</span>
                          <span className="text-xs text-gray-500">
                            {new Date(comment.timestamp).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600">{comment.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
            {(task.status === 'IN_REVIEW' || task.status === 'PENDING') && (
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Approval Reason (optional)
                  </label>
                  <textarea
                    value={approvalReason}
                    onChange={(e) => setApprovalReason(e.target.value)}
                    placeholder="Add a reason for approval..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    rows={2}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Rejection Reason (required if rejecting)
                  </label>
                  <textarea
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Explain why you're rejecting this task..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    rows={2}
                  />
                </div>
                <div className="flex items-center space-x-3">
                  {onApprove && (
                    <button
                      onClick={handleApprove}
                      className="flex-1 flex items-center justify-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                    >
                      <Check size={16} />
                      <span>Approve</span>
                    </button>
                  )}
                  {onReject && (
                    <button
                      onClick={handleReject}
                      disabled={!rejectionReason.trim()}
                      className="flex-1 flex items-center justify-center space-x-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <XCircle size={16} />
                      <span>Reject</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {task.status === 'APPROVED' && onExecute && (
              <button
                onClick={handleExecute}
                className="w-full flex items-center justify-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Play size={16} />
                <span>Execute Task</span>
              </button>
            )}

            {task.status === 'COMPLETED' && (
              <div className="flex items-center justify-center space-x-2 text-green-600">
                <CheckCircle size={20} />
                <span className="font-medium">Task Completed</span>
              </div>
            )}

            <button
              onClick={onClose}
              className="mt-3 w-full px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
