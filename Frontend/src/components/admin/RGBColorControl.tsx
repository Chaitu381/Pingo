import {
  Check,
  Palette,
  RotateCcw,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import type {
  AdminBollardDraft,
  RGBFieldErrors,
} from "../../types/admin";
import { COLOR_PRESETS } from "../../utils/admin";

interface RGBColorControlProps {
  bollardId: string;
  draft: AdminBollardDraft;
  errors: RGBFieldErrors;
  disabled?: boolean;

  onPickerChange: (hex: string) => void;

  onHexChange: (hex: string) => void;

  onChannelChange: (
    channel: "red" | "green" | "blue",
    value: string,
  ) => void;

  onPresetSelect: (hex: string) => void;
}

interface HSVColor {
  h: number;
  s: number;
  v: number;
}

interface RGBValue {
  r: number;
  g: number;
  b: number;
}

function clamp(
  value: number,
  min: number,
  max: number,
) {
  return Math.min(
    max,
    Math.max(min, value),
  );
}

function normalizeHex(
  value: string,
): string | null {
  const cleaned = value.trim();

  if (
    /^#[0-9A-Fa-f]{6}$/.test(cleaned)
  ) {
    return cleaned.toUpperCase();
  }

  if (
    /^[0-9A-Fa-f]{6}$/.test(cleaned)
  ) {
    return `#${cleaned}`.toUpperCase();
  }

  return null;
}

function rgbToHex(
  red: number,
  green: number,
  blue: number,
) {
  const toHex = (value: number) =>
    clamp(
      Math.round(value),
      0,
      255,
    )
      .toString(16)
      .padStart(2, "0");

  return (
    `#${toHex(red)}` +
    `${toHex(green)}` +
    `${toHex(blue)}`
  ).toUpperCase();
}

function hexToRgb(
  hex: string,
): RGBValue | null {
  const normalized =
    normalizeHex(hex);

  if (!normalized) {
    return null;
  }

  return {
    r: Number.parseInt(
      normalized.slice(1, 3),
      16,
    ),
    g: Number.parseInt(
      normalized.slice(3, 5),
      16,
    ),
    b: Number.parseInt(
      normalized.slice(5, 7),
      16,
    ),
  };
}

function rgbToHsv(
  red: number,
  green: number,
  blue: number,
): HSVColor {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const difference = max - min;

  let hue = 0;

  if (difference !== 0) {
    if (max === r) {
      hue =
        60 *
        (((g - b) / difference) % 6);
    } else if (max === g) {
      hue =
        60 *
        ((b - r) / difference + 2);
    } else {
      hue =
        60 *
        ((r - g) / difference + 4);
    }
  }

  if (hue < 0) {
    hue += 360;
  }

  return {
    h: hue,
    s:
      max === 0
        ? 0
        : difference / max,
    v: max,
  };
}

function hsvToRgb(
  hue: number,
  saturation: number,
  value: number,
): RGBValue {
  const h =
    ((hue % 360) + 360) % 360;

  const s = clamp(
    saturation,
    0,
    1,
  );

  const v = clamp(
    value,
    0,
    1,
  );

  const chroma = v * s;
  const hPrime = h / 60;

  const x =
    chroma *
    (1 -
      Math.abs(
        (hPrime % 2) - 1,
      ));

  const m = v - chroma;

  let r = 0;
  let g = 0;
  let b = 0;

  if (
    hPrime >= 0 &&
    hPrime < 1
  ) {
    r = chroma;
    g = x;
  } else if (hPrime < 2) {
    r = x;
    g = chroma;
  } else if (hPrime < 3) {
    g = chroma;
    b = x;
  } else if (hPrime < 4) {
    g = x;
    b = chroma;
  } else if (hPrime < 5) {
    r = x;
    b = chroma;
  } else {
    r = chroma;
    b = x;
  }

  return {
    r: Math.round(
      (r + m) * 255,
    ),
    g: Math.round(
      (g + m) * 255,
    ),
    b: Math.round(
      (b + m) * 255,
    ),
  };
}

function hsvToHex(
  hue: number,
  saturation: number,
  value: number,
) {
  const rgb = hsvToRgb(
    hue,
    saturation,
    value,
  );

  return rgbToHex(
    rgb.r,
    rgb.g,
    rgb.b,
  );
}

function FieldError({
  id,
  message,
}: {
  id: string;
  message?: string;
}) {
  if (!message) {
    return null;
  }

  return (
    <p
      id={id}
      role="alert"
      className="
        mt-1
        text-xs
        font-medium
        text-destructive
      "
    >
      {message}
    </p>
  );
}

export function RGBColorControl({
  bollardId,
  draft,
  errors,
  disabled = false,
  onPickerChange,
  onHexChange,
  onChannelChange,
  onPresetSelect,
}: RGBColorControlProps) {
  const prefix =
    `rgb-${bollardId}`;

  const currentRgb =
    useMemo<RGBValue>(() => {
      const fromHex =
        hexToRgb(
          draft.lastValidColor.hex,
        );

      if (fromHex) {
        return fromHex;
      }

      return {
        r:
          draft.lastValidColor
            .red,
        g:
          draft.lastValidColor
            .green,
        b:
          draft.lastValidColor
            .blue,
      };
    }, [
      draft.lastValidColor,
    ]);

  const [hsv, setHsv] =
    useState<HSVColor>(() =>
      rgbToHsv(
        currentRgb.r,
        currentRgb.g,
        currentRgb.b,
      ),
    );

  useEffect(() => {
    setHsv(
      rgbToHsv(
        currentRgb.r,
        currentRgb.g,
        currentRgb.b,
      ),
    );
  }, [
    currentRgb.r,
    currentRgb.g,
    currentRgb.b,
  ]);

  const currentHex =
    draft.lastValidColor.hex
      .toUpperCase();

  const hueHex = useMemo(
    () =>
      hsvToHex(
        hsv.h,
        1,
        1,
      ),
    [hsv.h],
  );

  const applyHSV = (
    next: HSVColor,
  ) => {
    setHsv(next);

    onPickerChange(
      hsvToHex(
        next.h,
        next.s,
        next.v,
      ),
    );
  };

  const changeSaturationValue = (
    event:
      ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (disabled) {
      return;
    }

    const bounds =
      event.currentTarget
        .getBoundingClientRect();

    if (
      bounds.width === 0 ||
      bounds.height === 0
    ) {
      return;
    }

    const x = clamp(
      event.clientX -
        bounds.left,
      0,
      bounds.width,
    );

    const y = clamp(
      event.clientY -
        bounds.top,
      0,
      bounds.height,
    );

    applyHSV({
      ...hsv,
      s: x / bounds.width,
      v:
        1 -
        y / bounds.height,
    });
  };

  const handlePointerDown = (
    event:
      ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (disabled) {
      return;
    }

    event.preventDefault();

    event.currentTarget
      .setPointerCapture(
        event.pointerId,
      );

    changeSaturationValue(
      event,
    );
  };

  const handlePointerMove = (
    event:
      ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (disabled) {
      return;
    }

    if (
      !event.currentTarget
        .hasPointerCapture(
          event.pointerId,
        )
    ) {
      return;
    }

    event.preventDefault();

    changeSaturationValue(
      event,
    );
  };

  const handlePickerKeyboard =
    (
      event:
        KeyboardEvent<HTMLDivElement>,
    ) => {
      if (disabled) {
        return;
      }

      const step = 0.02;

      let saturation =
        hsv.s;

      let value =
        hsv.v;

      switch (event.key) {
        case "ArrowLeft":
          saturation =
            clamp(
              saturation - step,
              0,
              1,
            );
          break;

        case "ArrowRight":
          saturation =
            clamp(
              saturation + step,
              0,
              1,
            );
          break;

        case "ArrowUp":
          value =
            clamp(
              value + step,
              0,
              1,
            );
          break;

        case "ArrowDown":
          value =
            clamp(
              value - step,
              0,
              1,
            );
          break;

        default:
          return;
      }

      event.preventDefault();

      applyHSV({
        ...hsv,
        s: saturation,
        v: value,
      });
    };

  const handleHueChange = (
    hue: number,
  ) => {
    applyHSV({
      ...hsv,
      h: hue,
    });
  };

  const handlePreset = (
    hex: string,
  ) => {
    onPresetSelect(hex);

    const rgb =
      hexToRgb(hex);

    if (rgb) {
      setHsv(
        rgbToHsv(
          rgb.r,
          rgb.g,
          rgb.b,
        ),
      );
    }
  };

  const selectedLeft =
    `${hsv.s * 100}%`;

  const selectedTop =
    `${(1 - hsv.v) * 100}%`;

  const channels = [
    {
      key: "red" as const,
      short: "R",
      value: currentRgb.r,
      color: "#EF4444",
    },
    {
      key: "green" as const,
      short: "G",
      value: currentRgb.g,
      color: "#10B981",
    },
    {
      key: "blue" as const,
      short: "B",
      value: currentRgb.b,
      color: "#3B82F6",
    },
  ];

  return (
    <section
      className="
        mt-6
        overflow-hidden
        rounded-[18px]
        border
        border-border
        bg-white
      "
      aria-labelledby={`${prefix}-title`}
    >
      {/* Heading */}
      <div
        className="
          flex
          items-start
          gap-3
          border-b
          border-border
          px-4
          py-4
          sm:px-5
        "
      >
        <div
          className="
            flex
            h-10
            w-10
            shrink-0
            items-center
            justify-center
            rounded-xl
            bg-primary-blue/10
            text-primary-blue
          "
        >
          <Palette
            className="h-5 w-5"
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0">
          <h3
            id={`${prefix}-title`}
            className="
              text-base
              font-bold
              text-primary-navy
            "
          >
            Light Colour
          </h3>

          <p
            className="
              mt-0.5
              text-sm
              leading-5
              text-muted-foreground
            "
          >
            Select the colour
            directly below.
          </p>
        </div>
      </div>

      {/* Current colour */}
      <div
        className="
          flex
          items-center
          justify-between
          gap-4
          border-b
          border-border
          bg-slate-50/70
          px-4
          py-4
          sm:px-5
        "
      >
        <div
          className="
            flex
            min-w-0
            items-center
            gap-3
          "
        >
          <div
            className="
              h-14
              w-14
              shrink-0
              rounded-2xl
              border
              border-black/10
              shadow-sm
            "
            style={{
              backgroundColor:
                currentHex,
            }}
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p
              className="
                text-xs
                font-semibold
                uppercase
                tracking-[0.08em]
                text-muted-foreground
              "
            >
              Current colour
            </p>

            <p
              className="
                mt-0.5
                text-lg
                font-black
                tracking-tight
                text-primary-navy
              "
            >
              {currentHex}
            </p>

            <p
              className="
                text-xs
                font-medium
                text-muted-foreground
              "
            >
              RGB {currentRgb.r}
              {" / "}
              {currentRgb.g}
              {" / "}
              {currentRgb.b}
            </p>
          </div>
        </div>

        <div
          className="
            hidden
            text-right
            sm:block
          "
        >
          <p
            className="
              text-xs
              font-medium
              text-muted-foreground
            "
          >
            Drag below
          </p>

          <p
            className="
              text-xs
              font-bold
              text-primary-blue
            "
          >
            Live preview
          </p>
        </div>
      </div>

      {/* Editor */}
      <div
        className="
          grid
          min-w-0
          lg:grid-cols-[minmax(260px,0.9fr)_minmax(300px,1.1fr)]
        "
      >
        {/* Picker */}
        <div
          className="
            min-w-0
            border-b
            border-border
            p-4
            sm:p-5
            lg:border-b-0
            lg:border-r
          "
        >
          <div
            className="
              mb-3
              flex
              items-center
              justify-between
              gap-3
            "
          >
            <p
              className="
                text-sm
                font-bold
                text-primary-navy
              "
            >
              Colour Picker
            </p>

            <span
              className="
                text-xs
                font-semibold
                text-muted-foreground
              "
            >
              Drag to select
            </span>
          </div>

          {/* saturation/value */}
          <div
            role="slider"
            tabIndex={
              disabled
                ? -1
                : 0
            }
            aria-label={`Colour picker for ${bollardId}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(
              hsv.s * 100,
            )}
            onPointerDown={
              handlePointerDown
            }
            onPointerMove={
              handlePointerMove
            }
            onKeyDown={
              handlePickerKeyboard
            }
            className={`
              relative
              aspect-[1.35/1]
              w-full
              overflow-hidden
              rounded-[14px]
              border
              border-black/10
              shadow-inner
              outline-none
              focus-visible:ring-2
              focus-visible:ring-primary-blue
              focus-visible:ring-offset-2
              ${
                disabled
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-crosshair touch-none"
              }
            `}
            style={{
              backgroundColor:
                hueHex,
            }}
          >
            {/* white */}
            <div
              className="
                pointer-events-none
                absolute
                inset-0
              "
              style={{
                background:
                  "linear-gradient(to right, #FFFFFF 0%, rgba(255,255,255,0) 100%)",
              }}
              aria-hidden="true"
            />

            {/* black */}
            <div
              className="
                pointer-events-none
                absolute
                inset-0
              "
              style={{
                background:
                  "linear-gradient(to bottom, rgba(0,0,0,0) 0%, #000000 100%)",
              }}
              aria-hidden="true"
            />

            {/* marker */}
            <div
              className="
                pointer-events-none
                absolute
                h-7
                w-7
                -translate-x-1/2
                -translate-y-1/2
                rounded-full
                border-[3px]
                border-white
                shadow-[0_2px_12px_rgba(0,0,0,0.45)]
              "
              style={{
                left:
                  selectedLeft,
                top:
                  selectedTop,
                backgroundColor:
                  currentHex,
              }}
              aria-hidden="true"
            />
          </div>

          {/* hue */}
          <div className="mt-4">
            <div
              className="
                mb-2
                flex
                items-center
                justify-between
              "
            >
              <span
                className="
                  text-xs
                  font-semibold
                  text-muted-foreground
                "
              >
                Hue
              </span>

              <span
                className="
                  text-xs
                  font-bold
                  text-primary-navy
                "
              >
                {Math.round(
                  hsv.h,
                )}
                °
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={359}
              value={Math.round(
                hsv.h,
              )}
              disabled={
                disabled
              }
              onChange={(
                event,
              ) =>
                handleHueChange(
                  Number(
                    event
                      .target
                      .value,
                  ),
                )
              }
              aria-label={`Hue for ${bollardId}`}
              className="
                h-4
                w-full
                cursor-pointer
                appearance-none
                rounded-full
                disabled:cursor-not-allowed
              "
              style={{
                background:
                  "linear-gradient(to right, #FF0000 0%, #FFFF00 16.67%, #00FF00 33.33%, #00FFFF 50%, #0000FF 66.67%, #FF00FF 83.33%, #FF0000 100%)",
              }}
            />
          </div>

          {/* HEX */}
          <div className="mt-5">
            <label
              htmlFor={`${prefix}-hex`}
              className="
                block
                text-xs
                font-bold
                uppercase
                tracking-[0.08em]
                text-muted-foreground
              "
            >
              HEX Colour
            </label>

            <div
              className="
                mt-2
                flex
                items-center
                gap-2
              "
            >
              <div
                className="
                  h-11
                  w-11
                  shrink-0
                  rounded-xl
                  border
                  border-black/10
                "
                style={{
                  backgroundColor:
                    currentHex,
                }}
                aria-hidden="true"
              />

              <input
                id={`${prefix}-hex`}
                type="text"
                value={
                  draft.color
                    .hex
                }
                onChange={(
                  event,
                ) =>
                  onHexChange(
                    event.target
                      .value,
                  )
                }
                disabled={
                  disabled
                }
                spellCheck={
                  false
                }
                aria-invalid={
                  errors.hex
                    ? "true"
                    : undefined
                }
                aria-describedby={
                  errors.hex
                    ? `${prefix}-hex-error`
                    : undefined
                }
                className="
                  h-11
                  min-w-0
                  flex-1
                  rounded-xl
                  border
                  border-input-border
                  bg-white
                  px-3
                  font-bold
                  uppercase
                  text-primary-navy
                  outline-none
                  transition
                  focus:border-primary-blue
                  focus:ring-2
                  focus:ring-primary-blue/15
                  disabled:cursor-not-allowed
                  disabled:opacity-60
                "
              />
            </div>

            <FieldError
              id={`${prefix}-hex-error`}
              message={
                errors.hex
              }
            />
          </div>
        </div>

        {/* RGB sliders */}
        <div
          className="
            min-w-0
            p-4
            sm:p-5
          "
        >
          <div
            className="
              flex
              items-center
              justify-between
              gap-3
            "
          >
            <p
              className="
                text-sm
                font-bold
                text-primary-navy
              "
            >
              RGB Values
            </p>

            <span
              className="
                rounded-lg
                bg-primary-blue/10
                px-2
                py-1
                text-[11px]
                font-bold
                text-primary-blue
              "
            >
              0 – 255
            </span>
          </div>

          <div
            className="
              mt-5
              space-y-5
            "
          >
            {channels.map(
              ({
                key,
                short,
                value,
                color,
              }) => {
                const error =
                  errors[key];

                return (
                  <div
                    key={key}
                    className="min-w-0"
                  >
                    <div
                      className="
                        grid
                        grid-cols-[22px_54px_minmax(0,1fr)]
                        items-center
                        gap-3
                      "
                    >
                      <div
                        className="
                          flex
                          items-center
                          gap-2
                        "
                      >
                        <span
                          className="
                            h-2.5
                            w-2.5
                            shrink-0
                            rounded-full
                          "
                          style={{
                            backgroundColor:
                              color,
                          }}
                          aria-hidden="true"
                        />

                        <span
                          className="
                            text-sm
                            font-black
                            text-primary-navy
                          "
                        >
                          {short}
                        </span>
                      </div>

                      <input
                        id={`${prefix}-${key}`}
                        type="number"
                        min={0}
                        max={255}
                        inputMode="numeric"
                        value={
                          draft
                            .color[
                            key
                          ]
                        }
                        disabled={
                          disabled
                        }
                        onChange={(
                          event,
                        ) =>
                          onChannelChange(
                            key,
                            event
                              .target
                              .value,
                          )
                        }
                        aria-invalid={
                          error
                            ? "true"
                            : undefined
                        }
                        className="
                          h-10
                          w-full
                          rounded-lg
                          border
                          border-border
                          bg-slate-50
                          px-1
                          text-center
                          text-sm
                          font-bold
                          text-primary-navy
                          outline-none
                          transition
                          focus:border-primary-blue
                          focus:bg-white
                          focus:ring-2
                          focus:ring-primary-blue/15
                          disabled:cursor-not-allowed
                          disabled:opacity-60
                        "
                      />

                      <input
                        type="range"
                        min={0}
                        max={255}
                        value={
                          value
                        }
                        disabled={
                          disabled
                        }
                        onChange={(
                          event,
                        ) =>
                          onChannelChange(
                            key,
                            event
                              .target
                              .value,
                          )
                        }
                        aria-label={`${key} value for ${bollardId}`}
                        className="
                          min-w-0
                          cursor-pointer
                          accent-primary-blue
                          disabled:cursor-not-allowed
                        "
                      />
                    </div>

                    <FieldError
                      id={`${prefix}-${key}-error`}
                      message={
                        error
                      }
                    />
                  </div>
                );
              },
            )}
          </div>

          {/* Small preview only */}
          <div
            className="
              mt-6
              flex
              items-center
              gap-3
              rounded-xl
              border
              border-border
              bg-slate-50
              p-3
            "
          >
            <div
              className="
                h-12
                w-12
                shrink-0
                rounded-xl
                border
                border-black/10
                shadow-sm
              "
              style={{
                backgroundColor:
                  currentHex,
              }}
              aria-hidden="true"
            />

            <div className="min-w-0">
              <p
                className="
                  text-xs
                  font-semibold
                  text-muted-foreground
                "
              >
                Selected colour
              </p>

              <p
                className="
                  font-black
                  text-primary-navy
                "
              >
                {currentHex}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Presets */}
      <fieldset
        className="
          border-t
          border-border
          bg-slate-50/50
          px-4
          py-4
          sm:px-5
        "
      >
        <div
          className="
            flex
            items-center
            justify-between
            gap-3
          "
        >
          <legend
            className="
              text-sm
              font-bold
              text-primary-navy
            "
          >
            Quick Colours
          </legend>

          <button
            type="button"
            onClick={() =>
              handlePreset(
                "#FFFFFF",
              )
            }
            disabled={
              disabled
            }
            className="
              inline-flex
              min-h-9
              items-center
              gap-1.5
              rounded-lg
              border
              border-border
              bg-white
              px-2.5
              text-xs
              font-semibold
              text-muted-foreground
              transition
              hover:bg-muted
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-primary-blue
              disabled:cursor-not-allowed
              disabled:opacity-60
            "
          >
            <RotateCcw
              className="h-3.5 w-3.5"
              aria-hidden="true"
            />

            White
          </button>
        </div>

        <div
          className="
            mt-3
            flex
            gap-3
            overflow-x-auto
            pb-1
            [scrollbar-width:none]
            [&::-webkit-scrollbar]:hidden
          "
        >
          {COLOR_PRESETS.map(
            (preset) => {
              const selected =
                currentHex ===
                preset.hex.toUpperCase();

              return (
                <button
                  key={
                    preset.name
                  }
                  type="button"
                  onClick={() =>
                    handlePreset(
                      preset.hex,
                    )
                  }
                  disabled={
                    disabled
                  }
                  aria-label={`Select ${preset.name}`}
                  aria-pressed={
                    selected
                  }
                  title={
                    preset.name
                  }
                  className={`
                    relative
                    flex
                    h-11
                    w-11
                    shrink-0
                    items-center
                    justify-center
                    rounded-full
                    border-2
                    transition
                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-primary-blue
                    focus-visible:ring-offset-2
                    disabled:cursor-not-allowed
                    disabled:opacity-60
                    ${
                      selected
                        ? "border-primary-blue bg-white shadow-sm"
                        : "border-transparent hover:scale-105"
                    }
                  `}
                >
                  <span
                    className="
                      h-8
                      w-8
                      rounded-full
                      border
                      border-black/10
                    "
                    style={{
                      backgroundColor:
                        preset.hex,
                    }}
                    aria-hidden="true"
                  />

                  {selected && (
                    <span
                      className="
                        absolute
                        inset-0
                        flex
                        items-center
                        justify-center
                      "
                    >
                      <Check
                        className="
                          h-4
                          w-4
                          text-white
                          drop-shadow
                        "
                        strokeWidth={
                          3
                        }
                        aria-hidden="true"
                      />
                    </span>
                  )}
                </button>
              );
            },
          )}
        </div>
      </fieldset>
    </section>
  );
}