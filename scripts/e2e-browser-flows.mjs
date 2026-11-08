#!/usr/bin/env node
/**
 * Real-Browser Automated E2E Tests (Playwright Chromium)
 * Covers the 3 core user flows as a real user clicking in the browser:
 *   1. Login & Role Selection (/dang-nhap)
 *   2. Flashcard SRS Study & Mistake Notebook (/flashcard)
 *   3. Homework Completion & Grading Submission (/bai-tap)
 * Plus verification of Browser Error Reporting (POST /api/client-errors) and zero runtime page errors.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    return require('/usr/local/share/bun-global/node_modules/playwright');
  }
}

async function isServerHealthy(url) {
  try {
    const res = await fetch(`${url}/healthz`);
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureServerRunning() {
  if (await isServerHealthy(BASE_URL)) {
    return { stop: async () => {} };
  }

  console.log(`[E2E] Starting local server at ${BASE_URL}...`);
  const child = spawn('npx', ['tsx', 'server.ts'], {
    stdio: 'pipe',
    env: { ...process.env, PORT: '3000' },
  });

  const start = Date.now();
  while (Date.now() - start < 25_000) {
    if (await isServerHealthy(BASE_URL)) {
      return {
        stop: async () => {
          child.kill('SIGTERM');
        },
      };
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  child.kill('SIGTERM');
  throw new Error(`Timed out waiting for server at ${BASE_URL}/healthz`);
}

async function runE2EFlows() {
  const serverHandle = await ensureServerRunning();
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err));
    });

    // =========================================================================
    // FLOW 1: Đăng nhập & Chọn vai trò (/dang-nhap)
    // =========================================================================
    console.log('1/4 [E2E] Kiểm tra luồng Đăng nhập & Chọn vai trò (/dang-nhap)...');
    await page.goto(`${BASE_URL}/dang-nhap`, { waitUntil: 'domcontentloaded' });

    const authHeading = page.locator('#auth-modal-title');
    await authHeading.waitFor({ state: 'visible', timeout: 10_000 });
    assert.equal((await authHeading.textContent())?.trim(), 'Đăng nhập');

    // Test form validation when student code is empty
    const studentCodeInput = page.locator('#student-code-input');
    await studentCodeInput.fill('');
    await page.locator('button[type="submit"]').click();

    const validationAlert = page.locator('[role="alert"]').first();
    await validationAlert.waitFor({ state: 'visible', timeout: 5_000 });
    const alertText = (await validationAlert.textContent()) || '';
    assert.equal(
      alertText.includes('Mã học sinh'),
      true,
      `Expected student code validation message, got: ${alertText}`
    );

    // Activate Demo Student mode ("Học viên mẫu")
    const demoStudentBtn = page.getByTestId('demo-mode-student-btn');
    await demoStudentBtn.click();

    const demoModeState = await page.evaluate(() => ({
      mode: localStorage.getItem('hanu_classroom_data_mode_v1'),
      activeStudentId: localStorage.getItem('hanu_active_student_id_v1'),
    }));
    assert.equal(demoModeState.mode, 'demo');
    assert.equal(demoModeState.activeStudentId, 'HV-001');
    console.log('   ✓ Đăng nhập chế độ Học viên mẫu (HV-001) thành công.');

    // =========================================================================
    // FLOW 2: Học Flashcard SRS & Sổ từ hay quên (/flashcard)
    // =========================================================================
    console.log('2/4 [E2E] Kiểm tra luồng Học Flashcard SRS (/flashcard)...');
    await page.goto(`${BASE_URL}/flashcard`, { waitUntil: 'domcontentloaded' });

    const flashcardWorkspace = page.getByTestId('student-srs-flashcard-workspace');
    await flashcardWorkspace.waitFor({ state: 'visible', timeout: 10_000 });

    const flipBtn = page.getByTestId('flashcard-flip-toggle-btn');
    assert.equal(await flipBtn.getAttribute('aria-pressed'), 'false');

    const initialMistakeText = (await page.getByTestId('mistake-notebook-count').textContent()) || '0';
    const initialMistakeCount = Number.parseInt(initialMistakeText, 10) || 0;

    // Flip the flashcard to view Pinyin + Vietnamese meaning
    await flipBtn.click();
    assert.equal(await flipBtn.getAttribute('aria-pressed'), 'true');

    // Rate card as "Quên" (srs-rate-again-btn) and verify Mistake Notebook updates
    await page.getByTestId('srs-rate-again-btn').click();
    const updatedMistakeText = (await page.getByTestId('mistake-notebook-count').textContent()) || '0';
    const updatedMistakeCount = Number.parseInt(updatedMistakeText, 10) || 0;
    assert.equal(
      updatedMistakeCount >= initialMistakeCount && updatedMistakeCount >= 1,
      true,
      `Expected mistake notebook count >= ${initialMistakeCount}, got '${updatedMistakeText}'`
    );

    // Rate next card as "Nhớ" (srs-rate-good-btn)
    await page.getByTestId('srs-rate-good-btn').click();
    console.log('   ✓ Lật thẻ Flashcard & chấm mức độ nhớ SRS thành công.');

    // =========================================================================
    // FLOW 3: Làm & Nộp bài tập (/bai-tap)
    // =========================================================================
    console.log('3/4 [E2E] Kiểm tra luồng Làm & Nộp bài tập (/bai-tap)...');
    await page.goto(`${BASE_URL}/bai-tap`, { waitUntil: 'domcontentloaded' });

    const topSummaryCard = page.getByTestId('student-roster-selector-bar');
    await topSummaryCard.waitFor({ state: 'visible', timeout: 10_000 });

    // Fill first essay textarea in Part C so the submission includes real student input
    const firstTextarea = page.locator('textarea').first();
    if ((await firstTextarea.count()) > 0) {
      await firstTextarea.fill('我每天都努力学习汉语，因为我想去中国留学。');
    }

    const submitBtn = page.getByTestId('submit-student-assignment-btn');
    await submitBtn.waitFor({ state: 'visible', timeout: 5_000 });
    await submitBtn.click();

    const scoreBanner = page.getByTestId('ai-grading-scorecard');
    await scoreBanner.waitFor({ state: 'visible', timeout: 10_000 });

    const totalScoreText = (await page.getByTestId('submitted-total-score').textContent()) || '';
    assert.match(
      totalScoreText.trim(),
      /^\d+\s*\/\s*100$/,
      `Expected graded score in format XX / 100, got: ${totalScoreText}`
    );
    console.log(`   ✓ Nộp bài tập & chấm điểm thành công (Điểm đạt: ${totalScoreText.trim()}).`);

    // =========================================================================
    // FLOW 4: Kiểm tra Ghi lỗi trình duyệt (POST /api/client-errors) & 0 lỗi runtime
    // =========================================================================
    console.log('4/4 [E2E] Kiểm tra API ghi lỗi trình duyệt (/api/client-errors)...');
    const telemetryStatus = await page.evaluate(async () => {
      const res = await fetch('/api/client-errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'E2ESyntheticCheck',
          message: 'Synthetic browser error check from Playwright E2E',
          route: '/bai-tap',
          source: 'manual',
        }),
      });
      return res.status;
    });
    assert.equal(telemetryStatus, 202);
    assert.deepEqual(
      pageErrors,
      [],
      `Expected zero uncaught browser page errors across E2E flows, found: ${pageErrors.join('; ')}`
    );
    console.log('   ✓ API ghi lỗi trình duyệt trả về HTTP 202 & không có lỗi runtime nào.');
    console.log('✅ Tất cả 4 bài kiểm thử E2E trên trình duyệt thật (Chromium) đều PASS!');
  } finally {
    await browser.close();
    await serverHandle.stop();
  }
}

runE2EFlows().catch((err) => {
  console.error('❌ E2E Browser Test Failed:', err);
  process.exit(1);
});
