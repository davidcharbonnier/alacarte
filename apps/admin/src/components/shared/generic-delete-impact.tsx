import type { components } from '@alacarte/api-client';
import { localized } from '@alacarte/domain';
import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { cn } from '@alacarte/ui/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, MessageSquare, Share2, Trash2, TriangleAlert, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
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
  const { t, i18n } = useTranslation();
  const { schema } = useSchema(itemType);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = useState('');
  const [showError, setShowError] = useState(false);

  const displayName = schema ? localized(schema.display_name, i18n.language) : itemType;
  const itemName = String(
    item.field_values.name || item.title || t('admin.itemNumber', { id: item.id }),
  );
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
            {t('admin.backToDetails')}
          </Link>
        </Button>
      </div>

      <div>
        <h1 className="mb-1 text-2xl">{t('admin.deleteTitle', { name: displayName })}</h1>
        <p className="text-muted-foreground">{itemName}</p>
      </div>

      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>{t('admin.actionPermanent')}</AlertTitle>
        <AlertDescription>
          {t('admin.deleteCascadeWarning', { name: displayName.toLowerCase() })}
        </AlertDescription>
      </Alert>

      <Card>
        <CardContent className="p-6">
          <h2 className="mb-4 text-base font-medium">{t('admin.impactAssessment')}</h2>
          <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <ImpactBox
              tone="error"
              label={t('admin.ratings')}
              value={impact.impact.ratings_count}
              icon={<MessageSquare />}
            />
            <ImpactBox
              tone="warning"
              label={t('admin.usersAffected')}
              value={impact.impact.users_affected}
              icon={<Users />}
            />
            <ImpactBox
              tone="neutral"
              label={t('admin.sharings')}
              value={impact.impact.sharings_count}
              icon={<Share2 />}
            />
          </div>

          {impact.warnings.length > 0 && (
            <div className="mb-4">
              <h3 className="mb-2 text-sm font-medium">{t('admin.importantWarnings')}</h3>
              <ul className="flex flex-col gap-1 text-sm">
                {impact.warnings.map((w) => (
                  <li key={w}>• {w}</li>
                ))}
              </ul>
            </div>
          )}

          {impact.impact.affected_users.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">{t('admin.affectedUsers')}</h3>
              <div className="flex flex-col gap-2">
                {impact.impact.affected_users.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-xl bg-muted p-3"
                  >
                    <span className="text-sm font-medium">{u.display_name}</span>
                    <span className="text-xs text-muted-foreground">
                      {t('admin.ratingsLost', { count: u.ratings_count })}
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
          <h2 className="mb-2 text-base font-medium text-destructive">
            {t('admin.confirmDeletion')}
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            <Trans
              i18nKey="admin.typeToConfirm"
              values={{ name: itemName }}
              components={{ strong: <strong /> }}
            />
          </p>
          <Input
            className="mb-4"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={t('admin.typeToConfirmPlaceholder', { name: itemName })}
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
                {t('cancel')}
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
              {t('admin.deletePermanently')}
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
