import type { ChangeEvent, HTMLInputTypeAttribute } from "react";

interface InputFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: HTMLInputTypeAttribute;
  autoComplete?: string;
  placeholder?: string;
}

export function InputField({
  id,
  label,
  value,
  onChange,
  error,
  type = "text",
  autoComplete,
  placeholder,
}: InputFieldProps) {
  const errorId = `${id}-error`;
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value);

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-foreground">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={handleChange}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="min-h-11 w-full min-w-0 rounded-button border border-input bg-surface px-3 py-2.5 text-base text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary-blue focus:ring-2 focus:ring-primary-blue/20 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-destructive/15"
      />
      {error ? (
        <p id={errorId} className="mt-2 text-sm leading-5 text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
