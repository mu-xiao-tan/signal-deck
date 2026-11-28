import { useTranslation } from '@nocobase/i18n/client';
import { useId, useRef, useState, type ReactElement } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import 'react-easy-crop/react-easy-crop.css';

import { PendingButton } from '#components/pending-button';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { FieldError } from '#components/ui/field';

const AVATAR_PIXELS = 192;

interface AvatarCropProps {
  readonly source: string;
  readonly onClose: () => void;
  readonly onSave: (image: string) => Promise<void>;
  readonly finalFocus: React.RefObject<HTMLButtonElement | null>;
}

export function AvatarCrop({
  source,
  onClose,
  onSave,
  finalFocus,
}: AvatarCropProps): ReactElement {
  const { t } = useTranslation();
  const zoomId = useId();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'image' | 'save'>();
  const areaRef = useRef<Area>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const savingRef = useRef(false);

  async function save(): Promise<void> {
    const area = areaRef.current;
    const image = imageRef.current;
    if (savingRef.current || !area || !image) return;
    savingRef.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = AVATAR_PIXELS;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');
      context.drawImage(
        image,
        area.x,
        area.y,
        area.width,
        area.height,
        0,
        0,
        AVATAR_PIXELS,
        AVATAR_PIXELS,
      );
      await onSave(canvas.toDataURL('image/jpeg', 0.85));
      onClose();
    } catch {
      setError('save');
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !savingRef.current) onClose();
      }}
    >
      <DialogContent finalFocus={finalFocus} showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{t('profile.cropTitle')}</DialogTitle>
          <DialogDescription>{t('profile.cropHint')}</DialogDescription>
        </DialogHeader>
        <div
          className='relative h-[min(16rem,43dvh)] overflow-hidden rounded-lg bg-muted'
          aria-busy={busy}
          inert={busy}
        >
          <Cropper
            image={source}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape='round'
            zoomWithScroll={false}
            showGrid={false}
            disableAutomaticStylesInjection
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropAreaChange={(_, area) => {
              areaRef.current = area;
            }}
            onCropComplete={(_, area) => {
              areaRef.current = area;
              setReady(true);
            }}
            setImageRef={(ref) => {
              imageRef.current = ref.current;
            }}
            mediaProps={{
              alt: '',
              onError: () => {
                setReady(false);
                setError('image');
              },
            }}
            cropperProps={{
              role: 'group',
              'aria-label': t('profile.cropArea'),
            }}
            classes={{
              cropAreaClassName:
                'focus-visible:outline-2 focus-visible:outline-ring',
            }}
          />
        </div>
        <div className='flex items-center gap-3'>
          <label htmlFor={zoomId}>{t('profile.zoom')}</label>
          <input
            id={zoomId}
            className='h-9 min-w-0 flex-1 accent-primary'
            type='range'
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            disabled={!ready || busy}
            onChange={(event) => setZoom(event.currentTarget.valueAsNumber)}
          />
        </div>
        {error && (
          <FieldError>
            {t(
              error === 'image'
                ? 'profile.invalidImage'
                : 'profile.avatarFailed',
            )}
          </FieldError>
        )}
        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            disabled={busy}
            onClick={onClose}
          >
            {t('actions.cancel')}
          </Button>
          <PendingButton
            type='button'
            busy={busy}
            disabled={!ready}
            onClick={() => void save()}
          >
            {t('profile.saveAvatar')}
          </PendingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
