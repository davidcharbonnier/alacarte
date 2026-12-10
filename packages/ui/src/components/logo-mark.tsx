import { cn } from '../lib/utils';

/** Placeholder brand mark until a logo design: lowercase "à" in Fraunces, cream on a sage tile (same as the favicon and the app icon). Decorative: the wordmark or page title names the app. */
function LogoMark({
  size = 64,
  className,
  style,
  ...props
}: Omit<React.ComponentProps<'span'>, 'children'> & { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-primary font-serif font-bold leading-none text-primary-foreground',
        className,
      )}
      style={{ width: size, height: size, borderRadius: size / 4, fontSize: size * 0.62, ...style }}
      {...props}
    >
      à
    </span>
  );
}

export { LogoMark };
