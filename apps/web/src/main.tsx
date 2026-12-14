import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/geist-mono';
import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StatusPage } from './StatusPage';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
      <StatusPage />
    </MotionConfig>
  </StrictMode>,
);
