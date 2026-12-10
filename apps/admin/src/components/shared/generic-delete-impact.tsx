import type { components } from '@alacarte/api-client';
import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { cn } from '@alacarte/ui/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, MessageSquare, Share2, Trash2, TriangleAlert, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { $api, errorMessage } from '../../lib/api/client';
import { useSchema } from '../../lib/context/schema-context';
import { Spinner } from './spinner';

export function GenericDeleteImpact({
  itemType,
  item,
  impact,
}: {
  itemType: string;
  item: components['schemas']['ItemOut'];
  impact: components['schemas']['DeleteImpact'];
}) {
  const { schema } = useSchema(itemType);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = useState('');
  const [showError, setShowError] = useState(false);

  const displayName = schema?.display_name || itemType;
  const itemName = String(item.field_values.name || item.title || `Item #${item.id}`);
  const canDelete = confirmText === itemName;

  const deleteMutation = $api.useMutation('delete', '/api/items/{type}/{id}', {
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['get', '/api/items/{type}'] });
      navigate({ to: '/items/$itemType', params: { itemType } });
    },
    onError: () => setShowError(true),
  });

  return (
    <div className="flex max-w-[800px] flex-col gap-6">
      <div>
        <Button variant="ghost" asChild>
          <Link to="/items/$itemType/$id" params={{ itemType, id: String(item.id) }}>
            <ArrowLeft />
            Back to details
          </Link>
        </Button>
      </div>

      <div>
        <h1 className="mb-1 text-2xl">Delete {displayName}</h1>
        <p className="text-muted-foreground">{itemName}</p>
      </div>

      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>This action is permanent</AlertTitle>
        <AlertDescription>
          Deleting this {displayName.toLowerCase()} will cascade and remove all associated data.
          Cannot be undone.
        </AlertDescription>
      </Alert>

      <Card>
        <CardContent className="p-6">
          <h2 className="mb-4 text-base font-medium">Impact assessment</h2>
          <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <ImpactBox
              tone="error"
              label="Ratings"
              value={impact.impact.ratings_count}
              icon={<MessageSquare />}
            />
            <ImpactBox
              tone="warning"
              label="Users affected"
              value={impact.impact.users_affected}
              icon={<Users />}
            />
            <ImpactBox
              tone="neutral"
              label="Sharings"
              value={impact.impact.sharings_count}
              icon={<Share2 />}
            />
          </div>

          {impact.warnings.length > 0 && (
            <div className="mb-4">
              <h3 className="mb-2 text-sm font-medium">Important warnings</h3>
              <ul className="flex flex-col gap-1 text-sm">
                {impact.warnings.map((w) => (
                  <li key={w}>• {w}</li>
                ))}
              </ul>
            </div>
          )}

          {impact.impact.affected_users.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">Affected users</h3>
              <div className="flex flex-col gap-2">
                {impact.impact.affected_users.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-xl bg-muted p-3"
                  >
                    <span className="text-sm font-medium">{u.display_name}</span>
                    <span className="text-xs text-muted-foreground">
                      {u.ratings_count} rating{u.ratings_count !== 1 ? 's' : ''} lost
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-destructive">
        <CardContent className="p-6">
          <h2 className="mb-2 text-base font-medium text-destructive">Confirm deletion</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Type <strong>{itemName}</strong> to confirm
          </p>
          <Input
            className="mb-4"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={`Type "${itemName}" to confirm`}
            disabled={deleteMutation.isPending}
          />
          {showError && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{errorMessage(deleteMutation.error)}</AlertDescription>
            </Alert>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="ghost" asChild>
              <Link to="/items/$itemType/$id" params={{ itemType, id: String(item.id) }}>
                Cancel
              </Link>
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                deleteMutation.mutate({ params: { path: { type: itemType, id: item.id } } })
              }
              disabled={!canDelete || !impact.can_delete || deleteMutation.isPending}
            >
              {deleteMutation.isPending ? <Spinner /> : <Trash2 />}
              Delete permanently
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

const TONES = {
  error: 'bg-destructive/10 text-destructive',
  warning: 'bg-warning text-warning-foreground',
  neutral: 'bg-secondary text-secondary-foreground',
};

function ImpactBox({
  tone,
  label,
  value,
  icon,
}: {
  tone: keyof typeof TONES;
  label: string;
  value: number;
  icon: ReactNode;
}) {
  return (
    <div className={cn('rounded-xl p-4', TONES[tone])}>
      <div className="mb-2 flex items-center gap-2 text-xs font-medium [&_svg]:size-5">
        {icon}
        {label}
      </div>
      <div className="text-3xl">{value}</div>
    </div>
  );
}
