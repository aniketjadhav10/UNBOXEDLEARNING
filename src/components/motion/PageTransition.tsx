// ============================================================
// PageTransition — Animated page transitions using Framer Motion
// Updated for Next.js: wraps children instead of useOutlet
// ============================================================
'use client';
import { motion, useReducedMotion } from 'framer-motion';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface PageTransitionProps {
  children?: ReactNode;
}

export function PageTransition({ children }: PageTransitionProps) {
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();

  return (
      <motion.div
        key={pathname}
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          type: 'tween',
          ease: [0.25, 0.1, 0.25, 1.0],
          duration: 0.25,
        }}
        className="min-h-full min-w-0"
      >
        {children}
      </motion.div>
  );
}
