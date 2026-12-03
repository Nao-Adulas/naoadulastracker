import { Button } from '@/components/atoms/Button';
import { MatchCard } from '@/components/matches/MatchCard';
import type { MatchSummary } from '@/types/match';

interface MatchHistoryProps {
  matches: MatchSummary[];
  isLoading: boolean;
  error?: string | null;
  selectedPuuid: string;
  page: number;
  totalPages: number;
  total: number;
  expandedMatchId: string | null;
  onToggleExpand: (matchId: string) => void;
  onGoToPage: (page: number) => void;
}

function getVisiblePages(page: number, totalPages: number): Array<number | '...'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: Array<number | '...'> = [1];

  if (page > 3) pages.push('...');

  const start = Math.max(2, page - 2);
  const end = Math.min(totalPages - 1, page + 2);
  for (let current = start; current <= end; current += 1) {
    pages.push(current);
  }

  if (page < totalPages - 2) pages.push('...');
  pages.push(totalPages);

  return pages;
}

export function MatchHistory({
  matches,
  isLoading,
  error,
  selectedPuuid,
  page,
  totalPages,
  total,
  expandedMatchId,
  onToggleExpand,
  onGoToPage,
}: MatchHistoryProps) {
  if (error) {
    return (
      <div
        role="alert"
        style={{
          padding: '16px 20px',
          borderRadius: 8,
          border: '1px solid #4a2125',
          backgroundColor: '#2c181b',
          color: '#f5b7bd',
        }}
      >
        {error}
      </div>
    );
  }

  const visiblePages = getVisiblePages(page, totalPages);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: '0.8rem', color: '#808088', textAlign: 'right' }}>
        {total} partida(s) salva(s) · página {page} de {totalPages}
      </div>

      {isLoading ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#808088' }}>
          Carregando histórico detalhado...
        </div>
      ) : matches.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#808088' }}>
          Nenhuma partida encontrada nesta página.
        </div>
      ) : (
        matches.map((match) => (
          <MatchCard
            key={match.matchId}
            match={match}
            selectedPuuid={selectedPuuid}
            isExpanded={expandedMatchId === match.matchId}
            onToggle={onToggleExpand}
          />
        ))
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Paginação do histórico"
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
            paddingTop: 8,
          }}
        >
          <Button
            variant="ghost"
            disabled={isLoading || page <= 1}
            onClick={() => onGoToPage(page - 1)}
          >
            Anterior
          </Button>

          {visiblePages.map((item, index) =>
            item === '...' ? (
              <span key={`ellipsis-${index}`} style={{ color: '#808088', padding: '0 4px' }}>
                …
              </span>
            ) : (
              <Button
                key={item}
                variant={item === page ? 'primary' : 'ghost'}
                disabled={isLoading}
                onClick={() => onGoToPage(item)}
                style={{ minWidth: 36, padding: '8px 10px' }}
              >
                {item}
              </Button>
            )
          )}

          <Button
            variant="ghost"
            disabled={isLoading || page >= totalPages}
            onClick={() => onGoToPage(page + 1)}
          >
            Próxima
          </Button>
        </nav>
      )}
    </div>
  );
}
