import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { formatMoney } from '../format';

/** Conta do valor anterior até o novo. O leitor de tela recebe só o valor final. */
export function AnimatedMoney({ cents }: { cents: number }) {
  const visible = useRef<HTMLSpanElement>(null);
  const shown = useRef(cents);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const draw = (value: number) => {
      shown.current = value;
      if (visible.current) visible.current.textContent = formatMoney(Math.round(value));
    };
    const controls = animate(shown.current, cents, {
      duration: reduceMotion ? 0 : 0.45,
      ease: 'easeOut',
      onUpdate: draw,
      onComplete: () => draw(cents),
    });
    return () => controls.stop();
  }, [cents, reduceMotion]);

  return (
    <>
      <span ref={visible} aria-hidden="true" className="tabular-nums" />
      <span className="sr-only">{formatMoney(cents)}</span>
    </>
  );
}
