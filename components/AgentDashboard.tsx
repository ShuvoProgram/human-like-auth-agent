/**
 * Agent Dashboard Component
 * 
 * Dynamic dashboard that updates based on agent ↔ user conversation.
 * Starts empty and populates as the agent provides task information.
 */

import React from 'react';
import { DashboardState } from '../pipeline/types';
import { DashboardTaskSummary } from '../pipeline/types';
import { 
  Calendar, 
  Clock, 
  AlertCircle, 
  CheckCircle, 
  FileText,
  Sparkles,
  TrendingUp
} from 'lucide-react';

interface AgentDashboardProps {
  dashboardState?: DashboardState | null;
  isLoading?: boolean;
}

export const AgentDashboard: React.FC<AgentDashboardProps> = ({
  dashboardState,
  isLoading = false,
}) => {
  // Empty state - show when no dashboard data yet
  if (!dashboardState || (!dashboardState.sections.today?.length && 
      !dashboardState.sections.incomplete?.length && 
      !dashboardState.sections.insights?.length)) {
    return (
      <div className="w-full max-w-4xl mx-auto p-6">
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-8 border border-blue-100 text-center">
          <div className="flex justify-center mb-4">
            <div className="bg-white/50 rounded-full p-4">
              <Sparkles className="text-blue-600" size={32} />
            </div>
          </div>
          <h3 className="text-xl font-bold text-gray-800 mb-2">
            No agent context yet
          </h3>
          <p className="text-gray-600 text-sm">
            Start chatting with the agent to see your tasks and insights here.
            <br />
            Try asking: "What are my tasks for today?" or "Show me incomplete tasks"
          </p>
        </div>
      </div>
    );
  }

  const todayTasks = dashboardState.sections.today || [];
  const incompleteTasks = dashboardState.sections.incomplete || [];
  const insights = dashboardState.sections.insights || [];

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'COMPLETED':
      case 'APPROVED':
        return 'bg-green-100 text-green-800';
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

  const getPriorityColor = (priority: number): string => {
    if (priority >= 80) return 'bg-red-100 text-red-800';
    if (priority >= 60) return 'bg-orange-100 text-orange-800';
    return 'bg-blue-100 text-blue-800';
  };

  const formatTaskType = (type: string): string => {
    return type
      .split('_')
      .map(word => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ');
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-6 space-y-6">
      {/* Today's Tasks Section */}
      {todayTasks.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-blue-100 rounded-lg p-2">
              <Calendar className="text-blue-600" size={20} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Today's Tasks</h2>
              <p className="text-sm text-gray-500">
                {todayTasks.length} task{todayTasks.length !== 1 ? 's' : ''} due today
              </p>
            </div>
          </div>
          
          <div className="space-y-3">
            {todayTasks.map((task) => (
              <div
                key={task.id}
                className="bg-gray-50 rounded-xl p-4 border border-gray-200 hover:border-blue-300 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <h3 className="font-semibold text-gray-900">{task.title}</h3>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(task.status)}`}>
                        {task.status.replace('_', ' ')}
                      </span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(task.priority)}`}>
                        {task.priority >= 80 ? 'HIGH' : task.priority >= 60 ? 'MED' : 'LOW'}
                      </span>
                    </div>
                    {task.description && (
                      <p className="text-sm text-gray-600 mb-2">{task.description}</p>
                    )}
                    <div className="flex items-center space-x-4 text-xs text-gray-500">
                      <span className="flex items-center space-x-1">
                        <FileText size={12} />
                        <span>{formatTaskType(task.type)}</span>
                      </span>
                      {task.dueDate && (
                        <span className="flex items-center space-x-1">
                          <Clock size={12} />
                          <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Incomplete Tasks Section */}
      {incompleteTasks.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-orange-200 shadow-sm">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-orange-100 rounded-lg p-2">
              <AlertCircle className="text-orange-600" size={20} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Incomplete Tasks</h2>
              <p className="text-sm text-gray-500">
                {incompleteTasks.length} task{incompleteTasks.length !== 1 ? 's' : ''} waiting to be resumed
              </p>
            </div>
          </div>
          
          <div className="space-y-3">
            {incompleteTasks.map((task) => (
              <div
                key={task.id}
                className="bg-orange-50 rounded-xl p-4 border border-orange-200 hover:border-orange-300 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <h3 className="font-semibold text-gray-900">{task.title}</h3>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(task.status)}`}>
                        {task.status.replace('_', ' ')}
                      </span>
                    </div>
                    {task.description && (
                      <p className="text-sm text-gray-600 mb-2">{task.description}</p>
                    )}
                    <div className="flex items-center space-x-4 text-xs text-gray-500">
                      <span className="flex items-center space-x-1">
                        <FileText size={12} />
                        <span>{formatTaskType(task.type)}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Insights Section */}
      {insights.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-purple-200 shadow-sm">
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-purple-100 rounded-lg p-2">
              <TrendingUp className="text-purple-600" size={20} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Insights</h2>
              <p className="text-sm text-gray-500">
                Agent insights and recommendations
              </p>
            </div>
          </div>
          
          <div className="space-y-2">
            {insights.map((insight, index) => (
              <div
                key={index}
                className="bg-purple-50 rounded-lg p-3 border border-purple-100"
              >
                <p className="text-sm text-gray-700">{insight}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Loading indicator */}
      {isLoading && (
        <div className="text-center py-4">
          <div className="inline-flex items-center space-x-2 text-gray-500">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
            <span className="text-sm">Agent is processing...</span>
          </div>
        </div>
      )}
    </div>
  );
};
