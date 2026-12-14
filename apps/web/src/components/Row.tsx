import { motion } from 'motion/react';
import type { ReactNode } from 'react';

/** Linha de lista que entra em sequência com as vizinhas. */
export function Row({ index, children }: { index: number; children: ReactNode }) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.04, duration: 0.25 }}
      className="border-line flex flex-wrap items-center gap-x-6 gap-y-3 border-b py-4"
    >
      {children}
    </motion.li>
  );
}
