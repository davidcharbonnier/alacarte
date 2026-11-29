import { cn } from '@alacarte/ui/lib/utils';
import { Loader2 } from 'lucide-react';

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2 role="status" aria-label="Loading" className={cn('size-4 animate-spin', className)} />
  );
}

export function PageSpinner() {
  return (
    <div className="flex min-h-[400px] items-center justify-center">
      <Spinner className="size-8 text-primary" />
    </div>
  );
}
