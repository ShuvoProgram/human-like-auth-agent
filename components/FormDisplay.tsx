import React from 'react';
import { FormState, AuthMode } from '../types';
import { Lock, Mail, User, ArrowRight, Loader2, MapPin, Users, CheckCircle2 } from 'lucide-react';

interface FormDisplayProps {
  formState: FormState;
  mode: AuthMode;
  onFieldChange: (field: keyof FormState, value: string) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  autoFilledFields?: Set<string>; // Optional: fields that were auto-filled
}

export const FormDisplay: React.FC<FormDisplayProps> = ({
  formState,
  mode,
  onFieldChange,
  onSubmit,
  isSubmitting,
  autoFilledFields = new Set(),
}) => {
  // Helper to check if a field was auto-filled
  const isAutoFilled = (fieldName: string) => autoFilledFields.has(fieldName);
  return (
    <div className="w-full max-w-md bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100 transition-all duration-500 ease-in-out">
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-6 text-white text-center">
        <h2 className="text-2xl font-bold tracking-tight">
          {mode === 'login' ? 'Welcome Back' : 'Create Account'}
        </h2>
        <p className="text-blue-100 mt-2 text-sm opacity-90">
          {mode === 'login' 
            ? 'Access your secure dashboard.' 
            : 'Join us in seconds. No credit card required.'}
        </p>
      </div>

      <div className="p-8 space-y-4">
        
        {mode === 'register' && (
          <div className="grid grid-cols-2 gap-4 animate-fadeIn">
            {/* Name Field */}
            <div className="space-y-1 col-span-2">
              <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest ml-1">Full Name</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors">
                  <User size={16} />
                </div>
                <input
                  type="text"
                  value={formState.name || ''}
                  onChange={(e) => onFieldChange('name', e.target.value)}
                  className={`block w-full pl-9 ${isAutoFilled('name') ? 'pr-9' : 'pr-3'} py-2.5 border border-gray-100 rounded-xl leading-5 bg-gray-50 text-slate-950 placeholder-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 transition-all font-medium`}
                  placeholder="John Doe"
                />
                {isAutoFilled('name') && (
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <CheckCircle2 size={16} className="text-green-500" title="Auto-filled" />
                  </div>
                )}
              </div>
            </div>

            {/* Gender Field */}
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest ml-1">Gender</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors">
                  <Users size={16} />
                </div>
                <input
                  type="text"
                  value={formState.gender || ''}
                  onChange={(e) => onFieldChange('gender', e.target.value)}
                  className={`block w-full pl-9 ${isAutoFilled('gender') ? 'pr-9' : 'pr-3'} py-2.5 border border-gray-100 rounded-xl leading-5 bg-gray-50 text-slate-950 placeholder-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 transition-all font-medium`}
                  placeholder="Male/Female"
                />
                {isAutoFilled('gender') && (
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <CheckCircle2 size={16} className="text-green-500" title="Auto-filled" />
                  </div>
                )}
              </div>
            </div>

            {/* Location Field */}
            <div className="space-y-1">
              <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest ml-1">Location</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors">
                  <MapPin size={16} />
                </div>
                <input
                  type="text"
                  value={formState.location || ''}
                  onChange={(e) => onFieldChange('location', e.target.value)}
                  className={`block w-full pl-9 ${isAutoFilled('location') ? 'pr-9' : 'pr-3'} py-2.5 border border-gray-100 rounded-xl leading-5 bg-gray-50 text-slate-950 placeholder-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 transition-all font-medium`}
                  placeholder="City, Country"
                />
                {isAutoFilled('location') && (
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <CheckCircle2 size={16} className="text-green-500" title="Auto-filled" />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Email Field */}
        <div className="space-y-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest ml-1">Email</label>
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors">
              <Mail size={16} />
            </div>
            <input
              type="email"
              value={formState.email}
              onChange={(e) => onFieldChange('email', e.target.value)}
              className={`block w-full pl-9 ${isAutoFilled('email') ? 'pr-9' : 'pr-3'} py-2.5 border border-gray-100 rounded-xl leading-5 bg-gray-50 text-slate-950 placeholder-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 transition-all font-medium`}
              placeholder="you@example.com"
            />
            {isAutoFilled('email') && (
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                <CheckCircle2 size={16} className="text-green-500" title="Auto-filled" />
              </div>
            )}
          </div>
        </div>

        {/* Password Field */}
        <div className="space-y-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest ml-1">Password</label>
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors">
              <Lock size={16} />
            </div>
            <input
              type="password"
              value={formState.password}
              onChange={(e) => onFieldChange('password', e.target.value)}
              className={`block w-full pl-9 ${isAutoFilled('password') ? 'pr-9' : 'pr-3'} py-2.5 border border-gray-100 rounded-xl leading-5 bg-gray-50 text-slate-950 placeholder-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 transition-all font-medium`}
              placeholder="••••••••"
            />
            {isAutoFilled('password') && (
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                <CheckCircle2 size={16} className="text-green-500" title="Auto-filled" />
              </div>
            )}
          </div>
        </div>

        <button
          onClick={onSubmit}
          disabled={isSubmitting}
          className={`w-full flex items-center justify-center py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all transform active:scale-95 mt-4 ${isSubmitting ? 'opacity-80 cursor-not-allowed' : ''}`}
        >
          {isSubmitting ? (
            <Loader2 className="animate-spin mr-2" size={20} />
          ) : (
            <>
              {mode === 'login' ? 'Sign In' : 'Complete Setup'}
              <ArrowRight className="ml-2" size={18} />
            </>
          )}
        </button>
      </div>
    </div>
  );
};