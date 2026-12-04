export type UserRole = "teacher" | "student";

export interface AuthenticatedUser {
  id: number | string;
  uid?: string;
  role: UserRole;
  full_name: string;
  email: string;
  department?: string | null;
  roll_number?: string | null;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: "bearer";
  user: AuthenticatedUser;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface TeacherRegisterPayload {
  full_name: string;
  email: string;
  password: string;
  department?: string;
}

export interface StudentRegisterPayload {
  full_name: string;
  email: string;
  password: string;
  roll_number?: string;
}
