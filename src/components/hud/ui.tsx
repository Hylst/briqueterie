import type { CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../utils/cn';
import { audio } from '../../utils/audioEngine';

export function Kbd({ children, inline }: { children: ReactNode; inline?: boolean }) {
  return <span className={cn('kbd', inline && 'kbd-inline')}>{children}</span>;
}

type Side = 'bottom' | 'top' | 'right' | 'left';

const sidePos: Record<Side, string> = {
  bottom: 'top-full mt-2 left-1/2 -translate-x-1/2',
  top: 'bottom-full mb-2 left-1/2 -translate-x-1/2',
  right: 'left-full ml-2 top-1/2 -translate-y-1/2',
  left: 'right-full mr-2 top-1/2 -translate-y-1/2',
};

/** Infobulle avec raccourci clavier */
export function Tip({
  label,
  kbd,
  side = 'bottom',
  children,
  className,
}: {
  label: string;
  kbd?: string;
  side?: Side;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn('group/tip relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute z-[60] whitespace-nowrap opacity-0 transition-opacity duration-150 group-hover/tip:opacity-100 group-hover/tip:delay-300',
          sidePos[side],
        )}
      >
        <span className="tipbox">
          {label}
          {kbd && <Kbd>{kbd}</Kbd>}
        </span>
      </span>
    </span>
  );
}

export function IconBtn({
  icon: Icon,
  label,
  kbd,
  active,
  onClick,
  disabled,
  side = 'bottom',
  text,
  danger,
  className,
}: {
  icon: LucideIcon;
  label: string;
  kbd?: string;
  active?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  side?: Side;
  text?: string;
  danger?: boolean;
  className?: string;
}) {
  return (
    <Tip label={label} kbd={kbd} side={side}>
      <button
        type="button"
        aria-label={label}
        data-active={active ? 'true' : 'false'}
        disabled={disabled}
        className={cn('btn', danger && 'btn-danger', className)}
        onClick={() => {
          audio.init();
          audio.ui();
          onClick?.();
        }}
      >
        <Icon size={17} strokeWidth={2.1} />
        {text && <span className="hidden lg:inline">{text}</span>}
      </button>
    </Tip>
  );
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  className,
  ariaLabel,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  className?: string;
  ariaLabel: string;
}) {
  const p = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      aria-label={ariaLabel}
      className={cn('rng w-full', className)}
      style={{ '--p': `${p}%` } as CSSProperties}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

/** Logo La Briqueterie : une brique 2x4 vue de dessus */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="2" y="9" width="28" height="19" rx="4" fill="#e3000b" />
      <rect x="2" y="9" width="28" height="7" rx="4" fill="#ff3b3b" opacity="0.55" />
      {[8, 16, 24].map((cx) => (
        <g key={cx}>
          <rect x={cx - 3.6} y="4" width="7.2" height="7" rx="3.4" fill="#ff5148" />
          <ellipse cx={cx} cy="4.8" rx="3.6" ry="2" fill="#ff8b82" />
        </g>
      ))}
      <rect x="2" y="23" width="28" height="5" rx="3" fill="#a80008" opacity="0.65" />
    </svg>
  );
}
