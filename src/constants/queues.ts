const QUEUE_LABELS: Record<number, string> = {
  400: 'Normal Draft',
  420: 'Ranqueada Solo/Duo',
  430: 'Normal Blind',
  440: 'Ranqueada Flex',
  450: 'ARAM',
  490: 'Quickplay',
  700: 'Clash',
  720: 'ARAM Clash',
  1700: 'Arena',
};

export function getQueueLabel(queueId?: number | null, gameMode?: string): string {
  if (queueId && QUEUE_LABELS[queueId]) return QUEUE_LABELS[queueId];
  if (gameMode === 'ARAM') return 'ARAM';
  if (gameMode === 'CLASSIC') return 'Partida Clássica';
  return gameMode || 'Partida';
}
