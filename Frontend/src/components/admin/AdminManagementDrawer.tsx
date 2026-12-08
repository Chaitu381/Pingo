import { X } from "lucide-react";
import { useEffect } from "react";
import type { AdminBollardDraft } from "../../types/admin";
import type { Bollard } from "../../types/bollard";
import { AdminBollardPanel } from "./AdminBollardPanel";

interface AdminManagementDrawerProps {
  bollard: Bollard | null;
  ordinal?: number;
  open: boolean;
  onClose: () => void;
  onSave: (bollardId: string, draft: AdminBollardDraft) => Promise<boolean>;
}

export function AdminManagementDrawer({
  bollard,
  ordinal = 1,
  open,
  onClose,
  onSave,
}: AdminManagementDrawerProps) {
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, open]);

  if (!open || !bollard) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Manage ${bollard.id}`}>
      <button
        type="button"
        aria-label="Close management panel"
        onClick={onClose}
        className="absolute inset-0 hidden bg-slate-950/35 backdrop-blur-[2px] md:block"
      />

      <section className="absolute inset-0 overflow-y-auto bg-[#F6F8FC] shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[min(720px,92vw)] md:border-l md:border-slate-200">
        <header className="sticky top-0 z-20 flex items-start justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-4 backdrop-blur sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-blue">
              Bollard management
            </p>
            <h2 className="mt-1 truncate text-xl font-extrabold text-slate-950">
              Bollard {ordinal} · {bollard.id}
            </h2>
            <p className="truncate text-sm font-medium text-slate-500">
              {bollard.name && bollard.name !== bollard.id ? `${bollard.name} · ` : ""}{bollard.location}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue"
            aria-label="Close management panel"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="p-3 pb-[calc(24px+env(safe-area-inset-bottom))] sm:p-6">
          <AdminBollardPanel
            bollard={bollard}
            onSave={onSave}
            embedded
          />
        </div>
      </section>
    </div>
  );
}
