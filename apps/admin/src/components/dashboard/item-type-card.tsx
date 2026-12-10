import { Card } from '@alacarte/ui/components/card';
import { Skeleton } from '@alacarte/ui/components/skeleton';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';

interface Props {
  itemType: string;
  displayName: string;
  icon: string;
  color: string;
  totalItems: number;
  isLoading?: boolean;
}

export function ItemTypeCard({ itemType, displayName, icon, color, totalItems, isLoading }: Props) {
  return (
    <Card className="transition-colors hover:bg-muted">
      <Link to="/items/$itemType" params={{ itemType }} className="flex items-center gap-5 p-6">
        <TypeIcon icon={icon} color={color} size={28} tile />
        <div className="min-w-0 flex-1">
          <h2 className="mb-1 text-base font-medium">{displayName}</h2>
          {isLoading ? (
            <Skeleton className="h-4 w-36" />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {totalItems} {totalItems === 1 ? 'item' : 'items'} available
              </p>
              <p className="mt-1 text-sm font-medium text-primary">
                View all {displayName.toLowerCase()}
              </p>
            </>
          )}
        </div>
        <ArrowRight className="size-5 text-muted-foreground" />
      </Link>
    </Card>
  );
}
