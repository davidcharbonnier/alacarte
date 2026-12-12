import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@alacarte/ui/components/dialog';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  CalendarDays,
  Eye,
  Gavel,
  Mail,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  User,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageSpinner } from '../components/shared/spinner';
import { $api } from '../lib/api/client';
import { i18n, timeAgo } from '../lib/i18n';

export function UserDetailPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const userId = parseInt(id, 10);
  const queryClient = useQueryClient();
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [demoteOpen, setDemoteOpen] = useState(false);

  const path = { params: { path: { id: userId } } };
  const { data: user, isLoading } = $api.useQuery('get', '/admin/user/{id}', path);
  const userKey = $api.queryOptions('get', '/admin/user/{id}', path).queryKey;

  const promoteMutation = $api.useMutation('patch', '/admin/user/{id}/promote', {
    onSuccess: () => {
      queryClient.setQueryData(userKey, (old) => old && { ...old, is_admin: true });
      queryClient.invalidateQueries({ queryKey: ['get', '/admin/users/all'] });
      setPromoteOpen(false);
    },
  });

  const demoteMutation = $api.useMutation('patch', '/admin/user/{id}/demote', {
    onSuccess: () => {
      queryClient.setQueryData(userKey, (old) => old && { ...old, is_admin: false });
      queryClient.invalidateQueries({ queryKey: ['get', '/admin/users/all'] });
      setDemoteOpen(false);
    },
  });

  if (isLoading) return <PageSpinner />;
  if (!user) return <p className="text-destructive">{t('admin.userNotFound')}</p>;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" asChild>
          <Link to="/users">
            <ArrowLeft />
            {t('admin.backToUsers')}
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-6 md:flex-row">
        <Card className="flex-1">
          <CardContent className="p-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-lg font-medium">{t('admin.userInformation')}</h2>
              {user.is_admin && (
                <Badge className="gap-1">
                  <ShieldCheck className="size-3.5" />
                  {t('admin.admin')}
                </Badge>
              )}
            </div>
            <div className="mb-6 flex items-center gap-4">
              <Avatar className="size-16">
                <AvatarImage src={user.avatar} alt="" />
                <AvatarFallback>
                  <User />
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="text-lg font-medium">{user.display_name}</p>
                <p className="text-muted-foreground">{user.full_name}</p>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <InfoRow icon={<Mail />} label={t('admin.email')}>
                {user.email}
              </InfoRow>
              <InfoRow icon={<User />} label={t('admin.googleId')}>
                <span className="font-mono">{user.google_id}</span>
              </InfoRow>
              <InfoRow icon={<Eye />} label={t('admin.discoverable')}>
                {t(user.discoverable ? 'yes' : 'no')}
              </InfoRow>
              <InfoRow icon={<CalendarDays />} label={t('admin.joined')}>
                {new Date(user.CreatedAt).toLocaleDateString(i18n.language)}
              </InfoRow>
              <InfoRow icon={<CalendarDays />} label={t('admin.lastLogin')}>
                {timeAgo(user.last_login_at)}
              </InfoRow>
            </div>
          </CardContent>
        </Card>

        <Card className="flex-1">
          <CardContent className="p-6">
            <h2 className="mb-1 text-lg font-medium">{t('admin.adminActions')}</h2>
            <p className="mb-4 text-sm text-muted-foreground">{t('admin.adminActionsText')}</p>
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="mb-2 text-sm font-medium">{t('admin.adminPrivileges')}</h3>
                {user.is_admin ? (
                  <Button variant="outline" className="w-full" onClick={() => setDemoteOpen(true)}>
                    <Gavel />
                    {t('admin.revokeAdmin')}
                  </Button>
                ) : (
                  <Button className="w-full" onClick={() => setPromoteOpen(true)}>
                    <ShieldCheck />
                    {t('admin.grantAdmin')}
                  </Button>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-medium">{t('dangerZone')}</h3>
                <Button variant="destructive" className="w-full" asChild>
                  <Link to="/users/$id/delete" params={{ id: String(user.ID) }}>
                    <Trash2 />
                    {t('admin.deleteUserAccount')}
                  </Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={promoteOpen}
        onClose={() => setPromoteOpen(false)}
        title={t('admin.grantAdmin')}
        message={t('admin.promoteMessage', { name: user.display_name, email: user.email })}
        onConfirm={() => promoteMutation.mutate(path)}
        isLoading={promoteMutation.isPending}
        confirmText={t('admin.confirmPromotion')}
      />
      <ConfirmDialog
        open={demoteOpen}
        onClose={() => setDemoteOpen(false)}
        title={t('admin.revokeAdmin')}
        destructive
        message={t('admin.demoteMessage', { name: user.display_name, email: user.email })}
        onConfirm={() => demoteMutation.mutate(path)}
        isLoading={demoteMutation.isPending}
        confirmText={t('admin.confirmDemotion')}
      />
    </div>
  );
}

function InfoRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 text-sm [&>svg]:size-4 [&>svg]:text-muted-foreground">
      {icon}
      <span className="text-muted-foreground">{label}</span>
      <span>{children}</span>
    </div>
  );
}

function ConfirmDialog({
  open,
  onClose,
  title,
  message,
  onConfirm,
  isLoading,
  destructive,
  confirmText,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  message: string;
  onConfirm: () => void;
  isLoading: boolean;
  destructive?: boolean;
  confirmText: string;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent closeLabel={t('close')} aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Alert variant={destructive ? 'warning' : 'default'}>
          <TriangleAlert />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            {t('cancel')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
