import { StarInput as UiStarInput } from '@alacarte/ui/components/star-input';
import { useTranslation } from 'react-i18next';
import { formatGrade, MAX_GRADE } from '../lib/ratings';

/** RATE-02: `StarInput` with the localized name and value text (`4,5 / 5`). */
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
  return (
    <UiStarInput
      value={value}
      onChange={onChange}
      disabled={disabled}
      label={t('yourRating')}
      valueText={`${formatGrade(i18n.language, value)} / ${MAX_GRADE}`}
    />
  );
}
