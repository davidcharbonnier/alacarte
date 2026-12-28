import type { KeyboardEvent, PointerEvent } from 'react';

import { cn } from '../lib/utils';
import { MAX_GRADE, StarRating } from './star-rating';

/** A pointer position `x` inside a star row `width` wide to the grade (0.5 steps, clamped to 0-5). */
export function gradeAt(x: number, width: number): number {
  if (!(width > 0)) return 0;
  return Math.min(MAX_GRADE, Math.max(0, Math.ceil((x / width) * MAX_GRADE * 2) / 2));
}

/** The grade a key press gives (arrows ±0.5, Page keys ±1, Home/End), `undefined` for other keys. */
export function gradeForKey(key: string, grade: number): number | undefined {
  const clamp = (n: number) => Math.min(MAX_GRADE, Math.max(0, n));
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return clamp(grade + 0.5);
    case 'ArrowLeft':
    case 'ArrowDown':
      return clamp(grade - 0.5);
    case 'PageUp':
      return clamp(grade + 1);
    case 'PageDown':
      return clamp(grade - 1);
    case 'Home':
      return 0;
    case 'End':
      return MAX_GRADE;
  }
}

/**
 * Press or drag across the star row, the position maps to a 0.5 step. One slider for the keyboard
 * (arrows, Page keys, Home/End) and screen readers.
 */
function StarInput({
  value,
  onChange,
  label,
  valueText,
  disabled,
  size = 40,
  className,
}: {
  value: number;
  onChange: (grade: number) => void;
  /** accessible name of the slider */
  label: string;
  /** spoken value, e.g. the localized `4,5 / 5`; default `4.5 / 5` */
  valueText?: string;
  disabled?: boolean;
  /** star size in px */
  size?: number;
  className?: string;
}) {
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    onChange(gradeAt(e.clientX - left, width));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = gradeForKey(e.key, value);
    if (next === undefined) return;
    e.preventDefault();
    onChange(next);
  };
  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={MAX_GRADE}
      aria-valuenow={value}
      aria-valuetext={valueText ?? `${value.toFixed(1)} / ${MAX_GRADE}`}
      aria-disabled={disabled}
      onKeyDown={disabled ? undefined : onKeyDown}
      onPointerDown={(e) => {
        if (disabled) return;
        // Capture keeps the drag going when the pointer leaves the row.
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
      className={cn(
        'inline-flex w-fit cursor-pointer touch-none select-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
        className,
      )}
    >
      <span aria-hidden className="inline-flex">
        <StarRating grade={value} size={size} variant="personal" label="" />
      </span>
    </div>
  );
}

export { StarInput };
