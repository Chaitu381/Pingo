import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { login } from "../../services/authService";
import type { LoginFormErrors } from "../../types/auth";
import { AlertMessage } from "../common/AlertMessage";
import { InputField } from "../common/InputField";
import { PasswordField } from "./PasswordField";

interface LoginFormProps {
  initialEmail: string;
  successMessage?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginForm({ initialEmail, successMessage }: LoginFormProps) {
  const navigate = useNavigate();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginFormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: LoginFormErrors = {};
    const normalizedEmail = email.trim();

    if (!normalizedEmail) nextErrors.email = "Email is required.";
    else if (!EMAIL_PATTERN.test(normalizedEmail)) nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Password is required.";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      document.getElementById(nextErrors.email ? "login-email" : "login-password")?.focus();
      return;
    }

    setSubmitting(true);
    const result = await login({ email: normalizedEmail, password });
    setSubmitting(false);
    if (!result.success || !result.session) {
      setErrors({ form: result.error ?? "The email or password is incorrect." });
      return;
    }

    setErrors({});
    navigate(result.session.role === "admin" ? "/admin" : "/user", { replace: true });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5" aria-label="Sign in form">
      {successMessage ? <AlertMessage tone="success">{successMessage}</AlertMessage> : null}
      {errors.form ? <AlertMessage tone="error">{errors.form}</AlertMessage> : null}

      <InputField
        id="email"
        label="Email"
        value={email}
        onChange={setEmail}
        error={errors.email}
        type="email"
        autoComplete="email"
        placeholder="name@example.com"
      />
      <PasswordField
        id="password"
        label="Password"
        value={password}
        onChange={setPassword}
        error={errors.password}
        autoComplete="current-password"
      />

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-button bg-primary-blue px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2"
      >
        {submitting ? "Signing in…" : "Sign In"}
      </button>


    </form>
  );
}
