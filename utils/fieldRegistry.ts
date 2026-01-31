/**
 * Field Registry
 * 
 * Central registry of field definitions for different workflow stages and contexts.
 * Maps field IDs to human-readable labels, types, and validation rules.
 */

import { FieldDescriptor } from '../pipeline/types';
import { AuthMode, WorkflowStage } from '../types';

/**
 * Common field definitions for authentication forms
 */
export const AUTH_FIELDS: Record<string, FieldDescriptor> = {
  name: {
    id: 'name',
    label: 'Full Name',
    type: 'text',
    required: true,
    examples: ['John Doe', 'Jane Smith', 'Alice Johnson'],
    description: 'User\'s full name',
    validation: {
      minLength: 2,
      maxLength: 100,
    },
  },
  email: {
    id: 'email',
    label: 'Email Address',
    type: 'email',
    required: true,
    examples: ['user@example.com', 'john.doe@company.com'],
    description: 'Valid email address',
    validation: {
      pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
    },
  },
  password: {
    id: 'password',
    label: 'Password',
    type: 'password',
    required: true,
    examples: ['SecurePass123!', 'MyP@ssw0rd'],
    description: 'Secure password',
    validation: {
      minLength: 8,
    },
  },
  confirmPassword: {
    id: 'confirmPassword',
    label: 'Confirm Password',
    type: 'password',
    required: true,
    examples: ['SecurePass123!', 'MyP@ssw0rd'],
    description: 'Password confirmation (must match password)',
  },
  gender: {
    id: 'gender',
    label: 'Gender',
    type: 'select',
    required: true,
    examples: ['male', 'female', 'other', 'prefer not to say'],
    description: 'Gender identity',
  },
  location: {
    id: 'location',
    label: 'Location',
    type: 'text',
    required: true,
    examples: ['New York, NY', 'Los Angeles, CA', 'London, UK'],
    description: 'City and state/country',
  },
  dateOfBirth: {
    id: 'dateOfBirth',
    label: 'Date of Birth',
    type: 'date',
    required: false,
    examples: ['1990-05-15', '1985-12-25'],
    description: 'Date of birth in YYYY-MM-DD format',
  },
};

/**
 * Get required fields for a workflow stage and auth mode
 */
export function getFieldsForWorkflowStage(
  workflowStage: WorkflowStage,
  authMode: AuthMode
): FieldDescriptor[] {
  if (workflowStage === 'registration' || workflowStage === 'welcome') {
    if (authMode === 'register') {
      return [
        AUTH_FIELDS.name,
        AUTH_FIELDS.email,
        AUTH_FIELDS.gender,
        AUTH_FIELDS.location,
        AUTH_FIELDS.password,
        AUTH_FIELDS.confirmPassword,
      ];
    }
  }

  if (workflowStage === 'login') {
    return [
      AUTH_FIELDS.email,
      AUTH_FIELDS.password,
    ];
  }

  // Default: return empty array
  return [];
}

/**
 * Get field descriptor by ID
 */
export function getFieldDescriptor(fieldId: string): FieldDescriptor | null {
  return AUTH_FIELDS[fieldId] || null;
}

/**
 * Check if a message looks like it contains complete profile data
 */
export function looksLikeCompleteData(message: string): boolean {
  const lowerMessage = message.toLowerCase();
  
  // Indicators that suggest complete data:
  const indicators = [
    'here is my',
    'here\'s my',
    'my information',
    'my details',
    'my data',
    'complete information',
    'full details',
    'all my',
    'everything',
  ];

  // Check for multiple field indicators
  const fieldIndicators = [
    'name',
    'email',
    'password',
    'gender',
    'location',
    'address',
    'birth',
    'date',
  ];

  const hasIndicator = indicators.some(ind => lowerMessage.includes(ind));
  const fieldCount = fieldIndicators.filter(field => lowerMessage.includes(field)).length;

  // Consider it complete data if:
  // 1. Has an indicator phrase AND mentions 3+ fields, OR
  // 2. Mentions 4+ fields (even without indicator phrase)
  return (hasIndicator && fieldCount >= 3) || fieldCount >= 4;
}
