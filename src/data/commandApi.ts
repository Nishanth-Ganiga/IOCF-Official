/**
 * Client for the Command Center API (/api/command/*, see server/command/handler.mjs).
 * The session is an HttpOnly cookie the server sets: this code never sees or stores a token, and every permission is
 * decided by the server — what the screen shows is only ever a reflection of what the server allowed.
 */

export type Role = 'admin' | 'board' | 'umpire';

export type CcUser = {
  accountId: string;
  role: Role;
  username: string;
  /** Board slug (board accounts only). */
  board: string | null;
  boardName: string | null;
  chairmanName: string | null;
  /** Umpire accounts only. */
  umpireName?: string;
};

export type UmpireAccount = { username: string; name: string; iocfUmpire: string | null; board: string | null; status: 'active' | 'inactive'; createdAt: number | null; lastLoginAt: number | null; mustChange: boolean };
export type ScoreBall = { runs: number; out: boolean; batsman: string; bowler: string; kind: string };
export type ScoreInnings = {
  no: number; batting: string; bowling: string; runs: number; wickets: number; balls: number; ended: boolean; endReason: string | null; target: number | null; superOver: boolean;
  batters: { name: string; runs: number; balls: number; fours: number; sixes: number; out: boolean; how: string | null; bowler: string | null }[];
  bowlers: { name: string; balls: number; runs: number; wickets: number; maidens: number }[];
  fall: { runs: number; wicket: number; batsman: string; over: string }[];
  overs: { no: number; bowler: string; runs: number; wickets: number; rule: string | null; balls: ScoreBall[] }[];
};
export type ScoreOverInfo = { overNo: number; powerplay: boolean; label: string; bowlMin: number; batMin: number; batMax: number | null; batExact: number | null; zeroCap: number | null; death: boolean; battingSquad: string[]; bowlingSquad: string[]; out: string[]; injured: string[]; bowlerBalls: Record<string, number>; lastBowler: string | null; atCrease: string | null };
export type ScoreMatchView = {
  id: string; seriesName?: string; no: number; names: string[]; teams: string[]; formatLabel: string; status: string; practice?: boolean; umpire: string | null;
  cfg: { overs: number; wickets: number; ballsPerOver: number; maxOversPerBowler: number | null; label: string };
  toss: { winner: number; choice: 'bat' | 'bowl' } | null; innings: ScoreInnings[]; superOvers: ScoreInnings[][];
  result: { text: string; winnerName?: string | null; reason?: string } | null;
  current: { batting: string; bowling: string; inningsNo: number; superOver: boolean; overNo: number; ballsPerOver: number } | null;
  rev?: number;
  mom: string | null; momSuggestions: { name: string; team: string; points: number }[]; canUndo: boolean; canRedo: boolean; editable: boolean;
  /** Umpire / administrator view only: the digits the umpire entered for every over, in order. */
  digitLog?: ScoreOverInput[];
  squads: Record<string, { key: string; name: string }[]>; info: ScoreOverInfo | null; error?: string;
  /** An over with a wicket in it that is not finished: what happened so far, and the input to send again with the next batsman. */
  pending: { input: ScoreOverInput; bowler: string; bowlRaw: string; parts: string[]; score: { runs: number; wickets: number; balls: number }; balls: { runs: number; out: boolean; batsman: string }[]; remaining: number; notes: { code: string; text: string }[] } | null;
};
export type ScoreOverInput = { rev?: number; bowler: string; bowlRaw: string; bowlEvent?: 'B6' | 'B8'; parts: { batsman: string; batRaw: string; event?: string; bowler?: string; bowlRaw?: string; reviews?: Record<string, [number, number]> }[] };
export type ScoreOverReply = { match: ScoreMatchView; needs?: 'batsman' | 'review'; remaining?: number | null; positions?: number[] | null; notes?: { code: string; text: string }[] };
export type HomeRule = { from: number; to: number; bowlMin: number; batMin: number; batMax: number | null };
export type UmpireOption = { name: string; board: string; boardName: string; hasAccount: boolean };
export type ScoreMatchSummary = { id: string; seriesId: string; seriesName: string; no: number; names: string[]; teams: string[]; format: string; date: string | null; umpire: string | null; practice?: boolean; status: string; result: string | null; editable: boolean };

export class ApiError extends Error {
  status: number;
  code: string;
  retryAfter?: number;
  constructor(status: number, code: string, message: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

/** A tournament charter: the details of a tournament still to be played, filled in by the administrator. */
export type CharterLine = { label: string; credits: number };
export type CharterData = {
  published: boolean;
  host: string;
  venues: string;
  startDate: string;
  endDate: string;
  entryDeadline: string;
  format: string;
  teams: number | null;
  groups: string;
  qualifierPlaces: number | null;
  qualification: string;
  prizes: CharterLine[];
  awards: CharterLine[];
  rules: string;
  notes: string;
};
export type CharterMeta = { id: string; name: string; when: string; directCouncil: string; directPlaces: number };
export type PublicCharter = CharterData & { id: string; name: string; when: string; directPlaces: number; directBoards: string[]; updatedAt: number };

/** The umpire ranking PREVIEW (read-only): points, the credits each board earns from its umpires, and the monthly duty, from the matches recorded on the site. */
export type UmpireRankRow = { rank: number; id: string; name: string; board: string; boardName: string; matches: number; points: number; credits: number };
export type UmpireBoardRow = { slug: string; name: string; registered: number; active: number; shortfall: number; fineIfFirstMonth: number; points: number; credits: number };
export type UmpirePreview = {
  preview: true;
  note: string;
  start: string;
  monthShown: string;
  months: string[];
  season: UmpireRankRow[];
  month: UmpireRankRow[];
  boards: UmpireBoardRow[];
  totals: { matches: number; umpires: number; boardsShort: number };
};

/** The opening credits PREVIEW (read-only): what each board would start IOCF 2.0 with, from today's balances. Nothing in it is saved or applied. */
export type OpeningRow = { slug: string; name: string; sheet: number | null; pending: number; closing: number | null; available: number | null; locked: number | null; frozen: boolean; overdrawn: boolean };
export type OpeningCredits = {
  preview: true;
  note: string;
  openingLimit: number;
  overdraftLimit: number;
  rows: OpeningRow[];
  totals: { closing: number; available: number; locked: number; boardsReset: number; boardsBelowLimit: number; boardsFrozen: number; boardsWithPending: number; boardsWithoutBalance: number };
  unfinishedSeries: number;
};

/** The council score PREVIEW (read-only): what the 2.0 scores and review would be if 2.0 had started on a date. Nothing in it is saved or counted. */
export type PreviewMonth = { total: number; series: number; tournaments: number; awards: number; activity: number; seriesCount: number; hosted: number };
export type PreviewRow = { slug: string; name: string; council: string | null; months: Record<string, PreviewMonth>; quarter: { score: number; series: number }; mix: { higher: number; same: number; lower: number } };
export type PreviewBorder = { border: string; status: 'swap' | 'kept' | 'skipped'; up: string | null; down: string | null; upName: string | null; downName: string | null; reason: string };
export type CouncilPreview = {
  preview: true;
  note: string;
  start: string;
  councilSource: 'seats' | 'sheet' | 'none';
  skipped: { noDate: number; unknownFormat: number };
  months: string[];
  rows: PreviewRow[];
  review: { borders: PreviewBorder[]; after: Record<string, string[]>; moved: { slug: string; from: string; to: string }[] };
  counted: { series: number; withMatchScores: number; resultOnly: number; boardsWithoutCouncil: number };
};

/** A stored backup file (the list never carries the file itself). */
export type BackupSummary = {
  key: string;
  kind: 'daily' | 'manual';
  createdAt: number;
  createdBy: string | null;
  sizeBytes: number;
  sha256: string;
  counts: Record<string, number>;
  complete: boolean;
  failed: string[];
  notSetUp: string[];
};
/** One part of a backup file to download: base64 of the gzip file, in `parts` pieces. */
export type BackupPart = { name: string; sha256: string; sizeBytes: number; part: number; parts: number; data: string };

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/command${path}`, {
      method,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-iocf-request': '1' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the Command Center. Check your connection and try again.');
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* not JSON (for example a hosting error page) */
  }
  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string; retryAfter?: number } } | null)?.error;
    throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? (res.status === 404 ? 'The Command Center backend is not available here.' : 'Something went wrong. Please try again.'), e?.retryAfter);
  }
  return data as T;
}

export type DashboardInfo = { board: string; preview: boolean; chairmanName: string | null; modules: string[]; /** Series invitations waiting for this board. */ invitations: number; /** IOCF 2.0 salary months waiting for this board to submit. */ salaryActions?: number; /** Direct Signing requests waiting for this board's answer. */ franchiseRequests?: number; /** Trade Window requests waiting for this board's answer. */ tradeRequests?: number };

/** One Build a Stadium request (the level and the cost are always the server's: level 3, ₹30,000). */
export type StadiumRequest = {
  id: string;
  board: string;
  boardName: string;
  name: string;
  place: string;
  venue: string;
  level: number;
  cost: number;
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn';
  requestedBy: string | null;
  requestedAt: number;
  decidedBy: string | null;
  decidedAt: number | null;
  declineReason: string | null;
};
export type StadiumsInfo = {
  level: number;
  cost: number;
  country: string;
  canAct: boolean;
  maxPending: number;
  stadiums: { name: string; venue: string | null; level: number | null }[];
  pending: StadiumRequest[];
  /** Requests the administrator did not accept, until the board dismisses the message. */
  notices: StadiumRequest[];
};
export type AdminStadiums = { level: number; cost: number; pending: StadiumRequest[]; recent: StadiumRequest[] };

/* ---------- IOCF 2.0: Player Salary Program ---------- */
export type PspSchedule = { announce: string; submitFrom: string; submitUntil: string; verifyFrom: string; verifyUntil: string; deadlineAt: number };
export type PspMonth = {
  key: string; label: string; year: number; month: number; status: string; statusLabel: string; enabled: boolean; submissionOpen: boolean; activatedBy: string | null; activatedAt: number | null;
  deadlineAt: number; deadlineMoved: boolean; note: string | null; rankingsPublished: boolean; rankingsPublishedAt: number | null; schedule: PspSchedule;
};
export type PspLine = { category: string; categoryLabel?: string; key: string; name?: string; designation?: string | null; umpire?: boolean; salary: number | null };
export type PspRequest = {
  id: string; month: string; monthLabel: string; board: string; boardName?: string; version: number; status: string; statusLabel: string; council: string | null; rank: number | null; allocation: number; total: number;
  remaining: number; late: boolean; players: number; lines: PspLine[]; createdAt: number; submittedAt: number | null; submittedBy: string | null; reviewedAt: number | null; decidedAt: number | null; decidedBy: string | null;
  reason: string | null; creditedAt: number | null;
};
export type PspRequestDetail = PspRequest & {
  checks: { problems: string[]; umpireVerification: { name: string; category: string; umpire: boolean }[]; specialContractUmpire: boolean; eliteHasUmpire: boolean; officials: { name: string; designation: string; category: string }[]; multiplesOf100: boolean; totalMatchesAllocation: boolean; allRegistered: boolean };
  breakdown: { category: string; weightBp: number; pool: number; players: number; share: number; leftover: number }[];
  categoryTotals: { category: string; label: string; players: number; total: number }[];
  versions: { id: string; version: number; status: string; statusLabel: string; submittedAt: number | null; decidedAt: number | null; reason: string | null }[];
};
export type PspRecord = { id: string; month: string; monthLabel: string; year: number; board: string; boardName: string; playerKey: string; player: string; designation: string | null; category: string; categoryLabel: string; salary: number; status: string; creditedAt: number; reference: string };
export type PspOverview = {
  year: number; month: string | null; years: number[]; monthlyFunding: number; annualFunding: number; assignedBoards: number; totalBoards: number; publishedMonths: number; boardsWithRankings: number; awaiting: number; submitted: number;
  underReview: number; approved: number; rejected: number; credited: number; drafts: number; totalAllocated: number; totalDistributed: number; configComplete: boolean;
  councils: { id: string; name: string; color: string; assigned: number; ranks: number; monthlyFunding: number; allocated: number; distributed: number; submitted: number; credited: number }[];
  boards: { month: string; monthLabel: string; board: string; boardName: string; council: string; councilId: string; rank: number; funding: number; status: string; statusLabel: string; total: number; late: boolean }[];
};
export type PspBoardMonth = {
  month: PspMonth; board: string; boardName: string; council: string | null; rank: number | null; allocation: number | null; configComplete: boolean; configProblem: string | null;
  weights: Record<string, number> | null; state: { status: string | null; canEdit: boolean; code: string | null; message: string | null };
  roster: { key: string; name: string; umpire: boolean; designation: string | null }[]; categories: { id: string; label: string; max: number | null }[]; request: PspRequest | null;
  previous: { id: string; version: number; status: string; statusLabel: string; reason: string | null; decidedAt: number | null }[];
};
export type PspBoardList = {
  board: string; boardName: string; council: string | null; configComplete: boolean; configProblem: string | null; canAct: boolean;
  months: (PspMonth & { council: string | null; rank: number | null; allocation: number | null; request: { id: string; version: number; status: string; statusLabel: string; total: number; reason: string | null; submittedAt: number | null; decidedAt: number | null } | null })[];
};
export type PspPlayerRecords = { key: string; name: string; designation: string | null; umpire: boolean; records: PspRecord[]; verifiedMonths: number; consecutive: number; best: number; topClassReady: boolean };

export type Overview = {
  totalBoards: number;
  totalAccounts: number;
  activeBoardAccounts: number;
  inactiveBoardAccounts: number;
  boardsWithoutAccount: number;
  availableModules: number;
  /** Build a Stadium requests waiting for a decision. */
  pendingStadiumRequests?: number;
  franchiseListsSent?: number;
  matchesToday?: number;
  tradeWaiting?: number;
  directSigningsWaiting?: number;
  auctionSalesWaiting?: number;
  /** IOCF 2.0 salary requests waiting for a decision. */
  pendingSalaryRequests?: number;
  /** Is the private mirror sheet set up on the server? */
  mirrorConfigured?: boolean;
  /** The daily backup files: is the table set up, when the last one was made, and was it complete? */
  backup?: { setUp: boolean; lastAt: number | null; complete: boolean | null };
  recentActivity: ActivityEntry[];
};

export type ActivityEntry = { at: string; action: string; label: string; actor: string | null; target: string | null };

export type BoardAccount = {
  slug: string;
  name: string;
  accountId: string | null;
  username: string | null;
  status: 'active' | 'inactive' | 'none';
  chairmanName: string | null;
  lastLoginAt: string | null;
  modules: { id: string; enabled: boolean }[];
};

export type AccountsInfo = { admin: { accountId: string; username: string; status: string; lastLoginAt: string | null } | null; boards: BoardAccount[] };

export type SeriesInput = {
  /** IOCF 2.0 (when the administrator has switched it on): the umpire chosen for each match, one id per match. */
  umpirePicks?: string[];
  /** The squad announcement: the keys of the chosen players (from the board's registered players). */
  squad?: string[];
  /** Optional: the captain and the vice-captain (keys of two different squad players). */
  captain?: string;
  viceCaptain?: string;
  /** Matches a day: 1 (default) or 2 (quadrilateral series only). */
  perDay?: number;
  name: string;
  type: string;
  opponents: string[];
  matches: number;
  stadiums: string[];
  /** One date (YYYY-MM-DD) per scheduled match. */
  dates: string[];
  bet: number;
  format: string;
  clubFormat?: string;
};

export type Series = {
  /** The umpires the host chose, one id per match (only when umpire picks are on). */
  umpirePicks?: string[];
  id: string;
  name: string;
  type: string;
  host: { slug: string; name: string };
  opponents: { slug: string; name: string; accepted: boolean }[];
  matches: number;
  stadiums: string[];
  dates: string[];
  /** Matches played on one day: 1, or 2 in a quadrilateral series. */
  perDay?: number;
  /** The squad each board has announced so far, by board slug. */
  squads?: Record<string, { key: string; name: string; role?: 'captain' | 'vice-captain' }[]>;
  /** The two boards (slugs) playing the final of a trilateral / quadrilateral series, once chosen. */
  finalTeams?: string[] | null;
  /** The full schedule; the final has no teams or stadium yet. */
  fixtures: { no: number; final: boolean; teams: string[] | null; stadium: string | null; date: string | null }[];
  bet: number;
  format: string;
  /** Label such as "6 overs 6 wickets" (Club format only). */
  clubFormat: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
  /** Who declined the invitation (status 'declined' only; null when it simply lapsed at the deadline). */
  declinedBy: { slug: string; name: string } | null;
  declinedAt: number | null;
  /** Set by the administrator after the series; `winner` is null for a drawn series. */
  result: { winner: { slug: string; name: string } | null; note: string | null; at: number | null } | null;
  deadlineAt: number;
  createdAt: number;
  acceptedAt: number | null;
  editable: boolean;
};

/** Major League Cricket 2027 – the auction (public view; the management view adds pending/rejected profiles and the raw rows). */
export type AuctionPlayerView = { id: string; name: string; board: string; boardName: string; role: string | null; basePrice: number | null };
export type AuctionFranchiseView = {
  id: string; name: string; homeBoard: string; homeBoardName: string; color: string | null;
  signings: { category: string; label: string; credits: number; player: AuctionPlayerView | null }[];
  selections: { price: number; player: AuctionPlayerView }[];
  squad: { player: AuctionPlayerView; how: string; price: number }[];
  signedCount: number; pickCount: number; squadCount: number; signedCredits: number; spentAtAuction: number; auctionPurseLeft: number; purseLeft: number; placesLeft: number;
};
export type AuctionTeam = { slot: number; name: string; logo: string | null; captain: string | null; marquee: string | null; /** The player the team signed directly from another board (accepted by that board). */ directSigning?: { name: string; board: string } | null };
export type AuctionPublic = { ready: boolean; teams: AuctionTeam[]; status: string; franchises: AuctionFranchiseView[]; players: AuctionPlayerView[]; announcements: { id: string; title: string; text: string; at: number }[]; totals: { signed: number; picked: number; squad: number } };
export type AuctionManage = Omit<AuctionPublic, 'ready' | 'players'> & {
  canManage: boolean; actor: string;
  players: (AuctionPlayerView & { notes: string; status: string })[];
  signingRows: { franchiseId: string; category: string; playerId: string }[];
  selectionRows: { id: string; franchiseId: string; playerId: string; price: number }[];
};

/** All Franchise League Updates: a board's player list for MLC 2027 / EEL 2027, and the administrator's Franchise League Details. */
export type FranchiseList = { status: 'draft' | 'submitted'; players: { key: string; name: string }[]; submittedAt: number | null; submittedBy: string | null; updatedAt: number | null; reopenedAt: number | null };
export type FranchiseBoardView = { league: { id: string; name: string }; board: string; roster: { key: string; name: string }[]; registration: FranchiseList | null; /** Players already placed (in the other league's list, or a team Captain/Marquee): not offered here; `league` says where. */ unavailable: { key: string; league: string }[]; window: { state: 'before' | 'open' | 'closed'; notice: string }; /** False for a board outside the registration dates (the administrator can always edit). */ canEdit: boolean };
/** A Direct Signing request: a host team asks another board for one of its players; that board accepts or rejects. */
export type DirectSigning = {
  league: string; leagueName: string; slot: number; teamName: string; hostBoard: string; hostBoardName: string; playerBoard: string; playerBoardName: string;
  playerKey: string; playerName: string; status: 'pending' | 'accepted' | 'rejected' | 'cancelled'; requestedAt: number; requestedBy: string; decidedAt: number | null; decidedBy: string | null; reason: string | null;
  history: { board: string; boardName: string; player: string; status: string; at: number | null; reason: string | null }[];
};
export type RegisteredView = { league: { id: string; name: string }; boards: { slug: string; name: string; status: 'sent' | 'draft' | 'none'; submittedAt: number | null; players: { key: string; name: string }[] }[]; boardsSent: number; boardsTotal: number; players: number };
export type DirectView = { league: { id: string; name: string }; teams: { slot: number; name: string; logo: string | null; signing: DirectSigning | null }[]; boards: { slug: string; name: string }[]; /** True once registration has started: a set signing can no longer be changed by the host. */ frozen?: boolean; freezeNotice?: string };
/** Auction Results: the host board enters each sale, the administrator approves it; the credits go to the player's board as IOCF 2.0 credits. */
export type ResultRules = { squadSize: number; squadMax: number; auctionPicks: number; auctionMax: number; auctionPurse: number; basePrice: number; preAuction: { captain: number; direct: number; marquee: number }; packageDeduction: number; preAuctionTotal: number };
export type ResultSale = { playerKey: string; playerBoard: string; playerBoardName: string; playerName: string; price: number; status: 'pending' | 'approved' | 'rejected'; reason: string | null; enteredBy: string; enteredAt: number; decidedBy: string | null; decidedAt: number | null };
export type ResultPre = { category: string; label: string; player: string | null; board: string; boardName: string; credits: number };
export type ResultFigures = { picks: number; spent: number; left: number; placesLeft: number; canBuy: number };
export type ResultExtra = { playerKey: string; playerBoard: string; playerBoardName: string; playerName: string; category: string; label: string; credits: number };
export type ExtraCategory = { id: string; label: string; credits: number; max: number; boards: 'any' | 'other' | 'host' };
export type ResultsHostView = {
  league: { id: string; name: string }; locked: boolean; complete: boolean; preConfirmed: boolean; rules: ResultRules; registered: number;
  teams: { slot: number; name: string; logo: string | null; pre: ResultPre[]; figures: ResultFigures; complete: boolean; missing: string[]; sales: ResultSale[]; extras: ResultExtra[] }[];
  extra: { categories: ExtraCategory[]; hostBoard: string; open: boolean; notice: string | null } | null;
  rejected: (ResultSale & { slot: number; teamName: string })[];
  players: { key: string; name: string; board: string; boardName: string; unsold: boolean }[];
};
export type ResultLine = { league: string; leagueName: string; board: string; boardName: string; amount: number; what: string; team: string; player: string | null; why?: string; from?: string };
export type ResultsAdminView = {
  league: { id: string; name: string }; locked: boolean; complete: boolean; preConfirmed: boolean; rules: ResultRules; unsold: number; auctionDate: string | null; charges: ResultLine[]; package: { approved: boolean; at: number | null; board: string; boardName: string; amount: number };
  teams: { slot: number; name: string; pre: ResultPre[]; figures: ResultFigures; complete: boolean; missing: string[] }[];
  sales: (ResultSale & { slot: number; teamName: string })[];
  extras?: (ResultExtra & { slot: number; teamName: string; enteredBy: string; enteredAt: number })[];
  earned: { board: string; boardName: string; amount: number; lines: ResultLine[] }[];
};
export type ResultsEarned = { lines: ResultLine[]; waiting: ResultLine[]; charges: ResultLine[]; total: number; waitingTotal: number; chargesTotal: number };
export type ResultsPublic = {
  league: string; confirmed: boolean; complete: boolean; rules: ResultRules;
  recent: { player: string; boardName: string; team: string; price: number; at: number }[]; top: { player: string; boardName: string; team: string; price: number; at: number } | null; unsold: { player: string; boardName: string }[];
  teams: { slot: number; name: string; logo: string | null; complete: boolean; squad: { how: string; player: string | null; boardName: string; price: number }[]; picks: number; spent: number; left: number }[];
  earned: { board: string; boardName: string; amount: number; count: number }[];
};
/** IOCF 2.0 Trade Window: a new player, a trade between boards, or a release. */
export type TradeRequest = {
  id: string; type: 'sign' | 'from' | 'to' | 'release'; status: 'pending' | 'accepted' | 'approved' | 'rejected' | 'cancelled';
  board: string; boardName: string; other: string | null; otherName: string | null;
  playerKey: string | null; playerName: string; playerBoard: string | null; playerBoardName: string | null;
  buyer: string | null; buyerName: string | null; seller: string | null; sellerName: string | null;
  credits: number | null; thumb: string | null; createdAt: number; createdBy: string; decidedAt: number | null; decidedBy: string | null; reason: string | null;
};
export type TradeWindowInfo = { state: 'before' | 'open' | 'closed'; notice: string };
export type TradeBoardView = {
  window: TradeWindowInfo & { release: { open: boolean; notice: string } }; canEdit: boolean;
  roster: { key: string; name: string; reason: string | null }[]; boards: { slug: string; name: string }[]; /** Players released by any board (approved by the administrator), newest first. */ released: { id: string; playerName: string; board: string; boardName: string; releasedAt: number | null }[]; requests: TradeRequest[]; incoming: number; limits: { min: number; max: number };
};
export type TradeAdminView = { window: TradeWindowInfo & { release: string }; requests: TradeRequest[]; counts: { signWaiting: number; releaseWaiting: number; tradesWaiting: number; tradesDone: number } };
export type SeriesMatchDetails = Record<string, { winner?: { board?: string; draw?: boolean; name: string }; umpire?: { name: string; board: string }; mom?: { key: string; name: string; board: string }; bat?: { key: string; name: string; board: string }; bowl?: { key: string; name: string; board: string } }>;
export type SeriesMatchInput = { no: number; winner?: string; umpire?: string; mom?: string; bat?: string; bowl?: string };
export type SeriesMatchesView = {
  series: { id: string; name: string; type: string; boards: { slug: string; name: string; source: 'squad' | 'roster' }[] };
  fixtures: { no: number; final: boolean; date: string | null; teams: { slug: string; name: string }[] | null }[];
  umpires: { name: string; board: string; boardName: string }[];
  players: Record<string, { key: string; name: string }[]>;
  details: SeriesMatchDetails;
};
export type TodayMatches = {
  date: string; today: string;
  series: { seriesId: string; series: string; type: string; no: number; of: number; home: { slug: string; name: string; squad: number }; away: { slug: string; name: string; squad: number }; hostBoard: string; stadium: string | null; format: string; bet: number; perDay: number; seriesDates: string[]; resultRecorded: boolean; umpire: string | null; winner: string | null }[];
  leagues: { league: string; short: string | null; leagueStatus: string; no: number; of: number; stage: string | null; teams: string[]; venue: string | null; umpire: string | null; winner: string | null; played: boolean }[];
};
export type MlcTeam = { slot: number; name: string; logo: string | null; captain: string | null; captainName: string | null; marquee: string | null; marqueeName: string | null; updatedAt: number | null; updatedBy: string | null };
export type MlcTeamsView = { roster: { key: string; name: string }[]; slots: number; teams: MlcTeam[]; canEdit: boolean; /** True once registration has started: a set Captain/Marquee Player is locked for the host. */ frozen?: boolean; freezeNotice?: string };
export type FranchiseAdmin = {
  totalBoards: number;
  leagues: { id: string; name: string; short: string; direct: DirectSigning[] | null; hostBoard: { slug: string; name: string } | null; teams: MlcTeam[] | null; submittedBoards: number; totalPlayers: number; boards: (FranchiseList & { slug: string; name: string })[]; notSent: { slug: string; name: string; draft: boolean }[] }[];
};

export type SeriesOverview = { /** Present only while umpire picks are switched on: the umpires to choose from, and the host board's picks in its other live series. */ umpirePicks?: { umpires: { id: string; name: string; board: string }[]; used: { id: string; month: string | null; seriesId: string }[] }; /** Match details the administrator entered, by series id. */ matchDetails?: Record<string, SeriesMatchDetails>; limit: number; active: number; canAct: boolean; stadiums: string[]; allStadiums: Record<string, string[]>; /** The board's registered players (for the squad announcement). */ roster: { key: string; name: string }[]; /** Players already in the squad of a series that is still on (with its dates), so they can be left out of a series on the same days. */ busy: { key: string; seriesId: string; seriesName: string; from: string | null; to: string | null }[]; completed: Series[]; announced: Series[]; invitations: Series[]; upcoming: Series[] };

export type CalendarMatch = {
  seriesId: string;
  series: string;
  type: string;
  no: number;
  of: number;
  final: boolean;
  teams: string[] | null;
  teamNames: string[] | null;
  /** Every board in the series (the host first). */
  boards: string[];
  stadium: string | null;
  /** YYYY-MM-DD; null for a final, whose date is announced later. */
  date: string | null;
  format: string;
  bet: number;
  /** Winner of the series once the administrator has recorded it. */
  winner: string | null;
};

export type CreditEntry = { kind: 'series' | 'adjustment'; at: number; delta: number; text: string; series: string | null; id: string | null; /** Already added to the IOCF sheet's available credits. */ entered: boolean };
/** `pending`: changes recorded here that the IOCF sheet does not include yet. A board's balance is its sheet credits plus this. */
export type CreditsInfo = { pending: number; entries: CreditEntry[] };
export type AdminCredits = {
  boards: { slug: string; name: string; pending: number }[];
  settlements: { seriesId: string; name: string; at: number | null; entered: boolean; moves: { board: string; boardName: string; delta: number }[] }[];
  recentAdjustments: { id: string; at: number; board: string; boardName: string; amount: number; reason: string; by: string | null; entered: boolean }[];
};

/** One player's line in a series' statistics (or, for the totals, over every uploaded series). */
export type StatLine = {
  name: string;
  board: string | null;
  boardName: string;
  matches: number;
  pom: number;
  batInn: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  thirties: number;
  fifties: number;
  hundreds: number;
  notOuts: number;
  bowlInn: number;
  wickets: number;
  runsConceded: number;
  maidens: number;
  ballsBowled: number;
  dots: number;
  threeW: number;
  fiveW: number;
  catches: number;
  stumpings: number;
  runOuts: number;
  avg: number;
  sr: number;
  bowlAvg: number;
  economy: number;
  /** The highest score as the scorer wrote it ("71*"), or the number for totals. */
  hs: string | number | null;
  best: string | null;
  hsNotOut?: boolean;
  /** Totals only: in how many series he appears. */
  series?: number;
};
export type SeriesStatsSummary = { key: string; kind: 'site' | 'record'; name: string; title: string | null; players: number; uploadedAt: number };
export type SeriesStatsDetail = { key: string; name: string; title: string | null; uploadedAt: number; players: StatLine[] };
export type TotalsResponse = { series: number; players: StatLine[] };

export type Notice = { id: string; title: string; text: string; link: string | null; at: number; read: boolean };
export type AvailDay = { date: string; open?: boolean; matches?: { seriesName: string; no: number; opponent: string }[]; slots: string[] };
export type AvailView = { slots: string[]; min: number; today?: string; days: AvailDay[] };
export type BoardScoreMatch = { id: string; seriesName: string; no: number; names: string[]; format: string; date: string | null; status: string; result: string | null; score: string[]; finishedAt: number | null; canReport: boolean; reported: boolean };
export type AdminAvail = { date: string; slots: string[]; matches: { id: string; seriesName: string; no: number; teams: string[]; names: string[]; boardSlots: Record<string, string[] | null>; common: string[]; umpire: string | null; setUp: boolean }[]; umpires: { username: string; name: string; board: string | null; slots: string[] | null }[] };
export type ScoreHealth = { notStarted: { id: string; seriesName: string; no: number; names: string[]; date: string; umpire: string | null; overdue: boolean }[]; stalled: { id: string; seriesName: string; no: number; names: string[]; umpire: string | null; lastChange: number }[]; notSetUp: { seriesId: string; seriesName: string; no: number; names: string[]; date: string }[]; disputes: { key: string; matchId: string; boardName: string; reason: string; at: number }[] };
export type UmpireStat = { username: string; name: string; assigned: number; finished: number; corrections: number; lastActive: number | null };
export type PublicScoreItem = { id: string; seriesName: string; no: number; names: string[]; format: string; date: string | null; status: string; result: string | null; score: string[] };
export const api = {
  notifications: () => request<{ notifications: Notice[]; unread: number }>('GET', '/notifications'),
  notificationsRead: (all = true, ids: string[] = []) => request<{ ok: true }>('POST', '/notifications/read', { all, ids }),
  umpireAvailability: () => request<AvailView>('GET', '/score/availability'),
  umpireAvailabilitySet: (date: string, slots: string[]) => request<{ ok: true }>('PUT', '/score/availability', { date, slots }),
  boardAvailability: (slug: string) => request<AvailView>('GET', `/boards/${encodeURIComponent(slug)}/score/availability`),
  boardAvailabilitySet: (slug: string, date: string, slots: string[]) => request<{ ok: true }>('PUT', `/boards/${encodeURIComponent(slug)}/score/availability`, { date, slots }),
  boardScoreMatches: (slug: string) => request<{ matches: BoardScoreMatch[] }>('GET', `/boards/${encodeURIComponent(slug)}/score/matches`).then((r) => r.matches),
  boardScoreMatch: (slug: string, id: string) => request<{ match: ScoreMatchView }>('GET', `/boards/${encodeURIComponent(slug)}/score/matches/${encodeURIComponent(id)}`).then((r) => r.match),
  boardScoreReport: (slug: string, id: string, reason: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/score/matches/${encodeURIComponent(id)}/dispute`, { reason }),
  adminAvailability: (date: string) => request<AdminAvail>('GET', `/admin/score/availability/${encodeURIComponent(date)}`),
  adminScoreHealth: () => request<ScoreHealth>('GET', '/admin/score/health'),
  adminDisputeResolve: (key: string, note: string) => request<{ ok: true }>('POST', `/admin/score/disputes/${encodeURIComponent(key)}/resolve`, { note }),
  adminMatchLog: (id: string) => request<{ log: { at: string; action: string; by: string; detail: unknown }[] }>('GET', `/admin/score/matches/${encodeURIComponent(id)}/log`).then((r) => r.log),
  adminMatchDigits: (id: string) => request<{ filename: string; csv: string }>('GET', `/admin/score/matches/${encodeURIComponent(id)}/digits`),
  adminUmpireStats: () => request<{ umpires: UmpireStat[] }>('GET', '/admin/score/umpire-stats').then((r) => r.umpires),
  publicScoreMatches: () => request<{ matches: PublicScoreItem[] }>('GET', '/public/score/matches').then((r) => r.matches),
  publicScoreMatch: (id: string) => request<{ match: ScoreMatchView }>('GET', `/public/score/match/${encodeURIComponent(id)}`).then((r) => r.match),
  scoreMatches: () => request<{ matches: ScoreMatchSummary[] }>('GET', '/score/matches').then((r) => r.matches),
  scoreMatch: (id: string) => request<{ match: ScoreMatchView }>('GET', `/score/matches/${encodeURIComponent(id)}`).then((r) => r.match),
  scoreToss: (id: string, winner: number, choice: 'bat' | 'bowl') => request<{ match: ScoreMatchView }>('POST', `/score/matches/${encodeURIComponent(id)}/toss`, { winner, choice }).then((r) => r.match),
  scoreOver: (id: string, body: ScoreOverInput) => request<ScoreOverReply>('POST', `/score/matches/${encodeURIComponent(id)}/over`, body),
  scoreCancel: (id: string) => request<{ match: ScoreMatchView }>('POST', `/score/matches/${encodeURIComponent(id)}/cancel`).then((r) => r.match),
  adminScoreMatches: () => request<{ matches: ScoreMatchSummary[] }>('GET', '/admin/score/matches').then((r) => r.matches),
  adminMatchCreate: (b: { seriesId: string; no: number; umpire: string; teams?: string[]; homeRules?: HomeRule[] }) => request<{ match: ScoreMatchSummary }>('POST', '/admin/score/matches', b).then((r) => r.match),
  adminMatchChange: (id: string, b: { umpire?: string; homeRules?: HomeRule[] }) => request<{ match: ScoreMatchSummary }>('PATCH', `/admin/score/matches/${encodeURIComponent(id)}`, b).then((r) => r.match),
  adminMatchClose: (id: string, action: 'walkover' | 'notplayed' | 'result' | 'reopen', b: { winner?: string; reason?: string; text?: string } = {}) => request<{ match: ScoreMatchSummary }>('POST', `/admin/score/matches/${encodeURIComponent(id)}/${action}`, b).then((r) => r.match),
  scoreEditOver: (id: string, index: number, body: ScoreOverInput) => request<{ match: ScoreMatchView }>('PUT', `/score/matches/${encodeURIComponent(id)}/over/${index}`, body).then((r) => r.match),
  scoreEnd: (id: string) => request<{ match: ScoreMatchView }>('POST', `/score/matches/${encodeURIComponent(id)}/end`).then((r) => r.match),
  scoreUndo: (id: string) => request<{ match: ScoreMatchView }>('POST', `/score/matches/${encodeURIComponent(id)}/undo`).then((r) => r.match),
  scoreRedo: (id: string) => request<{ match: ScoreMatchView }>('POST', `/score/matches/${encodeURIComponent(id)}/redo`).then((r) => r.match),
  scoreMom: (id: string, player: string) => request<{ match: ScoreMatchView }>('POST', `/score/matches/${encodeURIComponent(id)}/mom`, { player }).then((r) => r.match),
  practiceCreate: () => request<{ match: ScoreMatchSummary }>('POST', '/score/practice').then((r) => r.match),
  practiceDelete: (id: string) => request<{ ok: true }>('DELETE', `/score/matches/${encodeURIComponent(id)}`),
  umpireOptions: () => request<{ umpires: UmpireOption[] }>('GET', '/admin/score/umpire-options').then((r) => r.umpires),
  umpireAccounts: () => request<{ umpires: UmpireAccount[] }>('GET', '/admin/score/umpires').then((r) => r.umpires),
  umpireCreate: (b: { username: string; name: string; board?: string | null; iocfUmpire?: string | null }) => request<{ umpire: UmpireAccount; password: string }>('POST', '/admin/score/umpires', b),
  umpireReset: (username: string) => request<{ umpire: UmpireAccount; password: string }>('POST', `/admin/score/umpires/${encodeURIComponent(username)}/reset`),
  umpireStatus: (username: string, status: 'active' | 'inactive') => request<{ umpire: UmpireAccount }>('PATCH', `/admin/score/umpires/${encodeURIComponent(username)}`, { status }),
  me: () => request<{ user: CcUser }>('GET', '/me').then((r) => r.user),
  login: (role: Role, username: string, password: string) => request<{ user: CcUser }>('POST', '/login', { role, username, password }).then((r) => r.user),
  logout: () => request<{ ok: true }>('POST', '/logout'),
  dashboard: (slug: string) => request<DashboardInfo>('GET', `/boards/${encodeURIComponent(slug)}/dashboard`),
  overview: () => request<Overview>('GET', '/admin/overview'),
  accounts: () => request<AccountsInfo>('GET', '/admin/accounts'),
  setStatus: (accountId: string, status: 'active' | 'inactive') => request<{ ok: true }>('PATCH', `/admin/accounts/${encodeURIComponent(accountId)}`, { status }),
  setChairman: (accountId: string, chairmanName: string) => request<{ ok: true; chairmanName: string | null }>('PATCH', `/admin/accounts/${encodeURIComponent(accountId)}`, { chairmanName }),
  setBoardLogin: (slug: string, login: { username?: string; password?: string }) => request<{ ok: true; accountId: string; username: string; created: boolean }>('PUT', `/admin/boards/${encodeURIComponent(slug)}/account`, login),
  setModule: (slug: string, moduleId: string, enabled: boolean) => request<{ ok: true; modules: string[] }>('PUT', `/admin/boards/${encodeURIComponent(slug)}/modules`, { moduleId, enabled }),
  series: (slug: string) => request<SeriesOverview>('GET', `/boards/${encodeURIComponent(slug)}/series`),
  announceSeries: (slug: string, input: SeriesInput) => request<{ series: Series }>('POST', `/boards/${encodeURIComponent(slug)}/series`, input),
  editSeries: (slug: string, id: string, input: SeriesInput) => request<{ series: Series }>('PUT', `/boards/${encodeURIComponent(slug)}/series/${encodeURIComponent(id)}`, input),
  acceptSeries: (slug: string, id: string, squad: string[], captain?: string, viceCaptain?: string) => request<{ series: Series }>('POST', `/boards/${encodeURIComponent(slug)}/series/${encodeURIComponent(id)}/accept`, { squad, captain, viceCaptain }),
  /** Match details of a series (umpire, Man of the Match, Best Batsman, Best Bowler): the matches, what is saved and the dropdown choices. Administrator only. */
  seriesMatches: (id: string) => request<SeriesMatchesView>('GET', `/admin/series/${encodeURIComponent(id)}/matches`),
  saveSeriesMatches: (id: string, matches: SeriesMatchInput[]) => request<{ details: SeriesMatchDetails }>('PUT', `/admin/series/${encodeURIComponent(id)}/matches`, { matches }),
  /** Today's Matches (or the matches of another date, YYYY-MM-DD): every match scheduled that day. Administrator only. */
  adminToday: (date?: string) => request<TodayMatches>('GET', `/admin/today${date ? `/${date}` : ''}`),
  seriesFinalSet: (slug: string, id: string, teams: string[]) => request<{ series: Series }>('PUT', `/boards/${encodeURIComponent(slug)}/series/${encodeURIComponent(id)}/final`, { teams }).then((r) => r.series),
  adminSeriesFinalSet: (id: string, teams: string[]) => request<{ series: Series }>('PUT', `/admin/series/${encodeURIComponent(id)}/final`, { teams }).then((r) => r.series),
  adminSeries: () => request<{ series: Series[] }>('GET', '/admin/series').then((r) => r.series),
  deleteSeries: (id: string) => request<{ ok: true }>('DELETE', `/admin/series/${encodeURIComponent(id)}`),
  fixtures: (slug: string) => request<{ today: string; matches: CalendarMatch[] }>('GET', `/boards/${encodeURIComponent(slug)}/fixtures`),
  setSeriesResult: (id: string, result: { winner: string; note?: string }) => request<{ series: Series }>('PUT', `/admin/series/${encodeURIComponent(id)}/result`, result),
  clearSeriesResult: (id: string) => request<{ series: Series }>('DELETE', `/admin/series/${encodeURIComponent(id)}/result`),
  credits: (slug: string) => request<CreditsInfo>('GET', `/boards/${encodeURIComponent(slug)}/credits`),
  adminCredits: () => request<AdminCredits>('GET', '/admin/credits'),
  adjustCredit: (adj: { board: string; amount: number; reason: string }) => request<{ id: string }>('POST', '/admin/credits/adjustments', adj),
  markEntered: (what: { seriesId?: string; adjustmentId?: string; all?: boolean; entered: boolean }) => request<{ updated: number }>('POST', '/admin/credits/entered', what),
  removeAdjustment: (id: string) => request<{ ok: true }>('DELETE', `/admin/credits/adjustments/${encodeURIComponent(id)}`),
  stadiums: (slug: string) => request<StadiumsInfo>('GET', `/boards/${encodeURIComponent(slug)}/stadiums`),
  requestStadium: (slug: string, input: { name: string; place: string }) => request<{ request: StadiumRequest }>('POST', `/boards/${encodeURIComponent(slug)}/stadiums`, input),
  withdrawStadium: (slug: string, id: string) => request<{ ok: true }>('DELETE', `/boards/${encodeURIComponent(slug)}/stadiums/${encodeURIComponent(id)}`),
  dismissStadium: (slug: string, id: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/stadiums/${encodeURIComponent(id)}/dismiss`),
  mirrorNow: () => request<{ ok: true; tabs: number; rows: number; warnings: string[] }>('POST', '/admin/mirror'),
  umpirePicksSetting: () => request<{ on: boolean }>('GET', '/admin/umpire-picks'),
  setUmpirePicks: (on: boolean) => request<{ on: boolean }>('PUT', '/admin/umpire-picks', { on }),
  umpirePreview: (start: string, month?: string) => request<UmpirePreview>('GET', `/admin/umpire-preview?start=${encodeURIComponent(start)}${month ? `&month=${encodeURIComponent(month)}` : ''}`),
  openingCredits: () => request<OpeningCredits>('GET', '/admin/opening-credits'),
  councilPreview: (start: string, months: number) => request<CouncilPreview>('GET', `/admin/council-preview?start=${encodeURIComponent(start)}&months=${months}`),
  adminCharters: () => request<{ charters: (CharterMeta & { published: boolean; filled: boolean; updatedAt: number | null })[] }>('GET', '/admin/charters'),
  adminCharter: (id: string) => request<{ charter: CharterMeta; data: CharterData; updatedAt: number | null; updatedBy: string | null }>('GET', `/admin/charters/${encodeURIComponent(id)}`),
  saveCharter: (id: string, data: unknown) => request<{ ok: true; data: CharterData; updatedAt: number }>('PUT', `/admin/charters/${encodeURIComponent(id)}`, data),
  publicCharter: (id: string) => request<PublicCharter>('GET', `/public/charters/${encodeURIComponent(id)}`),
  adminBackups: () => request<{ keep: number; backups: BackupSummary[]; latestDailyAt: number | null }>('GET', '/admin/backups'),
  ensureBackup: () => request<{ created: boolean; key: string }>('POST', '/admin/backups/ensure'),
  makeBackup: () => request<{ backup: BackupSummary }>('POST', '/admin/backups'),
  backupPart: (key: string, part: number) => request<BackupPart>('GET', `/admin/backups/${encodeURIComponent(key)}?part=${part}`),
  pspMonths: (year?: number) => request<{ years: number[]; year: number; statuses: { id: string; label: string }[]; months: (PspMonth & { requests: number; credited: number })[] }>('GET', `/admin/psp/months${year ? `?year=${year}` : ''}`),
  pspAddYear: (year: number) => request<{ ok: true; year: number; added: number }>('POST', '/admin/psp/years', { year }),
  pspEnableMonth: (key: string) => request<{ month: PspMonth }>('POST', `/admin/psp/months/${encodeURIComponent(key)}/enable`),
  pspSetMonth: (key: string, body: { status?: string; deadlineAt?: number | null; note?: string }) => request<{ month: PspMonth }>('PUT', `/admin/psp/months/${encodeURIComponent(key)}`, body),
  pspCouncils: () => request<{ councils: { id: string; name: string; color: string; ranks: number; monthlyFunding: number; seats: { seat: number; board: string | null; boardName: string | null }[] }[]; boards: { slug: string; name: string; council: string | null; seat: number | null }[]; monthlyFunding: number; annualFunding: number }>('GET', '/admin/psp/councils'),
  pspSetSeat: (council: string, seat: number, board: string | null) => request<{ ok: true }>('PUT', `/admin/psp/councils/${council}/${seat}`, { board }),
  pspRankings: (month: string) => request<{ month: PspMonth; councils: { id: string; name: string; color: string; boards: { slug: string; name: string }[]; ranks: { rank: number; funding: number; board: string | null; boardName: string | null }[] }[]; assignedBoards: number; rankedBoards: number; missing: string[]; complete: boolean; totalFunding: number }>('GET', `/admin/psp/rankings/${encodeURIComponent(month)}`),
  pspSetRank: (month: string, council: string, rank: number, board: string | null, reason?: string) => request<{ ok: true; credits?: number }>('PUT', `/admin/psp/rankings/${encodeURIComponent(month)}/${council}/${rank}`, { board, reason }),
  pspPublish: (month: string) => request<{ month: PspMonth }>('POST', `/admin/psp/rankings/${encodeURIComponent(month)}/publish`),
  pspSettings: () => request<{ weights: Record<string, number> | null; percent: Record<string, number> | null; problem: string | null; complete: boolean; categories: { id: string; label: string; max: number | null }[]; councilFunding: { id: string; name: string; monthly: number }[]; monthlyFunding: number; annualFunding: number }>('GET', '/admin/psp/settings'),
  pspSaveSettings: (percent: Record<string, string | number>) => request<{ ok: true }>('PUT', '/admin/psp/settings', { percent }),
  pspRequests: (q: { month?: string; status?: string } = {}) => request<{ requests: PspRequest[] }>('GET', `/admin/psp/requests?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString()}`).then((r) => r.requests),
  pspRequest: (id: string) => request<{ request: PspRequestDetail }>('GET', `/admin/psp/requests/${encodeURIComponent(id)}`).then((r) => r.request),
  pspReview: (id: string) => request<{ ok: true }>('POST', `/admin/psp/requests/${encodeURIComponent(id)}/review`),
  pspApprove: (id: string) => request<{ request: PspRequest; already?: boolean }>('POST', `/admin/psp/requests/${encodeURIComponent(id)}/approve`),
  pspDecline: (id: string, reason: string) => request<{ request: PspRequest }>('POST', `/admin/psp/requests/${encodeURIComponent(id)}/decline`, { reason }),
  pspRecords: (q: { year?: string; month?: string; board?: string; q?: string } = {}) => request<{ records: PspRecord[]; total: number }>('GET', `/admin/psp/records?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString()}`),
  pspOverview: (year?: number, month?: string) => request<PspOverview>('GET', `/admin/psp/overview?${new URLSearchParams(Object.entries({ year: year ? String(year) : '', month: month ?? '' }).filter(([, v]) => v) as [string, string][]).toString()}`),
  pspBoard: (slug: string) => request<PspBoardList>('GET', `/boards/${encodeURIComponent(slug)}/psp`),
  pspBoardMonth: (slug: string, key: string) => request<PspBoardMonth>('GET', `/boards/${encodeURIComponent(slug)}/psp/months/${encodeURIComponent(key)}`),
  pspSaveDraft: (slug: string, key: string, lines: { category: string; key: string }[]) => request<{ request: PspRequest }>('PUT', `/boards/${encodeURIComponent(slug)}/psp/months/${encodeURIComponent(key)}/draft`, { lines }),
  pspSubmit: (slug: string, key: string, lines: { category: string; key: string }[]) => request<{ request: PspRequest }>('POST', `/boards/${encodeURIComponent(slug)}/psp/months/${encodeURIComponent(key)}/submit`, { lines }),
  pspBoardRecords: (slug: string) => request<{ board: string; boardName: string; topClassMonths: number; records: number; players: PspPlayerRecords[] }>('GET', `/boards/${encodeURIComponent(slug)}/psp/records`),
  adminStadiums: () => request<AdminStadiums>('GET', '/admin/stadiums'),
  acceptStadium: (id: string) => request<{ request: StadiumRequest }>('POST', `/admin/stadiums/${encodeURIComponent(id)}/accept`),
  declineStadium: (id: string, reason?: string) => request<{ request: StadiumRequest }>('POST', `/admin/stadiums/${encodeURIComponent(id)}/decline`, { reason }),
  declineSeries: (slug: string, id: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/series/${encodeURIComponent(id)}/decline`),
  seriesMeta: () => request<{ meta: Record<string, string>; choices: string[] }>('GET', '/series-meta'),
  seriesStatsList: () => request<{ stats: SeriesStatsSummary[] }>('GET', '/series-stats').then((r) => r.stats),
  seriesStats: (key: string) => request<SeriesStatsDetail>('GET', `/series-stats/${encodeURIComponent(key)}`),
  uploadSeriesStats: (key: string, csv: string, name: string) => request<{ ok: true; players: number; warnings: string[] }>('PUT', `/admin/series-stats/${encodeURIComponent(key)}`, { csv, name }),
  removeSeriesStats: (key: string) => request<{ ok: true }>('DELETE', `/admin/series-stats/${encodeURIComponent(key)}`),
  setSeriesFormat: (key: string, format: string | null) => request<{ ok: true }>('PUT', `/admin/series-meta/${encodeURIComponent(key)}`, { format }),
  franchiseBoard: (slug: string, league: string) => request<FranchiseBoardView>('GET', `/boards/${encodeURIComponent(slug)}/franchise/${league}/registration`),
  franchiseSave: (slug: string, league: string, players: string[]) => request<FranchiseBoardView>('PUT', `/boards/${encodeURIComponent(slug)}/franchise/${league}/registration`, { players }),
  franchiseSubmit: (slug: string, league: string, players: string[]) => request<FranchiseBoardView>('POST', `/boards/${encodeURIComponent(slug)}/franchise/${league}/registration/submit`, { players }),
  leagueTeams: (slug: string, league: string) => request<MlcTeamsView>('GET', `/boards/${encodeURIComponent(slug)}/franchise/${league}/teams`),
  leagueTeamSave: (slug: string, league: string, n: number, team: { name: string; logo?: string | null; captain: string | null; marquee: string | null }) => request<MlcTeamsView>('PUT', `/boards/${encodeURIComponent(slug)}/franchise/${league}/teams/${n}`, team),
  leagueTeamRemove: (slug: string, league: string, n: number) => request<MlcTeamsView>('DELETE', `/boards/${encodeURIComponent(slug)}/franchise/${league}/teams/${n}`),
  directView: (slug: string, league: string) => request<DirectView>('GET', `/boards/${encodeURIComponent(slug)}/franchise/${league}/direct`),
  directPlayers: (slug: string, league: string, board: string) => request<{ board: string; players: { key: string; name: string; reason: string | null }[] }>('GET', `/boards/${encodeURIComponent(slug)}/franchise/${league}/direct/players/${board}`),
  directRequest: (slug: string, league: string, slot: number, board: string, player: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/franchise/${league}/direct/${slot}`, { board, player }),
  directCancel: (slug: string, league: string, slot: number) => request<{ ok: true }>('DELETE', `/boards/${encodeURIComponent(slug)}/franchise/${league}/direct/${slot}`),
  directIncoming: (slug: string) => request<{ requests: DirectSigning[]; pending: number }>('GET', `/boards/${encodeURIComponent(slug)}/franchise/requests`),
  directDecide: (slug: string, league: string, slot: number, action: 'accept' | 'reject', reason?: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/franchise/requests/${league}/${slot}/${action}`, { reason }),
  registeredView: (slug: string, league: string) => request<RegisteredView>('GET', `/boards/${encodeURIComponent(slug)}/franchise/${league}/registered`),
  resultsView: (slug: string, league: string) => request<ResultsHostView>('GET', `/boards/${encodeURIComponent(slug)}/franchise/${league}/results`),
  resultsSell: (slug: string, league: string, slot: number, board: string, player: string, price: number) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/franchise/${league}/results/${slot}`, { board, player, price }),
  extraAdd: (slot: string, league: string, team: number, board: string, player: string, category: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slot)}/franchise/${league}/results/extra/${team}`, { board, player, category }),
  extraRemove: (slot: string, league: string, board: string, player: string) => request<{ ok: true }>('DELETE', `/boards/${encodeURIComponent(slot)}/franchise/${league}/results/extra/${encodeURIComponent(board)}/${encodeURIComponent(player)}`),
  adminAuctionDate: (league: string, date: string | null) => request<{ ok: true }>('POST', `/admin/franchise/${league}/results/auctiondate`, { date }),
  adminExtraRemove: (league: string, board: string, player: string) => request<{ ok: true }>('DELETE', `/admin/franchise/${league}/results/extra/${encodeURIComponent(board)}/${encodeURIComponent(player)}`),
  resultsWithdraw: (slug: string, league: string, board: string, player: string) => request<{ ok: true }>('DELETE', `/boards/${encodeURIComponent(slug)}/franchise/${league}/results/${encodeURIComponent(board)}/${encodeURIComponent(player)}`),
  adminResults: (league: string) => request<ResultsAdminView>('GET', `/admin/franchise/${league}/results`),
  adminResultDecide: (league: string, board: string, player: string, action: 'approve' | 'reject', reason?: string) => request<{ ok: true }>('POST', `/admin/franchise/${league}/results/${encodeURIComponent(board)}/${encodeURIComponent(player)}/${action}`, { reason }),
  adminResultRemove: (league: string, board: string, player: string) => request<{ ok: true }>('DELETE', `/admin/franchise/${league}/results/${encodeURIComponent(board)}/${encodeURIComponent(player)}`),
  adminResultsLock: (league: string, locked: boolean) => request<{ ok: true }>('POST', `/admin/franchise/${league}/results/lock`, { locked }),
  adminResultsPre: (league: string, confirmed: boolean) => request<{ ok: true }>('POST', `/admin/franchise/${league}/results/preauction`, { confirmed }),
  resultsUnsold: (slug: string, league: string, board: string, player: string, on: boolean) => on
    ? request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/franchise/${league}/results/unsold`, { board, player })
    : request<{ ok: true }>('DELETE', `/boards/${encodeURIComponent(slug)}/franchise/${league}/results/unsold/${encodeURIComponent(board)}/${encodeURIComponent(player)}`),
  adminResultPrice: (league: string, board: string, player: string, price: number) => request<{ ok: true }>('PUT', `/admin/franchise/${league}/results/${encodeURIComponent(board)}/${encodeURIComponent(player)}/price`, { price }),
  adminResultsPackage: (league: string, approved: boolean) => request<{ ok: true }>('POST', `/admin/franchise/${league}/results/package`, { approved }),
  adminResultsComplete: (league: string, complete: boolean, force = false) => request<{ ok: true }>('POST', `/admin/franchise/${league}/results/complete`, { complete, force }),
  boardEarned: (slug: string) => request<ResultsEarned>('GET', `/boards/${encodeURIComponent(slug)}/franchise/earned`),
  publicResults: (league: string) => request<ResultsPublic>('GET', `/public/auction/${league}/results`),
  adminDirectReset: (league: string, slot: number) => request<{ ok: true }>('DELETE', `/admin/franchise/${league}/direct/${slot}`),
  tradeBoard: (slug: string) => request<TradeBoardView>('GET', `/boards/${encodeURIComponent(slug)}/trade`),
  tradePlayers: (slug: string, board: string) => request<{ board: string; players: { key: string; name: string; reason: string | null }[] }>('GET', `/boards/${encodeURIComponent(slug)}/trade/players/${board}`),
  tradeSign: (slug: string, name: string, photo: string, thumb: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/trade/sign`, { name, photo, thumb }),
  tradeAsk: (slug: string, kind: 'from' | 'to', board: string, player: string, credits: number) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/trade/${kind}`, { board, player, credits }),
  tradeRelease: (slug: string, player: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/trade/release`, { player }),
  tradeAnswer: (slug: string, id: string, action: 'accept' | 'reject', reason?: string) => request<{ ok: true }>('POST', `/boards/${encodeURIComponent(slug)}/trade/${id}/${action}`, { reason }),
  tradeCancel: (slug: string, id: string) => request<{ ok: true }>('DELETE', `/boards/${encodeURIComponent(slug)}/trade/${id}`),
  adminTrade: () => request<TradeAdminView>('GET', '/admin/trade'),
  adminTradePhoto: (id: string) => request<{ photo: string | null }>('GET', `/admin/trade/${id}/photo`),
  adminTradeDecide: (id: string, action: 'approve' | 'reject', reason?: string) => request<{ ok: true }>('POST', `/admin/trade/${id}/${action}`, { reason }),
  adminTradeRemove: (id: string) => request<{ ok: true }>('DELETE', `/admin/trade/${id}`),
  adminFranchise: () => request<FranchiseAdmin>('GET', '/admin/franchise'),
  franchiseDelete: (league: string, board: string) => request<{ ok: true }>('DELETE', `/admin/franchise/${league}/${board}`),
  franchiseReopen: (league: string, board: string) => request<{ ok: true }>('POST', `/admin/franchise/${league}/${board}/reopen`),
  /** Emirates Elite League 2027: the teams the UAE Board filled in. No sign-in needed. */
  auctionEelPublic: () => request<AuctionPublic>('GET', '/public/auction/eel-2027'),
  /** Major League Cricket 2027 – the public page's data. No sign-in needed. */
  auctionPublic: () => request<AuctionPublic>('GET', '/public/auction/mlc-2027'),
  /** The management view and its changes: the IOCF administrator and the USA Board only (the server refuses everyone else). */
  auctionManage: () => request<AuctionManage>('GET', '/auction/mlc-2027'),
  auctionChange: (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => request<AuctionManage>(method, `/auction/mlc-2027/${path}`, body),
  /** Statistics the administrator uploaded for franchise leagues (e.g. the Champions League), by league id. No sign-in needed. */
  leagueStatsLive: () => request<{ leagues: Record<string, { title: string; tour: string; fields: string[]; rows: (string | number | null)[][]; uploadedAt: number }> }>('GET', '/public/league-stats'),
  /** Statistics the administrator uploaded for Major Tournaments, by tournament id. No sign-in needed. */
  tournamentStatsLive: () => request<{ tournaments: Record<string, { title: string; tour: string; fields: string[]; rows: (string | number | null)[][]; uploadedAt: number }> }>('GET', '/public/tournament-stats'),
  /** How far each entry of a ranking moved in the last 10 days (and when the ranks were last worked out). No sign-in needed. */
  rankMoves: (ranking: string) => request<{ moves: Record<string, { by: number; isNew: boolean }>; updatedAt: number | null }>('GET', `/public/rank-moves/${encodeURIComponent(ranking)}`),
  /** Series announced on the site with a recorded result, and the formats given to earlier series. No sign-in needed. */
  seriesResults: () => request<{ series: { key: string; name: string; host: string; opponents: string[]; winner: string | null; drawn: boolean; format: string; at?: number | null }[]; meta: Record<string, string> }>('GET', '/public/series-results'),
  /** The statistics of every uploaded series, line by line, with each series' format (null: use the sheet's). No sign-in needed. */
  seriesLines: () => request<{ series: { key: string; name: string; kind: 'site' | 'record'; format: string | null; fields: string[]; rows: (string | number | null)[][] }[] }>('GET', '/public/series-stats/lines'),
  /** The totals of every player over the uploaded series. No sign-in needed. */
  seriesTotals: () => request<TotalsResponse>('GET', '/public/series-stats'),
};
