import { Plus, Trash2 } from "lucide-react";
import type { BollardAssignment, BollardAssignmentFieldErrors } from "../../types/auth";
import { InputField } from "../common/InputField";

interface DynamicBollardFieldsProps {
  assignments: BollardAssignment[];
  errors: Record<string, BollardAssignmentFieldErrors>;
  onAdd: () => void;
  onRemove: (assignmentId: string) => void;
  onChange: (
    assignmentId: string,
    field: "bollardId" | "raspberryPiId",
    value: string,
  ) => void;
}

export function DynamicBollardFields({
  assignments,
  errors,
  onAdd,
  onRemove,
  onChange,
}: DynamicBollardFieldsProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-base font-bold text-primary-navy">Assigned Bollards</legend>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        Add the identifiers assigned to this account.
      </p>

      <div className="mt-4 space-y-4">
        {assignments.map((assignment, index) => {
          const rowErrors = errors[assignment.id] ?? {};
          return (
            <section
              key={assignment.id}
              className="min-w-0 rounded-panel border border-border bg-muted/50 p-4"
              aria-labelledby={`bollard-row-${assignment.id}`}
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 id={`bollard-row-${assignment.id}`} className="font-semibold text-foreground">
                  Bollard {index + 1}
                </h3>
                {index > 0 ? (
                  <button
                    type="button"
                    onClick={() => onRemove(assignment.id)}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-button border border-destructive/30 bg-surface px-3 text-sm font-semibold text-destructive transition hover:bg-destructive-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2"
                    aria-label={`Remove Bollard ${index + 1}`}
                  >
                    <Trash2 aria-hidden="true" size={17} />
                    <span>Remove Bollard</span>
                  </button>
                ) : null}
              </div>

              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <InputField
                  id={`bollard_id-${assignment.id}`}
                  label="Bollard ID"
                  value={assignment.bollardId}
                  onChange={(value) => onChange(assignment.id, "bollardId", value)}
                  error={rowErrors.bollardId}
                  autoComplete="off"
                  placeholder="Bollard_1"
                />
                <InputField
                  id={`raspberrypi_id-${assignment.id}`}
                  label="Raspberry Pi ID"
                  value={assignment.raspberryPiId}
                  onChange={(value) => onChange(assignment.id, "raspberryPiId", value)}
                  error={rowErrors.raspberryPiId}
                  autoComplete="off"
                  placeholder="RPI_ARCOT_001"
                />
              </div>
            </section>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onAdd}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-button border border-primary-blue bg-surface px-4 py-2.5 text-sm font-semibold text-primary-blue transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2 sm:w-auto"
      >
        <Plus aria-hidden="true" size={18} />
        Add New Bollard
      </button>
    </fieldset>
  );
}
