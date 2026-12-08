interface LoadingStateProps {
  message: string;
}

export function LoadingState({ message }: LoadingStateProps) {
  return (
    <div
      className="space-y-4 rounded-[18px] border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)]"
      role="status"
      aria-live="polite"
      aria-label={message}
    >
      <span className="sr-only">{message}</span>
      <div className="h-5 w-40 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="rounded-[16px] border border-slate-100 bg-slate-50 p-4"
            aria-hidden="true"
          >
            <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-200 motion-reduce:animate-none" />
            <div className="mt-4 h-4 w-2/3 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            <div className="mt-2 h-3 w-full animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
            <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    </div>
  );
}
