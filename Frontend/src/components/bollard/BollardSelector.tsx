import type { Bollard } from "../../types/bollard";

interface BollardSelectorProps {
  bollards: Bollard[];
  selectedId: string;
  onChange: (bollardId: string) => void;
}

export function BollardSelector({ bollards, selectedId, onChange }: BollardSelectorProps) {
  if (bollards.length === 1) {
    return (
      <div className="min-w-0">
        <p className="mb-2 text-sm font-semibold text-foreground">Assigned Smart Bollard</p>
        <div className="flex min-h-11 w-full min-w-0 items-center rounded-button border border-input bg-slate-50 px-3 py-2 text-sm font-extrabold text-foreground sm:max-w-md">
          <span className="truncate">Bollard 1 — {bollards[0].id}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <label htmlFor="bollard-selector" className="mb-2 block text-sm font-semibold text-foreground">
        Assigned Smart Bollard
      </label>
      <select
        id="bollard-selector"
        value={selectedId}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full min-w-0 rounded-button border border-input bg-surface px-3 py-2 text-sm font-semibold text-foreground outline-none transition focus:border-primary-blue focus:ring-2 focus:ring-primary-blue/20 sm:max-w-md"
      >
        {bollards.map((bollard, index) => (
          <option key={bollard.id} value={bollard.id}>
            Bollard {index + 1} — {bollard.id}
          </option>
        ))}
      </select>
    </div>
  );
}
