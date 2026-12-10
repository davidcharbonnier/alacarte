import { buttonTextVariants, buttonVariants } from './components/button';

describe('Button', () => {
  it('is 44 px by default and keeps its height on tablets', () => {
    expect(buttonVariants()).toContain('h-11');
    expect(buttonVariants({ size: 'icon' })).toContain('size-11');
    expect(buttonVariants()).not.toMatch(/sm:h-/);
  });

  it('reads the palette: destructive text uses its foreground token', () => {
    expect(buttonTextVariants({ variant: 'destructive' })).toContain('text-destructive-foreground');
    expect(buttonVariants({ variant: 'destructive' })).not.toContain('dark:bg-destructive/60');
  });
});
