interface ToggleControlProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  enabledLabel?: string;
  disabledLabel?: string;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

export function ToggleControl({
  id,
  title,
  description,
  checked,
  enabledLabel = "Enabled",
  disabledLabel = "Disabled",
  onChange,
  ariaLabel,
  disabled = false,
}: ToggleControlProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-button border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 id={`${id}-title`} className="text-sm font-bold text-foreground">{title}</h3>
        <p id={`${id}-description`} className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <span className="text-sm font-semibold text-foreground">{checked ? enabledLabel : disabledLabel}</span>
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={ariaLabel}
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-description`}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={`relative inline-flex h-11 w-[68px] shrink-0 items-center rounded-full border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55 ${
            checked ? "border-primary-blue bg-primary-blue" : "border-input bg-muted"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-7 w-7 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-[33px]" : "translate-x-[5px]"}`}
          />
        </button>
      </div>
    </div>
  );
}
