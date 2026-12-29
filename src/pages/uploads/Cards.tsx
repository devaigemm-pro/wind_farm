import { type LucideIcon } from 'lucide-react';
import { countBadgeStyle, hintStyle } from './styles';

export function CardHeader({
  icon: Icon,
  title,
  subtitle,
  count,
  action,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  count?: number;
  action?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        padding: 'var(--space-3) var(--space-4)',
        borderBottom: '1px solid var(--color-neutral-100)',
      }}
    >
      <span
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '8px',
          backgroundColor: 'rgba(90, 143, 90, 0.12)',
          color: '#3F6B3F',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Icon size={16} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <h2 style={{ margin: 0, fontSize: 'var(--text-sm)', fontWeight: 700, color: '#111827' }}>
            {title}
          </h2>
          {count != null && <span style={countBadgeStyle}>{count}</span>}
        </div>
        {subtitle && <p style={{ ...hintStyle, marginTop: '2px' }}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Numbered step label: "1  Campaña". */
export function StepField({
  n,
  label,
  done,
  children,
}: {
  n: number;
  label: string;
  done?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <span
          style={{
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            fontSize: '11px',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: done ? '#5A8F5A' : 'var(--color-neutral-100)',
            color: done ? '#ffffff' : 'var(--color-neutral-500)',
            flexShrink: 0,
          }}
        >
          {n}
        </span>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-neutral-700)' }}>
          {label}
        </span>
      </span>
      {children}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// UploadsPage — two tabs: inspection photos & defect spreadsheet
// ═══════════════════════════════════════════════════════════════════════════
