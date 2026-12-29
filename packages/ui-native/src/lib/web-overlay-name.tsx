import * as React from 'react';
import { Platform, View } from 'react-native';

type Name = { role: 'dialog' | 'listbox'; label?: string; labelledBy?: string };
type Target = {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
};

function WebOverlayName({ role, label, labelledBy }: Name) {
  const ref = React.useRef<View>(null);
  React.useLayoutEffect(() => {
    const node = ref.current as unknown as { closest: (selector: string) => Target | null } | null;
    const overlay = node?.closest(`[role="${role}"]`);
    if (label) overlay?.setAttribute('aria-label', label);
    if (labelledBy) overlay?.setAttribute('aria-labelledby', labelledBy);
    // A name dropped while the overlay stays open must not linger: axe would accept it.
    return () => {
      if (label) overlay?.removeAttribute('aria-label');
      if (labelledBy) overlay?.removeAttribute('aria-labelledby');
    };
  }, [role, label, labelledBy]);
  return <View ref={ref} style={{ display: 'none' }} />;
}

/**
 * On the web, `@rn-primitives` renders Radix's `dialog` / `listbox` around our view and forwards no
 * `aria-label(ledby)` to it, so the name is copied onto that element. Native props are untouched.
 */
function withWebOverlayName<
  P extends {
    asChild?: boolean;
    children?: React.ReactNode;
    'aria-label'?: string;
    'aria-labelledby'?: string;
  },
>(role: Name['role'], props: P): P {
  const { 'aria-label': label, 'aria-labelledby': labelledBy, children, ...rest } = props;
  // `asChild` needs a single child, which then gets the props itself.
  if (Platform.OS !== 'web' || props.asChild) return props;
  return {
    ...rest,
    children: (
      <>
        {children}
        {/* Always this shape, so a name added or dropped does not remount the children. */}
        {label || labelledBy ? (
          <WebOverlayName role={role} label={label} labelledBy={labelledBy} />
        ) : null}
      </>
    ),
  } as P;
}

export { withWebOverlayName };
