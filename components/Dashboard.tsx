import React from 'react';
import { CheckCircle, User, Star, ArrowRight, Sparkles, FileText, AlertCircle } from 'lucide-react';
import { Task } from '../types/task';

interface DashboardProps {
  userName?: string;
  userEmail?: string;
  onLogout?: () => void;
  taskCount?: number;
  incompleteTaskCount?: number;
  highPriorityTasks?: Task[];
  onViewTasks?: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ 
  userName = 'User', 
  userEmail = '',
  onLogout,
  taskCount = 0,
  incompleteTaskCount = 0,
  highPriorityTasks = [],
  onViewTasks,
}) => {
  return (
    <div className="w-full max-w-lg mx-auto">
      {/* Success Banner */}
      <div className="bg-gradient-to-r from-green-500 to-emerald-600 rounded-2xl p-6 text-white mb-6 shadow-xl">
        <div className="flex items-center space-x-3 mb-4">
          <div className="bg-white/20 rounded-full p-2">
            <CheckCircle size={24} />
          </div>
          <div>
            <h2 className="text-xl font-bold">Welcome to Your Dashboard!</h2>
            <p className="text-green-100 text-sm">You made it! 🎉</p>
          </div>
        </div>
        
        <div className="bg-white/10 rounded-xl p-4">
          <div className="flex items-center space-x-3">
            <div className="bg-white/20 rounded-full p-3">
              <User size={20} />
            </div>
            <div>
              <p className="font-semibold text-lg">{userName}</p>
              {userEmail && <p className="text-green-100 text-sm">{userEmail}</p>}
            </div>
          </div>
        </div>
      </div>

      {/* Journey Complete Card */}
      <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100 mb-6">
        <div className="flex items-center space-x-2 mb-4">
          <Sparkles className="text-yellow-500" size={20} />
          <h3 className="font-bold text-gray-800">Your Journey Complete!</h3>
        </div>
        
        <div className="space-y-3">
          <div className="flex items-center space-x-3 text-sm">
            <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle size={16} className="text-green-600" />
            </div>
            <span className="text-gray-600">Registration completed</span>
          </div>
          
          <div className="flex items-center space-x-3 text-sm">
            <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle size={16} className="text-green-600" />
            </div>
            <span className="text-gray-600">Login successful</span>
          </div>
          
          <div className="flex items-center space-x-3 text-sm">
            <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle size={16} className="text-green-600" />
            </div>
            <span className="text-gray-600">Dashboard accessed</span>
          </div>
        </div>
      </div>

      {/* Task Summary */}
      {taskCount > 0 && (
        <div className="bg-gradient-to-br from-orange-50 to-red-50 rounded-2xl p-6 border border-orange-100 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-gray-800">Your Tasks</h3>
            <div className="flex items-center space-x-2">
              <FileText className="text-orange-600" size={20} />
              <span className="text-2xl font-bold text-gray-900">{taskCount}</span>
            </div>
          </div>

          {/* Incomplete Tasks Alert */}
          {incompleteTaskCount > 0 && (
            <div className="mb-4 bg-orange-100 border border-orange-300 rounded-lg p-3">
              <div className="flex items-center space-x-2">
                <AlertCircle className="text-orange-700" size={18} />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-orange-900">
                    {incompleteTaskCount} Incomplete Task{incompleteTaskCount !== 1 ? 's' : ''}
                  </p>
                  <p className="text-xs text-orange-700 mt-0.5">
                    You have tasks waiting to be resumed
                  </p>
                </div>
              </div>
            </div>
          )}
          
          {highPriorityTasks.length > 0 && (
            <div className="mb-4">
              <div className="flex items-center space-x-2 mb-2">
                <AlertCircle className="text-red-600" size={16} />
                <span className="text-sm font-medium text-gray-700">High Priority Tasks</span>
              </div>
              <div className="space-y-2">
                {highPriorityTasks.slice(0, 3).map((task) => (
                  <div key={task.id} className="bg-white rounded-lg p-3 border border-orange-200">
                    <p className="text-sm font-medium text-gray-900">{task.title}</p>
                    <p className="text-xs text-gray-500 mt-1">{task.description.substring(0, 60)}...</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {onViewTasks && (
            <button
              onClick={onViewTasks}
              className="w-full flex items-center justify-center space-x-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
            >
              <FileText size={18} />
              <span>View All Tasks</span>
            </button>
          )}
        </div>
      )}

      {/* Quick Actions */}
      <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-6 border border-blue-100">
        <h3 className="font-bold text-gray-800 mb-4">What's Next?</h3>
        
        <div className="space-y-3">
          <button className="w-full flex items-center justify-between bg-white hover:bg-gray-50 transition-colors p-4 rounded-xl border border-gray-200 group">
            <div className="flex items-center space-x-3">
              <Star className="text-yellow-500" size={18} />
              <span className="text-gray-700 font-medium">Explore Features</span>
            </div>
            <ArrowRight size={16} className="text-gray-400 group-hover:translate-x-1 transition-transform" />
          </button>
          
          <button className="w-full flex items-center justify-between bg-white hover:bg-gray-50 transition-colors p-4 rounded-xl border border-gray-200 group">
            <div className="flex items-center space-x-3">
              <User className="text-blue-500" size={18} />
              <span className="text-gray-700 font-medium">Complete Profile</span>
            </div>
            <ArrowRight size={16} className="text-gray-400 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
        
        {onLogout && (
          <button 
            onClick={onLogout}
            className="mt-4 w-full text-center text-sm text-gray-500 hover:text-gray-700 transition-colors"
          >
            Sign out
          </button>
        )}
      </div>

      {/* Alex's Final Message */}
      <div className="mt-6 text-center">
        <div className="inline-flex items-center space-x-2 bg-blue-50 text-blue-700 px-4 py-2 rounded-full text-sm">
          <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
          <span>Alex is always here if you need help!</span>
        </div>
      </div>
    </div>
  );
};
