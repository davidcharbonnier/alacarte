import { ImageLightbox as UiImageLightbox } from '@alacarte/ui/components/image-lightbox';
import { useTranslation } from 'react-i18next';

/** DET-06: the thumbnail and full-screen viewer, with localized labels. */
export function ImageLightbox({ src, alt }: { src: string; alt: string }) {
  const { t } = useTranslation();
  return (
    <UiImageLightbox
      src={src}
      alt={alt}
      labels={{
        open: t('viewImage'),
        close: t('close'),
        zoomIn: t('zoomIn'),
        zoomOut: t('zoomOut'),
      }}
    />
  );
}
