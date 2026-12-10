import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';

import { cn } from '../lib/utils';
import { Button } from './button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './dialog';

const [MIN, MAX, STEP] = [0.5, 4, 0.5];

/** A contained thumbnail (250 px, `className` restyles the image) that opens a black full-screen viewer; zoom 0.5x-4x by buttons. */
function ImageLightbox({
  src,
  alt,
  labels,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
  labels: { open: string; close: string; zoomIn: string; zoomOut: string };
}) {
  const [zoom, setZoom] = useState(1);
  const step = (d: number) => setZoom((z) => Math.min(MAX, Math.max(MIN, z + d)));
  return (
    <Dialog onOpenChange={(open) => open || setZoom(1)}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={labels.open}
          className="flex w-full cursor-zoom-in justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <img
            src={src}
            alt={alt}
            className={cn('max-h-[250px] rounded-lg object-contain', className)}
          />
        </button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        closeLabel={labels.close}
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
            aria-label={labels.zoomOut}
            disabled={zoom <= MIN}
            onClick={() => step(-STEP)}
          >
            <Minus />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label={labels.zoomIn}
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

export { ImageLightbox };
