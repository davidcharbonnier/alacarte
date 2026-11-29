import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Badge } from '@alacarte/ui/components/badge';
import { Card } from '@alacarte/ui/components/card';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { formatDistanceToNow } from 'date-fns';
import { ArrowRight, CalendarDays, Mail, ShieldCheck, User } from 'lucide-react';
import { PageSpinner } from '../components/shared/spinner';
import { userApi } from '../lib/api/users';

export function UserListPage() {
  const {
    data: users,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['users', 'list'],
    queryFn: userApi.getAll,
  });

  if (isLoading) return <PageSpinner />;
  if (error) {
    return <p className="text-destructive">Failed to load users: {(error as Error).message}</p>;
  }

  const adminCount = users?.filter((u) => u.is_admin).length || 0;
  const regularCount = (users?.length || 0) - adminCount;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="mb-1 text-2xl">Users</h1>
        <p className="text-sm text-muted-foreground">
          {users?.length || 0} total ({adminCount} admins · {regularCount} regular)
        </p>
      </div>

      <Card className="overflow-hidden">
        {users && users.length > 0 ? (
          <ul className="divide-y">
            {users.map((user) => (
              <li key={user.id}>
                <Link
                  to="/users/$id"
                  params={{ id: String(user.id) }}
                  className="flex items-center gap-4 px-6 py-4 outline-none transition-colors hover:bg-muted focus-visible:bg-muted"
                >
                  <Avatar>
                    <AvatarImage src={user.avatar} alt="" />
                    <AvatarFallback>
                      <User className="size-5" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{user.display_name || user.full_name}</span>
                      {user.is_admin && (
                        <Badge className="gap-1">
                          <ShieldCheck className="size-3.5" />
                          Admin
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Mail className="size-3.5" />
                        {user.email}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <CalendarDays className="size-3.5" />
                        Last login{' '}
                        {formatDistanceToNow(new Date(user.last_login_at), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
            <User className="size-12" />
            <p>No users found</p>
          </div>
        )}
      </Card>
    </div>
  );
}
