export type UserRole = "user" | "admin";

export interface AuthSession {
  isAuthenticated: true;
  role: UserRole;
  email: string;
  userId?: string;
}

export interface BollardAssignment {
  id: string;
  bollardId: string;
  raspberryPiId: string;
}

export interface RegisteredUser {
  id?: string;
  email: string;
  role: UserRole;
  bollards?: BollardAssignment[];
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResult {
  success: boolean;
  session?: AuthSession;
  error?: string;
}

export interface RegistrationInput {
  email: string;
  password: string;
  confirmPassword: string;
  assignments: BollardAssignment[];
}

export interface RegistrationResult {
  success: boolean;
  user?: RegisteredUser;
  error?: string;
}

export interface LoginFormErrors {
  email?: string;
  password?: string;
  form?: string;
}

export interface BollardAssignmentFieldErrors {
  bollardId?: string;
  raspberryPiId?: string;
}

export interface RegisterFormErrors {
  email?: string;
  password?: string;
  confirmPassword?: string;
  bollards?: Record<
    string,
    BollardAssignmentFieldErrors
  >;
  form?: string;
}