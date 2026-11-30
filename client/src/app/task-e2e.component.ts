import { Component, computed, input } from '@angular/core';
import { Task } from './models';
import { awaitingTestView, e2eBadge, e2eSummary } from './task-e2e';

/**
 * مرحله‌ی TESTING ِ Manager (TOOLING-062/063) در جزئیات ِ تسک: کارت ِ «منتظر ِ تستر» و بخش ِ «تست ِ E2E».
 * فقط نمایش است؛ همه‌ی مقدارها از `task.e2e` و `task.blocker` می‌آیند (منطق: task-e2e.ts). رفع ِ blocker همان دکمه‌ی ِ «عملیات» است
 * و از `actions.unblock` ِ Manager اجازه می‌گیرد، نه از این‌جا.
 */
@Component({
  selector: 'ba-task-e2e',
  standalone: true,
  template: `
    @if (awaiting(); as a) {
      <div class="conflict-card blocker-card needs-human-card awaiting-test-card">
        <b>⏳ {{ a.title }} — {{ a.reason }} (خطای کد یا محیط نیست)</b>
        @if (a.detail) { <p class="nh-text">{{ a.detail }}</p> }
        <small>{{ a.guide }}</small>
      </div>
    }
    @if (summary(); as s) {
      <section class="detail-section e2e-section">
        <div class="section-head">
          <div><h3>تست ِ E2E</h3><p>مرحله‌ی TESTING روی سرور تست · فقط‌خواندنی</p></div>
          @if (badge(); as b) { <span class="task-badge e2e" [class]="'task-badge e2e e2e-' + b.tone" [title]="b.title">{{ b.text }}</span> }
        </div>
        <dl class="e2e-rows">
          @for (r of s.rows; track r.label) {
            <div><dt>{{ r.label }}</dt><dd [attr.dir]="r.ltr ? 'ltr' : null">{{ r.value }}</dd></div>
          }
        </dl>
        @if (s.buildUrl) {
          <a class="e2e-build" [href]="s.buildUrl" target="_blank" rel="noopener noreferrer">{{ s.buildLabel || 'اجرای Jenkins' }} ↗</a>
        }
        @if (s.problems.length) {
          <div class="e2e-list"><small>ایراد ِ سناریوی تستر (پیش از اجرا):</small><ul dir="ltr">@for (p of s.problems; track p) { <li>{{ p }}</li> }</ul></div>
        }
        @if (s.failed.length) {
          <div class="e2e-list bad"><small>تست‌های شکست‌خورده:</small><ul dir="ltr">@for (f of s.failed; track f) { <li>{{ f }}</li> }</ul></div>
        }
        @if (s.missingCases.length) {
          <div class="e2e-list bad"><small>Caseهای e2e ِ بدون ِ تست ِ سبز:</small> <code dir="ltr">{{ s.missingCases.join('، ') }}</code></div>
        }
        @if (s.flaky.length) {
          <div class="e2e-list"><small>ناپایدار (با retry سبز شدند):</small><ul dir="ltr">@for (f of s.flaky; track f) { <li>{{ f }}</li> }</ul></div>
        }
        @if (s.clientError) { <pre class="logs tail-block" dir="ltr">{{ s.clientError }}</pre> }
      </section>
    }
  `
})
export class TaskE2eComponent {
  readonly task = input.required<Task>();
  readonly awaiting = computed(() => awaitingTestView(this.task()));
  readonly summary = computed(() => e2eSummary(this.task()));
  readonly badge = computed(() => e2eBadge(this.task()));
}
