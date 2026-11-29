import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, MessageSquare, Share2, Trash2, TriangleAlert, User, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { PageSpinner, Spinner } from '../components/shared/spinner';
import { userApi } from '../lib/api/users';

export function UserDeletePage({ id }: { id: string }) {
  const userId = parseInt(id, 10);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = useState('');

  const { data: user } = useQuery({
    queryKey: ['users', id],
    queryFn: () => userApi.getById(userId),
  });

  const { data: impact, isLoading } = useQuery({
    queryKey: ['users', id, 'delete-impact'],
    queryFn: () => userApi.getDeleteImpact(userId),
  });

  const deleteMutation = useMutation({
    mutationFn: () => userApi.delete(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['users', 'list'] });
      navigate({ to: '/users' });
    },
  });

  if (isLoading) return <PageSpinner />;
  if (!impact || !user) {
    return <p className="text-destructive">Failed to load delete impact data</p>;
  }

  const canDelete = confirmText === user.display_name;

  return (
    <div className="flex max-w-[800px] flex-col gap-6">
      <div>
        <Button variant="ghost" asChild>
          <Link to="/users/$id" params={{ id: String(id) }}>
            <ArrowLeft />
            Back to User
          </Link>
        </Button>
      </div>

      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>Delete User Account</AlertTitle>
        <AlertDescription>
          This action will permanently delete all user data and cannot be undone
        </AlertDescription>
      </Alert>

      <Card>
        <CardContent className="p-6">
          <h2 className="mb-4 text-lg font-medium">User to be deleted</h2>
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
                {user.is_admin && <Badge>Admin</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {impact.warnings.length > 0 && (
        <Card className="border-accent-foreground/40">
          <CardContent className="p-6">
            <h2 className="mb-2 text-lg font-medium">Warnings</h2>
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
          <h2 className="mb-1 text-lg font-medium">Deletion Impact</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Overview of what will be permanently deleted
          </p>
          <div className="grid grid-cols-3 gap-4">
            <ImpactCard
              icon={<MessageSquare />}
              label="Ratings"
              value={impact.impact.ratings_count}
            />
            <ImpactCard
              icon={<Users />}
              label="Users Affected"
              value={impact.impact.users_affected}
            />
            <ImpactCard
              icon={<Share2 />}
              label="Sharing Links"
              value={impact.impact.sharings_count}
            />
          </div>
        </CardContent>
      </Card>

      {impact.impact.affected_users && impact.impact.affected_users.length > 0 && (
        <Card>
          <CardContent className="p-6">
            <h2 className="mb-2 text-lg font-medium">Users Who Will Lose Shared Ratings</h2>
            <div className="flex flex-col gap-2">
              {impact.impact.affected_users.map((au) => (
                <div
                  key={au.id}
                  className="flex items-center justify-between rounded-lg bg-muted p-3"
                >
                  <span>{au.display_name}</span>
                  <Badge variant="secondary">
                    {au.ratings_count} rating{au.ratings_count !== 1 ? 's' : ''}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-destructive">
        <CardContent className="p-6">
          <h2 className="mb-2 text-lg font-medium text-destructive">Confirm Deletion</h2>
          <p className="mb-4 text-sm">
            Type the user&apos;s display name <strong>{user.display_name}</strong> to confirm
          </p>
          <Input
            className="mb-4"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={`Type "${user.display_name}" to confirm`}
            disabled={deleteMutation.isPending}
          />
          {deleteMutation.isError && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{(deleteMutation.error as Error).message}</AlertDescription>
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
                Cancel
              </Link>
            </Button>
            <Button
              variant="destructive"
              className="flex-1"
              disabled={!canDelete || deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              {deleteMutation.isPending ? <Spinner /> : <Trash2 />}
              Delete User Permanently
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
