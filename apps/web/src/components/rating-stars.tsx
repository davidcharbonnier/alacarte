import { Star, StarHalf } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatGrade } from '../lib/ratings';

/** RATE-01: five stars, full / half / empty for a 0-5 grade in 0.5 steps, in the `color` token. */
export function RatingStars({
  grade,
  className = 'size-5',
  color = 'text-primary',
}: {
  grade: number;
  className?: string;
  /** Text colour class: community, personal and recommendation each have their own token (as on mobile). */
  color?: string;
}) {
  const { i18n } = useTranslation();
  return (
    <span
      role="img"
      aria-label={`${formatGrade(i18n.language, grade)}/5`}
      className={`inline-flex ${color}`}
    >
      {[0, 1, 2, 3, 4].map((i) => {
        const full = grade >= i + 1;
        const half = !full && grade >= i + 0.5;
        return (
          <span key={i} className="relative inline-flex">
            <Star
              className={`${className} ${full ? 'fill-current' : 'text-muted-foreground/40'}`}
            />
            {half && <StarHalf className={`${className} absolute inset-0 fill-current`} />}
          </span>
        );
      })}
    </span>
  );
}
