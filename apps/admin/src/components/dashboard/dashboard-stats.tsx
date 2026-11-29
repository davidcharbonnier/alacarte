import { Card } from '@alacarte/ui/components/card';
import { Skeleton } from '@alacarte/ui/components/skeleton';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight, Users } from 'lucide-react';
import { dynamicItemApi } from '../../lib/api/schema-api';
import { userApi } from '../../lib/api/users';
import { useSchemaContext } from '../../lib/context/schema-context';
import { ItemTypeCard } from './item-type-card';

export function DashboardStats() {
  const { schemas } = useSchemaContext();

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {schemas.map((schema) => (
          <ItemTypeStatCard key={schema.name} schema={schema} />
        ))}
      </div>
      <UserStatCard />
    </div>
  );
}

function ItemTypeStatCard({ schema }: { schema: any }) {
  const { data, isLoading } = useQuery({
    queryKey: [schema.name, 'list'],
    queryFn: () => dynamicItemApi.list(schema.name),
  });

  return (
    <ItemTypeCard
      itemType={schema.name}
      displayName={schema.plural_name}
      icon={schema.icon}
      color={schema.color}
      totalItems={data?.total || 0}
      isLoading={isLoading}
    />
  );
}

function UserStatCard() {
  const { data: users, isLoading } = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => userApi.getAll(),
  });

  return (
    <Card className="transition-colors hover:bg-muted">
      <Link to="/users" className="flex items-center gap-5 p-6">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
          <Users className="size-7" />
        </div>
        <div className="flex-1">
          <h2 className="mb-1 text-base font-medium">Users</h2>
          {isLoading ? (
            <Skeleton className="h-4 w-30" />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {users?.length || 0} {users?.length === 1 ? 'user' : 'users'} in database
              </p>
              <p className="mt-1 text-sm font-medium text-primary">View all users</p>
            </>
          )}
        </div>
        <ArrowRight className="size-5 text-muted-foreground" />
      </Link>
    </Card>
  );
}
