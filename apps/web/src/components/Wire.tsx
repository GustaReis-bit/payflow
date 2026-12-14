import type { Status } from '../health/check-health';

interface WireProps {
  /** Estado de cada ponta: uma saída desenha uma reta, duas desenham a bifurcação. */
  ends: Status[];
}

/** Ligação entre dois serviços. Os pulsos só correm quando o destino responde. */
export function Wire({ ends }: WireProps) {
  const targets = ends.length === 1 ? [50] : [25, 75];
  return (
    <div aria-hidden="true" className="h-14 md:h-full md:min-w-16 md:flex-1">
      {(['vertical', 'horizontal'] as const).map((direction) => (
        <svg
          key={direction}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className={`size-full overflow-visible ${direction === 'vertical' ? 'md:hidden' : 'hidden md:block'}`}
        >
          {ends.map((status, index) => {
            const to = targets[index];
            const d =
              direction === 'vertical'
                ? `M50 0 C50 50 ${to} 50 ${to} 100`
                : `M0 50 C50 50 50 ${to} 100 ${to}`;
            const line = { d, fill: 'none', pathLength: 100 };
            return (
              <g key={to}>
                <path
                  {...line}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={2}
                  strokeDasharray={status === 'down' ? '3 4' : undefined}
                  className={status === 'down' ? 'stroke-down' : 'stroke-line'}
                />
                {status === 'up' && (
                  <path
                    {...line}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeDasharray="8 92"
                    className="animate-flow stroke-up"
                  />
                )}
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  );
}
