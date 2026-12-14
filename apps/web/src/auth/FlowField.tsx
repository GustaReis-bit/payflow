const ORIGINS = [30, 120, 210, 300, 400, 500, 590, 680, 770];

interface FlowFieldProps {
  state: 'idle' | 'sending' | 'failed';
}

/** Linhas que chegam ao formulário, na mesma linguagem visual da página de status. */
export function FlowField({ state }: FlowFieldProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 800"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full"
      fill="none"
    >
      {ORIGINS.map((y, index) => {
        const line = { d: `M600 ${y} C300 ${y} 300 400 0 400`, pathLength: 100 };
        return (
          <g key={y}>
            <path
              {...line}
              vectorEffect="non-scaling-stroke"
              strokeWidth={2}
              className={`transition-colors duration-500 ${state === 'failed' ? 'stroke-down/60' : 'stroke-line'}`}
            />
            {state !== 'failed' && (
              <path
                {...line}
                strokeWidth={4}
                strokeLinecap="round"
                strokeDasharray="3 97"
                className="animate-flow stroke-up"
                style={{
                  animationDuration: state === 'sending' ? '0.7s' : `${3.2 + (index % 4) * 0.7}s`,
                  animationDelay: `${index * -0.83}s`,
                }}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
