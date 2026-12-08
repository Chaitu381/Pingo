import { Lightbulb } from "lucide-react";
import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { RGBColor } from "../../types/bollard";

export interface HSVColor {
  hue: number;
  saturation: number;
  value: number;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(Math.max(value, minimum), maximum);
}

export function rgbToHsv(color: RGBColor): HSVColor {
  const red = color.red / 255;
  const green = color.green / 255;
  const blue = color.blue / 255;

  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;

  let hue = 0;

  if (delta !== 0) {
    if (maximum === red) {
      hue = 60 * (((green - blue) / delta) % 6);
    } else if (maximum === green) {
      hue = 60 * ((blue - red) / delta + 2);
    } else {
      hue = 60 * ((red - green) / delta + 4);
    }
  }

  if (hue < 0) hue += 360;

  return {
    hue: Math.round(hue),
    saturation: maximum === 0 ? 0 : Math.round((delta / maximum) * 100),
    value: Math.round(maximum * 100),
  };
}

export function hsvToRgb({ hue, saturation, value }: HSVColor): RGBColor {
  const normalizedHue = ((hue % 360) + 360) % 360;
  const normalizedSaturation = clamp(saturation, 0, 100) / 100;
  const normalizedValue = clamp(value, 0, 100) / 100;

  const chroma = normalizedValue * normalizedSaturation;
  const hueSection = normalizedHue / 60;
  const secondary = chroma * (1 - Math.abs((hueSection % 2) - 1));
  const match = normalizedValue - chroma;

  let redPrime = 0;
  let greenPrime = 0;
  let bluePrime = 0;

  if (hueSection < 1) {
    redPrime = chroma;
    greenPrime = secondary;
  } else if (hueSection < 2) {
    redPrime = secondary;
    greenPrime = chroma;
  } else if (hueSection < 3) {
    greenPrime = chroma;
    bluePrime = secondary;
  } else if (hueSection < 4) {
    greenPrime = secondary;
    bluePrime = chroma;
  } else if (hueSection < 5) {
    redPrime = secondary;
    bluePrime = chroma;
  } else {
    redPrime = chroma;
    bluePrime = secondary;
  }

  const red = Math.round((redPrime + match) * 255);
  const green = Math.round((greenPrime + match) * 255);
  const blue = Math.round((bluePrime + match) * 255);

  return {
    red,
    green,
    blue,
    hex: `#${[red, green, blue]
      .map((channel) => channel.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()}`,
  };
}

interface ColourWheelProps {
  hsv: HSVColor;
  color: RGBColor;
  disabled?: boolean;
  lightEnabled?: boolean;
  sizeClassName?: string;
  centerContent?: ReactNode;
  onChange: (next: Partial<HSVColor>) => void;
}

export function ColourWheel({
  hsv,
  color,
  disabled = false,
  lightEnabled = false,
  sizeClassName = "max-w-[340px]",
  centerContent,
  onChange,
}: ColourWheelProps) {
  const wheelRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const updateFromPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || !wheelRef.current) return;

    const bounds = wheelRef.current.getBoundingClientRect();
    const centreX = bounds.left + bounds.width / 2;
    const centreY = bounds.top + bounds.height / 2;
    const deltaX = event.clientX - centreX;
    const deltaY = event.clientY - centreY;
    const radius = bounds.width / 2;
    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

    const hue = (Math.atan2(deltaX, -deltaY) * 180) / Math.PI;

    onChange({
      hue: Math.round((hue + 360) % 360),
      saturation: Math.round(clamp(distance / (radius * 0.94), 0, 1) * 100),
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;

    const step = event.shiftKey ? 10 : 2;

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onChange({ hue: (hsv.hue - step + 360) % 360 });
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onChange({ hue: (hsv.hue + step) % 360 });
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      onChange({ saturation: clamp(hsv.saturation + step, 0, 100) });
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      onChange({ saturation: clamp(hsv.saturation - step, 0, 100) });
    }
  };

  const selectorRadius = 46 * (hsv.saturation / 100);
  const selectorAngle = (hsv.hue * Math.PI) / 180;
  const selectorX = 50 + selectorRadius * Math.sin(selectorAngle);
  const selectorY = 50 - selectorRadius * Math.cos(selectorAngle);

  return (
    <div className="flex w-full flex-col items-center">
      <div
        className="relative w-full"
      >
        {/* Outer glow halo */}
        <div
          className="pointer-events-none absolute inset-4 rounded-full blur-2xl opacity-70"
          style={{
            background: lightEnabled
              ? `radial-gradient(circle, ${color.hex}55 0%, ${color.hex}18 45%, transparent 75%)`
              : "radial-gradient(circle, rgba(148,163,184,0.22) 0%, rgba(148,163,184,0.08) 45%, transparent 75%)",
          }}
        />

        {/* Decorative rotating ring */}
        <div
          className="pointer-events-none absolute inset-0 rounded-full animate-spin opacity-40"
          style={{
            animationDuration: "18s",
            background:
              "conic-gradient(from 0deg, rgba(255,255,255,0) 0deg, rgba(255,255,255,0.9) 20deg, rgba(255,255,255,0) 50deg, rgba(255,255,255,0) 360deg)",
            filter: "blur(8px)",
          }}
        />

        <div
          ref={wheelRef}
          role="slider"
          aria-label="Light colour"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={hsv.hue}
          aria-valuetext={`${hsv.hue} degrees hue, ${hsv.saturation}% saturation`}
          tabIndex={disabled ? -1 : 0}
          onKeyDown={handleKeyDown}
          onPointerDown={(event) => {
            if (disabled) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
            updateFromPointer(event);
          }}
          onPointerMove={(event) => {
            if (dragging) updateFromPointer(event);
          }}
          onPointerUp={(event) => {
            setDragging(false);
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
          }}
          onPointerCancel={() => setDragging(false)}
          className={`relative w-full touch-none rounded-full border-[5px] border-white shadow-[0_24px_60px_rgba(15,23,42,0.20)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${sizeClassName} ${
            disabled ? "cursor-not-allowed" : "cursor-crosshair"
          }`}
          style={{
            aspectRatio: "1 / 1",
            background:
              "conic-gradient(from 0deg, #FF0033 0deg, #FF7A00 40deg, #FFE600 80deg, #8DFF00 120deg, #00FF5E 160deg, #00E1FF 210deg, #1E6BFF 255deg, #6B00FF 295deg, #FF00D4 335deg, #FF0033 360deg)",
          }}
        >
          {/* White center fade */}
          <div
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.9) 12%, rgba(255,255,255,0.58) 34%, rgba(255,255,255,0.18) 58%, rgba(255,255,255,0) 78%)",
            }}
          />

          {/* Gloss overlay */}
          <div
            className="pointer-events-none absolute inset-[2.5%] rounded-full"
            style={{
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0.06) 28%, rgba(255,255,255,0) 55%)",
            }}
          />

          {/* inner ring depth */}
          <div className="pointer-events-none absolute inset-[1.8%] rounded-full ring-1 ring-black/5" />

          {/* Selector */}
          <div
            className="pointer-events-none absolute z-20 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-[4px] border-white shadow-[0_8px_24px_rgba(15,23,42,0.45)] ring-2 ring-slate-950/20"
            style={{
              left: `${selectorX}%`,
              top: `${selectorY}%`,
              backgroundColor: color.hex,
            }}
          />

          {/* Center button area */}
          <div
            className={`absolute inset-[31%] z-10 flex items-center justify-center rounded-full border-[5px] border-white shadow-[0_16px_34px_rgba(15,23,42,0.30)] ${
              centerContent ? "pointer-events-auto" : "pointer-events-none"
            }`}
            onPointerDown={centerContent ? (event) => event.stopPropagation() : undefined}
            onClick={centerContent ? (event) => event.stopPropagation() : undefined}
          >
            {centerContent ?? (
              <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-slate-950">
                <Lightbulb
                  size={27}
                  style={{
                    color: color.hex,
                    filter: `drop-shadow(0 0 10px ${color.hex})`,
                  }}
                  fill={color.hex}
                  aria-hidden="true"
                />
                <p className="mt-2 text-xs font-black uppercase text-white">{color.hex}</p>
                <p className="mt-1 hidden text-[10px] font-bold text-white/55 min-[360px]:block">
                  {color.red}, {color.green}, {color.blue}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}