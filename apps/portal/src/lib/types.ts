// Mirrors docs/openapi.yaml — the backend owns all values and wording.
export interface Detail {
  label: string;
  value: string;
}

export interface ServiceHealth {
  id: string;
  name: string;
  status: string;
  label: string;
  latency: string;
  error: string | null;
  details: Detail[];
}

export interface HealthReport {
  status: string;
  label: string;
  message: string;
  checkedAt: string;
  services: ServiceHealth[];
}

export type Role = "ADMIN" | "BUYER" | "SELLER";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  /** "/admin" for admins, "/dashboard" otherwise; decided by the backend. */
  redirectTo: string;
}

export const fullName = (u: Pick<User, "firstName" | "lastName">) => `${u.firstName} ${u.lastName}`.trim();

export const ROLE_LABELS: Record<Role, string> = { ADMIN: "Admin", BUYER: "Buyer", SELLER: "Seller" };

/** NestJS error body; validation errors return an array of messages. */
export interface ApiError {
  message: string | string[];
  error?: string;
  statusCode: number;
}
