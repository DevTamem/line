export interface GalleryPhotoConfig {
  id: string;
  src: string;
  alt: string;
  /** Aspect ratio Tailwind class */
  aspectClass: string;
  /** Responsive width Tailwind class */
  widthClass: string;
  /** Horizontal alignment offset (% of viewport width for left edge) */
  leftPercent: number;
  /** Vertical base position in viewport-height units (vh) at scroll progress 0 */
  baseTopVh: number;
  /** Parallax speed multiplier (higher = travels upward faster on scroll) */
  speed: number;
  /** Which corners receive tethered spline connections from the primary origin */
  tetheredCorners: ReadonlyArray<'tl' | 'tr' | 'bl' | 'br'>;
}

export const GALLERY_PHOTOS: ReadonlyArray<GalleryPhotoConfig> = [
  {
    id: 'canyon',
    src: '/images/canyon.webp',
    alt: 'Monochrome slot canyon',
    aspectClass: 'aspect-[16/10]',
    widthClass: 'w-[72vw] sm:w-[44vw] max-w-[580px]',
    leftPercent: 8,
    baseTopVh: 22,
    speed: 1.0,
    tetheredCorners: ['tl', 'tr', 'br'],
  },
  {
    id: 'courtyard',
    src: '/images/courtyard.webp',
    alt: 'Circular architectural courtyard',
    aspectClass: 'aspect-[4/5]',
    widthClass: 'w-[60vw] sm:w-[30vw] max-w-[400px]',
    leftPercent: 56,
    baseTopVh: 86,
    speed: 1.18,
    tetheredCorners: ['tl', 'tr', 'bl'],
  },
  {
    id: 'towers',
    src: '/images/towers.webp',
    alt: 'Twin glass monolith towers',
    aspectClass: 'aspect-[3/4]',
    widthClass: 'w-[58vw] sm:w-[29vw] max-w-[390px]',
    leftPercent: 14,
    baseTopVh: 162,
    speed: 1.08,
    tetheredCorners: ['tr', 'bl', 'br'],
  },
  {
    id: 'blur',
    src: '/images/blur.webp',
    alt: 'Monochrome motion blur gradient',
    aspectClass: 'aspect-[2/3]',
    widthClass: 'w-[54vw] sm:w-[26vw] max-w-[350px]',
    leftPercent: 54,
    baseTopVh: 236,
    speed: 1.15,
    tetheredCorners: ['tl', 'tr', 'bl', 'br'],
  },
];
