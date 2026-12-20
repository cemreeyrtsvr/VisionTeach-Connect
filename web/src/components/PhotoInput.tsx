// Photo / PDF picker. Photos are shrunk to 1568px JPEG (lib/files.ts) before upload; onChange gets a data URL.
// Camera guidance (docs/api/camera.md): for parents whose settings.cameraGuide is not false, a "Kamerayla çek" button
// opens a live camera with spoken guidance and auto-capture (CameraGuide, loaded on demand), and a chosen photo that
// is too dark / bright / blurry gets a "Tekrar çekmek ister misiniz?" question. Without a camera the file input is all there is.
// guide={false} turns this off for one field. renderExtra gets setFile for other add-ons.
import { lazy, Suspense, useRef, useState, type ReactNode } from 'react';
import { Camera, FileText } from 'lucide-react';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Field } from './Field';
import { fileToDataUrl } from '@/lib/files';
import { checkPhoto, ISSUE_TEXT, type PhotoIssue } from '@/lib/photoQuality';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { useSession } from '@/auth/session';
import type { CameraSettings } from '@/api/types';

const CameraGuide = lazy(() => import('./CameraGuide'));

export type PhotoInputApi = { setFile: (f: File | null) => Promise<void> };
export type PhotoInputProps = {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  /** Default: photos and PDF. Use 'image/*' for photo-only fields. */
  accept?: string;
  /** 'environment' opens the back camera on phones. */
  capture?: 'environment' | 'user';
  name?: string;
  /** false: no camera guidance on this field (it is off for students and teachers anyway). */
  guide?: boolean;
  onChange: (dataUrl: string | null, file: File | null) => void;
  renderExtra?: (api: PhotoInputApi) => ReactNode;
};

export function PhotoInput({ label, hint, error, required, accept = 'image/*,application/pdf', capture, name, guide = true, onChange, renderExtra }: PhotoInputProps) {
  const announce = useAnnounce();
  const { me, role, settings } = useSession();
  const cam = settings as CameraSettings;
  const canGuide = guide && role === 'parent' && cam.cameraGuide !== false && accept.includes('image')
    && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const voice = me?.role === 'parent' && me.parent.mode === 'voice';

  const [preview, setPreview] = useState<{ url: string; pdf: boolean; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [camOpen, setCamOpen] = useState(false);
  const [poor, setPoor] = useState<{ file: File; issues: PhotoIssue[] } | null>(null);
  const retake = useRef(false); // "Tekrar çek" also closes the dialog; tells that apart from "Yine de kullan"

  const setFile = async (f: File | null) => {
    setLocalError(null);
    if (!f) { setPreview(null); onChange(null, null); return; }
    setBusy(true);
    try {
      const url = await fileToDataUrl(f);
      setPreview({ url, pdf: f.type === 'application/pdf', name: f.name });
      onChange(url, f);
      announce(f.type === 'application/pdf' ? 'PDF eklendi.' : 'Fotoğraf eklendi.');
    } catch (e) {
      setPreview(null);
      onChange(null, null);
      setLocalError((e as Error).message);
    } finally { setBusy(false); }
  };

  const picked = async (f: File | null) => {
    const issues = canGuide && f ? await checkPhoto(f) : [];
    if (f && issues.length) { setPoor({ file: f, issues }); return; }
    await setFile(f);
  };

  return (
    <>
      <Field label={label} hint={hint} error={error ?? localError} required={required}
        addon={renderExtra?.({ setFile })}>
        {p => (
          <div className="photo-input" aria-busy={busy || undefined}>
            <input {...p} type="file" name={name} accept={accept} capture={capture}
              onChange={e => void picked(e.currentTarget.files?.[0] ?? null)} />
            {canGuide && (
              <p>
                <Button variant="secondary" icon={<Camera aria-hidden="true" />} onClick={() => setCamOpen(true)}>Kamerayla çek</Button>
              </p>
            )}
            {preview && (preview.pdf
              ? <p className="photo-preview pdf"><FileText aria-hidden="true" /> {preview.name}</p>
              : <img className="photo-preview" src={preview.url} alt="Seçilen fotoğrafın önizlemesi" />)}
          </div>
        )}
      </Field>
      {camOpen && (
        <Suspense fallback={null}>
          <CameraGuide isOpen autoCapture={cam.autoCapture !== false} voice={voice}
            onCancel={() => setCamOpen(false)}
            onCapture={f => { setCamOpen(false); void setFile(f); }} />
        </Suspense>
      )}
      <ConfirmDialog isOpen={!!poor} title={poor ? `${ISSUE_TEXT[poor.issues[0]!]} Tekrar çekmek ister misiniz?` : ''}
        confirmLabel="Tekrar çek" cancelLabel="Yine de kullan"
        onOpenChange={o => {
          if (o || !poor) return;
          const again = retake.current;
          retake.current = false;
          setPoor(null);
          if (!again) void setFile(poor.file);
        }}
        onConfirm={() => { retake.current = true; setCamOpen(true); }} />
    </>
  );
}
