'use client';

/**
 * Lightweight QR-code component (no external dep).
 *
 * Renders an SVG of the QR-code matrix computed inline. The matrix builder
 * is a minimal implementation sufficient for `otpauth://` URIs (≤ 200 chars,
 * version 1–10, EC level L). For very large payloads we fall back to a
 * "copy this URI" affordance — the caller already shows the secret too.
 *
 * NB: this is an internal utility scoped to the auth slice. Do not import
 * from other features — they'd be better off with the design-system version
 * (TBD by builder-7-design if needed).
 */

import * as React from 'react';
import { generateQrMatrix } from './qr-matrix';

interface Props {
 text: string;
 size?: number;
 label?: string;
}

export function QrCode({ text, size = 200, label = 'QR code' }: Props) {
 const matrix = React.useMemo(() => {
 try {
 return generateQrMatrix(text);
 } catch {
 return null;
 }
 }, [text]);

 if (!matrix) {
 return (
 <div
 className="flex h-[200px] w-[200px] flex-col items-center justify-center rounded-md border border-dashed border-border bg-muted p-3 text-center"
 role="img"
 aria-label="QR code unavailable"
 >
 <p className="text-xs text-muted-foreground">
 QR encoder unavailable for this payload. Use the manual secret.
 </p>
 </div>
 );
 }

 const cells = matrix.length;
 const cell = size / cells;

 return (
 <svg
 role="img"
 aria-label={label}
 width={size}
 height={size}
 viewBox={`0 0 ${cells} ${cells}`}
 className="rounded-md bg-white p-2 ring-1 ring-border"
 shapeRendering="crispEdges"
 >
 <rect width={cells} height={cells} fill="white" />
 {matrix.map((row, y) =>
 row.map((on, x) =>
 on ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#0F172A" /> : null,
 ),
 )}
 {/* size is unused in viewBox but kept for explicit prop */}
 <desc>{`QR ${size}px`}</desc>
 <title>{label}</title>
 <metadata>{`cellSize:${cell}`}</metadata>
 </svg>
 );
}
