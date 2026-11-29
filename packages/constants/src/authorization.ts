export const PERMISSIONS = [
  "profile.read.own",
  "profile.update.own",
  "user.read",
  "user.manage",
  "role.read",
  "role.assign",
  "role.assign.platform",
  "permission.read",
  "supplier.read",
  "supplier.manage",
  "supplier.verify",
  "catalog.manage",
  "branch.read",
  "branch.manage",
  "member.read",
  "member.invite",
  "member.manage",
  "audit.read",
  "settings.manage",
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number];

export type RoleDefinition = {
  key: string;
  name: string;
  scope: "PLATFORM" | "SUPPLIER" | "BRANCH" | "CUSTOMER";
  permissions: readonly PermissionKey[];
};

export const ROLE_DEFINITIONS: readonly RoleDefinition[] = [
  {
    key: "SUPER_ADMIN",
    name: "Super administrator",
    scope: "PLATFORM",
    permissions: PERMISSIONS,
  },
  {
    key: "PLATFORM_ADMIN",
    name: "Platform administrator",
    scope: "PLATFORM",
    permissions: [
      "user.read",
      "user.manage",
      "role.read",
      "role.assign",
      "permission.read",
      "supplier.read",
      "supplier.manage",
      "supplier.verify",
      "catalog.manage",
      "branch.read",
      "branch.manage",
      "member.read",
      "member.invite",
      "member.manage",
      "audit.read",
      "settings.manage",
    ],
  },
  {
    key: "FINANCE_ADMIN",
    name: "Finance administrator",
    scope: "PLATFORM",
    permissions: ["user.read", "audit.read"],
  },
  {
    key: "COMPLIANCE_OFFICER",
    name: "Compliance officer",
    scope: "PLATFORM",
    permissions: ["supplier.read", "supplier.verify", "branch.read", "member.read", "audit.read"],
  },
  {
    key: "SUPPORT_ADMIN",
    name: "Support administrator",
    scope: "PLATFORM",
    permissions: ["user.read", "supplier.read", "branch.read", "member.read", "audit.read"],
  },
  {
    key: "MARKETING_ADMIN",
    name: "Marketing administrator",
    scope: "PLATFORM",
    permissions: ["supplier.read", "branch.read"],
  },
  {
    key: "AUDITOR",
    name: "Auditor",
    scope: "PLATFORM",
    permissions: [
      "user.read",
      "role.read",
      "permission.read",
      "supplier.read",
      "branch.read",
      "member.read",
      "audit.read",
    ],
  },
  {
    key: "SUPPLIER_OWNER",
    name: "Supplier owner",
    scope: "SUPPLIER",
    permissions: [
      "supplier.read",
      "supplier.manage",
      "branch.read",
      "branch.manage",
      "member.read",
      "member.invite",
      "member.manage",
      "catalog.manage",
      "settings.manage",
    ],
  },
  {
    key: "SUPPLIER_ADMIN",
    name: "Supplier administrator",
    scope: "SUPPLIER",
    permissions: [
      "supplier.read",
      "branch.read",
      "branch.manage",
      "member.read",
      "member.invite",
      "member.manage",
      "catalog.manage",
    ],
  },
  {
    key: "INVENTORY_MANAGER",
    name: "Inventory manager",
    scope: "SUPPLIER",
    permissions: ["supplier.read", "branch.read"],
  },
  {
    key: "SALES_PERSONNEL",
    name: "Sales personnel",
    scope: "SUPPLIER",
    permissions: ["supplier.read", "branch.read"],
  },
  {
    key: "DISPATCHER",
    name: "Dispatcher",
    scope: "SUPPLIER",
    permissions: ["supplier.read", "branch.read"],
  },
  {
    key: "DELIVERY_PERSONNEL",
    name: "Delivery personnel",
    scope: "SUPPLIER",
    permissions: ["supplier.read"],
  },
  {
    key: "ACCOUNTANT",
    name: "Accountant",
    scope: "SUPPLIER",
    permissions: ["supplier.read"],
  },
  {
    key: "BRANCH_MANAGER",
    name: "Branch manager",
    scope: "BRANCH",
    permissions: ["branch.read", "branch.manage", "member.read", "member.manage"],
  },
  {
    key: "CUSTOMER",
    name: "Customer",
    scope: "CUSTOMER",
    permissions: ["profile.read.own", "profile.update.own"],
  },
  {
    key: "BUSINESS_CUSTOMER",
    name: "Business customer",
    scope: "CUSTOMER",
    permissions: ["profile.read.own", "profile.update.own"],
  },
  {
    key: "BUSINESS_ACCOUNT_MANAGER",
    name: "Business account manager",
    scope: "CUSTOMER",
    permissions: ["profile.read.own", "profile.update.own"],
  },
] as const;
