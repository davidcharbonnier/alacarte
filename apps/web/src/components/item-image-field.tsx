import type { components } from '@alacarte/api-client';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@alacarte/ui/components/alert-dialog';
import { Button, buttonVariants } from '@alacarte/ui/components/button';
import { Label } from '@alacarte/ui/components/label';
import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { accentColor, resolveIcon } from '../lib/icons';
import { type ImageChange, prepareImage } from '../lib/item-image';

/**
 * Image section of the item form (section 12): 200 px preview (typed icon when empty), add or change
 * through the browser file picker (no camera, D-07), remove after a confirmation. `onChange` gets the
 * prepared JPEG (IMG-03) or `null` for a removal; both are applied on save (IMG-04, D-22).
 */
export function ItemImageField({
  schema,
  current,
  change,
  disabled,
  onChange,
  onBusy,
}: {
  schema: components['schemas']['SchemaSummary'];
  /** The saved image of the item (edit), if any. */
  current?: string | null;
  change: ImageChange;
  disabled?: boolean;
  onChange: (change: ImageChange) => void;
  /** True while a file is being prepared: the form must not save yet. */
  onBusy: (busy: boolean) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusyState] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<string>();
  const Icon = resolveIcon(schema.icon);

  useEffect(() => {
    if (!change) return setPreview(undefined);
    const url = URL.createObjectURL(change);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [change]);

  const src = change === null ? undefined : (preview ?? current ?? undefined);
  const setBusy = (b: boolean) => {
    setBusyState(b);
    onBusy(b);
  };

  const pick = async (file?: File) => {
    if (!file) return;
    setNotice(null);
    setBusy(true);
    try {
      onChange(await prepareImage(file));
    } catch {
      setNotice(t('imageProcessFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline gap-2">
        <Label>{t('imageLabel')}</Label>
        <span className="text-sm text-muted-foreground">{t('optional')}</span>
      </div>
      <div className="relative mx-auto flex size-[200px] items-center justify-center overflow-hidden rounded-xl bg-muted">
        {src ? (
          <img src={src} alt={t('imageLabel')} className="size-full object-cover" />
        ) : (
          <Icon
            className="size-16"
            style={{ color: accentColor(schema.color) ?? 'var(--muted-foreground)' }}
            aria-hidden
          />
        )}
        {busy && <Loader2 className="absolute size-8 animate-spin text-primary" aria-hidden />}
      </div>
      {notice && (
        <p role="alert" className="text-center text-sm text-destructive">
          {notice}
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        data-testid="image-input"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = ''; // the same file can be picked again
        }}
      />
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => input.current?.click()}
        >
          {src ? t('changeImage') : t('addImage')}
        </Button>
        {src && (
          <Button
            type="button"
            variant="ghost"
            disabled={disabled || busy}
            onClick={() => setRemoving(true)}
          >
            {t('removeImage')}
          </Button>
        )}
      </div>
      <AlertDialog open={removing} onOpenChange={setRemoving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('removeImage')}</AlertDialogTitle>
            <AlertDialogDescription>{t('removeImageConfirmation')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              // Removing a picked image of an item without one is no change (the API has nothing to delete).
              onClick={() => onChange(current ? null : undefined)}
            >
              {t('remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
