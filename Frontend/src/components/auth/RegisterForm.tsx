import { useState, type FormEvent } from "react";
import { createStableId, register } from "../../services/authService";
import type {
  BollardAssignment,
  BollardAssignmentFieldErrors,
  RegisterFormErrors,
} from "../../types/auth";
import { AlertMessage } from "../common/AlertMessage";
import { InputField } from "../common/InputField";
import { DynamicBollardFields } from "./DynamicBollardFields";
import { PasswordField } from "./PasswordField";

interface RegisterFormProps {
  onRegistered: (email: string) => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createEmptyAssignment = (): BollardAssignment => ({
  id: createStableId("bollard"),
  bollardId: "",
  raspberryPiId: "",
});

function findDuplicateValues(
  assignments: BollardAssignment[],
  field: "bollardId" | "raspberryPiId",
): Set<string> {
  const counts = new Map<string, number>();
  assignments.forEach((assignment) => {
    const normalized = assignment[field].trim().toLowerCase();
    if (normalized) counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  });
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([value]) => value));
}

export function RegisterForm({ onRegistered }: RegisterFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [assignments, setAssignments] = useState<BollardAssignment[]>([createEmptyAssignment()]);
  const [errors, setErrors] = useState<RegisterFormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const addAssignment = () => {
    setAssignments((current) => [...current, createEmptyAssignment()]);
  };

  const removeAssignment = (assignmentId: string) => {
    setAssignments((current) => {
      if (current.length <= 1 || current[0]?.id === assignmentId) return current;
      return current.filter((assignment) => assignment.id !== assignmentId);
    });
    setErrors((current) => {
      if (!current.bollards?.[assignmentId]) return current;
      const nextBollards = { ...current.bollards };
      delete nextBollards[assignmentId];
      return { ...current, bollards: nextBollards };
    });
  };

  const changeAssignment = (
    assignmentId: string,
    field: "bollardId" | "raspberryPiId",
    value: string,
  ) => {
    setAssignments((current) =>
      current.map((assignment) =>
        assignment.id === assignmentId ? { ...assignment, [field]: value } : assignment,
      ),
    );
  };

  const validate = (): RegisterFormErrors => {
    const nextErrors: RegisterFormErrors = {};
    const normalizedEmail = email.trim();

    if (!normalizedEmail) nextErrors.email = "Email is required.";
    else if (!EMAIL_PATTERN.test(normalizedEmail)) nextErrors.email = "Enter a valid email address.";

    if (!password) {
      nextErrors.password = "Password is required.";
    } else if (password.length < 8) {
      nextErrors.password = "Password must contain at least 8 characters.";
    }

    if (!confirmPassword) nextErrors.confirmPassword = "Confirm your password.";
    else if (confirmPassword !== password) nextErrors.confirmPassword = "Passwords do not match.";

    const duplicateBollardIds = findDuplicateValues(assignments, "bollardId");
    const duplicatePiIds = findDuplicateValues(assignments, "raspberryPiId");
    const bollardErrors: Record<string, BollardAssignmentFieldErrors> = {};

    assignments.forEach((assignment) => {
      const rowErrors: BollardAssignmentFieldErrors = {};
      const bollardId = assignment.bollardId.trim();
      const raspberryPiId = assignment.raspberryPiId.trim();

      if (!bollardId) rowErrors.bollardId = "Bollard ID is required.";
      else if (duplicateBollardIds.has(bollardId.toLowerCase())) {
        rowErrors.bollardId = "Bollard ID must be unique within this registration.";
      }

      if (!raspberryPiId) rowErrors.raspberryPiId = "Raspberry Pi ID is required.";
      else if (duplicatePiIds.has(raspberryPiId.toLowerCase())) {
        rowErrors.raspberryPiId = "Raspberry Pi ID must be unique within this registration.";
      }

      if (Object.keys(rowErrors).length > 0) bollardErrors[assignment.id] = rowErrors;
    });

    if (Object.keys(bollardErrors).length > 0) nextErrors.bollards = bollardErrors;
    return nextErrors;
  };

  const focusFirstError = (nextErrors: RegisterFormErrors) => {
    if (nextErrors.email) return document.getElementById("register-email")?.focus();
    if (nextErrors.password) return document.getElementById("register-password")?.focus();
    if (nextErrors.confirmPassword) return document.getElementById("register-confirm-password")?.focus();
    const firstRow = assignments.find((assignment) => nextErrors.bollards?.[assignment.id]);
    if (!firstRow) return;
    const rowError = nextErrors.bollards?.[firstRow.id];
    const fieldId = rowError?.bollardId
      ? `bollard-id-${firstRow.id}`
      : `raspberry-pi-id-${firstRow.id}`;
    document.getElementById(fieldId)?.focus();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      focusFirstError(nextErrors);
      return;
    }

    setSubmitting(true);
    const result = await register({
      email,
      password,
      confirmPassword,
      assignments,
    });
    setSubmitting(false);
    if (!result.success || !result.user) {
      setErrors({ form: result.error ?? "Registration could not be completed." });
      return;
    }

    const registeredEmail = result.user.email;
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setAssignments([createEmptyAssignment()]);
    setErrors({});
    onRegistered(registeredEmail);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6" aria-label="Registration form">
      {errors.form ? <AlertMessage tone="error">{errors.form}</AlertMessage> : null}

      <InputField
        id="email"
        label="Gmail / Email"
        value={email}
        onChange={setEmail}
        error={errors.email}
        type="email"
        autoComplete="email"
        placeholder="name@example.com"
      />

      <div className="grid gap-5 md:grid-cols-2">
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          autoComplete="new-password"
        />
        <PasswordField
          id="confirm_password"
          label="Confirm Password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          error={errors.confirmPassword}
          autoComplete="new-password"
        />
      </div>

      <DynamicBollardFields
        assignments={assignments}
        errors={errors.bollards ?? {}}
        onAdd={addAssignment}
        onRemove={removeAssignment}
        onChange={changeAssignment}
      />

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-button bg-primary-blue px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2"
      >
        {submitting ? "Creating account…" : "Create Account"}
      </button>
    </form>
  );
}
