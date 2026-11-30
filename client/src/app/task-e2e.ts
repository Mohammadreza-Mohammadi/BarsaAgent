// مرحله‌ی TESTING (TOOLING-062/063 ِ Manager): نمایش ِ «وضعیت ِ تست ِ E2E» ِ یک تسک.
//
// منطق ِ خالص و بدون ِ Angular، تا تست ِ node (server/test/task-e2e.test.js) همین فایل را مستقیم بارگذاری کند.
// کانبان فقط نمایش می‌دهد: همه‌ی مقدارها از `task.e2e` و `task.blocker` ِ `status --json` می‌آیند و هیچ تصمیمی این‌جا گرفته نمی‌شود
// (چه چیزی مجاز است همچنان فقط از `actions` خوانده می‌شود). مقدار ِ ناشناخته همان‌طور که هست نشان داده می‌شود، نه پنهان.

export interface E2eCounts { passed?: number; failed?: number; flaky?: number; skipped?: number }

/** `tasks[].e2e` در status --json (schema: definitions.e2e). null = هیچ‌وقت ارزیابی نشده؛ غایب = Manager ِ قدیمی‌تر. */
export interface E2eInfo {
  required: boolean;
  skipReason?: string | null;
  attempt?: string;
  run?: number;
  /** SHA ِ تست‌شده؛ ممکن است با git.headCommit ِ نهایی فرق کند (rebase ِ پیش از merge). */
  commit?: string | null;
  /** pending | triggered | finished */
  phase?: string | null;
  /** passed | failed | environment | awaiting-test */
  outcome?: string | null;
  buildNumber?: number | null;
  buildUrl?: string | null;
  failure?: { stage?: string | null; kind?: string | null; reason?: string | null } | null;
  clientError?: string | null;
  failed?: string[];
  flaky?: string[];
  tests?: { issue?: E2eCounts | null; smoke?: E2eCounts | null } | null;
  /** TOOLING-063: سناریوی تستر ِ انسانی (سیاست ِ e2eTests.source=tester-suite)؛ null در حالت ِ implementer. */
  suite?: { commit: string; file: string; tests: E2eCounts | null; problems: string[] } | null;
  cases?: { total: number; covered: string[]; missing: string[] };
  error?: string;
}

/** همان بخشی از Task که این فایل می‌خواند (تا به models.ts وابسته نباشد). */
export interface E2eTaskLike {
  state: string;
  previousState?: string | null;
  e2e?: E2eInfo | null;
  blocker?: { kind?: string | null; stage?: string | null; reason?: string | null; detail?: string | null } | null;
}

export type E2eTone = 'pending' | 'running' | 'passed' | 'failed' | 'waiting' | 'environment';
export interface E2eBadge { tone: E2eTone; text: string; title: string }

export const TESTING_STATE = 'testing';
export const AWAITING_TEST_KIND = 'awaiting-test';
export const E2E_BLOCKER_STAGE = 'e2e';

/** دلیل ِ «منتظر ِ تستر» (blocker.reason)؛ مقدار ِ ناشناخته همان‌طور نشان داده می‌شود. */
export const AWAITING_TEST_REASONS: Record<string, string> = {
  missing: 'سناریو هنوز نوشته نشده',
  duplicate: 'دو فایل برای یک تیکت',
  preflight: 'سناریو پیش از اجرا رد شد'
};

/** دلیل ِ رد شدن از TESTING (e2e.skipReason). */
export const E2E_SKIP_REASONS: Record<string, string> = {
  'no-issue-id': 'تسک شناسه‌ی issue ِ بیرونی ندارد',
  'no-e2e-cases': 'tests.md هیچ Case ِ e2e ندارد'
};

const KIND_LABELS: Record<string, string> = { test: 'تست', build: 'build', environment: 'محیط', suite: 'سناریو' };

export function isAwaitingTest(task: E2eTaskLike | null | undefined): boolean {
  return !!task && task.state === 'blocked' && task.blocker?.kind === AWAITING_TEST_KIND;
}

/** blocker ِ خود ِ مرحله‌ی TESTING (محیط یا منتظر ِ تستر)، نه هر blocker ِ دیگری. */
export function isE2eBlocker(task: E2eTaskLike | null | undefined): boolean {
  return !!task && task.state === 'blocked' && task.blocker?.stage === E2E_BLOCKER_STAGE;
}

export function awaitingTestReasonLabel(reason: string | null | undefined): string {
  if (!reason) return '—';
  return AWAITING_TEST_REASONS[reason] ?? reason;
}

export function skipReasonLabel(reason: string | null | undefined): string {
  if (!reason) return '—';
  return E2E_SKIP_REASONS[reason] ?? reason;
}

function count(value: number | undefined): number {
  return Number.isFinite(value) ? Number(value) : 0;
}

/** «۳ سبز · ۱ قرمز · ۱ ناپایدار»؛ null وقتی آن اجرا گزارشی ندارد. */
export function countsText(counts: E2eCounts | null | undefined): string | null {
  if (!counts) return null;
  const parts = [`${count(counts.passed)} سبز`];
  if (count(counts.failed)) parts.push(`${count(counts.failed)} قرمز`);
  if (count(counts.flaky)) parts.push(`${count(counts.flaky)} ناپایدار`);
  if (count(counts.skipped)) parts.push(`${count(counts.skipped)} ردشده`);
  return parts.join(' · ');
}

export function failureText(failure: E2eInfo['failure']): string | null {
  if (!failure) return null;
  const kind = failure.kind ? KIND_LABELS[failure.kind] ?? failure.kind : '—';
  return `${kind} — مرحله‌ی ${failure.stage || '؟'} (${failure.reason || '؟'})`;
}

function buildText(e2e: E2eInfo): string {
  return Number.isInteger(e2e.buildNumber) ? ` · build #${e2e.buildNumber}` : '';
}

/**
 * نشان ِ روی کارت. null = چیزی برای نشان دادن نیست (Manager ِ قدیمی، E2E خاموش، تسک ِ معاف از TESTING، یا هنوز به آن نرسیده).
 * ترتیب مهم است: «منتظر ِ تستر» و blocker ِ محیطی از خود ِ blocker خوانده می‌شوند، چون ثبت ِ `e2e` در آن حالت‌ها می‌تواند `pending` مانده باشد.
 */
export function e2eBadge(task: E2eTaskLike | null | undefined): E2eBadge | null {
  if (!task) return null;
  const e2e = task.e2e;
  if (isAwaitingTest(task)) {
    const reason = awaitingTestReasonLabel(task.blocker?.reason);
    return { tone: 'waiting', text: `⏳ منتظر ِ تستر — ${reason}`, title: task.blocker?.detail || reason };
  }
  if (!e2e || e2e.required !== true) return null;
  if (e2e.error) return { tone: 'environment', text: '⚠ وضعیت ِ تست خوانده نشد', title: e2e.error };
  if (isE2eBlocker(task)) {
    return { tone: 'environment', text: `⚠ تست متوقف (محیط)${buildText(e2e)}`, title: task.blocker?.detail || e2e.clientError || 'مشکل ِ محیط در مرحله‌ی TESTING' };
  }
  if (e2e.phase === 'finished') {
    if (e2e.outcome === 'passed') {
      const flaky = e2e.flaky?.length ? ` · ${e2e.flaky.length} ناپایدار` : '';
      return { tone: 'passed', text: `✓ تست ِ E2E سبز${buildText(e2e)}${flaky}`, title: e2e.suite ? `سناریوی تستر: ${e2e.suite.file}` : 'تست ِ E2E روی سرور تست سبز شد' };
    }
    if (e2e.outcome === 'failed') {
      return { tone: 'failed', text: `✗ تست ِ E2E قرمز${buildText(e2e)}`, title: failureText(e2e.failure) || 'تست ِ E2E شکست خورد' };
    }
    if (e2e.outcome === AWAITING_TEST_KIND) {
      return { tone: 'waiting', text: '⏳ منتظر ِ تستر', title: e2e.suite?.problems?.join(' | ') || 'سناریوی تستر پذیرفته نشد' };
    }
    if (e2e.outcome === 'environment') {
      return { tone: 'environment', text: `⚠ تست: مشکل ِ محیط${buildText(e2e)}`, title: e2e.clientError || failureText(e2e.failure) || 'مشکل ِ محیط' };
    }
    return { tone: 'pending', text: `تست: ${e2e.outcome ?? '؟'}${buildText(e2e)}`, title: 'نتیجه‌ی ناشناخته از Manager' };
  }
  if (task.state !== TESTING_STATE) return null;
  if (e2e.phase === 'triggered') {
    return Number.isInteger(e2e.buildNumber)
      ? { tone: 'running', text: `▶ در حال تست${buildText(e2e)}`, title: 'Jenkins در حال ساخت و اجرای تست است' }
      : { tone: 'running', text: '⌛ در صف ِ Jenkins', title: 'job اجرا شده و منتظر ِ نوبت است' };
  }
  return { tone: 'pending', text: '◌ منتظر ِ شروع ِ تست', title: 'به مرحله‌ی TESTING رسیده؛ Manager هنوز job را اجرا نکرده است' };
}

export interface AwaitingTestView { title: string; reason: string; detail: string; guide: string }

/** کارت ِ «منتظر ِ تستر» در جزئیات ِ تسک. null اگر blocker از این نوع نیست. */
export function awaitingTestView(task: E2eTaskLike | null | undefined): AwaitingTestView | null {
  if (!task || !isAwaitingTest(task)) return null;
  const raw = task.blocker?.reason || '';
  const guide = raw === 'preflight'
    ? 'تستر باید سناریو را اصلاح و به مخزن ِ خودش بفرستد. بعد «رفع blocker» را بزن؛ Manager نسخه‌ی تازه را می‌گیرد و اجرای تازه می‌سازد.'
    : raw === 'duplicate'
      ? 'تستر باید یکی از دو فایل را بردارد یا نامش را عوض کند. بعد «رفع blocker» را بزن.'
      : 'وقتی تستر سناریوی این issue را به مخزن ِ خودش فرستاد، «رفع blocker» را بزن؛ Manager دوباره نگاه می‌کند.';
  return {
    title: 'منتظر ِ تستر',
    reason: awaitingTestReasonLabel(raw),
    detail: task.blocker?.detail || '',
    guide: `${guide} هیچ اجرای Implementer مصرف نشده است.`
  };
}

export interface E2eRow { label: string; value: string; ltr?: boolean }
export interface E2eSummary {
  /** false = تسک آگاهانه از TESTING رد شد؛ فقط `rows` ِ دلیل دارد. */
  required: boolean;
  rows: E2eRow[];
  buildUrl: string | null;
  buildLabel: string | null;
  failed: string[];
  flaky: string[];
  problems: string[];
  missingCases: string[];
  clientError: string | null;
}

const PHASE_LABELS: Record<string, string> = { pending: 'منتظر ِ شروع', triggered: 'در حال اجرا روی Jenkins', finished: 'تمام‌شده' };
const OUTCOME_LABELS: Record<string, string> = { passed: 'سبز', failed: 'قرمز', environment: 'مشکل ِ محیط', 'awaiting-test': 'منتظر ِ تستر' };

/** بخش ِ «تست ِ E2E» در جزئیات ِ تسک. null = Manager چیزی درباره‌ی E2E ِ این تسک نگفته است. */
export function e2eSummary(task: E2eTaskLike | null | undefined): E2eSummary | null {
  const e2e = task?.e2e;
  if (!e2e) return null;
  const empty = { buildUrl: null, buildLabel: null, failed: [], flaky: [], problems: [], missingCases: [], clientError: null };
  if (e2e.error) return { required: true, rows: [{ label: 'خطا', value: e2e.error }], ...empty };
  if (e2e.required !== true) {
    return { required: false, rows: [{ label: 'از TESTING رد شد', value: skipReasonLabel(e2e.skipReason) }], ...empty };
  }
  const rows: E2eRow[] = [];
  const phase = e2e.phase ? PHASE_LABELS[e2e.phase] ?? e2e.phase : '—';
  const outcome = e2e.outcome ? OUTCOME_LABELS[e2e.outcome] ?? e2e.outcome : null;
  rows.push({ label: 'وضعیت', value: outcome ? `${phase} — ${outcome}` : phase });
  if (e2e.attempt) rows.push({ label: 'attempt ِ تست‌شده', value: `${e2e.attempt}${e2e.run ? ` · اجرای ${e2e.run}` : ''}`, ltr: true });
  if (e2e.commit) rows.push({ label: 'commit ِ تست‌شده', value: e2e.commit.slice(0, 12), ltr: true });
  const failure = failureText(e2e.failure);
  if (failure) rows.push({ label: 'شکست', value: failure });
  if (e2e.suite) {
    rows.push({ label: 'سناریوی تستر', value: e2e.suite.file, ltr: true });
    rows.push({ label: 'نسخه‌ی مخزن ِ سناریوها', value: e2e.suite.commit.slice(0, 12), ltr: true });
    const suiteCounts = countsText(e2e.suite.tests);
    if (suiteCounts) rows.push({ label: 'تست ِ تستر', value: suiteCounts });
  } else {
    const issueCounts = countsText(e2e.tests?.issue);
    if (issueCounts) rows.push({ label: 'تست‌های issue', value: issueCounts });
    if (e2e.cases && e2e.cases.total > 0) {
      rows.push({ label: 'Caseهای e2e', value: `${e2e.cases.covered.length} از ${e2e.cases.total} پوشیده` });
    }
  }
  const smokeCounts = countsText(e2e.tests?.smoke);
  if (smokeCounts) rows.push({ label: 'smoke', value: smokeCounts });
  return {
    required: true,
    rows,
    buildUrl: e2e.buildUrl || null,
    buildLabel: Number.isInteger(e2e.buildNumber) ? `build #${e2e.buildNumber} در Jenkins` : null,
    failed: e2e.failed ?? [],
    flaky: e2e.flaky ?? [],
    problems: e2e.suite?.problems ?? [],
    missingCases: e2e.suite ? [] : e2e.cases?.missing ?? [],
    clientError: e2e.clientError || null
  };
}
