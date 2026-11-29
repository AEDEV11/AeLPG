export const BRAND_NAME = "AeLPG";
export const TAGLINE = "Your LPG. Your Location. Delivered.";
export const DEFAULT_CURRENCY = "PHP";
export const DEFAULT_TIME_ZONE = "Asia/Manila";
export const SUPPORTED_LOCALES = ["en", "fil"] as const;

export { PERMISSIONS, ROLE_DEFINITIONS } from "./authorization.js";
export type { PermissionKey, RoleDefinition } from "./authorization.js";
