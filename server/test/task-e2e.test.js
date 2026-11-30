import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as e2e from '../../client/src/app/task-e2e.ts';

// نمایش ِ مرحله‌ی TESTING ِ Manager (TOOLING-062/063). شکل ِ `tasks[].e2e` و blocker همان schema ِ status --json ِ Manager است؛
// نمونه‌ها از خروجی ِ واقعی ِ sandbox ِ Manager (manager.e2e-testing/-routing/-suite.test.js) برداشته شده‌اند.

const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

const SHA = 'a'.repeat(40);
const SUITE_SHA = 'c'.repeat(40);
const SUITE_FILE = 'TestCases/ثبت درخواست ایشوها/برسا نوین رای/4302.spec.ts';
const GREEN = { passed: 1, failed: 0, flaky: 0, skipped: 0 };

const base = { required: true, skipReason: null, attempt: '001', run: 1, commit: SHA, buildNumber: null, buildUrl: null, failure: null, clientError: null, failed: [], flaky: [], tests: null, suite: null, cases: { total: 2, covered: [], missing: [] } };
const task = (state, e2eInfo, blocker = null) => ({ state, e2e: e2eInfo, blocker });

test('نشان ِ کارت: هر مرحله‌ی مسیر ِ سبز، از رسیدن به testing تا review', () => {
  assert.equal(e2e.e2eBadge(task('testing', { ...base, run: 0, phase: 'pending', outcome: null })).tone, 'pending');

  const queued = e2e.e2eBadge(task('testing', { ...base, phase: 'triggered', outcome: null }));
  assert.equal(queued.tone, 'running');
  assert.match(queued.text, /در صف ِ Jenkins/);

  const running = e2e.e2eBadge(task('testing', { ...base, phase: 'triggered', outcome: null, buildNumber: 7 }));
  assert.equal(running.tone, 'running');
  assert.match(running.text, /build #7/);

  const passed = e2e.e2eBadge(task('review', { ...base, phase: 'finished', outcome: 'passed', buildNumber: 7, flaky: ['TC-3 @issue-4302 x'] }));
  assert.equal(passed.tone, 'passed');
  assert.match(passed.text, /سبز · build #7 · 1 ناپایدار/);
});

test('نشان ِ کارت: قرمز، محیط، و نتیجه‌ی ناشناخته پنهان نمی‌شود', () => {
  const failed = e2e.e2eBadge(task('implementing', { ...base, phase: 'finished', outcome: 'failed', buildNumber: 7, failure: { stage: 'e2e-issue', kind: 'test', reason: 'tests-failed' } }));
  assert.equal(failed.tone, 'failed');
  assert.match(failed.title, /تست — مرحله‌ی e2e-issue \(tests-failed\)/);

  const blocked = e2e.e2eBadge(task('blocked', { ...base, phase: 'triggered', outcome: null, buildNumber: 7, clientError: 'timeout: x' }, { kind: 'environment', stage: 'e2e', detail: 'نتیجه‌ی Jenkins گرفته نشد (timeout)' }));
  assert.equal(blocked.tone, 'environment');
  assert.equal(blocked.title, 'نتیجه‌ی Jenkins گرفته نشد (timeout)');

  const finishedEnv = e2e.e2eBadge(task('review', { ...base, phase: 'finished', outcome: 'environment', buildNumber: 7 }));
  assert.equal(finishedEnv.tone, 'environment');

  const unknown = e2e.e2eBadge(task('review', { ...base, phase: 'finished', outcome: 'some-future-outcome' }));
  assert.match(unknown.text, /some-future-outcome/);

  const broken = e2e.e2eBadge(task('testing', { required: true, skipReason: null, error: 'وضعیت ِ e2e خوانده نشد: x' }));
  assert.equal(broken.tone, 'environment');
});

test('نشان ِ کارت: بدون ِ داده یا تسک ِ معاف چیزی نشان نمی‌دهد؛ blocker ِ بی‌ربط به تست هم نشان ِ محیط نمی‌گیرد', () => {
  assert.equal(e2e.e2eBadge(null), null);
  assert.equal(e2e.e2eBadge(task('implementing', undefined)), null, 'Manager ِ قدیمی‌تر');
  assert.equal(e2e.e2eBadge(task('implementing', null)), null, 'E2E روی آن دستگاه خاموش است');
  assert.equal(e2e.e2eBadge(task('review', { required: false, skipReason: 'no-e2e-cases' })), null);
  // پیش از رسیدن به testing (attempt ِ تازه بعد از یک شکست): ثبت pending است و هنوز خبری نیست
  assert.equal(e2e.e2eBadge(task('implementing', { ...base, run: 0, phase: 'pending', outcome: null })), null);
  // blocker ِ دیگری (بودجه) روی تسکی که قبلاً تست ِ سبز داشته: نشان همان «سبز» می‌ماند
  const other = e2e.e2eBadge(task('blocked', { ...base, phase: 'finished', outcome: 'passed', buildNumber: 7 }, { kind: 'budget-exhausted' }));
  assert.equal(other.tone, 'passed');
});

test('«منتظر ِ تستر»: از خود ِ blocker خوانده می‌شود، حتی وقتی ثبت ِ e2e هنوز pending است؛ هر سه دلیل برچسب دارند', () => {
  const blocker = reason => ({ kind: 'awaiting-test', stage: 'e2e', reason, detail: `جزئیات ِ ${reason}` });
  for (const [reason, label] of Object.entries(e2e.AWAITING_TEST_REASONS)) {
    const t = task('blocked', { ...base, run: 0, phase: 'pending', outcome: null }, blocker(reason));
    assert.equal(e2e.isAwaitingTest(t), true);
    const badge = e2e.e2eBadge(t);
    assert.equal(badge.tone, 'waiting');
    assert.ok(badge.text.includes(label), reason);
    assert.equal(badge.title, `جزئیات ِ ${reason}`);
    const view = e2e.awaitingTestView(t);
    assert.equal(view.reason, label);
    assert.match(view.guide, /رفع blocker/);
    assert.match(view.guide, /هیچ اجرای Implementer مصرف نشده/);
  }
  assert.deepEqual(Object.keys(e2e.AWAITING_TEST_REASONS).sort(), ['duplicate', 'missing', 'preflight'], 'همه‌ی reasonهای Manager');
  assert.equal(e2e.awaitingTestReasonLabel('some-future-reason'), 'some-future-reason');

  // حتی اگر Manager ِ آن دستگاه `e2e` را ندهد، خود ِ blocker کافی است
  assert.equal(e2e.e2eBadge(task('blocked', null, blocker('missing'))).tone, 'waiting');
  // همان blocker وقتی تسک دیگر blocked نیست (بعد از unblock) دیگر «منتظر» نیست
  assert.equal(e2e.isAwaitingTest(task('testing', base, blocker('missing'))), false);
  assert.equal(e2e.awaitingTestView(task('blocked', base, { kind: 'environment', stage: 'e2e' })), null);
});

test('بخش ِ جزئیات: مسیر ِ Implementer (پوشش ِ Case به Case، شمارش ِ issue و smoke، لینک ِ build)', () => {
  const summary = e2e.e2eSummary(task('review', {
    ...base, phase: 'finished', outcome: 'passed', buildNumber: 7, buildUrl: 'http://ci.sandbox:8081/job/barsa-e2e/7/',
    flaky: ['TC-3 @issue-4302 @AC-2 delete record'],
    tests: { issue: { passed: 1, failed: 0, flaky: 1, skipped: 0 }, smoke: GREEN },
    cases: { total: 2, covered: ['TC-2', 'TC-3'], missing: [] }
  }));
  const rows = Object.fromEntries(summary.rows.map(r => [r.label, r.value]));
  assert.equal(rows['وضعیت'], 'تمام‌شده — سبز');
  assert.equal(rows['commit ِ تست‌شده'], SHA.slice(0, 12));
  assert.equal(rows['تست‌های issue'], '1 سبز · 1 ناپایدار');
  assert.equal(rows['Caseهای e2e'], '2 از 2 پوشیده');
  assert.equal(rows['smoke'], '1 سبز');
  assert.equal(summary.buildUrl, 'http://ci.sandbox:8081/job/barsa-e2e/7/');
  assert.equal(summary.buildLabel, 'build #7 در Jenkins');
  assert.equal(summary.flaky.length, 1);
  assert.ok(!('سناریوی تستر' in rows));
});

test('بخش ِ جزئیات: مسیر ِ تستر (فایل و نسخه‌ی سناریو، بدون ِ پوشش ِ Case؛ ایرادهای preflight)', () => {
  const passed = e2e.e2eSummary(task('review', {
    ...base, phase: 'finished', outcome: 'passed', buildNumber: 7,
    tests: { issue: null, smoke: GREEN }, suite: { commit: SUITE_SHA, file: SUITE_FILE, tests: GREEN, problems: [] }
  }));
  const rows = Object.fromEntries(passed.rows.map(r => [r.label, r.value]));
  assert.equal(rows['سناریوی تستر'], SUITE_FILE);
  assert.equal(rows['نسخه‌ی مخزن ِ سناریوها'], SUITE_SHA.slice(0, 12));
  assert.equal(rows['تست ِ تستر'], '1 سبز');
  assert.ok(!('Caseهای e2e' in rows), 'در این حالت پوشش در سطح ِ فایل است');
  assert.deepEqual(passed.missingCases, []);

  const problems = ['hard-coded address http://localhost:8000: the test would not run against the deployed site'];
  const rejected = e2e.e2eSummary(task('blocked', {
    ...base, phase: 'finished', outcome: 'awaiting-test', buildNumber: 7,
    failure: { stage: 'suite-preflight', kind: 'suite', reason: 'preflight' },
    suite: { commit: SUITE_SHA, file: SUITE_FILE, tests: null, problems }
  }, { kind: 'awaiting-test', stage: 'e2e', reason: 'preflight', detail: 'x' }));
  assert.deepEqual(rejected.problems, problems);
  assert.equal(Object.fromEntries(rejected.rows.map(r => [r.label, r.value]))['شکست'], 'سناریو — مرحله‌ی suite-preflight (preflight)');
});

test('بخش ِ جزئیات: شکست (عنوان ِ تست‌ها، Caseهای بی‌تست، خطای کلاینت)، تسک ِ معاف، و نبودن ِ داده', () => {
  const failed = e2e.e2eSummary(task('implementing', {
    ...base, phase: 'finished', outcome: 'failed', buildNumber: 7, clientError: null,
    failure: { stage: 'coverage', kind: 'test', reason: 'missing-cases' },
    failed: ['TC-3 @issue-4302 @AC-2 delete record'], cases: { total: 2, covered: ['TC-2'], missing: ['TC-3'] }
  }));
  assert.deepEqual(failed.failed, ['TC-3 @issue-4302 @AC-2 delete record']);
  assert.deepEqual(failed.missingCases, ['TC-3']);

  const timeout = e2e.e2eSummary(task('blocked', { ...base, phase: 'triggered', outcome: null, buildNumber: 7, clientError: 'timeout: timed out waiting for build 7' }, { kind: 'environment', stage: 'e2e' }));
  assert.equal(timeout.clientError, 'timeout: timed out waiting for build 7');
  assert.equal(timeout.rows[0].value, 'در حال اجرا روی Jenkins');

  const skipped = e2e.e2eSummary(task('review', { required: false, skipReason: 'no-e2e-cases' }));
  assert.equal(skipped.required, false);
  assert.deepEqual(skipped.rows, [{ label: 'از TESTING رد شد', value: 'tests.md هیچ Case ِ e2e ندارد' }]);
  assert.equal(e2e.skipReasonLabel('some-future-reason'), 'some-future-reason');

  assert.equal(e2e.e2eSummary(task('review', null)), null);
  assert.equal(e2e.e2eSummary(task('review', undefined)), null);
  assert.equal(e2e.e2eSummary(null), null);
});

test('برد: ستون ِ «تست» برای state ِ testing هست و «منتظر ِ تستر» برچسب دارد (نه «ناشناخته»)', () => {
  const component = read('../../client/src/app/app.component.ts');
  assert.match(component, /\{ title: 'تست', states: \['testing'\] \}/);
  const lanes = component.slice(component.indexOf('const LANES'), component.indexOf('] as const;'));
  assert.ok(lanes.indexOf("'implementing'") < lanes.indexOf("'testing'") && lanes.indexOf("'testing'") < lanes.indexOf("'review'"), 'بین ِ پیاده‌سازی و بازبینی');
  assert.match(component, /'awaiting-test': \{ label: 'منتظر ِ تستر'/);
  // فهرست ِ «متوقف»: دلیل ِ انتظار و «مرحله‌ی تست» کنار ِ برچسب می‌آید
  assert.match(component, /if \(isAwaitingTest\(t\)\) return `\$\{label\} — \$\{awaitingTestReasonLabel\(t\.blocker\?\.reason\)\}`/);
  assert.match(component, /isE2eBlocker\(t\) \? `\$\{label\} \(مرحله‌ی تست\)` : label/);
  assert.equal(e2e.isE2eBlocker({ state: 'blocked', blocker: { kind: 'environment', stage: 'e2e' } }), true);
  assert.equal(e2e.isE2eBlocker({ state: 'blocked', blocker: { kind: 'environment', stage: 'install' } }), false);
  const html = read('../../client/src/app/app.component.html');
  assert.match(html, /e2eBadge\(t\) as eb/);
  assert.match(html, /<ba-task-e2e \[task\]="t"><\/ba-task-e2e>/);
  assert.equal(e2e.TESTING_STATE, 'testing');
});
