'use client';
// PersonFace — the one small picture of a person (lane/one-face; the rule is lib/people/face.ts). Their picture if it loads,
// otherwise their initials on their own colour. A picture that fails to load falls back; it never shows a broken image.
import { useEffect, useState } from 'react';
import { FACE_SIZES, faceColour, faceFontPx, faceInitials, facePicture, type FaceSize } from '@/lib/people/face';

export interface PersonFaceProps {
  name: string | null | undefined;
  picture?: string | null;
  size?: FaceSize;
  /** A ring round the face: the person is live, speaking or chosen. */
  ring?: boolean;
  /** Said to a screen reader. Leave out where the name is written beside the face (the face is then decoration). */
  label?: string;
  className?: string;
}

export function PersonFace({ name, picture, size = 'md', ring = false, label, className = '' }: PersonFaceProps) {
  const src = facePicture(picture), [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const px = FACE_SIZES[size], c = faceColour(name), show = src && !failed;
  return (
    <span
      data-person-face={show ? 'picture' : 'initials'} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      className={`relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold leading-none ${ring ? 'ring-2 ring-fel-cyan ring-offset-2 ring-offset-fel-bg' : ''} ${className}`}
      style={{ width: px, height: px, fontSize: faceFontPx(size), background: c.bg, color: c.fg }}
    >
      {show
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" width={px} height={px} loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-cover" />
        : faceInitials(name)}
    </span>
  );
}
