import type { RGBColor } from "../../types/bollard";

interface ColorPreviewProps {
  color: RGBColor;
}

export function ColorPreview({ color }: ColorPreviewProps) {
  return (
    <section className="min-w-0 rounded-panel border border-border bg-surface p-5 shadow-panel sm:p-6" aria-labelledby="current-colour-title">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-blue">Lighting</p>
      <h2 id="current-colour-title" className="mt-2 text-xl font-bold text-primary-navy">
        Current Light Colour
      </h2>
      <div
        className="mt-5 min-h-48 rounded-panel border border-black/10"
        style={{ backgroundColor: color.hex }}
        role="img"
        aria-label={`Current light colour ${color.hex}`}
      />
      <div className="mt-5 rounded-button bg-muted p-4">
        <p className="[overflow-wrap:anywhere] text-lg font-bold text-foreground">{color.hex}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          RGB: {color.red}, {color.green}, {color.blue}
        </p>
      </div>
    </section>
  );
}
