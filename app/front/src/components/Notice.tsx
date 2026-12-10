import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

type Tone = 'info' | 'warning' | 'error' | 'success';
const ICONS = { info: Info, warning: AlertTriangle, error: XCircle, success: CheckCircle2 };

export function Notice({ tone = 'info', title, children, action, live }: {
  tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; live?: boolean;
}) {
  const Icon = ICONS[tone];
  return <div className={`fp-notice${tone === 'info' ? '' : ` fp-notice--${tone}`}`}
    role={live ? (tone === 'error' ? 'alert' : 'status') : undefined}>
    <Icon className="fp-icon" aria-hidden />
    <div className="fp-notice__body">
      {title && <strong>{title}</strong>}
      {children}
      {action}
    </div>
  </div>;
}
