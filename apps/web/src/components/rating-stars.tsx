import { StarRating } from '@alacarte/ui/components/star-rating';
import { useTranslation } from 'react-i18next';
import { formatGrade } from '../lib/ratings';

/** RATE-01: `StarRating` with the localized `4,5/5` name; `variant` is the role token (community, personal, recommendation). */
export function RatingStars({
  grade,
  size,
  variant,
}: {
  grade: number;
  size?: number;
  variant?: 'primary' | 'personal' | 'recommendation' | 'community';
}) {
  const { i18n } = useTranslation();
  return (
    <StarRating
      grade={grade}
      size={size}
      variant={variant}
      label={`${formatGrade(i18n.language, grade)}/5`}
    />
  );
}
