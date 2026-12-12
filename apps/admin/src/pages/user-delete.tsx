import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, MessageSquare, Share2, Trash2, TriangleAlert, User, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { PageSpinner, Spinner } from '../components/shared/spinner';
import { $api, errorMessage } from '../lib/api/client';

export function UserDeletePage({ id }: { id: string }) {
  const { t } = useTranslation();
  const userId = parseInt(id, 10);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = useState('');

  const path = { params: { path: { id: userId } } };
  const { data: user } = $api.useQuery('get', '/admin/user/{id}', path);
  const { data: impact, isLoading } = $api.useQuery('get', '/admin/user/{id}/delete-impact', path);

  const deleteMutation = $api.useMutation('delete', '/admin/user/{id}', {
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['get', '/admin/users/all'] });
      queryClient.invalidateQueries({ queryKey: ['get', '/admin/user/{id}'] });
      navigate({ to: '/users' });
    },
  });

  if (isLoading) return <PageSpinner />;
  if (!impact || !user) {
    return <p className="text-destructive">{t('admin.deleteImpactFailed')}</p>;
  }

  const canDelete = confirmText === user.display_name;

  return (
    <div className="flex max-w-[800px] flex-col gap-6">
      <div>
        <Button variant="ghost" asChild>
          <Link to="/users/$id" params={{ id: String(id) }}>
            <ArrowLeft />
            {t('admin.backToUser')}
          </Link>
        </Button>
      </div>

      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>{t('admin.deleteUserAccount')}</AlertTitle>
        <AlertDescription>{t('admin.deleteUserWarning')}</AlertDescription>
      </Alert>

      <Card>
        <CardContent className="p-6">
          <h2 className="mb-4 text-lg font-medium">{t('admin.userToDelete')}</h2>
          <div className="flex items-center gap-4">
            <Avatar className="size-12">
              <AvatarImage src={user.avatar} alt="" />
              <AvatarFallback>
                <User />
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-medium">{user.display_name}</span>
                {user.is_admin && <Badge>{t('admin.admin')}</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {impact.warnings.length > 0 && (
        <Card className="border-warning">
          <CardContent className="p-6">
            <h2 className="mb-2 text-lg font-medium">{t('admin.warnings')}</h2>
            <div className="flex flex-col gap-2">
              {impact.warnings.map((w) => (
                <Alert key={w} variant="warning">
                  <TriangleAlert />
                  <AlertDescription>{w}</AlertDescription>
                </Alert>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-6">
          <h2 className="mb-1 text-lg font-medium">{t('admin.deletionImpact')}</h2>
          <p className="mb-4 text-sm text-muted-foreground">{t('admin.deletionImpactText')}</p>
          <div className="grid grid-cols-3 gap-4">
            <ImpactCard
              icon={<MessageSquare />}
              label={t('admin.ratings')}
              value={impact.impact.ratings_count}
            />
            <ImpactCard
              icon={<Users />}
              label={t('admin.usersAffected')}
              value={impact.impact.users_affected}
            />
            <ImpactCard
              icon={<Share2 />}
              label={t('admin.sharingLinks')}
              value={impact.impact.sharings_count}
            />
          </div>
        </CardContent>
      </Card>

      {impact.impact.affected_users && impact.impact.affected_users.length > 0 && (
        <Card>
          <CardContent className="p-6">
            <h2 className="mb-2 text-lg font-medium">{t('admin.usersLoseRatings')}</h2>
            <div className="flex flex-col gap-2">
              {impact.impact.affected_users.map((au) => (
                <div
                  key={au.id}
                  className="flex items-center justify-between rounded-lg bg-muted p-3"
                >
                  <span>{au.display_name}</span>
                  <Badge variant="secondary">
                    {t('ratingsCount', { count: au.ratings_count })}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-destructive">
        <CardContent className="p-6">
          <h2 className="mb-2 text-lg font-medium text-destructive">
            {t('admin.confirmDeletion')}
          </h2>
          <p className="mb-4 text-sm">
            <Trans
              i18nKey="admin.typeUserNameToConfirm"
              values={{ name: user.display_name }}
              components={{ strong: <strong /> }}
            />
          </p>
          <Input
            className="mb-4"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={t('admin.typeToConfirmPlaceholder', { name: user.display_name })}
            disabled={deleteMutation.isPending}
          />
          {deleteMutation.isError && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{errorMessage(deleteMutation.error)}</AlertDescription>
            </Alert>
          )}
          <div className="flex gap-4">
            <Button variant="outline" className="flex-1" asChild>
              <Link
                to="/users/$id"
                params={{ id: String(id) }}
                aria-disabled={deleteMutation.isPending}
                tabIndex={deleteMutation.isPending ? -1 : undefined}
                className={deleteMutation.isPending ? 'pointer-events-none opacity-50' : undefined}
              >
                {t('cancel')}
              </Link>
            </Button>
            <Button
              variant="destructive"
              className="flex-1"
              disabled={!canDelete || deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(path)}
            >
              {deleteMutation.isPending ? <Spinner /> : <Trash2 />}
              {t('admin.deleteUserPermanently')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ImpactCard({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted p-4 text-center">
      <div className="mb-2 flex justify-center text-muted-foreground">{icon}</div>
      <div className="text-2xl">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
