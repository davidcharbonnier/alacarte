import { StarInput as UiStarInput } from '@alacarte/ui-native/components/star-input';
import { useTranslation } from 'react-i18next';
import { formatGrade, MAX_GRADE } from '../lib/ratings';

/** RATE-02: `StarInput` with the localized name and value text (`4,5 / 5`). */
export function StarInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (grade: number) => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <UiStarInput
      value={value}
      onChange={onChange}
      label={t('yourRating')}
      valueText={`${formatGrade(value, i18n.language)} / ${MAX_GRADE}`}
    />
  );
}
