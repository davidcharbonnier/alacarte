import type { LinkComponent } from '@alacarte/ui/lib/link';
import { Link } from '@tanstack/react-router';

/** The router's `Link` as the anchor component `@alacarte/ui` components take (`linkComponent`). */
export const RouterLink: LinkComponent = ({ href, ...props }) => (
  <Link to={href as string} {...props} />
);
