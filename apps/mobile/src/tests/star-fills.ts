import type { screen } from '@testing-library/react-native';

type Node = ReturnType<typeof screen.getByLabelText> | string;

/** Widths of the filled star overlays of a rendered `StarRating`: a full star is `size`, a half one `size / 2`. */
export const starFills = (node: Node): number[] => {
  if (typeof node === 'string') return [];
  const style = node.props.style as { position?: string; width?: number } | undefined;
  return [
    ...(style?.position === 'absolute' && style.width ? [style.width] : []),
    ...node.children.flatMap(starFills),
  ];
};
