import { Button } from '@alacarte/ui/components/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@alacarte/ui/components/dialog';
import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const [MIN, MAX, STEP] = [0.5, 4, 0.5];

/** DET-06: contained thumbnail (250 px) that opens a black full-screen viewer; zoom 0.5x-4x by buttons (web has no pinch). */
export function ImageLightbox({ src, alt }: { src: string; alt: string }) {
  const { t } = useTranslation();
  const [zoom, setZoom] = useState(1);
  const step = (d: number) => setZoom((z) => Math.min(MAX, Math.max(MIN, z + d)));
  return (
    <Dialog onOpenChange={(open) => open || setZoom(1)}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={t('viewImage')}
          className="flex w-full cursor-zoom-in justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <img src={src} alt={alt} className="max-h-[250px] rounded-lg object-contain" />
        </button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        closeLabel={t('close')}
        className="flex h-[calc(100vh-2rem)] max-w-[calc(100%-2rem)] flex-col gap-0 border-0 bg-black p-0 text-white sm:max-w-[calc(100%-2rem)]"
      >
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        <div className="flex min-h-0 flex-1 overflow-auto">
          <img
            src={src}
            alt={alt}
            style={{ height: `${zoom * 100}%` }}
            className={`m-auto w-auto object-contain ${zoom <= 1 ? 'max-w-full' : 'max-w-none'}`}
          />
        </div>
        <div className="flex justify-center gap-2 p-3">
          <Button
            variant="secondary"
            size="icon"
            aria-label={t('zoomOut')}
            disabled={zoom <= MIN}
            onClick={() => step(-STEP)}
          >
            <Minus />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label={t('zoomIn')}
            disabled={zoom >= MAX}
            onClick={() => step(STEP)}
          >
            <Plus />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
