import { useState } from 'react';
import { C } from '../TurbineDetail.styles';
import { DONUT_COLORS } from './donutColors';

export function Donut({ label, series }: { label: string; series: number[] }) {
  const [active, setActive] = useState<number | null>(null);
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 100;
  const innerR = 65;

  // Build arc path for a donut segment (clockwise from top)
  function arcPath(startAngle: number, endAngle: number, outer: number, inner: number) {
    const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
    const x1 = cx + outer * Math.cos(toRad(startAngle));
    const y1 = cy + outer * Math.sin(toRad(startAngle));
    const x2 = cx + outer * Math.cos(toRad(endAngle));
    const y2 = cy + outer * Math.sin(toRad(endAngle));
    const x3 = cx + inner * Math.cos(toRad(endAngle));
    const y3 = cy + inner * Math.sin(toRad(endAngle));
    const x4 = cx + inner * Math.cos(toRad(startAngle));
    const y4 = cy + inner * Math.sin(toRad(startAngle));
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;
    return [
      `M ${x1} ${y1}`,
      `A ${outer} ${outer} 0 ${largeArc} 1 ${x2} ${y2}`,
      `L ${x3} ${y3}`,
      `A ${inner} ${inner} 0 ${largeArc} 0 ${x4} ${y4}`,
      'Z',
    ].join(' ');
  }

  const total = series.reduce((a, b) => a + b, 0);
  const segments: { d: string; fill: string; pct: number; value: number }[] = [];

  if (total > 0) {
    let currentAngle = 0;
    series.forEach((val, i) => {
      if (val === 0) return;
      const angle = (val / total) * 360;
      const endAngle = currentAngle + angle;
      // Handle full circle (single category has all defects)
      const end = endAngle >= 360 ? 359.99 : endAngle;
      segments.push({
        d: arcPath(currentAngle, end, outerR, innerR),
        fill: DONUT_COLORS[i] ?? C.cat3,
        pct: Math.round((val / total) * 100),
        value: val,
      });
      currentAngle = endAngle;
    });
  } else {
    // Empty state — full ring in muted color
    segments.push({ d: arcPath(0, 359.99, outerR, innerR), fill: C.ring, pct: 0, value: 0 });
  }

  const handleClick = (idx: number) => {
    setActive(prev => prev === idx ? null : idx);
  };

  return (
    <div style={{ position: 'relative', width: size, height: size, outline: 'none', userSelect: 'none' }}>
      <svg width={size} height={size} style={{ display: 'block', outline: 'none' }} focusable="false">
        <defs>
          <filter id={`brightness-${label}`}>
            <feComponentTransfer>
              <feFuncR type="linear" slope="1.4" />
              <feFuncG type="linear" slope="1.4" />
              <feFuncB type="linear" slope="1.4" />
            </feComponentTransfer>
          </filter>
        </defs>
        {segments.map((s, i) => (
          <path
            key={i}
            d={s.d}
            fill={s.fill}
            stroke="#ffffff"
            strokeWidth={2}
            style={{
              cursor: total > 0 ? 'pointer' : 'default',
              filter: active === i ? `url(#brightness-${label})` : 'none',
              opacity: active !== null && active !== i ? 0.5 : 1,
              transition: 'opacity 0.2s, filter 0.2s',
            }}
            onClick={() => total > 0 && handleClick(i)}
          />
        ))}
        {/* Percentage labels on slices */}
        {segments.map((s, i) => {
          if (s.pct < 8 || total === 0) return null; // Skip label if too small
          // Calculate midpoint angle for label placement
          let angleSum = 0;
          for (let j = 0; j < i; j++) angleSum += ((segments[j]?.value ?? 0) / total) * 360;
          const midAngle = angleSum + ((s.value / total) * 360) / 2;
          const labelR = (outerR + innerR) / 2;
          const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
          const lx = cx + labelR * Math.cos(toRad(midAngle));
          const ly = cy + labelR * Math.sin(toRad(midAngle));
          return (
            <text
              key={`lbl-${i}`}
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={10}
              fontWeight={600}
              fill="#ffffff"
              style={{ pointerEvents: 'none' }}
            >
              {s.pct}%
            </text>
          );
        })}
      </svg>
      <p style={{ textAlign: 'center', margin: '4px 0 0', fontSize: 14, fontWeight: 500, color: C.text }}>{label}</p>
    </div>
  );
}
