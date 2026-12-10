import { Check } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import type * as React from 'react';

import { cn } from '../lib/utils';
import { TYPE_COLORS, TypeIcon } from './type-icon';

// Card surface of each theme (--card in packages/tokens/theme.css; type-icon.test.ts checks they agree),
// so the preview shows both themes whatever the page theme is.
export const PREVIEW_SURFACE = { light: '#ffffff', dark: '#1b221c' } as const;

const label = (name: string) => name.replace(/^./, (c) => c.toUpperCase());

function ColorPicker({
  value,
  onValueChange,
  icon,
  className,
  ...props
}: Omit<React.ComponentProps<typeof RadioGroupPrimitive.Root>, 'onChange' | 'children'> & {
  onValueChange: (name: string) => void;
  /** icon shown in the light and dark preview */
  icon?: string | null;
}) {
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <RadioGroupPrimitive.Root
        value={value}
        onValueChange={onValueChange}
        className="flex flex-wrap gap-2"
        {...props}
      >
        {Object.keys(TYPE_COLORS).map((name) => (
          <RadioGroupPrimitive.Item
            key={name}
            value={name}
            aria-label={label(name)}
            title={label(name)}
            className="flex size-9 items-center justify-center rounded-full bg-(color:--type-light) text-background outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=checked]:ring-2 data-[state=checked]:ring-foreground data-[state=checked]:ring-offset-2 data-[state=checked]:ring-offset-background dark:bg-(color:--type-dark)"
            style={
              {
                '--type-light': TYPE_COLORS[name].light,
                '--type-dark': TYPE_COLORS[name].dark,
              } as React.CSSProperties
            }
          >
            <RadioGroupPrimitive.Indicator>
              <Check className="size-4" strokeWidth={3} />
            </RadioGroupPrimitive.Indicator>
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroupPrimitive.Root>
      <div className="grid grid-cols-2 gap-2">
        {(['light', 'dark'] as const).map((theme) => (
          <div key={theme} className="flex flex-col gap-1">
            <div
              className="flex items-center gap-2 rounded-lg border p-2"
              style={{ backgroundColor: PREVIEW_SURFACE[theme] }}
            >
              <TypeIcon icon={icon} color={value} theme={theme} tile size={16} />
              <span
                className="text-sm font-medium"
                style={{ color: value ? TYPE_COLORS[value]?.[theme] : undefined }}
              >
                {value ? label(value) : 'No colour'}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">{label(theme)} theme</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export { ColorPicker };
