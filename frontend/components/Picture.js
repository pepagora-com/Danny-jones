import Image from 'next/image';
/** A product picture in its 4:3 frame, sized before it loads so nothing jumps. */
export default function Picture({ src, alt, sizes = '(max-width: 640px) 50vw, 320px', priority, className = '' }) {
  if (!src) return <span className={`pic pic-empty ${className}`} role="img" aria-label={alt} />;
  return (
    <span className={`pic ${className}`}>
      <Image src={src} alt={alt} width={1200} height={900} sizes={sizes} {...(priority ? { preload: true, fetchPriority: 'high' } : {})} />
    </span>
  );
}
