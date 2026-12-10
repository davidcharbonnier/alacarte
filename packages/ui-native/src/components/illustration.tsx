import drawings from '@alacarte/tokens/illustrations.json';
import CircleHelp from 'lucide-react-native/icons/circle-help';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { useUniwind, withUniwind } from 'uniwind';
import { cn } from '../lib/utils';
import { Icon } from './icon';
import { TYPE_ICONS, typeColor } from './type-icon';

export type IllustrationName = keyof typeof drawings.illustrations;

export const ILLUSTRATIONS = Object.keys(drawings.illustrations) as IllustrationName[];

const [W, H] = drawings.viewBox;

type Shape = { e: string; fill?: string; stroke?: string; sw?: number } & Record<string, unknown>;

// Uniwind turns a `text-*` class into the colour prop; Tailwind only sees literal class names, so the theme tokens of illustrations.json are listed here (illustration.test.ts checks the list).
export const COLOR_CLASS: Record<string, string> = {
  accent: 'text-accent',
  'accent-soft': 'text-accent-soft',
  border: 'text-border',
  card: 'text-card',
  destructive: 'text-destructive',
  'destructive-foreground': 'text-destructive-foreground',
  primary: 'text-primary',
  secondary: 'text-secondary',
};

const paint = {
  fill: { fromClassName: 'fillClassName', styleProperty: 'color' },
  stroke: { fromClassName: 'strokeClassName', styleProperty: 'color' },
} as const;
const SHAPES = {
  circle: withUniwind(Circle, paint),
  ellipse: withUniwind(Ellipse, paint),
  path: withUniwind(Path, paint),
} as Record<string, React.ComponentType<Record<string, unknown>>>;

type Props = {
  name: IllustrationName;
  /** type icon name (allowlist) drawn in the illustration's icon slot; none leaves the slot empty */
  icon?: string | null;
  /** colour token name of the item type; anything else shows terracotta */
  color?: string | null;
  /** width in dp (the height follows) */
  size?: number;
  className?: string;
};

/** Decorative drawing on theme tokens (plate, glass, notebook, search, offline, error): always hidden from screen readers, the text beside it carries the meaning. */
export function Illustration({ name, icon, color, size = 176, className }: Props) {
  const { theme } = useUniwind();
  const { shapes, slot } = drawings.illustrations[name];
  const tint = typeColor(color, theme === 'dark' ? 'dark' : 'light');
  const Glyph = (icon && Object.hasOwn(TYPE_ICONS, icon) && TYPE_ICONS[icon]) || CircleHelp;
  const iconSize = Math.round((size * slot.size) / W);
  // `type` is the colour slot: the item type's colour, else terracotta. Uniwind ignores the class when the prop is set, so a class and a value never go together.
  const colour = (slotName?: string) => {
    const className =
      slotName === 'type'
        ? tint
          ? undefined
          : COLOR_CLASS.accent
        : slotName && COLOR_CLASS[slotName];
    return {
      className: className || undefined,
      value: className ? undefined : (slotName === 'type' && tint) || 'none',
    };
  };
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={cn('shrink-0', className)}
      style={{ width: size, height: (size * H) / W }}
    >
      <Svg width={size} height={(size * H) / W} viewBox={`0 0 ${W} ${H}`}>
        <G strokeLinecap="round" strokeLinejoin="round">
          {(shapes as Shape[]).map(({ e, fill, stroke, sw, ...geometry }, i) => {
            const Shape = SHAPES[e];
            const f = colour(fill);
            const s = colour(stroke);
            return (
              <Shape
                key={i}
                {...geometry}
                fill={f.value}
                fillClassName={f.className}
                stroke={s.value}
                strokeClassName={s.className}
                strokeWidth={sw ?? 2}
              />
            );
          })}
        </G>
      </Svg>
      {icon ? (
        <View
          className="absolute items-center justify-center"
          style={{
            width: iconSize,
            height: iconSize,
            left: (slot.x / W) * size - iconSize / 2,
            top: (slot.y / W) * size - iconSize / 2,
          }}
        >
          {tint ? (
            <Glyph size={iconSize} color={tint} />
          ) : (
            <Icon as={Glyph} size={iconSize} className="text-accent" />
          )}
        </View>
      ) : null}
    </View>
  );
}
