import { Star, StarHalf } from 'lucide-react';

import { cn } from '../lib/utils';

export const MAX_GRADE = 5;

const VARIANTS = {
  primary: 'text-primary',
  personal: 'text-personal',
  recommendation: 'text-recommendation',
  community: 'text-community',
} as const;

/** Five stars, full / half / empty for a 0-5 grade in 0.5 steps; `variant` is the role token. */
function StarRating({
  grade,
  variant = 'primary',
  size = 20,
  label,
  className,
}: {
  grade: number;
  variant?: keyof typeof VARIANTS;
  /** star size in px */
  size?: number;
  /** accessible name, e.g. the localized `4,5/5`; default `4.5/5` */
  label?: string;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label ?? `${grade.toFixed(1)}/${MAX_GRADE}`}
      className={cn('inline-flex', VARIANTS[variant], className)}
    >
      {[0, 1, 2, 3, 4].map((i) => {
        const full = grade >= i + 1;
        const half = !full && grade >= i + 0.5;
        return (
          <span key={i} className="relative inline-flex">
            <Star size={size} className={full ? 'fill-current' : 'text-input'} />
            {half && <StarHalf size={size} className="absolute inset-0 fill-current" />}
          </span>
        );
      })}
    </span>
  );
}

export { StarRating };
