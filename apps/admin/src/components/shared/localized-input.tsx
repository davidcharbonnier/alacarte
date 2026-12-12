import type { LocalizedText } from '@alacarte/domain';
import { languages } from '@alacarte/i18n';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';

/** A blank text in every language. */
export const blankText = (): LocalizedText => ({ fr: '', en: '' });

/** One input per language, side by side (stacked on narrow screens), so a missing translation shows. */
export function LocalizedInput({
  label,
  value,
  onChange,
  required,
}: {
  label: string;
  value: LocalizedText;
  onChange: (value: LocalizedText) => void;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label>{label}</Label>
      <div className="grid gap-2 sm:grid-cols-2">
        {languages.map((lng) => (
          <div key={lng} className="flex items-center gap-2">
            <span className="w-6 text-xs font-medium text-muted-foreground">
              {lng.toUpperCase()}
            </span>
            <Input
              required={required}
              aria-label={`${label} (${lng.toUpperCase()})`}
              value={value[lng]}
              onChange={(e) => onChange({ ...value, [lng]: e.target.value })}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
