import { resolveMediaUrl } from '../utils/signatures';

interface SignatureBlockProps {
  image?: string | null;
  name?: string | null;
  label: string;
  className?: string;
  lineClassName?: string;
  imageClassName?: string;
  nameClassName?: string;
  labelClassName?: string;
  height?: number;
  imageHeight?: number;
}

export default function SignatureBlock({
  image,
  name,
  label,
  className = 'rcp-sig',
  lineClassName = 'rcp-sig-line',
  imageClassName = 'rcp-sig-img',
  nameClassName = 'rcp-sig-name',
  labelClassName = 'rcp-sig-label',
  height = 28,
  imageHeight = 28,
}: SignatureBlockProps) {
  const src = resolveMediaUrl(image);
  return (
    <div className={className}>
      {src ? (
        <img
          src={src}
          alt={label}
          className={imageClassName}
          style={{ height: imageHeight, width: 120, maxWidth: '100%', objectFit: 'contain', display: 'block', margin: '0 auto 4px' }}
        />
      ) : (
        <div className={lineClassName} style={{ height }} />
      )}
      {name ? <div className={nameClassName}>{name}</div> : null}
      <div className={labelClassName}>{label}</div>
    </div>
  );
}
