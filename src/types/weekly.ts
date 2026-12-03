export interface WeeklyStat {
  weekStart: string;
  puuid: string;
  riotId: string;
  games: number;
  wins: number;
  losses: number;
  isPartial: boolean;
}

export interface WeeklyTop {
  player: WeeklyStat | null;
  value: number;
}

export interface WeeklyPeriod {
  weekStart: string;
  isCurrent: boolean;
  stats: WeeklyStat[];
  topGames: WeeklyTop;
  topWins: WeeklyTop;
  topLosses: WeeklyTop;
}

export interface WeeklyResponse {
  current: WeeklyPeriod;
  previous: WeeklyPeriod;
  source: 'cache' | 'empty';
}
