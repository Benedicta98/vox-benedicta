/* What travels between server and client (see learn/Model.kt). Bars are 0-based, days are days since 1970. */
export type Perspective = 'PLAY' | 'COMPOSE' | 'IMPROVISE' | 'LISTEN';
export const PERSPECTIVES: Perspective[] = ['PLAY', 'COMPOSE', 'IMPROVISE', 'LISTEN'];
export type Kind =
  | 'PLAY_SECTION' | 'PLAY_LEVEL' | 'PLAY_THROUGH' | 'MEMORY_PLAY' | 'INTERPRET' | 'RECORD_TAKE' | 'HARMONIZE' | 'WRITE_FRAGMENT' | 'COUNTERPOINT'
  | 'IMPROVISE_MODEL' | 'IMPROVISE_LEVEL' | 'VARY' | 'SING_VOICE' | 'RECOGNISE' | 'ANALYSE' | 'LISTEN_REFERENCE';
export const KINDS: Record<Perspective, Kind[]> = {
  PLAY: ['PLAY_SECTION', 'PLAY_LEVEL', 'PLAY_THROUGH', 'MEMORY_PLAY', 'INTERPRET', 'RECORD_TAKE'],
  COMPOSE: ['HARMONIZE', 'WRITE_FRAGMENT', 'COUNTERPOINT'],
  IMPROVISE: ['IMPROVISE_MODEL', 'IMPROVISE_LEVEL', 'VARY'],
  LISTEN: ['SING_VOICE', 'RECOGNISE', 'ANALYSE', 'LISTEN_REFERENCE'],
};
export const DIMENSIONS = {
  PLAY: ['TECHNIQUE', 'CONTINUITY', 'INTERPRETATION', 'MEMORY', 'LONG_TERM'], COMPOSE: ['COMPOSITION', 'HARMONY'], IMPROVISE: ['IMPROVISATION'], LISTEN: ['AURAL', 'HARMONY'],
} as const satisfies Record<Perspective, readonly string[]>;
export const ROLES = ['ORIGINAL_SCORE', 'LEVEL_SCORE', 'HARMONIC_REDUCTION', 'REFERENCE_RECORDING', 'INTERPRETATION_GUIDE', 'IMPROVISATION_MODEL', 'COMPOSITION_TASK', 'EAR_TRAINING', 'ANALYSIS', 'OWN_RECORDING', 'OTHER'] as const;
export type MaterialRole = (typeof ROLES)[number];
export const ROLE_PERSPECTIVE: Record<MaterialRole, Perspective | null> = {
  ORIGINAL_SCORE: 'PLAY', LEVEL_SCORE: 'PLAY', HARMONIC_REDUCTION: 'LISTEN', IMPROVISATION_MODEL: 'IMPROVISE', COMPOSITION_TASK: 'COMPOSE', EAR_TRAINING: 'LISTEN',
  REFERENCE_RECORDING: 'LISTEN', INTERPRETATION_GUIDE: 'PLAY', OWN_RECORDING: 'PLAY', ANALYSIS: 'LISTEN', OTHER: null,
};
export type Status = 'OPEN' | 'DOING' | 'DONE' | 'ASIDE';

export interface Prefs { locale: 'hu' | 'en'; theme: 'auto' | 'light' | 'dark'; game: boolean; welcomed: boolean; still: boolean; largeText: boolean; dailyMinutes: number; aiConsent: boolean }
export interface User { id: number; name: string; email: string; role: 'TEACHER' | 'STUDENT' | 'SOLO'; admin: boolean; prefs: Prefs }
export interface Pulse { unread: number; questions: number; latest: number }
export interface Session { user: User | null; setup: boolean; pulse: Pulse | null; ai: { on: boolean; left: number; monthMicros: number; monthLimitMicros: number } | null; controller: string; contact: string; consentVersion: string; maxUploadMb: number }

export interface Learner { id: number; name: string; instrument: string; aims: string; weeklyMinutes: number; standing: number[] }
export interface Dimension { dimension: string; self: number | null; recorded: number | null; teacher: number | null; estimate: number | null; shown: number | null; source: string | null; differs: boolean }
export interface Work {
  id: number; learnerId: number; composer: string; title: string; movement: string; catalogue: string; keyName: string; totalBars: number; bars: string; transitions: string;
  tempo: number | null; difficulty: number | null; era: string | null; category: string; phase: string; phaseChosen: boolean; note: string; sourceUrl: string | null; favorite: boolean; archived: boolean;
  position: number; lastBar: number; lastPracticedAt: number | null; completedAt: number | null; originId: number | null; createdBy: number | null; createdAt: number;
  dimensions: Dimension[]; lights: number[]; touched: boolean[];
}
export interface Level { id: number; workId: number; position: number; name: string; description: string }
export interface Section { id: number; workId: number; name: string; startBar: number; endBar: number; note: string }
export interface Material {
  id: number; learnerId: number; workId: number | null; levelId: number | null; role: MaterialRole; format: string; perspective: Perspective | null; title: string; note: string; hasFile: boolean; fileName: string; size: number;
  body: string | null; url: string | null; source: string; length: number | null; private: boolean; keepable: boolean; createdBy: number | null; createdAt: number;
}
export interface Thread {
  id: number; learnerId: number; workId: number; title: string; idea: string; knowledgeId: number | null; startBar: number | null; endBar: number | null; status: 'OPEN' | 'RESTING' | 'DONE'; origin: string; visible: boolean;
  position: number; createdBy: number | null; createdAt: number; updatedAt: number;
}
export interface Step {
  id: number; threadId: number; perspective: Perspective; kind: Kind | null; title: string; body: string; levelId: number | null; materialId: number | null; startBar: number | null; endBar: number | null; minutes: number; position: number;
  status: Status; updatedAt: number; doneAt: number | null;
}
export interface Goal { id: number; span: 'DAY' | 'WEEK' | 'LONG'; title: string; note: string; workId: number | null; perspective: Perspective | null; targetDay: number | null; status: 'OPEN' | 'DONE' | 'LET_GO'; createdBy: number | null; createdAt: number; closedAt: number | null }
export interface Knowledge { id: number; type: string; name: string; pattern: string; description: string; state: 'MET' | 'RECOGNISED' | 'APPLIED' | 'CONNECTED' }
export interface Link { id: number; knowledgeId: number; workId: number | null; creationId: number | null; role: 'MET' | 'HEARD' | 'APPLIED'; startBar: number | null; endBar: number | null; note: string }
export interface Creation { id: number; kind: string; title: string; workId: number | null; materialId: number | null; note: string; day: number }
export interface Bridge { a: number; b: number; knowledge: number[] }
export interface Day { day: number; minutes: number; by: number[]; entries: number }
export interface World {
  learner: Learner; today: number; works: Work[]; levels: Level[]; sections: Section[]; materials: Material[]; threads: Thread[]; steps: Step[]; goals: Goal[]; knowledge: Knowledge[]; links: Link[]; creations: Creation[];
  bridges: Bridge[]; days: Day[]; milestones: { key: string; count: number }[]; teachers: { id: number; name: string }[];
}
export interface Entry {
  id: number; clientKey: string; workId: number | null; workTitle: string; stepId: number | null; stepTitle: string; kind: Kind | null; perspective: Perspective | null; at: number; day: number; minutes: number;
  startBar: number | null; endBar: number | null; feel: number | null; note: string; discovery: string; correct: number | null; total: number | null; private: boolean; draft: boolean;
}
export interface EntryIn {
  clientKey: string; workId?: number | null; stepId?: number | null; kind?: Kind | null; perspective?: Perspective | null; at?: number; minutes?: number; startBar?: number | null; endBar?: number | null; feel?: number | null;
  note?: string; discovery?: string; correct?: number | null; total?: number | null; private?: boolean; draft?: boolean; finishStep?: boolean;
}
export interface PlanStep { stepId: number | null; workId: number; perspective: Perspective; kind: Kind | null; title: string; startBar: number | null; endBar: number | null; levelId: number | null; materialId: number | null; knowledgeId: number | null; minutes: number; reasons: string[] }
export interface Plan { source: 'THREAD' | 'WEAVE'; workId: number; threadId: number | null; knowledgeId: number | null; minutes: number; steps: PlanStep[]; reasons: string[] }
export interface Today { plans: Plan[]; minutes: number; adjust: 'EASIER' | 'FURTHER' | null }
export interface Advice { complexity: number; measured: boolean; guessed: boolean; standing: number; levels: { kind: string; reason: string }[]; bars: number; adjust: string | null; reasons: string[]; traits: Record<string, number> | null }
export interface Message {
  id: number; learnerId: number; teacherId: number; authorId: number; clientKey: string; kind: 'NOTE' | 'QUESTION' | 'FEEDBACK'; body: string; hasAudio: boolean; workId: number | null; workTitle: string | null; stepId: number | null; stepTitle: string | null;
  journalId: number | null; materialId: number | null; materialTitle: string | null; materialFormat: string | null; atMs: number | null; startBar: number | null; endBar: number | null; replyTo: number | null; createdAt: number; readAt: number | null; resolvedAt: number | null;
}
export interface StudentCard { learner: Learner; status: 'ACTIVE' | 'PAUSED'; since: number; lastSeenAt: number | null; unread: number; questions: number; minutesWeek: number; entriesWeek: number; lights: number[]; works: number; openSteps: number; doneWeek: number; lastEntryAt: number | null }
export interface News { learnerId: number; learnerName: string; at: number; entry: Entry | null; material: Material | null; isNew: boolean }
export interface Desk { students: StudentCard[]; questions: Message[]; news: News[] }
export interface Invite { id: number; name: string; email: string; createdAt: number; expiresAt: number; kind: string }
export interface Note { t: number; d: number; m: number; p: number }
export interface Playable { bars: number; from: number; starts: number[]; notes: Note[]; parts: string[]; tempo: number }
export interface EarQuestion { kind: string; startBar: number; options: { key: string; number: number; label: string }[]; answer: number; notes: Note[] }
export interface Ear { kinds: string[]; questions: EarQuestion[] }
export interface DraftStep { perspective: Perspective; kind: Kind | null; title: string; body: string; startBar: number | null; endBar: number | null; levelId: number | null; materialId: number | null; minutes: number }
export interface ThreadDraft { origin: string; title: string; idea: string; startBar: number | null; endBar: number | null; steps: DraftStep[] }
export interface PackageInfo { title: string; composer: string; sections: string[]; levels: string[]; materials: string[]; knowledge: string[]; done: boolean }
