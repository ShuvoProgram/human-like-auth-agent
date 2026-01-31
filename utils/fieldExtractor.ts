/**
 * Field Extraction Utility
 * 
 * Extracts structured field values from natural language messages using Gemini AI.
 * Used for auto-filling forms when users provide complete data in a single message.
 */

import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { FieldDescriptor, FieldExtractionResult, GenericFormData, ExtractedFieldValue } from '../pipeline/types';
import { ApiKeyManager } from '../services/apiKeyManager';
import { ModelManager } from '../services/modelManager';
import { executeWithModelAndKeyRotation } from '../services/retryStrategy';
import { 
  makePromptKey, 
  getCachedResponse, 
  setCachedResponse,
  GeminiRequest 
} from '../llm/geminiCache';
import { getAutoFillConfig, shouldLogExtractionAttempts, shouldLogExtractedFields } from './autoFillConfig';

const DEFAULT_CONFIDENCE_THRESHOLD = 0.7; // Minimum confidence to auto-fill
const MIN_MESSAGE_LENGTH_FOR_EXTRACTION = 20; // Minimum message length to attempt extraction

/**
 * Extract fields from a user message using Gemini AI
 */
export async function extractFieldsFromMessage(
  userMessage: string,
  fieldDescriptors: FieldDescriptor[],
  apiKeyManager: ApiKeyManager,
  modelName?: string, // Deprecated: kept for backward compatibility, but ModelManager is used instead
  confidenceThreshold?: number
): Promise<FieldExtractionResult> {
  const config = getAutoFillConfig();
  const effectiveThreshold = confidenceThreshold ?? config.confidenceThreshold;
  const minLength = config.minMessageLength;

  // Skip extraction if disabled
  if (!config.enabled) {
    if (shouldLogExtractionAttempts()) {
      console.log('[FieldExtractor] Auto-fill is disabled');
    }
    return {
      extractedFields: {},
      allRequiredFieldsPresent: false,
      missingFields: fieldDescriptors.filter(f => f.required).map(f => f.id),
      averageConfidence: 0,
    };
  }

  // Skip extraction if message is too short
  if (userMessage.trim().length < minLength) {
    if (shouldLogExtractionAttempts()) {
      console.log(`[FieldExtractor] Message too short (${userMessage.length} < ${minLength}), skipping extraction`);
    }
    return {
      extractedFields: {},
      allRequiredFieldsPresent: false,
      missingFields: fieldDescriptors.filter(f => f.required).map(f => f.id),
      averageConfidence: 0,
    };
  }

  if (shouldLogExtractionAttempts()) {
    console.log('[FieldExtractor] Attempting field extraction', {
      messageLength: userMessage.length,
      fieldCount: fieldDescriptors.length,
      requiredFields: fieldDescriptors.filter(f => f.required).map(f => f.id),
    });
  }

  // Build function declaration for extraction
  const extractFieldsFunction = buildExtractionFunction(fieldDescriptors);

  // Build system instruction
  const systemInstruction = buildExtractionSystemInstruction(fieldDescriptors);

  try {
    // Check cache first
    const cacheRequest: GeminiRequest = {
      userMessage,
      systemInstruction,
      tools: [{ name: 'extractFields' }],
    };
    
    const cacheKey = makePromptKey(cacheRequest);
    const cachedResponse = getCachedResponse(cacheKey);
    
    if (cachedResponse !== null) {
      if (shouldLogExtractionAttempts()) {
        console.log('[FieldExtractor] Using cached response for field extraction');
      }
      return processExtractionResult(cachedResponse, fieldDescriptors, effectiveThreshold);
    }

    // Call Gemini API with model and key rotation support
    const modelManager = ModelManager.getInstance();
    let extractionData: any = null;
    let lastError: any = null;

    try {
      extractionData = await executeWithModelAndKeyRotation(
        async (apiKey: string, modelName: string) => {
          const ai = new GoogleGenAI({ apiKey });
          const chat = ai.chats.create({
            model: modelName,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: [extractFieldsFunction] }],
            },
            history: [],
          });

          const result = await chat.sendMessage({ 
            message: [{ text: userMessage }] 
          });

          // Extract function call result
          const functionCalls = result.functionCalls || [];

          if (functionCalls.length > 0 && functionCalls[0].name === 'extractFields') {
            return functionCalls[0].args;
          } else {
            // Fallback: try to parse from text response
            const textResponse = result.text || '';
            return parseExtractionFromText(textResponse, fieldDescriptors);
          }
        },
        apiKeyManager,
        modelManager,
        'FieldExtractor'
      );
    } catch (error: any) {
      lastError = error;
      console.error('[FieldExtractor] All extraction attempts failed:', error);
    }

    // Cache the response if successful
    if (extractionData) {
      setCachedResponse(cacheKey, extractionData, 30 * 60 * 1000); // 30 minutes TTL
    }

    // Return result (or empty result on error)
    if (extractionData) {
      const result = processExtractionResult(extractionData, fieldDescriptors, effectiveThreshold);
      
      if (shouldLogExtractionAttempts()) {
        const extractedFieldIds = Object.keys(result.extractedFields);
        console.log('[FieldExtractor] Extraction completed', {
          extractedCount: extractedFieldIds.length,
          allRequiredPresent: result.allRequiredFieldsPresent,
          missingFields: result.missingFields,
          averageConfidence: result.averageConfidence.toFixed(2),
        });
        
        if (shouldLogExtractedFields() && extractedFieldIds.length > 0) {
          console.log('[FieldExtractor] Extracted fields:', extractedFieldIds.map(id => ({
            id,
            hasValue: !!result.extractedFields[id]?.value,
            confidence: result.extractedFields[id]?.confidence,
          })));
        }
      }
      
      return result;
    } else {
      console.error('[FieldExtractor] All extraction attempts failed:', lastError);
      const emptyResult = {
        extractedFields: {},
        allRequiredFieldsPresent: false,
        missingFields: fieldDescriptors.filter(f => f.required).map(f => f.id),
        averageConfidence: 0,
      };
      
      if (shouldLogExtractionAttempts()) {
        console.warn('[FieldExtractor] Extraction failed, returning empty result', {
          error: lastError?.message || 'Unknown error',
        });
      }
      
      return emptyResult;
    }
  } catch (error: any) {
    console.error('[FieldExtractor] Unexpected error:', error);
    return {
      extractedFields: {},
      allRequiredFieldsPresent: false,
      missingFields: fieldDescriptors.filter(f => f.required).map(f => f.id),
      averageConfidence: 0,
    };
  }
}

/**
 * Build function declaration for field extraction
 */
function buildExtractionFunction(fieldDescriptors: FieldDescriptor[]): FunctionDeclaration {
  const properties: Record<string, any> = {};
  
  for (const field of fieldDescriptors) {
    properties[field.id] = {
      type: field.type === 'number' ? Type.NUMBER : Type.STRING,
      description: `${field.label}${field.description ? ` - ${field.description}` : ''}${field.examples ? ` Examples: ${field.examples.join(', ')}` : ''}`,
    };
  }

  // Add confidence scores for each field
  properties['_confidences'] = {
    type: Type.OBJECT,
    description: 'Confidence scores (0-1) for each extracted field',
    properties: fieldDescriptors.reduce((acc, field) => {
      acc[field.id] = {
        type: Type.NUMBER,
        description: `Confidence for ${field.label}`,
      };
      return acc;
    }, {} as Record<string, any>),
  };

  return {
    name: 'extractFields',
    description: 'Extract structured field values from the user message. Only include fields that are clearly present in the message.',
    parameters: {
      type: Type.OBJECT,
      properties,
      required: fieldDescriptors.filter(f => f.required).map(f => f.id),
    },
  };
}

/**
 * Build system instruction for extraction
 */
function buildExtractionSystemInstruction(fieldDescriptors: FieldDescriptor[]): string {
  const requiredFields = fieldDescriptors.filter(f => f.required);
  const optionalFields = fieldDescriptors.filter(f => !f.required);

  let instruction = `You are a data extraction assistant. Extract structured field values from user messages.

REQUIRED FIELDS (must be extracted if present):
${requiredFields.map(f => `- ${f.id} (${f.label}): ${f.type}${f.description ? ` - ${f.description}` : ''}${f.examples ? ` Examples: ${f.examples.join(', ')}` : ''}`).join('\n')}

${optionalFields.length > 0 ? `OPTIONAL FIELDS (extract if present):
${optionalFields.map(f => `- ${f.id} (${f.label}): ${f.type}${f.description ? ` - ${f.description}` : ''}${f.examples ? ` Examples: ${f.examples.join(', ')}` : ''}`).join('\n')}` : ''}

INSTRUCTIONS:
1. Only extract fields that are clearly present in the user's message
2. Set confidence scores (0-1) for each extracted field based on how certain you are
3. If a field is not mentioned or unclear, do NOT include it
4. For dates, use ISO format (YYYY-MM-DD)
5. For emails, validate format
6. For numbers, extract as numbers not strings
7. Be conservative - only extract if you're confident (confidence >= 0.7)

Return the extracted fields with their confidence scores.`;

  return instruction;
}

/**
 * Process extraction result and build FieldExtractionResult
 */
function processExtractionResult(
  extractionData: any,
  fieldDescriptors: FieldDescriptor[],
  confidenceThreshold: number
): FieldExtractionResult {
  if (!extractionData) {
    return {
      extractedFields: {},
      allRequiredFieldsPresent: false,
      missingFields: fieldDescriptors.filter(f => f.required).map(f => f.id),
      averageConfidence: 0,
    };
  }

  const extractedFields: GenericFormData = {};
  const confidences = extractionData._confidences || {};
  const requiredFields = fieldDescriptors.filter(f => f.required);
  const missingFields: string[] = [];
  let totalConfidence = 0;
  let fieldsWithConfidence = 0;

  // Process each field descriptor
  for (const field of fieldDescriptors) {
    const value = extractionData[field.id];
    const confidence = confidences[field.id] || (value ? 0.8 : 0); // Default confidence if not provided

    if (value !== undefined && value !== null && value !== '') {
      // Only include if confidence meets threshold
      if (confidence >= confidenceThreshold) {
        extractedFields[field.id] = {
          value: value,
          confidence: confidence,
          fieldId: field.id,
        };
        totalConfidence += confidence;
        fieldsWithConfidence++;
      }
    }

    // Check if required field is missing
    if (field.required && (!extractedFields[field.id] || extractedFields[field.id].confidence < confidenceThreshold)) {
      missingFields.push(field.id);
    }
  }

  const averageConfidence = fieldsWithConfidence > 0 ? totalConfidence / fieldsWithConfidence : 0;
  const allRequiredFieldsPresent = missingFields.length === 0;

  return {
    extractedFields,
    allRequiredFieldsPresent,
    missingFields,
    averageConfidence,
  };
}

/**
 * Fallback: Parse extraction from text response (if function call fails)
 */
function parseExtractionFromText(
  text: string,
  fieldDescriptors: FieldDescriptor[]
): any {
  // Try to find JSON in the response
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (e) {
      // Ignore parse errors
    }
  }

  // Return empty object if parsing fails
  return {};
}
