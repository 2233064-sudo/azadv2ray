export interface Env {
  DB: D1Database;
  APP_ENV: string;
  PUBLIC_APP_NAME: string;
  ADMIN_BOOTSTRAP_TOKEN?: string;
  GITHUB_TOKEN?: string;
}
export interface SourceDefinition {
  id: string;
  name: string;
  repository: string;
  branch: string;
  licenseStatus: "approved" | "restricted" | "unknown" | "denied";
  enabled: boolean;
  priority: number;
}
