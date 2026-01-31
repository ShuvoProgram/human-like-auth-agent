/**
 * Task Dashboard Component
 * 
 * Displays prioritized task list with filters and status indicators
 */

import React, { useState } from 'react';
import { Task, TaskStatus, TaskType, TaskFilter } from '../types/task';
import { getPriorityLabel, getPriorityColor } from '../services/taskPriorityEngine';
import { IncompleteTasksSection } from './IncompleteTasksSection';
import {
  CheckCircle,
  Clock,
  AlertCircle,
  XCircle,
  Filter,
  Search,
  RefreshCw,
  Eye,
  Check,
  Play,
  X,
  Calendar,
  User,
  FileText,
} from 'lucide-react';

interface TaskDashboardProps {
  tasks: Task[];
  incompleteTasks?: Task[];
  loading?: boolean;
  onTaskClick?: (task: Task) => void;
  onApprove?: (taskId: string) => void;
  onReject?: (taskId: string) => void;
  onExecute?: (taskId: string) => void;
  onResume?: (task: Task) => void;
  onRefresh?: () => void;
  onFilter?: (filter: TaskFilter) => void;
}

export const TaskDashboard: React.FC<TaskDashboardProps> = ({
  tasks,
  incompleteTasks = [],
  loading = false,
  onTaskClick,
  onApprove,
  onReject,
  onExecute,
  onResume,
  onRefresh,
  onFilter,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus[]>([]);
  const [typeFilter, setTypeFilter] = useState<TaskType[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  // Filter tasks
  const filteredTasks = tasks.filter(task => {
    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      if (
        !task.title.toLowerCase().includes(query) &&
        !task.description.toLowerCase().includes(query)
      ) {
        return false;
      }
    }

    // Status filter
    if (statusFilter.length > 0 && !statusFilter.includes(task.status)) {
      return false;
    }

    // Type filter
    if (typeFilter.length > 0 && !typeFilter.includes(task.type)) {
      return false;
    }

    return true;
  });

  const handleFilter = () => {
    if (onFilter) {
      onFilter({
        searchQuery: searchQuery || undefined,
        status: statusFilter.length > 0 ? statusFilter : undefined,
        type: typeFilter.length > 0 ? typeFilter : undefined,
      });
    }
  };

  const getStatusIcon = (status: TaskStatus) => {
    switch (status) {
      case 'COMPLETED':
        return <CheckCircle className="text-green-600" size={16} />;
      case 'APPROVED':
        return <CheckCircle className="text-blue-600" size={16} />;
      case 'IN_REVIEW':
      case 'PENDING':
        return <Clock className="text-yellow-600" size={16} />;
      case 'EXECUTING':
        return <Play className="text-purple-600" size={16} />;
      case 'REJECTED':
      case 'CANCELLED':
        return <XCircle className="text-red-600" size={16} />;
      default:
        return <AlertCircle className="text-gray-600" size={16} />;
    }
  };

  const getStatusColor = (status: TaskStatus): string => {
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

  const formatTaskType = (type: TaskType): string => {
    return type
      .split('_')
      .map(word => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ');
  };

  return (
    <div className="w-full space-y-4">
      {/* Incomplete Tasks Section */}
      {incompleteTasks.length > 0 && (
        <IncompleteTasksSection
          tasks={incompleteTasks}
          onResume={onResume}
          onTaskClick={onTaskClick}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Tasks</h2>
          <p className="text-sm text-gray-500 mt-1">
            {filteredTasks.length} task{filteredTasks.length !== 1 ? 's' : ''} found
            {incompleteTasks.length > 0 && (
              <span className="ml-2 text-orange-600 font-medium">
                ({incompleteTasks.length} incomplete)
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center space-x-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Filter size={16} />
            <span>Filters</span>
          </button>
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={loading}
              className="p-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          )}
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
        <div className="flex items-center space-x-2 mb-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        {showFilters && (
          <div className="space-y-3 pt-3 border-t border-gray-200">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <div className="flex flex-wrap gap-2">
                {(['PENDING', 'IN_REVIEW', 'APPROVED', 'EXECUTING', 'COMPLETED', 'REJECTED'] as TaskStatus[]).map(status => (
                  <button
                    key={status}
                    onClick={() => {
                      setStatusFilter(prev =>
                        prev.includes(status)
                          ? prev.filter(s => s !== status)
                          : [...prev, status]
                      );
                    }}
                    className={`px-3 py-1 rounded-full text-sm transition-colors ${
                      statusFilter.includes(status)
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {status.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Type</label>
              <div className="flex flex-wrap gap-2">
                {([
                  'PURCHASE_ORDER_CREATE',
                  'PURCHASE_ORDER_APPROVE',
                  'STOCK_TRANSFER',
                  'STOCK_RECEIVE',
                  'INVENTORY_ADJUST',
                ] as TaskType[]).map(type => (
                  <button
                    key={type}
                    onClick={() => {
                      setTypeFilter(prev =>
                        prev.includes(type)
                          ? prev.filter(t => t !== type)
                          : [...prev, type]
                      );
                    }}
                    className={`px-3 py-1 rounded-full text-sm transition-colors ${
                      typeFilter.includes(type)
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {formatTaskType(type)}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleFilter}
              className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Apply Filters
            </button>
          </div>
        )}
      </div>

      {/* Task List */}
      {loading ? (
        <div className="text-center py-12">
          <RefreshCw className="animate-spin mx-auto text-gray-400" size={32} />
          <p className="text-gray-500 mt-4">Loading tasks...</p>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
          <FileText className="mx-auto text-gray-400" size={48} />
          <p className="text-gray-500 mt-4">No tasks found</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map(task => (
            <div
              key={task.id}
              className="bg-white rounded-xl p-5 border border-gray-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => onTaskClick?.(task)}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center space-x-3 mb-2">
                    <h3 className="text-lg font-semibold text-gray-900">{task.title}</h3>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(task.status)}`}>
                      {task.status.replace('_', ' ')}
                    </span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(task.priority)}`}>
                      {getPriorityLabel(task.priority).toUpperCase()}
                    </span>
                  </div>

                  <p className="text-sm text-gray-600 mb-3">{task.description}</p>

                  <div className="flex items-center space-x-4 text-xs text-gray-500">
                    <div className="flex items-center space-x-1">
                      <FileText size={14} />
                      <span>{formatTaskType(task.type)}</span>
                    </div>
                    {task.dueDate && (
                      <div className="flex items-center space-x-1">
                        <Calendar size={14} />
                        <span>Due: {new Date(task.dueDate).toLocaleDateString()}</span>
                      </div>
                    )}
                    {task.assignedTo && (
                      <div className="flex items-center space-x-1">
                        <User size={14} />
                        <span>Assigned</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center space-x-2 ml-4">
                  {task.status === 'IN_REVIEW' || task.status === 'PENDING' ? (
                    <>
                      {onApprove && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onApprove(task.id);
                          }}
                          className="p-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors"
                          title="Approve"
                        >
                          <Check size={16} />
                        </button>
                      )}
                      {onReject && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onReject(task.id);
                          }}
                          className="p-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors"
                          title="Reject"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </>
                  ) : task.status === 'APPROVED' && onExecute ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onExecute(task.id);
                      }}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
                    >
                      <Play size={16} />
                      <span>Execute</span>
                    </button>
                  ) : null}

                  {task.progress?.isIncomplete && onResume && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onResume(task);
                      }}
                      className="px-3 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors flex items-center space-x-2"
                      title="Resume Task"
                    >
                      <Play size={14} />
                      <span className="text-sm">Resume</span>
                    </button>
                  )}

                  {onTaskClick && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onTaskClick(task);
                      }}
                      className="p-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                      title="View Details"
                    >
                      <Eye size={16} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
