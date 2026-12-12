import { localized } from '@alacarte/domain';
import { Icon } from '@alacarte/ui-native/components/icon';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@alacarte/ui-native/components/sheet';
import { Text } from '@alacarte/ui-native/components/text';
import { TypeIcon } from '@alacarte/ui-native/components/type-icon';
import { cn } from '@alacarte/ui-native/lib/utils';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import type { SchemaSummary } from '../lib/schemas';

/** Title of the item list: current type with a sheet of the active schemas (LIST-01/02, D-04). */
export function TypeSwitcher({
  title,
  schema,
  schemas,
  onSelect,
}: {
  title: string;
  /** Current schema when it is known, for the icon. */
  schema?: SchemaSummary;
  schemas: SchemaSummary[];
  onSelect: (name: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() => setOpen(true)}
        className="min-h-11 flex-row items-center gap-2 self-start"
      >
        {schema && <TypeIcon icon={schema.icon} color={schema.color} size={22} />}
        <Text variant="h3" numberOfLines={1} className="shrink text-2xl">
          {title}
        </Text>
        <Icon as={ChevronDown} className="text-muted-foreground" />
      </Pressable>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent closeLabel={t('close')}>
          <SheetHeader>
            <SheetTitle role="heading">{t('itemTypes')}</SheetTitle>
          </SheetHeader>
          <View>
            {schemas.map((s) => {
              const current = s.name === schema?.name;
              const label = localized(s.display_name, i18n.language);
              return (
                <Pressable
                  key={s.name}
                  accessibilityRole="menuitem"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: current }}
                  onPress={() => {
                    setOpen(false);
                    if (!current) onSelect(s.name);
                  }}
                  className={cn(
                    'min-h-12 flex-row items-center gap-3 rounded-lg px-3',
                    current && 'bg-secondary',
                  )}
                >
                  <TypeIcon icon={s.icon} color={s.color} size={22} />
                  <Text className={cn('flex-1', current && 'font-semibold')}>{label}</Text>
                  {current && <Icon as={Check} className="text-primary" />}
                </Pressable>
              );
            })}
          </View>
        </SheetContent>
      </Sheet>
    </>
  );
}
