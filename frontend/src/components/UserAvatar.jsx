import { useEffect, useState } from 'react';
import { resolveAssetUrl } from '../api/client.js';
import { getInitials } from '../utils/format.js';

/**
 * Circular user avatar with optional DP photo and Cobalt Blue initials fallback.
 */
export function UserAvatar({
  name = '',
  avatarUrl = '',
  previewUrl = '',
  size = 'md',
  tone = 'cobalt',
  className = '',
  title,
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const src = previewUrl || resolveAssetUrl(avatarUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const sizes = {
    xs: 'h-7 w-7 text-[10px]',
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-xs',
    lg: 'h-12 w-12 text-sm',
    xl: 'h-20 w-20 text-xl',
  };

  const tones = {
    cobalt: 'bg-[#125FD6] text-white',
    soft: 'bg-[#EAF2FF] text-[#125FD6]',
    charcoal: 'bg-[#16191D] text-white',
  };

  return (
    <span
      title={title}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold select-none ${
        sizes[size] || sizes.md
      } ${!src || imgFailed ? tones[tone] || tones.cobalt : 'bg-[#EAF2FF]'} ${className}`}
    >
      {src && !imgFailed ? (
        <img
          src={src}
          alt={name ? `${name} profile photo` : 'Profile photo'}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        getInitials(name)
      )}
    </span>
  );
}

export default UserAvatar;
