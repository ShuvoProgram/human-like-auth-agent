# Test Credentials

This document contains test credentials for all mock users in the system. **These credentials are for testing purposes only and should never be used in production.**

## Security Warning

⚠️ **WARNING**: These are test credentials with weak passwords. They are intended solely for development and testing environments. Never use these credentials in production systems.

## Quick Reference

| Email | Password | Role | Department | Notes |
|-------|----------|------|------------|-------|
| sarah.chen@acmecorp.com | Admin@2024Secure! | System Administrator | IT | Full system access |
| michael.rodriguez@acmecorp.com | Manager#2024Inv! | Inventory Manager | Operations | Inventory management access |
| james.wilson@acmecorp.com | Supervisor$2024Wh! | Warehouse Supervisor | Warehouse | Warehouse operations supervisor |
| emily.johnson@acmecorp.com | Purchase@2024Proc! | Senior Purchase Officer | Procurement | Purchase order management |
| david.kim@acmecorp.com | Finance@2024Acc! | Senior Accountant | Finance | Financial approval authority |
| lisa.anderson@acmecorp.com | Staff$2024Work! | Warehouse Associate | Warehouse | Warehouse operations staff |
| robert.martinez@acmecorp.com | Staff$2024Ware! | Warehouse Associate | Warehouse | Warehouse operations staff |
| jennifer.taylor@acmecorp.com | Purchase@2024Buy! | Purchase Officer | Procurement | Purchase order creation |
| william.brown@acmecorp.com | Finance@2024Book! | Accountant | Finance | Accounting operations |
| patricia.davis@acmecorp.com | Viewer#2024Read! | Viewer | Operations | Read-only access |
| richard.miller@acmecorp.com | Staff$2024Oper! | Warehouse Associate | Warehouse | Warehouse operations staff |
| maria.garcia@acmecorp.com | Purchase@2024Order! | Purchase Officer | Procurement | Purchase order management |
| thomas.moore@acmecorp.com | Manager#2024Ops! | Assistant Inventory Manager | Operations | Inventory management support |
| nancy.jackson@acmecorp.com | Finance@2024Analyst! | Financial Analyst | Finance | Financial analysis and reporting |
| charles.white@acmecorp.com | Staff$2024Hand! | Warehouse Associate | Warehouse | Warehouse operations staff |
| susan.harris@acmecorp.com | Director#2024Mgmt! | Operations Director | Management | Executive oversight and approval |
| daniel.thompson@acmecorp.com | Staff$2024Inactive! | Warehouse Associate | Warehouse | Inactive account - for testing |
| karen.lee@acmecorp.com | Purchase@2024Junior! | Junior Purchase Officer | Procurement | Junior purchase order operations |

## Usage Instructions

### For Testing Login Functionality

1. Use any email/password combination from the table above
2. The mock API service will validate credentials against `mock/data/credentials.json`
3. Upon successful login, you'll receive a mock authentication token

### Example Login Request

```json
{
  "email": "sarah.chen@acmecorp.com",
  "password": "Admin@2024Secure!"
}
```

### Example Login Response

```json
{
  "success": true,
  "user": {
    "id": "user_001",
    "email": "sarah.chen@acmecorp.com",
    "name": "Sarah Chen",
    "department": "IT",
    "role": "System Administrator"
  },
  "token": "mock_token_1234567890",
  "message": "Login successful"
}
```

## Role-Based Access

Different roles have different permissions:

- **System Administrator**: Full access to all features
- **Inventory Manager**: Can manage inventory and stock operations
- **Warehouse Supervisor**: Can approve warehouse operations
- **Purchase Officer**: Can create and manage purchase orders
- **Accountant**: Can approve purchase orders and view financial reports
- **Warehouse Staff**: Can perform stock operations (receive, issue, transfer)
- **Viewer**: Read-only access to most features

## Password Pattern

All passwords follow a consistent pattern for easy testing:
- **Format**: `[Role/Department][SpecialChar][Year][Purpose][SpecialChar]`
- **Length**: 12-18 characters
- **Contains**: Uppercase, lowercase, numbers, and special characters (@, #, $, !)

Examples:
- Admin: `Admin@2024Secure!`
- Manager: `Manager#2024Inv!`
- Staff: `Staff$2024Work!`

## Inactive Accounts

- **daniel.thompson@acmecorp.com**: This account is marked as inactive (`isActive: false`) and can be used to test inactive user handling.

## Notes

- All passwords are stored in plain text in `mock/data/credentials.json` for testing purposes
- In production, passwords should be hashed using secure algorithms (bcrypt, argon2, etc.)
- Never commit real credentials to version control
- Rotate test credentials regularly in development environments

## File Locations

- **Credentials Data**: `mock/data/credentials.json`
- **User Data**: `mock/data/users.json`
- **Role Definitions**: `mock/data/roles.json`
- **Permissions**: `mock/data/permissions.json`
