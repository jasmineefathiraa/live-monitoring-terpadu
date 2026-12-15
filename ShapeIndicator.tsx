import { getStatusMeta, normalizeJenis } from '../utils/format';

interface ShapeIndicatorProps {
  jenis: string;
  status: string;
  size?: number;
  className?: string;
}

/**
 * Penanda bentuk berdasarkan Jenis (TD=lingkaran, PD=kotak, KPKT=berlian)
 * dan warna berdasarkan Status. Selalu didampingi label teks eksplisit.
 */
export function ShapeIndicator({
  jenis,
  status,
  size = 14,
  className = '',
}: ShapeIndicatorProps) {
  const code = normalizeJenis(jenis);
  const { colorHex } = getStatusMeta(status);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {code === 'PD' ? (
        <rect
          x="2.5"
          y="2.5"
          width="11"
          height="11"
          rx="1.5"
          fill={colorHex}
          stroke="currentColor"
          strokeOpacity="0.2"
          strokeWidth="1"
        />
      ) : code === 'KPKT' ? (
        <polygon
          points="8,1.5 14.5,8 8,14.5 1.5,8"
          fill={colorHex}
          stroke="currentColor"
          strokeOpacity="0.2"
          strokeWidth="1"
        />
      ) : (
        <circle
          cx="8"
          cy="8"
          r="5.75"
          fill={colorHex}
          stroke="currentColor"
          strokeOpacity="0.2"
          strokeWidth="1"
        />
      )}
    </svg>
  );
}
