import { Button } from '@/components/atoms/Button';

interface AppHeaderProps {
  showUpdate: boolean;
  isLoading: boolean;
  onLogoClick: () => void;
  onUpdate: () => void;
}

export function AppHeader({ showUpdate, isLoading, onLogoClick, onUpdate }: AppHeaderProps) {
  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 20 }}>
      <ul className="lightrope" aria-hidden="true">
        {Array.from({ length: 90 }).map((_, i) => (
          <li key={i} />
        ))}
      </ul>
      <header
        style={{
          background: 'linear-gradient(180deg, #e46a6a 0%, #cc4f57 100%)',
          borderBottom: '1px solid rgba(255, 210, 210, 0.35)',
          padding: '18px 24px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 8px 28px rgba(40, 10, 10, 0.25)',
        }}
      >
        <div
          onClick={onLogoClick}
          className="christmas-font"
          style={{
            fontSize: '1.75rem',
            fontWeight: 700,
            color: '#fff7e6',
            letterSpacing: '0.2px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            textShadow: '0 2px 10px rgba(60, 10, 10, 0.2)',
          }}
        >
          <span style={{ fontSize: '1rem', color: '#ffe29a' }}>❄</span>
          NaoAdulas.gg
          <img
            src="/images/poro.png"
            alt="Poro natalino"
            className="header-poro"
            width={42}
            height={42}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {showUpdate && (
            <Button onClick={onUpdate} disabled={isLoading}>
              {isLoading ? 'Atualizando...' : '🎅 Atualizar Ranking'}
            </Button>
          )}
        </div>
      </header>
    </div>
  );
}
