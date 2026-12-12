import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Badge } from '@alacarte/ui/components/badge';
import { Card } from '@alacarte/ui/components/card';
import { Link } from '@tanstack/react-router';
import { ArrowRight, CalendarDays, Mail, ShieldCheck, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageSpinner } from '../components/shared/spinner';
import { $api, errorMessage } from '../lib/api/client';
import { timeAgo } from '../lib/i18n';

export function UserListPage() {
  const { t } = useTranslation();
  const { data: users, isLoading, error } = $api.useQuery('get', '/admin/users/all');

  if (isLoading) return <PageSpinner />;
  if (error) {
    return (
      <p className="text-destructive">
        {t('admin.loadUsersFailed', { message: errorMessage(error) })}
      </p>
    );
  }

  const adminCount = users?.filter((u) => u.is_admin).length || 0;
  const regularCount = (users?.length || 0) - adminCount;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="mb-1 text-2xl">{t('admin.users')}</h1>
        <p className="text-sm text-muted-foreground">
          {t('admin.userBreakdown', {
            total: users?.length || 0,
            admins: adminCount,
            regular: regularCount,
          })}
        </p>
      </div>

      <Card className="overflow-hidden">
        {users && users.length > 0 ? (
          <ul className="divide-y">
            {users.map((user) => (
              <li key={user.ID}>
                <Link
                  to="/users/$id"
                  params={{ id: String(user.ID) }}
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
                          {t('admin.admin')}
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
                        {t('admin.lastLoginAgo', { time: timeAgo(user.last_login_at) })}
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
            <p>{t('admin.noUsers')}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
