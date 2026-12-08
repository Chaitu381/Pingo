interface AlertMessageProps {
  children: string;
  tone: "error" | "success";
}

export function AlertMessage({ children, tone }: AlertMessageProps) {
  const classes =
    tone === "success"
      ? "border-success/30 bg-success-background text-success"
      : "border-destructive/30 bg-destructive-background text-destructive";

  return (
    <div
      className={`rounded-button border px-4 py-3 text-sm font-medium leading-5 ${classes}`}
      role={tone === "error" ? "alert" : "status"}
      aria-live="polite"
    >
      {children}
    </div>
  );
}
