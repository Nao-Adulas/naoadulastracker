import type { ReactNode } from 'react';
import { FallingSnow } from '@/components/effects/FallingSnow';
import { SantaFooter } from '@/components/layout/SantaFooter';
import { theme } from '@/constants/theme';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div
      style={{
        backgroundColor: theme.bg,
        minHeight: '100vh',
        color: theme.text,
        fontFamily: 'var(--font-body)',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <FallingSnow />
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: -120,
          right: -80,
          width: 360,
          height: 360,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255, 210, 120, 0.18) 0%, rgba(255, 210, 120, 0) 72%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          bottom: 120,
          left: -60,
          width: 320,
          height: 320,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(120, 200, 255, 0.16) 0%, rgba(120, 200, 255, 0) 72%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />
      <div style={{ position: 'relative', zIndex: 1, flex: 1 }}>{children}</div>
      <SantaFooter />
    </div>
  );
}
