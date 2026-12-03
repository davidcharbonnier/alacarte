import { typeName } from '@alacarte/domain';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, Text, View } from 'react-native';
import { materialIconName } from '../lib/icons';
import { type SchemaSummary, schemaColor } from '../lib/schemas';
import { radii, spacing, useTheme } from '../theme';
import { Icon } from './icon';

/** Header title of the item list: current type with a dropdown of the active schemas (LIST-01/02, D-04). */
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
  const { t } = useTranslation();
  const theme = useTheme();
  const button = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; h: number } | null>(null);
  const close = () => setAnchor(null);
  return (
    <>
      <Pressable
        ref={button}
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() => button.current?.measureInWindow((x, y, _w, h) => setAnchor({ x, y, h }))}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
      >
        {schema && (
          <Icon name={materialIconName(schema.icon)} size={22} color={schemaColor(schema.color)} />
        )}
        <Text style={{ color: theme.foreground, fontSize: 18, fontWeight: '600' }}>{title}</Text>
        <Icon name="arrow-drop-down" />
      </Pressable>
      <Modal
        transparent
        statusBarTranslucent
        visible={!!anchor}
        animationType="fade"
        onRequestClose={close}
      >
        <Pressable accessible={false} onPress={close} style={{ flex: 1 }}>
          {anchor && (
            <View
              style={{
                position: 'absolute',
                top: anchor.y + anchor.h + spacing.xs,
                left: Math.max(spacing.sm, anchor.x),
                minWidth: 200,
                backgroundColor: theme.card,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: radii.lg,
                overflow: 'hidden',
              }}
            >
              {schemas.map((s) => {
                const current = s.name === schema?.name;
                const label = typeName(s.name, s.display_name, t);
                return (
                  <Pressable
                    key={s.name}
                    accessibilityRole="menuitem"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: current }}
                    onPress={() => {
                      close();
                      if (!current) onSelect(s.name);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      padding: spacing.md,
                      backgroundColor: current ? theme.muted : 'transparent',
                    }}
                  >
                    <Icon name={materialIconName(s.icon)} size={20} color={schemaColor(s.color)} />
                    <Text
                      style={{
                        flex: 1,
                        color: theme.foreground,
                        fontWeight: current ? '600' : '400',
                      }}
                    >
                      {label}
                    </Text>
                    {current && <Icon name="check" size={20} color={theme.primary} />}
                  </Pressable>
                );
              })}
            </View>
          )}
        </Pressable>
      </Modal>
    </>
  );
}
