import type { KeyboardEvent, PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatGrade, gradeAt, gradeForKey, MAX_GRADE } from '../lib/ratings';
import { RatingStars } from './rating-stars';

/**
 * RATE-02: press or drag across the star row, the position maps to a 0.5 step. It is one slider for
 * the keyboard (arrows, Page keys, Home/End) and screen readers (value text `4.5 / 5`).
 */
export function StarInput({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (grade: number) => void;
  disabled?: boolean;
}) {
  const { t, i18n } = useTranslation();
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
      aria-label={t('yourRating')}
      aria-valuemin={0}
      aria-valuemax={MAX_GRADE}
      aria-valuenow={value}
      aria-valuetext={`${formatGrade(i18n.language, value)} / ${MAX_GRADE}`}
      aria-disabled={disabled}
      onKeyDown={disabled ? undefined : onKeyDown}
      onPointerDown={(e) => {
        if (disabled) return;
        // Capture keeps the drag going when the pointer leaves the row.
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
      className="inline-flex w-fit cursor-pointer touch-none select-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
    >
      <span aria-hidden className="inline-flex">
        <RatingStars grade={value} className="size-10" color="text-personal" />
      </span>
    </div>
  );
}
