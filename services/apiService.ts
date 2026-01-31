/**
 * API Service
 * 
 * Abstraction layer for API calls supporting both mock and real APIs.
 * Defaults to mock implementation, configurable via environment variables.
 */

// Import mock data for credential validation
let credentialsData: Array<{ email: string; password: string; userId: string; role: string; department: string }> | null = null;
let usersData: Array<{ id: string; email: string; firstName: string; lastName: string; fullName: string; department: string; position: string; roleIds: string[]; isActive: boolean }> | null = null;

// Lazy load credentials and users data
async function loadMockData() {
  if (credentialsData === null || usersData === null) {
    try {
      // Use dynamic imports with type assertion to handle JSON modules
      // @ts-ignore - JSON module imports may not have type declarations
      const credentialsModule = await import('../mock/data/credentials.json');
      // @ts-ignore - JSON module imports may not have type declarations
      const usersModule = await import('../mock/data/users.json');
      
      credentialsData = (credentialsModule.default || credentialsModule) as Array<{ email: string; password: string; userId: string; role: string; department: string }>;
      usersData = (usersModule.default || usersModule) as Array<{ id: string; email: string; firstName: string; lastName: string; fullName: string; department: string; position: string; roleIds: string[]; isActive: boolean }>;
    } catch (error) {
      // If files don't exist, use fallback behavior (accept any credentials)
      console.warn('Mock credentials files not found, using fallback authentication');
      credentialsData = [];
      usersData = [];
    }
  }
}

export interface APICallOptions {
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data?: any;
  headers?: Record<string, string>;
}

export interface APIResponse {
  success: boolean;
  data?: any;
  error?: string;
  statusCode?: number;
}

/**
 * Mock API implementation
 */
class MockAPIService {
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async call(endpoint: string, method: string, data?: any): Promise<any> {
    // Simulate network delay
    await this.delay(300 + Math.random() * 700);

    // Mock responses based on endpoint
    if (endpoint.includes('/auth/register')) {
      return this.mockRegister(data);
    } else if (endpoint.includes('/auth/login')) {
      return await this.mockLogin(data);
    } else if (endpoint.includes('/tasks')) {
      return await this.mockTaskOperation(endpoint, method, data);
    } else if (endpoint.includes('/purchase-orders')) {
      return this.mockPurchaseOrderOperation(endpoint, method, data);
    } else if (endpoint.includes('/stock')) {
      return this.mockStockOperation(endpoint, method, data);
    } else {
      return { success: true, message: 'Mock API call successful', data };
    }
  }

  private mockRegister(data: any): any {
    // Validate required fields
    if (!data.email || !data.password || !data.name) {
      throw {
        statusCode: 400,
        message: 'Missing required fields',
      };
    }

    // Validate email format
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      throw {
        statusCode: 400,
        message: 'Invalid email format',
      };
    }

    // Simulate success
    return {
      success: true,
      user: {
        id: `user_${Date.now()}`,
        name: data.name,
        email: data.email,
        createdAt: new Date().toISOString(),
      },
      message: 'Registration successful',
    };
  }

  private async mockLogin(data: any): Promise<any> {
    // Validate required fields
    if (!data.email || !data.password) {
      throw {
        statusCode: 400,
        message: 'Email and password are required',
      };
    }

    // Load mock data
    await loadMockData();

    // If credentials data is available, validate against it
    if (credentialsData && credentialsData.length > 0) {
      const credential = credentialsData.find(
        cred => cred.email.toLowerCase() === data.email.toLowerCase() && cred.password === data.password
      );

      if (!credential) {
        throw {
          statusCode: 401,
          message: 'Invalid email or password',
        };
      }

      // Find user data
      const user = usersData?.find(u => u.id === credential.userId);

      // Check if user is active
      if (user && !user.isActive) {
        throw {
          statusCode: 403,
          message: 'Account is inactive. Please contact administrator.',
        };
      }

      // Return user data from mock users
      return {
        success: true,
        user: user ? {
          id: user.id,
          email: user.email,
          name: user.fullName,
          firstName: user.firstName,
          lastName: user.lastName,
          department: user.department,
          position: user.position,
          role: credential.role,
        } : {
          id: credential.userId,
          email: credential.email,
          role: credential.role,
          department: credential.department,
        },
        token: `mock_token_${Date.now()}_${credential.userId}`,
        message: 'Login successful',
      };
    }

    // Fallback: accept any email/password combination if credentials file not found
    return {
      success: true,
      user: {
        id: `user_${Date.now()}`,
        email: data.email,
      },
      token: `mock_token_${Date.now()}`,
      message: 'Login successful (fallback mode - credentials file not found)',
    };
  }

  /**
   * Mock task operations
   */
  private async mockTaskOperation(endpoint: string, method: string, data?: any): Promise<any> {
    // Import task service dynamically to avoid circular dependencies
    const { taskService } = await import('./taskService');

    if (method === 'GET') {
      // Get tasks
      if (endpoint.includes('/tasks')) {
        const tasks = await taskService.getAllTasks();
        return { success: true, data: tasks };
      }
      // Get single task
      const taskId = endpoint.split('/').pop();
      if (taskId) {
        const task = await taskService.getTaskById(taskId);
        return { success: true, data: task };
      }
    } else if (method === 'POST') {
      // Create task
      if (data) {
        const task = await taskService.createTask(data, data.createdBy);
        return { success: true, data: task };
      }
    } else if (method === 'PUT') {
      // Update task
      const taskId = endpoint.split('/').pop();
      if (taskId && data) {
        const task = await taskService.updateTask(taskId, data);
        return { success: true, data: task };
      }
    } else if (method === 'DELETE') {
      // Delete task
      const taskId = endpoint.split('/').pop();
      if (taskId) {
        await taskService.deleteTask(taskId);
        return { success: true, message: 'Task deleted' };
      }
    }

    return { success: true, message: 'Task operation successful', data };
  }

  /**
   * Mock purchase order operations
   */
  private mockPurchaseOrderOperation(endpoint: string, method: string, data?: any): any {
    if (endpoint.includes('/approve')) {
      return {
        success: true,
        message: 'Purchase order approved',
        data: {
          id: data?.id || 'po_001',
          status: 'approved',
          approvedAt: new Date().toISOString(),
        },
      };
    }

    if (method === 'POST') {
      return {
        success: true,
        message: 'Purchase order created',
        data: {
          id: `po_${Date.now()}`,
          ...data,
          status: 'pending',
          createdAt: new Date().toISOString(),
        },
      };
    }

    return { success: true, message: 'Purchase order operation successful', data };
  }

  /**
   * Mock stock operations
   */
  private mockStockOperation(endpoint: string, method: string, data?: any): any {
    if (endpoint.includes('/transfer')) {
      return {
        success: true,
        message: 'Stock transfer completed',
        data: {
          id: `transfer_${Date.now()}`,
          ...data,
          status: 'completed',
          transferredAt: new Date().toISOString(),
        },
      };
    }

    if (endpoint.includes('/receive')) {
      return {
        success: true,
        message: 'Stock received',
        data: {
          id: `receipt_${Date.now()}`,
          ...data,
          status: 'received',
          receivedAt: new Date().toISOString(),
        },
      };
    }

    if (endpoint.includes('/issue')) {
      return {
        success: true,
        message: 'Stock issued',
        data: {
          id: `issue_${Date.now()}`,
          ...data,
          status: 'issued',
          issuedAt: new Date().toISOString(),
        },
      };
    }

    return { success: true, message: 'Stock operation successful', data };
  }
}

/**
 * Real API implementation
 */
class RealAPIService {
  private baseURL: string;

  constructor() {
    this.baseURL = import.meta.env.VITE_API_BASE_URL || process.env.API_BASE_URL || '';
    if (!this.baseURL) {
      throw new Error('API_BASE_URL not configured. Set VITE_API_BASE_URL environment variable.');
    }
  }

  async call(endpoint: string, method: string, data?: any, headers?: Record<string, string>): Promise<any> {
    const url = `${this.baseURL}${endpoint}`;
    const options: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    };

    if (data && (method === 'POST' || method === 'PUT')) {
      options.body = JSON.stringify(data);
    }

    try {
      const response = await fetch(url, options);
      const responseData = await response.json();

      if (!response.ok) {
        throw {
          statusCode: response.status,
          message: responseData.message || `HTTP ${response.status}`,
          data: responseData,
        };
      }

      return responseData;
    } catch (error: any) {
      if (error.statusCode) {
        throw error;
      }
      // Network error
      throw {
        statusCode: 0,
        message: error.message || 'Network request failed',
        code: 'NETWORK_ERROR',
      };
    }
  }
}

/**
 * API Service factory
 */
class APIService {
  private service: MockAPIService | RealAPIService;

  constructor() {
    const useRealAPI = import.meta.env.VITE_USE_REAL_API === 'true' || 
                       process.env.USE_REAL_API === 'true';
    
    if (useRealAPI) {
      this.service = new RealAPIService();
    } else {
      this.service = new MockAPIService();
    }
  }

  /**
   * Make an API call
   */
  async call(
    endpoint: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'POST',
    data?: any,
    headers?: Record<string, string>
  ): Promise<any> {
    return this.service.call(endpoint, method, data, headers);
  }
}

export const apiService = new APIService();
