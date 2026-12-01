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
import { formatDistanceToNow } from 'date-fns';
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
import { PageSpinner } from '../components/shared/spinner';
import { $api } from '../lib/api/client';

export function UserDetailPage({ id }: { id: string }) {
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
  if (!user) return <p className="text-destructive">User not found</p>;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" asChild>
          <Link to="/users">
            <ArrowLeft />
            Back to Users
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-6 md:flex-row">
        <Card className="flex-1">
          <CardContent className="p-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-lg font-medium">User Information</h2>
              {user.is_admin && (
                <Badge className="gap-1">
                  <ShieldCheck className="size-3.5" />
                  Admin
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
              <InfoRow icon={<Mail />} label="Email:">
                {user.email}
              </InfoRow>
              <InfoRow icon={<User />} label="Google ID:">
                <span className="font-mono">{user.google_id}</span>
              </InfoRow>
              <InfoRow icon={<Eye />} label="Discoverable:">
                {user.discoverable ? 'Yes' : 'No'}
              </InfoRow>
              <InfoRow icon={<CalendarDays />} label="Joined:">
                {new Date(user.CreatedAt).toLocaleDateString()}
              </InfoRow>
              <InfoRow icon={<CalendarDays />} label="Last login:">
                {formatDistanceToNow(new Date(user.last_login_at), { addSuffix: true })}
              </InfoRow>
            </div>
          </CardContent>
        </Card>

        <Card className="flex-1">
          <CardContent className="p-6">
            <h2 className="mb-1 text-lg font-medium">Admin Actions</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Manage user permissions and account
            </p>
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="mb-2 text-sm font-medium">Admin Privileges</h3>
                {user.is_admin ? (
                  <Button variant="outline" className="w-full" onClick={() => setDemoteOpen(true)}>
                    <Gavel />
                    Revoke Admin Privileges
                  </Button>
                ) : (
                  <Button className="w-full" onClick={() => setPromoteOpen(true)}>
                    <ShieldCheck />
                    Grant Admin Privileges
                  </Button>
                )}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-medium">Danger Zone</h3>
                <Button variant="destructive" className="w-full" asChild>
                  <Link to="/users/$id/delete" params={{ id: String(user.ID) }}>
                    <Trash2 />
                    Delete User Account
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
        title="Grant Admin Privileges"
        message={`You are about to promote ${user.display_name} (${user.email}) to admin. Admins have full access to all data and operations. Only grant admin access to trusted individuals.`}
        onConfirm={() => promoteMutation.mutate(path)}
        isLoading={promoteMutation.isPending}
        confirmText="Confirm Promotion"
      />
      <ConfirmDialog
        open={demoteOpen}
        onClose={() => setDemoteOpen(false)}
        title="Revoke Admin Privileges"
        destructive
        message={`You are about to demote ${user.display_name} (${user.email}). They will lose all admin capabilities but remain a regular user.`}
        onConfirm={() => demoteMutation.mutate(path)}
        isLoading={demoteMutation.isPending}
        confirmText="Confirm Demotion"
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
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Alert variant={destructive ? 'warning' : 'default'}>
          <TriangleAlert />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            Cancel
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
