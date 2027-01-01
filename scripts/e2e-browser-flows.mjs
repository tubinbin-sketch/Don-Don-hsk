#!/usr/bin/env node
/**
 * Real-Browser Automated E2E Tests (Playwright Chromium)
 * Covers the core user flows as a real user clicking in the browser:
 *   1. Login form validation, no demo entry (/dang-nhap)
 *   2. Flashcard SRS Study & Mistake Notebook (/flashcard)
 *   3. Homework: empty until assigned, then complete & grade (/bai-tap)
 *   4. Header search (pages, passages, lesson words), dictionary search (/tu-dien) and the Shadowing reading library (/shadowing)
 *   5. Lesson: character pop-up, insight tabs, writing modes, shortcuts, Học từ ⇄ Viết chữ tabs (/hoc, /viet-chu)
 *   6. Reading, contextual dictionary lookup and comprehension checks (/doc)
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
    // Không có trong node_modules: thử các thư mục cài toàn cục quen thuộc (Bun, Node, PLAYWRIGHT_PATH).
    const candidates = [
      process.env.PLAYWRIGHT_PATH,
      '/usr/local/share/bun-global/node_modules/playwright',
      '/opt/node-tools/node_modules/playwright',
    ].filter(Boolean);
    try {
      const { execSync } = require('node:child_process');
      candidates.push(`${execSync('npm root -g').toString().trim()}/playwright`);
    } catch {}
    for (const c of candidates) {
      try { return require(c); } catch {}
    }
    throw new Error('Không tìm thấy playwright. Cài bằng `bun add -d playwright` hoặc đặt PLAYWRIGHT_PATH.');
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
  // Own process group so the whole npx → tsx → node tree can be stopped.
  const child = spawn('npx', ['tsx', 'server.ts'], {
    stdio: 'ignore',
    detached: true,
    env: { ...process.env, PORT: '3000', DISABLE_EXTERNAL_LOOKUPS: '1' },
  });
  const stopTree = () => {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  };

  const start = Date.now();
  while (Date.now() - start < 25_000) {
    if (await isServerHealthy(BASE_URL)) {
      return {
        stop: async () => stopTree(),
      };
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  stopTree();
  throw new Error(`Timed out waiting for server at ${BASE_URL}/healthz`);
}

// Exercise actual pointer input on the same reference paths as the writing board.
async function traceCharacter(page, board, char, checkPosition) {
  const { medians } = require('hanzi-writer-data/' + char + '.json');
  const canvas = board.getByTestId('inline-mizige-canvas');
  await board.locator('svg[aria-label*="' + char + '"]').waitFor();
  await board.getByTestId('writing-mode-trace').click();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  if (checkPosition) await checkPosition(canvas);
  for (const [i, points] of medians.entries()) {
    const rect = await canvas.boundingBox();
    for (const [j, [x, y]] of points.entries()) {
      await page.mouse.move(rect.x + x * rect.width / 1024, rect.y + (900 - y) * rect.height / 1024, { steps: j ? 2 : 1 });
      if (!j) await page.mouse.down();
    }
    await page.mouse.up();
    await board.getByTestId('inline-stroke-counter').filter({ hasText: new RegExp('^' + (i + 1) + '/') }).waitFor();
  }
}

async function runE2EFlows() {
  const serverHandle = await ensureServerRunning();
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    // A fake microphone so the Shadowing recorder and level meter run in CI.
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('console', message => {
      if (message.type() === 'error' && /Cannot update a component.*while rendering a different component/i.test(message.text())) {
        pageErrors.push(message.text());
      }
    });
    page.on('pageerror', (err) => {
      // Lỗi nội bộ của script nhúng YouTube (www-widgetapi tải từ youtube.com/ytimg.com) không phải lỗi app.
      const stack = String(err.stack || '');
      // isExternalMethodAvailable: hàm nội bộ của widgetapi, ném lỗi khi player bị gỡ trước lúc sẵn sàng; stack khi đó không có domain YouTube.
      const isYouTubeInternal = /youtube\.com|ytimg\.com|www-widgetapi/.test(stack) && !stack.includes(BASE_URL);
      if (isYouTubeInternal || /isExternalMethodAvailable/.test(err.message || '')) {
        console.warn(`   ⚠ Bỏ qua lỗi script YouTube bên thứ ba: ${err.message}`);
        return;
      }
      console.error('   ✗ Lỗi trang:', stack || err.message);
      pageErrors.push(err.message || String(err));
    });

    // =========================================================================
    // FLOW 1: Đăng nhập & Chọn vai trò (/dang-nhap)
    // =========================================================================
    console.log('1/4 [E2E] Kiểm tra luồng Đăng nhập & Chọn vai trò (/dang-nhap)...');
    await page.goto(`${BASE_URL}/dang-nhap`, { waitUntil: 'domcontentloaded' });

    const authHeading = page.locator('#auth-modal-title');
    await authHeading.waitFor({ state: 'visible', timeout: 10_000 });
    assert.equal((await authHeading.textContent())?.trim(), 'Chào mừng bạn quay lại');

    // Đăng nhập email: bỏ trống thì báo lỗi ngay, không gọi máy chủ.
    await page.getByTestId('auth-submit-btn').click();
    const emailAlert = page.locator('[role="alert"]').first();
    await emailAlert.waitFor({ state: 'visible', timeout: 5_000 });
    assert.match((await emailAlert.textContent()) || '', /email và mật khẩu/);
    await page.getByTestId('auth-tab-register').click();
    assert.equal((await authHeading.textContent())?.trim(), 'Bắt đầu học tiếng Trung');
    await page.getByTestId('auth-tab-login').click();

    // Vào lớp bằng mã: chọn lối "Vào lớp" ngang hàng ở đầu thẻ rồi để trống mã học sinh.
    await page.getByTestId('auth-entry-class').click();
    const studentCodeInput = page.locator('#student-code-input');
    await studentCodeInput.fill('');
    await studentCodeInput.press('Enter');

    const validationAlert = page.locator('[role="alert"]').first();
    await validationAlert.waitFor({ state: 'visible', timeout: 5_000 });
    const alertText = (await validationAlert.textContent()) || '';
    assert.equal(
      /Mã lớp|Mã học sinh/.test(alertText),
      true,
      `Expected class/student code validation message, got: ${alertText}`
    );

    await page.locator('#join-code-input[aria-invalid=true]:focus').waitFor();
    await page.locator('#join-code-input').fill('TEST01');
    await studentCodeInput.fill('AB');
    await studentCodeInput.press('Enter');
    await page.locator('#student-code-input[aria-invalid=true]:focus').waitFor();
    assert.match(await validationAlert.innerText(), /Mã học sinh.*6 ký tự/);
    await page.locator('#join-code-input').fill('A'.repeat(33));
    await studentCodeInput.press('Enter');
    await page.locator('#join-code-input[aria-invalid=true]:focus').waitFor();
    assert.match(await validationAlert.innerText(), /Mã lớp.*32 ký tự/);
    await page.locator('#join-code-input').fill('A'.repeat(32));
    await studentCodeInput.fill('B'.repeat(41));
    await page.getByRole('button', { name: 'Vào lớp bằng Google' }).click();
    await page.locator('#student-code-input[aria-invalid=true]:focus').waitFor();
    assert.match(await validationAlert.innerText(), /Mã học sinh.*40 ký tự/);

    // Demo mode was removed: no "sample student" entry and no demo data in storage.
    assert.equal(await page.getByTestId('demo-mode-student-btn').count(), 0);
    const storedMode = await page.evaluate(() => localStorage.getItem('hanu_classroom_data_mode_v1'));
    assert.notEqual(storedMode, 'demo');
    console.log('   ✓ Form đăng nhập kiểm tra mã lớp, không còn chế độ demo.');

    // Guests can use the dictionary, but a free-form question must never show the active slide as an AI reply.
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('navbar-open-binbin-btn').click();
    const stream = page.getByTestId('binbin-message-stream');
    const chatInput = page.getByTestId('binbin-chat-input');
    await chatInput.fill('交通');
    await page.getByTestId('binbin-send-btn').click();
    await stream.getByTestId('binbin-actionable-bar').nth(1).waitFor();
    await chatInput.fill('Phân biệt 以前 và 以后 bằng hai câu ví dụ về giờ học, kèm pinyin và nghĩa tiếng Việt.');
    await page.getByTestId('binbin-send-btn').click();
    const notice = stream.getByTestId('binbin-ai-error-banner');
    await notice.waitFor();
    assert.equal(await stream.getByTestId('binbin-actionable-bar').count(), 2);
    assert.equal(await notice.getByTestId('binbin-retry-ai-btn').count(), 0);
    await notice.getByRole('link', { name: 'Đăng nhập' }).click();
    await authHeading.waitFor({ state: 'visible' });
    await page.goto(`${BASE_URL}/dang-nhap#vao-lop`, { waitUntil: 'domcontentloaded' });
    await page.locator('#join-code-input').waitFor({ state: 'visible' });
    console.log('   ✓ Trợ giảng cho khách tra từ, hướng dẫn đăng nhập và mở đúng biểu mẫu vào lớp.');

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

    assert.equal(initialMistakeCount, 0, 'A new learner has no mistakes');
    assert.equal(await page.getByTestId('flashcard-front-hanzi').innerText(), '水');

    const prompts = flashcardWorkspace.getByRole('group', { name: 'Mặt trước của thẻ' });
    await prompts.getByText('Nghĩa Việt').click();
    assert.match(await page.getByTestId('flashcard-front').innerText(), /nước/i);
    await prompts.getByText('Nghe').click();
    await page.getByRole('button', { name: 'Nghe từ cần đoán' }).waitFor();
    assert.equal(await page.getByTestId('flashcard-front-hanzi').count(), 0);
    await prompts.getByText('Chữ Hán').click();

    // Flip the flashcard to view Pinyin + Vietnamese meaning
    await flipBtn.click();
    assert.equal(await flipBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByTestId('flashcard-front').getAttribute('aria-hidden'), 'true');
    const back = page.getByTestId('flashcard-back');
    assert.equal(await back.getAttribute('aria-hidden'), 'false');
    // The back becomes accessible before the animated card has finished rotating.
    await back.evaluate(async face => {
      const turn = face.closest('.review-turn');
      await Promise.all((turn?.getAnimations() ?? []).map(animation => animation.finished.catch(() => {})));
    });
    await back.getByTestId('open-word-model').click();
    const viewer = page.locator('dialog.model-dialog');
    await viewer.locator('.toy-objects[data-model="water"]').waitFor();
    assert.equal(await viewer.locator('select option').count(), 110);
    assert.equal(await viewer.locator('optgroup[label="Trái cây"] option').count(), 10);
    await viewer.getByRole('button', { name: 'Vật mẫu tiếp theo' }).click();
    assert.notEqual(await viewer.locator('.toy[data-model]').getAttribute('data-model'), 'water');
    await viewer.getByTestId('model-quiz-start').click();
    assert.equal(await viewer.locator('.model-quiz-choices button').count(), 4);
    await viewer.getByTestId('model-quiz-back').click();
    await page.keyboard.press('3');
    await page.keyboard.press('Escape');
    await viewer.waitFor({ state: 'detached' });
    assert.equal(await flipBtn.getAttribute('aria-pressed'), 'true', '3D controls must not grade the card');

    await page.getByTestId('flashcard-speak-btn').click();

    // Self-study must never edit a classroom student's mistake list.
    const rosterKey = 'hanu_classroom_students_roster_v2';
    const rosterBefore = await page.evaluate(key => localStorage.getItem(key), rosterKey);
    const untouched = JSON.stringify([{ id: 'fixture', name: 'Fixture', reviewWords: ['好'] }]);
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [rosterKey, untouched]);
    // Rate card as "Quên" (srs-rate-again-btn) and verify Mistake Notebook updates
    await page.getByTestId('srs-rate-again-btn').click();
    const updatedMistakeText = (await page.getByTestId('mistake-notebook-count').textContent()) || '0';
    const updatedMistakeCount = Number.parseInt(updatedMistakeText, 10) || 0;
    assert.equal(
      updatedMistakeCount >= initialMistakeCount && updatedMistakeCount >= 1,
      true,
      `Expected mistake notebook count >= ${initialMistakeCount}, got '${updatedMistakeText}'`
    );

    assert.equal(await page.evaluate(key => localStorage.getItem(key), rosterKey), untouched);
    await page.evaluate(([key, value]) => value == null ? localStorage.removeItem(key) : localStorage.setItem(key, value),
      [rosterKey, rosterBefore]);

    // Rate next card as "Nhớ" (srs-rate-good-btn): flip first, the grades appear on the back
    assert.equal(await flipBtn.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('Space');
    assert.equal(await flipBtn.getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('3');
    await page.getByTestId('srs-session-counter').waitFor({ state: 'visible' });
    const learnedTea = () => page.evaluate(() =>
      JSON.parse(localStorage.getItem('hanu_learned_slide_ids_v1') || '[]').includes('intro-茶'));
    assert.equal(await learnedTea(), true);
    await page.getByTestId('flashcard-undo-btn').first().click();
    await page.getByTestId('flashcard-front-hanzi').waitFor({ state: 'visible' });
    assert.equal(await learnedTea(), false);
    console.log('   ✓ Lật thẻ Flashcard & chấm mức độ nhớ SRS thành công.');

    // =========================================================================
    // FLOW 3: Làm & Nộp bài tập (/bai-tap)
    // =========================================================================
    console.log('3/4 [E2E] Kiểm tra luồng Làm & Nộp bài tập (/bai-tap)...');
    await page.goto(`${BASE_URL}/bai-tap`, { waitUntil: 'domcontentloaded' });

    // No assignment yet: the page shows the clean teacher-only empty state and CTA to /luyen-tap.
    await page.getByTestId('empty-teacher-assignment-state').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('empty-assignment-practice-btn').click();
    await page.waitForURL((url) => url.pathname.startsWith('/luyen-tap'), { timeout: 10_000 });
    console.log('   ✓ Trạng thái trống Bài tập được giao + chuyển sang /luyen-tap hoạt động đúng.');
    await page.goto(`${BASE_URL}/bai-tap`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('empty-teacher-assignment-state').waitFor({ state: 'visible', timeout: 10_000 });

    // A teacher assignment arrives (stored the same way the class sync stores it).
    await page.evaluate(() => {
      localStorage.setItem(
        'hanu_active_assignment_v2',
        JSON.stringify({
          id: 'assign-e2e',
          fileName: 'e2e.txt',
          fileType: 'pasted',
          sessionNumber: 0,
          sessionTitle: 'Bài kiểm thử E2E',
          uploadedAt: new Date().toISOString(),
          dueDate: '',
          teacherName: 'Giáo viên',
          multipleChoiceList: [
            {
              id: 'mc-1',
              type: 'fill-blank',
              targetWord: '温暖',
              question: '春天来了，阳光非常____。',
              options: [
                { key: 'A', label: '温暖', isCorrect: true },
                { key: 'B', label: '空调', isCorrect: false },
              ],
              explanation: '',
            },
          ],
          sentenceOrderingList: [],
          essayList: [
            {
              id: 'es-1',
              targetWord: '学习',
              pinyin: '',
              meaning: 'học',
              suggestedPrompt: '',
              sampleSentence: '',
              samplePinyin: '',
              sampleTranslation: '',
            },
          ],
        })
      );
    });
    await page.reload({ waitUntil: 'domcontentloaded' });

    const topSummaryCard = page.getByTestId('student-roster-selector-bar');
    await topSummaryCard.waitFor({ state: 'visible', timeout: 10_000 });

    // Fill first essay textarea in Part C so the submission includes real student input
    await page.getByRole('radio', { name: 'Đáp án A: 温暖' }).click();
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

    // Ô tìm chung trên thanh trên cùng: trang, bài đọc, từ trong bài học, Enter = tra từ điển.
    const quickSearch = page.getByTestId('header-quick-search');
    await quickSearch.waitFor({ state: 'visible', timeout: 5_000 });
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await page.getByTestId('floating-glass-dock').click({ position: { x: 8, y: 8 } });
    await page.keyboard.press('/');
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('data-testid') === 'header-quick-search',
      undefined,
      { timeout: 5_000 }
    );
    assert.equal(await quickSearch.evaluate((el) => el === document.activeElement), true);
    await quickSearch.fill('on tap');
    await page.getByTestId('header-quick-search-option-page-flashcard').click();
    await page.waitForURL(/\/flashcard$/);
    await quickSearch.fill('静夜思');
    await page.getByTestId('header-quick-search-option-passage-tho-tinh-da-tu').click();
    await page.waitForURL(/\/shadowing\?bai=tho-tinh-da-tu$/);
    const openedPoem = (await page.getByTestId('shadowing-passage-note').textContent()) || '';
    assert.match(openedPoem, /李白/, `Expected the searched poem to open, got: ${openedPoem}`);
    await quickSearch.fill('wennuan');
    await page.locator('[data-testid^="header-quick-search-option-lesson-"]').first().click();
    await page.waitForURL(/\/hoc$/);
    await quickSearch.fill('ấm áp');
    await quickSearch.press('Enter');
    await page.waitForURL(/\/tu-dien\?q=/);
    console.log('   ✓ Ô tìm chung mở được trang, bài đọc, từ bài học và từ điển.');

    // Dictionary: search by pinyin without tone marks, open a word, add it to the deck.
    await page.goto(`${BASE_URL}/tu-dien`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('dictionary-search-input').waitFor({ state: 'visible', timeout: 10_000 });
    // The camera must have one clear destination, even after switching modes.
    const scanButton = page.getByTestId('dict-tool-ocr-btn');
    await scanButton.click();
    const scanPanel = page.getByTestId('dict-ocr-panel');
    await scanPanel.getByTestId('dict-ocr-demo-btn').click();
    await scanPanel.getByTestId('dict-ocr-result').waitFor();
    await scanPanel.getByRole('button', { name: 'Đồ vật', exact: true }).click();
    assert.equal(await scanPanel.getByTestId('dict-ocr-file-input').count(), 0);
    assert.equal(await scanPanel.locator('input[capture="environment"]').count(), 1);
    await scanPanel.getByRole('button', { name: 'Chữ Hán', exact: true }).click();
    assert.equal(await scanPanel.getByTestId('dict-ocr-result').count(), 0);
    await scanPanel.getByRole('button', { name: 'Đóng công cụ' }).click();
    assert.equal(await scanButton.evaluate(el => el === document.activeElement), true);
    await page.getByTestId('dictionary-search-input').fill('wen nuan');
    await page.getByTestId('dictionary-result-0').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('dictionary-result-0').click();
    await page.getByTestId('dictionary-word-detail').waitFor({ state: 'visible', timeout: 10_000 });
    const dictHanzi = (await page.getByTestId('dictionary-word-hanzi').textContent())?.trim();
    assert.equal(dictHanzi, '温暖', `Expected the dictionary to open 温暖, got: ${dictHanzi}`);
    const dictMeaning = (await page.getByTestId('dictionary-word-meaning').textContent())?.trim();
    assert.match(dictMeaning || '', /ấm/, `Expected a Vietnamese meaning, got: ${dictMeaning}`);
    // 温暖 is already in the starter deck, so the button reports that instead of adding again.
    const addBtn = page.getByTestId('dictionary-add-deck-btn');
    if (await addBtn.isEnabled()) {
      await addBtn.click();
      await page.getByTestId('dictionary-notice').waitFor({ state: 'visible', timeout: 5_000 });
    } else {
      const addLabel = (await addBtn.textContent()) || '';
      assert.match(addLabel, /Đã có trong bộ/, `Unexpected add-button state: ${addLabel}`);
    }
    assert.equal(await addBtn.isDisabled(), true);
    console.log(`   ✓ Tra từ: gõ pinyin không dấu ra ${dictHanzi}, nối thẳng sang danh sách học.`);

    // Character-specific practice must open the chosen occurrence and never credit a demo.
    const beforePractice = await page.evaluate(() => localStorage.getItem('hanu_writing_progress_v1'));
    const tabs = page.getByTestId('dict-detail-tabs');
    await tabs.getByRole('tab', { selected: true }).press('ArrowRight');
    const warm = page.getByTestId('dict-char-card-暖');
    await warm.waitFor();
    assert.equal(await warm.locator('h3 [lang|="zh-Latn"]').innerText(), 'nuǎn');
    const steps = warm.getByTestId('dict-order-暖');
    await steps.locator('summary').click();
    await steps.getByRole('img').nth(12).waitFor();
    assert.equal(await steps.getByRole('img').count(), 13);
    const write = warm.getByRole('button', { name: 'Viết chữ 暖' });
    await write.click();
    const writingDialog = page.getByTestId('stroke-writing-dialog');
    const writingGrid = writingDialog.getByTestId('inline-mizige-canvas');
    await writingGrid.waitFor();
    assert.match(await writingGrid.getAttribute('aria-label'), /暖.*13 nét/);
    assert.equal(await writingDialog.getByTestId('char-tab-暖').getAttribute('aria-pressed'), 'true');
    await writingDialog.getByTestId('writing-mode-memory').click();
    await writingDialog.getByTestId('flash-stroke-hint-btn').click();
    assert.equal(await writingGrid.getAttribute('data-mode'), 'memory');
    assert.equal(await page.evaluate(() => localStorage.getItem('hanu_writing_progress_v1')), beforePractice);
    await traceCharacter(page, writingDialog, '暖');
    assert.equal(await writingDialog.getByTestId('writing-practiced-badge').count(), 0);
    assert.ok(await writingDialog.getByTestId('writing-undo-stroke-btn').isDisabled());
    const nextMissing = writingDialog.getByTestId('writing-next-char-btn');
    assert.match(await nextMissing.innerText(), /温/);
    await nextMissing.click();
    await writingDialog.locator('svg[data-mode="demo"][aria-label*="温"]').waitFor();
    await page.keyboard.press('Escape');
    await writingDialog.waitFor({ state: 'hidden' });
    await page.getByTestId('dict-tab-hanzi').press('Home');
    await page.getByTestId('dict-tabpanel-vocab').waitFor();
    console.log('   ✓ Xem mẫu không cộng điểm, tô đủ 13 nét của 暖 rồi quay lại chữ 温 còn thiếu.');

    // Searching by Vietnamese meaning without diacritics also works.
    await page.getByTestId('dictionary-search-input').fill('hoc tap');
    await page.getByTestId('dictionary-result-0').waitFor({ state: 'visible', timeout: 10_000 });
    const byMeaning = (await page.getByTestId('dictionary-result-0').textContent()) || '';
    assert.match(byMeaning, /[\u3400-\u9fff]/, `Expected a Chinese word, got: ${byMeaning}`);
    console.log('   ✓ Tra từ bằng nghĩa tiếng Việt không dấu.');

    // One composer handles words, translation and all three video providers.
    const unifiedField = page.getByTestId('dictionary-search-input');
    for (const [query, expected] of [['ma3', '马 mǎ'], ['lǜ', '绿 lǜ']]) {
      await unifiedField.fill(query);
      await page.getByTestId('dictionary-result-listen-0')
        .and(page.getByRole('button', { name: 'Nghe phát âm ' + expected, exact: true })).waitFor();
    }
    console.log('   ✓ Tra theo số thanh và dấu, phân biệt u với ü.');
    assert.equal(await page.getByTestId('dict-mode-translate').count(), 0);
    await unifiedField.fill('我想喝茶。');
    const translation = page.getByTestId('dict-translator-result');
    await translation.waitFor();
    assert.match(await translation.innerText(), /Tôi muốn uống trà/);
    await page.getByRole('button', { name: 'Đảo chiều dịch' }).click();
    await translation.waitFor();
    assert.match(await translation.innerText(), /我想喝茶/);
    await page.getByTestId('lookup-switch').click();
    assert.equal(await translation.count(), 0);
    await unifiedField.fill('https://example.com/unknown');
    await page.getByRole('alert').filter({ hasText: 'YouTube' }).waitFor();
    assert.equal(await page.getByTestId('dict-translator-panel').count(), 0);

    await unifiedField.fill('我想喝茶。 https://v.douyin.com/iYE2EDemo/');
    assert.equal(await page.getByTestId('youtube-openquiz-hub').count(), 0);
    await unifiedField.press('Enter');
    const socialPlayer = page.getByTestId('openquiz-social-player-card');
    await socialPlayer.getByText(/Douyin/).waitFor();
    assert.equal(await page.getByTestId('openquiz-add-video-input').count(), 0);
    await page.getByTestId('lookup-translate-cue').click();
    await translation.waitFor();
    assert.match(await translation.innerText(), /Tôi muốn uống trà/);
    await page.getByRole('button', { name: 'Tra từng từ', exact: true }).click();
    await page.getByTestId('dict-translator-panel').locator('button:has(strong)').first().click();
    await page.getByTestId('dictionary-word-detail').waitFor();
    await page.getByTestId('lookup-return').click();
    await translation.waitFor();
    await page.getByTestId('lookup-return').click();
    await socialPlayer.getByText(/Douyin/).waitFor();
    await unifiedField.fill('我想喝茶。 https://www.xiaohongshu.com/explore/64c9fe553000000009012345');
    await page.getByTestId('lookup-submit').click();
    await socialPlayer.getByText(/Xiaohongshu/).waitFor();
    await unifiedField.fill('https://youtu.be/9bZkp7q19f0');
    await unifiedField.press('Enter');
    await page.getByTestId('openquiz-youtube-iframe').waitFor();
    assert.match(await page.getByTestId('openquiz-open-youtube').getAttribute('href'), /9bZkp7q19f0/);
    await unifiedField.fill('我想喝茶。'.repeat(55));
    await unifiedField.press('Enter');
    await page.getByTestId('paragraph-analyzer-result').waitFor();
    assert.equal(await page.getByTestId('paragraph-analyzer-input').count(), 0);
    await page.goto(`${BASE_URL}/tu-dien?dich=我想喝茶。`, { waitUntil: 'domcontentloaded' });
    await translation.waitFor();
    assert.equal(await unifiedField.inputValue(), '我想喝茶。');
    console.log('   ✓ Tra từ, dịch hai chiều, đoạn văn và liên kết video dùng chung một ô.');

    // Shadowing: sentences for the selected level, with listen & repeat controls.
    await page.goto(`${BASE_URL}/shadowing`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('shadowing-studio').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('shadowing-level-1').click();
    const hanziEl = page.getByTestId('shadowing-hanzi');
    const hanzi = ((await hanziEl.getAttribute('aria-label')) || (await hanziEl.textContent()) || '').trim();
    assert.match(hanzi, /[\u3400-\u9fff]/, `Expected a Chinese sentence, got: ${hanzi}`);
    await page.getByTestId('shadowing-play-btn').waitFor({ state: 'visible' });
    console.log(`   ✓ Shadowing HSK 1 hiển thị câu: ${hanzi}`);

    // Một chỗ chọn cách luyện: không còn bộ chọn 3 mức, nghe chay là một nút che chữ.
    assert.equal(await page.getByTestId('shadowing-3stage-selector').count(), 0);
    await page.getByTestId('shadowing-hide-text-btn').click();
    assert.equal(await page.getByTestId('shadowing-hide-text-btn').getAttribute('aria-pressed'), 'true');
    assert.match((await hanziEl.getAttribute('class')) || '', /blur-md/);

    // Syllable scoring with a deterministic transcript (the sentence itself).
    await page.evaluate((text) => {
      window.__HANU_MOCK_SPEECH_TRANSCRIPT = text;
      window.shadowingAwards = 0;
      window.addEventListener('hanu_daily_quests_updated', event => {
        if (event.detail?.type === 'shadowing') window.shadowingAwards++;
      });
    }, hanzi);
    await page.getByTestId('shadowing-record-btn').click();
    await page.getByTestId('shadowing-result').waitFor({ state: 'visible', timeout: 10_000 });
    assert.equal(await page.evaluate(() => window.shadowingAwards), 1, 'Mỗi lượt đọc chỉ được cộng nhiệm vụ một lần');
    const firstStatus = await page.getByTestId('shadowing-syl-0').getAttribute('data-status');
    assert.equal(firstStatus, 'good', `Expected the first syllable to be scored good, got ${firstStatus}`);
    // Có điểm thì chữ tự hiện để đối chiếu; chỉ còn một nút nghe lại ở cụm điều khiển.
    assert.doesNotMatch((await hanziEl.getAttribute('class')) || '', /blur-md/);
    assert.equal(await page.getByTestId('shadowing-compare-btn').count(), 0);
    assert.equal(await page.getByTestId('shadowing-dual-play-btn').count(), 0);
    await page.getByTestId('shadowing-hide-text-btn').click();
    await page.evaluate(() => {
      delete window.__HANU_MOCK_SPEECH_TRANSCRIPT;
    });
    console.log('   ✓ Shadowing chấm từng âm tiết và tô màu kết quả.');

    // Reading library: pick a Tang poem and jump from a character into the dictionary.
    await page.getByTestId('shadowing-mode-passage').click();
    await page.getByTestId('shadowing-tier-cao-cap').click();
    await page.getByTestId('shadowing-passage-tho-tinh-da-tu').click();
    const poemNote = (await page.getByTestId('shadowing-passage-note').textContent()) || '';
    assert.match(poemNote, /李白/, `Expected the poem note to credit the author, got: ${poemNote}`);
    const poemLine = (await page.getByTestId('shadowing-hanzi').getAttribute('aria-label')) || '';
    assert.match(poemLine, /[\u3400-\u9fff]/, `Expected a poem line, got: ${poemLine}`);
    await page.getByTestId('shadowing-char-0').click();
    await page.getByTestId('dictionary-word-detail').waitFor({ state: 'visible', timeout: 10_000 });
    console.log(`   ✓ Thơ Đường: ${poemLine} — bấm chữ mở thẳng từ điển.`);

    // Video & Shorts Hub (Trancy Theater Overlay + OpenQuiz Full-Video Transcript & Cloze Practice).
    await page.getByTestId('shadowing-mode-video').press('Enter');
    await page.waitForFunction(() => document.title.includes('Học qua video'), null, { timeout: 5_000 });
    await page.getByTestId('youtube-openquiz-hub').waitFor({ state: 'visible', timeout: 10_000 });
    // Use a curated Chinese lesson so anonymous E2E tests Theater Overlay + Cloze deterministically without calling paid AI.
    await page.getByTestId('openquiz-add-video-input').fill('https://youtu.be/9bZkp7q19f0');
    await page.getByTestId('openquiz-add-video-btn').click();
    await page.getByTestId('openquiz-youtube-iframe').waitFor({ state: 'visible', timeout: 10_000 });
    // Phụ đề không còn đè lên video: chỉ hiện ở khung câu bên dưới và cột bên phải.
    assert.equal(await page.getByTestId('openquiz-theater-subtitle-overlay').count(), 0);
    await page.getByTestId('openquiz-mode-dictation').click();
    await page.getByTestId('openquiz-dictation-workspace').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-cloze-card').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-dictation-input').fill('今天早上我去咖啡店买了一杯热美式咖啡');
    await page.getByTestId('openquiz-dictation-check-btn').click();
    await page.getByTestId('openquiz-dictation-result').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-mode-wordset').click();
    await page.getByTestId('openquiz-wordset-workspace').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-mode-shadowing').click();
    // Bản gọn: không còn nút ngẫu nhiên, đổi khung dọc, lặp A-B, AI phản xạ, và đã xóa nút "Màu thanh".
    assert.equal(await page.getByTestId('openquiz-lucky-btn').count(), 0);
    assert.equal(await page.getByTestId('openquiz-frame-shorts').count(), 0);
    assert.equal(await page.getByTestId('openquiz-mode-ai-speaking').count(), 0);
    assert.equal(await page.getByTestId('openquiz-layer-tone-colors').count(), 0);

    // Kiểm tra 4 nút bật/tắt phụ đề độc lập & đồng bộ giữa Overlay trên video, khung chính và danh sách bên phải: Chữ Hán · Pinyin · Tiếng Việt · Che phụ đề
    await page.getByTestId('openquiz-layer-han').click();
    assert.equal(await page.getByTestId('openquiz-layer-han').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.getByTestId('openquiz-cue-hanzi-0').count(), 0);
    assert.equal(await page.getByTestId('openquiz-word-hanzi-0').count(), 0);
    await page.getByTestId('openquiz-layer-han').click();
    assert.equal(await page.getByTestId('openquiz-layer-han').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByTestId('openquiz-cue-hanzi-0').count(), 1);
    assert.equal(await page.getByTestId('openquiz-word-hanzi-0').count(), 1);

    await page.getByTestId('openquiz-layer-viet').click();
    assert.equal(await page.getByTestId('openquiz-layer-viet').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.getByTestId('openquiz-active-cue-viet').count(), 0);
    assert.equal(await page.getByTestId('openquiz-cue-viet-0').count(), 0);
    await page.getByTestId('openquiz-layer-viet').click();
    assert.equal(await page.getByTestId('openquiz-layer-viet').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByTestId('openquiz-active-cue-viet').count(), 1);

    await page.getByTestId('openquiz-layer-mask').click();
    assert.equal(await page.getByTestId('openquiz-layer-mask').getAttribute('aria-pressed'), 'true');
    assert.match((await page.getByTestId('openquiz-active-cue-mask-box').getAttribute('class')) || '', /blur-md/);
    assert.match((await page.getByTestId('openquiz-cue-content-0').getAttribute('class')) || '', /blur-md/);
    await page.getByTestId('openquiz-layer-mask').click();

    // Bấm vào bất kỳ từ Hán nào ở cột phụ đề bên phải (hoặc trên video) để tra nghĩa + nghe phát âm + Lưu vào Flashcard (Trancy Word Lookup)
    const cueWord = page.getByTestId('openquiz-cue-word-0-0');
    assert.equal(await cueWord.evaluate(el => !!el.parentElement.closest('button, [role="button"]')), false);
    assert.equal(await page.getByTestId('openquiz-cue-play-0').evaluate(el => el.tagName), 'BUTTON');
    const hitArea = await cueWord.boundingBox();
    assert.ok(hitArea && hitArea.width >= 24 && hitArea.height >= 24);
    await cueWord.press('Enter');
    await page.getByTestId('dictionary-word-detail').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('dictionary-word-example').waitFor({ state: 'visible', timeout: 5_000 });
    const saveFlashcardBtnText = (await page.getByTestId('word-quick-flashcard-btn').textContent()) || '';
    assert.match(
      saveFlashcardBtnText,
      /Lưu Flashcard|Đã lưu/,
      `Expected Flashcard save button in word lookup popover, got: ${saveFlashcardBtnText}`
    );

    // Đề xuất theo chủ đề + cấp HSK + Làm mới đề xuất + Dán link đa nền tảng (Douyin / Xiaohongshu)
    await page.getByTestId('openquiz-topic-Travel').click();
    await page.getByTestId('openquiz-hsk-filter-2').click();
    await page.getByTestId('openquiz-refresh-recommendations-btn').click();
    await page.getByTestId('openquiz-add-video-input').fill(
      '7.43 复制打开抖音，看看【今天去上海喝咖啡太开心了！我们一起练习汉语口语吧！】 https://v.douyin.com/iYE2EDemo/'
    );
    await page.getByTestId('openquiz-add-video-btn').click();
    await page.getByTestId('openquiz-social-player-card').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('openquiz-cue-item-0').waitFor({ state: 'visible', timeout: 5_000 });
    const firstCueHanzi = ((await page.getByTestId('openquiz-cue-hanzi-0').textContent()) || '').trim();
    assert.equal(
      /前奏轻轻响起|音乐没有国界|注意歌词里的连读/.test(firstCueHanzi),
      false,
      `Expected no fake template lyrics, got: ${firstCueHanzi}`
    );
    await page.getByTestId('openquiz-custom-transcript-btn').click();
    await page.getByTestId('openquiz-custom-transcript-drawer').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-custom-transcript-textarea').fill(
      '这段视频的主题是华语音乐，音乐让我觉得很快乐。\nCó ai hẹn hò cùng em chưa?'
    );
    // Nghĩa tiếng Việt chỉ có sau khi /api/ai/generate-video-script trả về (chạy nền sau khi bấm).
    // Trên CI không có khóa AI, server thử lần lượt các nhà cung cấp rồi mới dùng bản dự phòng nên có thể quá 30s.
    const videoScriptResponse = page.waitForResponse(
      (res) => res.url().includes('/api/ai/generate-video-script') && res.request().method() === 'POST',
      { timeout: 120_000 }
    );
    await page.getByTestId('openquiz-apply-custom-transcript-btn').click();
    const videoScriptRes = await videoScriptResponse;
    assert.ok(videoScriptRes.ok(), `Expected generate-video-script to succeed, got HTTP ${videoScriptRes.status()}`);

    // Kiểm tra Pinyin đầy đủ 100% theo ngữ cảnh (音乐 -> yīn yuè, 快乐 -> kuài lè) & dịch lời bài hát tiếng Việt ("Có ai hẹn hò cùng em chưa?" -> "有人和你约会了吗？")
    const allRightPinyin = (
      await page.locator('[data-testid^="openquiz-cue-pinyin-"]').allTextContents()
    )
      .join(' ')
      .toLowerCase();
    assert.match(allRightPinyin, /yīn\s*yuè/, `Expected 音乐 -> yīn yuè in right transcript column, got: ${allRightPinyin}`);
    assert.match(allRightPinyin, /kuài\s*lè/, `Expected 快乐 -> kuài lè in right transcript column, got: ${allRightPinyin}`);
    const allRightHanzi = (
      await page.locator('[data-testid^="openquiz-cue-hanzi-"]').allTextContents()
    )
      .join(' ')
      .trim();
    assert.match(allRightHanzi, /有人和你约会了吗/, `Expected translated Chinese lyric 有人和你约会了吗？, got: ${allRightHanzi}`);
    const mainViet = ((await page.getByTestId('openquiz-active-cue-viet').textContent()) || '').trim();
    // Không có khóa AI (CI), câu tiếng Trung chỉ có bản dịch ghép từng từ nên UI cố ý để trống; chỉ cần ít nhất một câu có nghĩa thật.
    const firstVietCue = page.locator('[data-testid^="openquiz-cue-viet-"]').first();
    await firstVietCue.waitFor({ state: 'attached', timeout: 10_000 });
    const rightViet = ((await firstVietCue.textContent()) || '').trim();
    assert.ok(mainViet.length > 5, `Expected main Vietnamese translation to be non-empty, got: ${mainViet}`);
    assert.ok(rightViet.length > 5, `Expected right panel Vietnamese translation to be non-empty, got: ${rightViet}`);

    await page.getByTestId('openquiz-tab-shorts').click();
    await page.getByTestId('openquiz-shorts-feed').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('shorts-bilingual-subtitle').waitFor({ state: 'visible', timeout: 5_000 });
    // Shorts: bỏ nút "Nhại" cho điểm mà không thu âm; ô chép chính tả hiện sẵn.
    assert.equal(await page.getByTestId('shorts-shadow-record-btn').count(), 0);
    await page.getByTestId('shorts-dictation-panel').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-tab-saved').click();
    await page.getByTestId('openquiz-list-saved').waitFor({ state: 'visible', timeout: 5_000 });
    // A short Xiaohongshu post can be opened again from the library, including the /o/ slug.
    const postUrl = 'https://xhslink.com/o/book9876';
    await page.getByTestId('openquiz-add-video-input').fill('我们一起喝茶。 ' + postUrl);
    await page.getByTestId('openquiz-add-video-btn').click();
    await page.getByTestId('openquiz-social-player-card').getByText(/一起喝茶/).waitFor();
    await page.getByTestId('openquiz-tab-saved').click();
    await page.getByTestId('openquiz-list-saved').getByRole('button').filter({ hasText: '一起喝茶' }).click();
    assert.equal(await page.getByTestId('openquiz-open-original-social-link').getAttribute('href'), postUrl);
    console.log('   ✓ Học qua video, dịch lời thoại Douyin và mở lại bài Xiaohongshu từ thư viện.');

    // Lesson: character pop-up, the three insight tabs, writing modes, shortcuts.
    await page.goto(`${BASE_URL}/hoc`, { waitUntil: 'domcontentloaded' });
    // Tiêu đề phòng học mang màu kỹ năng "đọc".
    const lessonHeader = page.getByTestId('lesson-room-header');
    await lessonHeader.waitFor({ state: 'visible', timeout: 10_000 });
    assert.equal(await lessonHeader.getAttribute('data-skill'), 'read');
    await page.getByTestId('hero-char-tile-0').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('hero-char-tile-0').click();
    await page.getByTestId('char-info-popover').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.getByTestId('char-info-popover').waitFor({ state: 'detached' });
    await page.getByTestId('col1-tab-grammar').click();
    await page.getByTestId('grammar-examples').waitFor({ state: 'visible' });
    await page.getByTestId('col1-tab-collocations').click();
    await page.getByTestId('col1-collocations-panel').waitFor({ state: 'visible' });
    await page.getByTestId('writing-mode-memory').click();
    assert.equal(await page.getByTestId('inline-mizige-canvas').getAttribute('data-mode'), 'memory');
    const lessonWord = ((await page.getByTestId('active-slide-hanzi').first().textContent()) || '').trim();
    // Exercise the keyboard shortcut outside the writing widget.
    await page.locator('main#studio').focus();
    const dotSelector = `[data-testid="learned-green-dot-${lessonWord}"]`;
    const wasLearned = (await page.locator(dotSelector).count()) > 0;
    await page.keyboard.press('m');
    await page.waitForFunction(
      ([sel, before]) => Boolean(document.querySelector(sel)) !== before,
      [dotSelector, wasLearned],
      { timeout: 5_000 }
    );
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(
      (prev) => document.querySelector('[data-testid="active-slide-hanzi"]')?.textContent?.trim() !== prev,
      lessonWord
    );
    // Single-Viewport 3-Tab Switcher (Chiết tự | Luyện viết 米字格 | Câu ví dụ)
    await page.getByTestId('lesson-single-viewport-tabs').waitFor({ state: 'visible' });
    await page.getByTestId('viewport-tab-cau-vi-du').click();
    await page.getByTestId('scene-example-card').waitFor({ state: 'visible' });
    // Illustration links must respect the deployed CSP. A local file stays out of the shared deck.
    const illustration = page.getByTestId('inline-slide-illustration');
    const editImage = illustration.getByTestId('open-custom-image-url-btn');
    const imageLink = illustration.getByTestId('custom-vocab-image-input');
    const saveImage = illustration.getByTestId('apply-custom-vocab-image-btn');
    await editImage.click();
    await imageLink.fill('https://outside.example/image.png');
    await saveImage.click();
    await illustration.getByRole('alert').waitFor({ state: 'visible' });
    await illustration.getByTestId('custom-vocab-image-file').setInputFiles('public/og-image.png');
    const localPhoto = illustration.locator('img[src^="data:image/webp"].is-loaded');
    await localPhoto.waitFor({ state: 'visible' });
    assert.equal(await localPhoto.evaluate(img => Math.max(img.naturalWidth, img.naturalHeight)), 800);
    assert.ok(await localPhoto.evaluate(img =>
      localStorage.getItem('hanu_vocab_custom_images_v1')?.includes(img.src) &&
      !localStorage.getItem('hanu_full_slides_deck_v3')?.includes(img.src)
    ));
    await editImage.click();
    assert.equal(await imageLink.inputValue(), '');
    await saveImage.click();
    await localPhoto.waitFor({ state: 'detached' });
    console.log('   ✓ Ảnh bài học: cảnh báo link ngoài CSP, nén WebP 800px, lưu cục bộ và khôi phục ảnh mặc định.');
    // Trên máy tính khung luyện viết đã nằm ở cột phải, nên tab trùng lặp bị ẩn.
    assert.equal(await page.getByTestId('viewport-tab-luyen-viet').isVisible(), false);
    await page.getByTestId('viewport-tab-chiet-tu').click();

    // Nút mở Trợ giảng 咚咚 trên thanh header + phím tắt Ctrl+K mở ngăn trượt (FAB góc dưới đã chủ động ẩn qua hideFloatingTrigger)
    const headerBinBinBtn = page.getByTestId('navbar-open-binbin-btn');
    await headerBinBinBtn.waitFor({ state: 'visible', timeout: 10_000 });
    await page.keyboard.press('Control+k');
    await page.locator('[data-testid="binbin-floating-widget"][data-display-mode="docked"]').waitFor({ state: 'visible' });
    await page.getByTestId('binbin-close-btn').click();
    await headerBinBinBtn.waitFor({ state: 'visible' });

    // Bài học và Viết chữ chung một mục menu: thanh tab trong trang chuyển qua lại, đường dẫn cũ vẫn mở được.
    assert.equal(await page.getByTestId('nav-writing').count(), 0);
    assert.equal(await page.getByTestId('lesson-section-hoc').getAttribute('aria-current'), 'page');
    await page.getByTestId('lesson-section-viet-chu').click();
    await page.waitForURL(/\/viet-chu$/);
    await page.getByTestId('writing-studio-page').waitFor({ state: 'visible', timeout: 10_000 });
    assert.equal(await page.getByTestId('lesson-section-viet-chu').getAttribute('aria-current'), 'page');
    await page.getByTestId('lesson-section-hoc').click();
    await page.waitForURL(/\/hoc$/);
    await page.getByTestId('hero-char-tile-0').waitFor({ state: 'visible', timeout: 10_000 });

    // [In phiếu] Print-ready A4 Worksheet (Current Word vs All 27 Words + Stroke progression + 8 fading MiZiGe boxes)
    await page.getByTestId('open-print-worksheet-btn').click();
    await page.getByTestId('worksheet-a4-modal').waitFor({ state: 'visible' });
    const worksheet = page.getByTestId('worksheet-a4-modal');
    await worksheet.getByTestId('worksheet-scope-current').click();
    assert.equal(await worksheet.locator('.ws-table tbody tr').count(), 1);
    const wordLength = (lessonWord.match(/\p{Script=Han}/gu) || []).length;
    assert.equal(await worksheet.locator('.ws-review .ws-box').count(), wordLength === 4 ? 4 : 9);
    await worksheet.getByTestId('worksheet-scope-all').click();
    for (const [char, count] of [['暖', 13], ['融', 16]]) {
      const steps = worksheet.getByTestId('worksheet-stroke-progression-' + char);
      await steps.waitFor();
      assert.equal(await steps.locator('svg').count(), count);
      assert.equal(await worksheet.getByTestId('worksheet-mizige-8boxes-' + char).locator('svg').count(), 9);
    }
    assert.ok(await worksheet.locator('.ws-clue').count() > 0);
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    assert.equal(await page.locator('#worksheet-print-root .ws-row').count(), await worksheet.locator('.ws-row').count());
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    assert.equal(await page.locator('#worksheet-print-root').count(), 0);
    await worksheet.getByTestId('close-worksheet-modal-btn').click();
    console.log(`   ✓ Bài học: 3 tab gọn 1 màn hình, FAB Trợ giảng 咚咚 (Ctrl+K), Phiếu in A4 8 ô 米字格 mờ dần hoạt động (${lessonWord}).`);

    // Khu giáo viên: mỗi phòng có RoomHeader đúng màu kỹ năng.
    await page.evaluate(() => {
      localStorage.setItem('hanu_active_classroom_session_v1', JSON.stringify({
        classId: 'lop-e2e', className: 'Lớp E2E', joinCode: 'E2E123', role: 'teacher', uid: 'e2e-teacher',
      }));
    });
    await page.goto(`${BASE_URL}/giao-vien/soan-bai`, { waitUntil: 'domcontentloaded' });
    const builderHeader = page.getByTestId('lesson-builder-room-header');
    await builderHeader.waitFor({ state: 'visible', timeout: 15_000 });
    assert.equal(await builderHeader.getAttribute('data-skill'), 'write');
    await page.goto(`${BASE_URL}/giao-vien/lop/lop-e2e`, { waitUntil: 'domcontentloaded' });
    for (const [tab, testId, skill] of [
      ['Giao bài tập', 'assign-room-header', 'write'],
      ['Chấm bài', 'grading-room-header', 'write'],
      ['Báo cáo', 'report-room-header', 'class'],
    ]) {
      await page.getByText(tab, { exact: true }).last().click({ timeout: 15_000 });
      const header = page.getByTestId(testId);
      await header.waitFor({ state: 'visible', timeout: 10_000 });
      assert.equal(await header.getAttribute('data-skill'), skill);
    }
    await page.evaluate(() => localStorage.removeItem('hanu_active_classroom_session_v1'));
    console.log('   ✓ Khu giáo viên: Soạn bài, Giao bài, Chấm bài, Báo cáo có tiêu đề màu kỹ năng.');

    // HomeDashboard: Daily Streak & 3 Daily Quests Card + HskMasteryHeatmap (HSK 1 - HSK 6)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('home-daily-quests-card').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('daily-quest-flashcard_10').waitFor({ state: 'visible' });
    await page.getByTestId('daily-quest-writing_3').waitFor({ state: 'visible' });
    await page.getByTestId('daily-quest-shadowing_2').waitFor({ state: 'visible' });
    await page.getByTestId('home-daily-quests-xp').waitFor({ state: 'visible' });
    assert.equal(await page.getByTestId('home-banner-cta-btn').count(), 1);
    assert.equal(await page.getByTestId('hsk-mastery-heatmap').count(), 0);
    await page.getByTestId('home-edit-goal').click();
    await page.getByTestId('welcome-goal-btn-5').click();
    assert.equal(await page.getByRole('progressbar', { name: 'Tiến độ mục tiêu từ ôn hôm nay' }).getAttribute('aria-valuemax'), '5');
    // Dashboard previews should not advance the lesson or change the daily target.
    const example = page.getByRole('button', { name: 'Câu mẫu', exact: true });
    await example.click();
    await page.getByRole('button', { name: 'Nghe câu mẫu' }).waitFor();
    assert.ok((await page.locator('#overview-example [lang="zh-Hans"]').innerText()).trim());
    await example.click();
    assert.equal(await example.getAttribute('aria-expanded'), 'false');

    const picture = page.getByTestId('home-picture-word');
    const today = await picture.innerText();
    const toggleMeaning = page.getByTestId('home-picture-toggle');
    await toggleMeaning.click();
    await toggleMeaning.press('ArrowRight');
    const second = await picture.innerText();
    assert.notEqual(second, today);
    assert.equal(await page.getByTestId('home-picture-meaning').innerText(), '•••');
    await toggleMeaning.click();
    assert.notEqual(await page.getByTestId('home-picture-meaning').innerText(), '•••');
    await page.getByRole('button', { name: 'Xem tranh trước' }).click();
    assert.equal(await picture.innerText(), today);
    await page.getByRole('button', { name: 'Xem tranh tiếp theo' }).click();
    await page.getByTestId('home-picture-link').click();
    assert.equal(await page.locator('.picture-word-hanzi').innerText(), second);
    // A topic and search survive opening a card. Typed terms stay off the URL.
    await page.getByTestId('picture-library-open').click();
    const gallery = page.getByTestId('picture-library');
    const findPicture = gallery.getByRole('searchbox');
    await findPicture.fill('ping2guo3');
    await gallery.locator('select').selectOption('Đi lại');
    await gallery.getByRole('button', { name: 'Tìm trong tất cả chủ đề' }).click();
    assert.equal(page.url().includes('ping2guo3'), false);
    await gallery.locator('a[data-picture="苹果"]').press('Enter');
    assert.equal(await page.locator('.picture-word-hanzi').innerText(), '苹果');
    await page.getByTestId('picture-library-open').click();
    assert.equal(await findPicture.inputValue(), 'ping2guo3');
    await findPicture.press('Escape');
    assert.equal(await findPicture.inputValue(), '');
    await findPicture.press('Escape');
    assert.equal(await page.locator('.picture-word-hanzi').innerText(), second);
    await page.getByRole('button', { name: 'Xem tranh tiếp theo' }).click();
    await page.getByRole('button', { name: 'Xem nghĩa', exact: true }).click();
    const dailySummary = page.locator('#meo-hoc summary');
    await dailySummary.press('Enter');
    const dailyHanzi = page.getByTestId('home-daily-hanzi');
    await dailyHanzi.getByRole('button', { name: /^Nghe thành ngữ/ }).evaluate(el =>
      el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    assert.equal(await dailyHanzi.evaluate(el => el.scrollTop), 0);
    const tipCounter = page.getByTestId('daily-tip-counter');
    const originalTip = await tipCounter.innerText();
    await page.getByRole('button', { name: 'Mẹo sau', exact: true }).press('Enter');
    assert.notEqual(await tipCounter.innerText(), originalTip);
    await page.getByRole('button', { name: 'Mẹo trước', exact: true }).click();
    assert.equal(await tipCounter.innerText(), originalTip);
    await dailySummary.press('Enter');
    await page.getByTestId('home-back').click();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByTestId('mobile-open-binbin-btn').click();
    await page.getByTestId('binbin-chat-input').waitFor({ state: 'visible' });
    await page.getByTestId('binbin-close-btn').click();
    const quickLookup = page.getByTestId('home-mobile-dict-input');
    await quickLookup.fill('wennuan');
    const quickResults = page.getByTestId('home-mobile-dict-results');
    await quickResults.getByText('温暖', { exact: true }).first().waitFor();
    await quickLookup.fill('水');
    assert.equal(await quickResults.getByText('温暖', { exact: true }).count(), 0);
    await quickResults.getByText('水', { exact: true }).first().waitFor();
    await quickLookup.press('Escape');
    await quickResults.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.ok(await page.getByTestId('home-progress-link').evaluate(link =>
      link.getBoundingClientRect().right <= link.closest('header').getBoundingClientRect().right + 1));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByTestId('home-progress-link').click();
    console.log('   ✓ Tổng quan: 3 bài luyện, sửa mục tiêu, mở thẻ tranh và xem tiến độ.');

    // HskMasteryHeatmap: 6-level Overview + Character Grid Heatmap + 1-Tap Liquid Glass Popover
    await page.getByTestId('hsk-mastery-heatmap').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('hsk-mastery-6level-overview').waitFor({ state: 'visible' });
    for (let lvl = 1; lvl <= 6; lvl++) {
      await page.getByTestId(`hsk-overview-card-${lvl}`).waitFor({ state: 'visible' });
      await page.getByTestId(`hsk-stacked-bar-${lvl}`).waitFor({ state: 'visible' });
    }
    // Sáu thẻ cấp là chỗ chọn cấp duy nhất (đã bỏ dãy tab trùng trong khung bản đồ).
    assert.equal(await page.getByTestId('heatmap-level-tab-3').count(), 0);
    await page.getByTestId('hsk-overview-card-3').click();
    await page.getByTestId('tour-open').click();
    await viewer.locator('.toy-cities[data-model="chengdu"]').waitFor();
    await viewer.getByRole('button', { name: 'Trạm sau' }).click();
    await viewer.getByRole('button', { name: 'Xem từ HSK 4' }).click();
    assert.equal(await page.getByTestId('hsk-overview-card-4').getAttribute('aria-pressed'), 'true');
    await page.getByTestId('hsk-overview-card-3').click();
    assert.equal(await page.getByTestId('hsk-overview-card-3').getAttribute('aria-pressed'), 'true');
    assert.match((await page.getByTestId('heatmap-selected-level').textContent()) || '', /HSK 3/);
    await page.getByTestId('heatmap-tiles-grid').waitFor({ state: 'visible' });
    const firstTile = page.locator('[data-testid="heatmap-tiles-grid"] button').first();
    await firstTile.waitFor({ state: 'visible' });
    await firstTile.click();
    await page.getByTestId('heatmap-word-popover').waitFor({ state: 'visible' });
    await page.getByTestId('heatmap-popover-write-btn').waitFor({ state: 'visible' });
    await page.getByTestId('heatmap-popover-flashcard-btn').waitFor({ state: 'visible' });
    await page.getByTestId('heatmap-legend').waitFor({ state: 'visible' });
    console.log('   ✓ Bản đồ HSK 1–6 Mastery Heatmap: Thanh tiến độ 6 cấp, lưới chữ Hán 40x40px & Popover 1-Chạm hoạt động mượt.');

    // HSKK: samples are for reference only. Only a real answer should enable feedback.
    await page.goto(`${BASE_URL}/luyen-tap/luyen-thi-hskk`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('practice-hskk-section').waitFor({ state: 'visible', timeout: 10_000 });
    const hskkInput = page.getByTestId('hskk-response-input');
    const hskkSubmit = page.getByTestId('hskk-submit-eval-btn');
    assert.equal(await hskkInput.inputValue(), '');
    assert.equal(await hskkSubmit.isDisabled(), true);
    await hskkInput.fill('春天的阳光');
    await page.getByTestId('hskk-next-prompt-btn').click();
    assert.equal(await hskkInput.inputValue(), '');
    await page.getByTestId('hskk-part-2-btn').click();
    await page.getByTestId('hskk-part2-panel').waitFor({ state: 'visible' });
    assert.equal(await hskkInput.inputValue(), '');
    await page.getByTestId('hskk-part-3-btn').click();
    await page.getByTestId('hskk-countdown-timer').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-open-sample').locator('summary').click();
    assert.equal(await hskkInput.inputValue(), '');
    await hskkInput.fill('shui3');
    assert.equal(await hskkSubmit.isDisabled(), true);
    await hskkInput.fill('我学习汉语时喜欢查词典。');
    await hskkSubmit.click();
    await page.getByTestId('hskk-scorecard').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-metric-fluency').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-metric-tone-sandhi').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-metric-hsk3-vocab').waitFor({ state: 'visible' });
    assert.match(await page.getByTestId('hskk-scorecard').innerText(), /Đã dùng 2\/4 từ gợi ý/);
    assert.doesNotMatch(await page.getByTestId('hskk-metric-tone-sandhi').innerText(), /%/);
    await hskkInput.fill('我学习汉语。');
    assert.equal(await page.getByTestId('hskk-scorecard').count(), 0);
    console.log('   ✓ HSKK mở câu mẫu riêng, chỉ góp ý khi nhận được câu trả lời bằng chữ Hán.');

    // =========================================================================
    // Search, open and return to the filtered shelf without losing the current book.
    await page.goto(`${BASE_URL}/doc`, { waitUntil: 'domcontentloaded' });
    const bookSearch = page.getByRole('searchbox', { name: /Tìm bài theo tên/ });
    const catStory = page.getByTestId('reading-item-truyen-xiao-mao-mai-yu');
    await bookSearch.pressSequentially('meo con');
    assert.equal(await bookSearch.inputValue(), 'meo con');
    await page.waitForURL(url => url.searchParams.get('tim') === 'meo con');
    await catStory.waitFor();
    const bookList = page.getByTestId('reading-studio').locator('[data-testid^="reading-item-"]');
    assert.equal(await bookList.count(), 1);
    await catStory.click();
    await page.getByRole('button', { name: 'Danh sách bài' }).click();
    await catStory.waitFor();
    assert.equal(await bookSearch.inputValue(), 'meo con');
    await page.locator('[data-testid="reading-item-truyen-xiao-mao-mai-yu"]:focus').waitFor();
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    const showMore = page.getByRole('button', { name: /Xem thêm .* bài/ });
    await showMore.waitFor();
    const initialBooks = await bookList.count();
    await showMore.click();
    await bookList.nth(initialBooks).waitFor();
    assert.ok(await bookList.count() > initialBooks);
    console.log('   ✓ Phòng đọc tìm không dấu, giữ bộ lọc và vị trí bài, tải thêm sách.');

    // Reading a word from its last character must preserve the passage and hidden hints.
    await page.goto(`${BASE_URL}/doc?cap=so-cap&bai=truyen-xiao-mao-mai-yu`, { waitUntil: 'domcontentloaded' });
    const passage = page.getByTestId('reading-passage-view');
    const pinyinToggle = passage.getByRole('button', { name: 'Pinyin', exact: true });
    const meaningToggle = passage.getByRole('button', { name: 'Bản dịch', exact: true });
    // Send all three actions in one event loop turn to reproduce stale URL updates.
    await passage.evaluate(root => {
      const [pinyin, meaning] = root.querySelectorAll('.reader-tools [role="group"] button');
      const word = [...root.querySelectorAll('.reader-zh button')].find(el => el.textContent === '店');
      pinyin.click();
      meaning.click();
      word.click();
    });
    await page.waitForURL(url => url.searchParams.get('cau') === '2');
    assert.equal(new URL(page.url()).searchParams.get('pinyin'), '0');
    assert.equal(new URL(page.url()).searchParams.get('dich'), '0');
    const lookup = page.getByTestId('reading-lookup');
    await lookup.getByRole('button', { name: 'Lưu Flashcard' }).click();
    assert.equal(await lookup.locator('strong').textContent(), '商店');
    await lookup.getByRole('link', { name: 'Tra chi tiết' }).click();
    await page.getByTestId('dictionary-word-detail').waitFor();
    await page.getByTestId('dictionary-add-flashcard-btn').click();
    assert.equal(await page.getByTestId('flashcard-front-hanzi').innerText(), '商店');
    await page.getByTestId('return-to-lesson-btn').click();
    assert.equal(await pinyinToggle.getAttribute('aria-pressed'), 'false');
    assert.equal(await meaningToggle.getAttribute('aria-pressed'), 'false');
    assert.equal(new URL(page.url()).searchParams.get('cau'), '2');
    const readingCheck = page.getByTestId('reading-check');
    await readingCheck.getByText('Mười tệ', { exact: true }).click();
    await readingCheck.getByText('Thử lại', { exact: true }).click();
    await readingCheck.getByText('Năm tệ', { exact: true }).click();
    await readingCheck.getByText('Chính xác!', { exact: true }).waitFor();
    await readingCheck.getByText(/Bài tiếp theo/).click();
    await passage.getByText('Làm quen bạn mới', { exact: true }).waitFor();
    console.log('   ✓ Tra từ, trở về bài đọc, thử lại câu hỏi và chuyển bài theo cấp độ.');

    // Pass-and-play works without login or a write to a real study room.
    await page.goto(`${BASE_URL}/phong-hoc`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Chơi ngay trên máy này' }).click();
    const game = page.getByTestId('room-quiz');
    for (let i = 0; i < 6; i++) {
      await game.getByText((i % 2 ? 'Đội Lá' : 'Đội Cam') + ' · Câu ' + (i + 1) + '/6').waitFor();
      const choices = game.locator('.room-answers button');
      assert.equal(await choices.count(), 4);
      await choices.first().click();
      assert.equal(await choices.last().isDisabled(), true);
      await game.locator('.room-next button').click();
    }
    await page.getByRole('button', { name: 'Chơi ván mới' }).waitFor();
    console.log('   ✓ Hai đội luân phiên trả lời đủ sáu câu trên cùng thiết bị.');

    // =========================================================================
    // The daily route should restore the current word and stage after a reload.
    await page.goto(`${BASE_URL}/hoc?luyen=5`, { waitUntil: 'domcontentloaded' });
    const guide = page.getByTestId('guided-study');
    const subject = (await guide.locator('.guided-hanzi span').textContent()).trim();
    await guide.getByRole('button', { name: 'Luyện nghe' }).click();
    await guide.getByRole('button', { name: 'Nghe từ', exact: true }).click();
    await guide.locator('.guided-choices').getByText(subject, { exact: true }).click();
    await guide.getByText('Bước 3/5').waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await guide.getByText('Bước 3/5').waitFor();
    assert.equal((await guide.locator('.guided-hanzi span').textContent()).trim(), subject);
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('.overview-steps [aria-current="step"]').filter({ hasText: 'Nói' }).waitFor();
    await page.getByTestId('home-banner-cta-btn').click();
    await guide.getByText('Bước 3/5').waitFor();
    assert.equal((await guide.locator('.guided-hanzi span').textContent()).trim(), subject);
    await guide.getByRole('button', { name: 'Sang phần viết' }).click();
    await guide.getByTestId('inline-stroke-panel').waitFor();
    await guide.getByRole('button', { name: 'Tự kiểm tra', exact: true }).click();
    await guide.locator('.guided-choices button').first().click();
    await guide.getByText('Hoàn tất', { exact: true }).waitFor();
    console.log('   ✓ Luyện đủ năm bước, tải lại đúng từ và đúng bước đang học.');

    await page.goto(`${BASE_URL}/luyen-tap/de-thi/hsk4-rut-gon`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('hsk-submit-btn').click();
    const review = page.getByTestId('exam-review');
    await review.getByText(/bỏ trống 9 câu/).waitFor();
    await review.getByRole('link').click();
    await page.waitForURL('**/luyen-tap/sach/4/listening');
    await page.getByTestId('hsk-exam-runner').waitFor();
    console.log('   ✓ Đề HSK 4 có phân tích câu bỏ trống và mở đúng kỹ năng cần ôn.');

    // Enter from the home link, miss exactly one tone, then practise only that tone again.
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('home-tone-practice').click();
    const lab = page.getByTestId('practice-tone-drill-section');
    await lab.getByTestId('tone-play').waitFor();
    const reference = lab.getByTestId('tone-reference');
    await lab.getByTestId('tone-sample-5').getByText('你忙吗？').waitFor();
    for (const [value, hanzi] of [['1', '请'], ['2', '吻'], ['0', '马']]) {
      await reference.selectOption(value);
      assert.equal(await lab.getByTestId('tone-sample-3').locator('b').textContent(), hanzi);
      assert.equal(await lab.getByTestId('tone-sample-5').count(), value === '0' ? 1 : 0);
      assert.equal(await lab.locator('.tone-word').count(), 0);
    }
    const toneByChar = { '书': 1, '茶': 2, '水': 3, '换': 4 };
    let missedChar;
    for (let i = 0; i < 4; i++) {
      assert.equal(await lab.locator('.tone-word').count(), 0);
      await lab.getByRole('button', { name: 'Gợi ý chữ Hán' }).click();
      const char = await lab.locator('.tone-word b').innerText();
      const tone = toneByChar[char];
      if (!i) missedChar = char;
      await lab.getByTestId('tone-option-' + (i ? tone : tone % 4 + 1)).click();
      assert.equal(await lab.getByTestId('tone-option-' + tone).getAttribute('data-mark'), 'right');
      await lab.getByRole('button', { name: i === 3 ? 'Xem kết quả' : 'Câu tiếp' }).click();
    }
    await lab.getByRole('button', { name: 'Ôn 1 câu sai' }).click();
    await lab.getByRole('button', { name: 'Gợi ý chữ Hán' }).click();
    assert.equal(await lab.locator('.tone-word b').innerText(), missedChar);
    console.log('   ✓ Luyện thanh điệu không lộ đáp án và chỉ ôn lại câu sai.');

    // Full daily flow in a disposable guest profile. Skipping an audio
    // exercise must not block a learner on a silent device or award credit.
    const daily = await browser.newPage({ viewport: { width: 375, height: 812 }, serviceWorkers: 'block' });
    daily.on('pageerror', error => pageErrors.push(error.message));
    try {
      const id = name => daily.getByTestId(name);
      const aiRequests = [];
      daily.on('request', req => { if (req.url().includes('/api/binbin/chat')) aiRequests.push(req.url()); });
      await daily.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await id('home-day-plan').click();
      await id('day-plan').getByText('Luyện theo trình độ HSK 1').waitFor();
      await id('day-plan').locator('select').selectOption('15');
      await id('day-plan').getByText('Luyện theo trình độ HSK 1').waitFor();
      await daily.keyboard.press('Escape');
      await id('day-plan').waitFor({ state: 'hidden' });
      await id('home-banner-cta-btn').click();
      await id('daily-session').waitFor();
      assert.equal(await daily.locator('.daily-stages li').count(), 5);
      for (let i = 0; i < 3; i++) {
        assert.equal(await daily.locator('.sound-answers button:enabled').count(), 0);
        await daily.getByRole('button', { name: 'Bỏ qua câu nghe' }).click();
      }
      const wordChoices = id('daily-choices').locator('button');
      const pick = wordChoices.first();
      // Deliberately miss the first beginner word in both directions.
      assert.equal(await daily.locator('.daily-prompt strong').innerText(), '水');
      await wordChoices.filter({ hasNotText: 'nước' }).first().click();
      await id('word-next').waitFor();
      await daily.reload({ waitUntil: 'domcontentloaded' });
      await daily.locator('.daily-counter').filter({ hasText: 'Câu 2/4' }).waitFor();
      await id('home-back').click();
      await daily.locator('.canal-copy').filter({ hasText: 'Câu 2/4' }).waitFor();
      await id('home-banner-cta-btn').click();
      for (let i = 0; i < 3; i++) {
        await pick.click();
        await id('word-next').click();
      }
      await id('writing-next').click();
      await daily.locator('.dialogue-lesson select').selectOption('2');
      await daily.locator('.dialogue-words button').filter({ hasText: '苹果' }).click();
      await daily.locator('.dialogue-visual [role=status]').filter({ hasText: 'píngguǒ' }).waitFor();
      for (let i = 0; i < 2; i++) {
        await id('dialogue-choices').locator('button').first().click();
        if (i === 1) {
          await id('home-back').click();
          const stage = daily.getByRole('progressbar', { name: 'Tiến độ buổi học' });
          assert.match(await stage.getAttribute('aria-valuetext'), /Phần 4.*Hội thoại/);
          await id('home-banner-cta-btn').click();
        }
        await id('dialogue-next').click();
        if (!i) {
          await daily.reload({ waitUntil: 'domcontentloaded' });
          await daily.locator('.dialogue-chat h3').filter({ hasText: 'Lượt 2/2' }).waitFor();
          assert.equal(await daily.locator('.dialogue-lesson select').inputValue(), '2');
        }
      }
      assert.equal(await daily.locator('.daily-prompt b').innerText(), 'nước');
      await wordChoices.filter({ hasNotText: '水' }).first().click();
      await id('word-next').click();
      for (let i = 0; i < 2; i++) {
        await pick.click();
        await id('word-next').click();
      }
      await id('daily-finish').getByText(/bỏ qua 3 lượt/i).waitFor();
      const score = daily.locator('.recap-art strong');
      const originalScore = await score.textContent();
      assert.match(originalScore, /\/7$/);
      await id('repair-start').click();
      await wordChoices.filter({ hasText: '水' }).click();
      await id('word-next').waitFor();
      await daily.reload({ waitUntil: 'domcontentloaded' });
      await id('daily-finish').getByText(/Đã sửa đúng/).waitFor();
      assert.equal(await score.textContent(), originalScore);
      assert.equal(await daily.locator('.recap-resolved').getByText('水', { exact: true }).count(), 1);
      await id('home-back').click();
      await id('home-banner-cta-btn').filter({ hasText: 'Xem kết quả' }).waitFor();
      // The word exercise and the daily session have separate places to resume.
      await id('home-practice-word').click();
      const dailyWord = id('guided-study');
      await dailyWord.getByRole('button', { name: 'Luyện nghe' }).click();
      await dailyWord.getByRole('button', { name: 'Nghe từ', exact: true }).waitFor();
      await daily.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await id('home-banner-cta-btn').filter({ hasText: 'Xem kết quả' }).waitFor();
      await id('home-practice-word').click();
      await dailyWord.getByRole('button', { name: 'Nghe từ', exact: true }).waitFor();
      await daily.goto(BASE_URL + '/?muc=gia-su', { waitUntil: 'domcontentloaded' });
      assert.equal(await id('personal-tutor').locator('header select').inputValue(), '1');
      await id('home-back').click();
      await id('home-progress-link').click();
      const examPlan = id('exam-plan');
      await examPlan.getByRole('button', { name: 'Đặt ngày thi' }).click();
      await examPlan.locator('select').selectOption('3');
      await examPlan.locator('input[type=date]').fill('2098-03-10');
      await examPlan.getByRole('button', { name: 'Lưu lịch' }).click();
      await examPlan.getByText(/10\/03\/2098/).waitFor();
      await daily.reload({ waitUntil: 'domcontentloaded' });
      await examPlan.getByRole('button', { name: 'Đổi lịch' }).click();
      await examPlan.getByRole('button', { name: 'Gỡ ngày thi' }).click();
      await examPlan.getByRole('button', { name: 'Đặt ngày thi' }).waitFor();
      assert.deepEqual(aiRequests, []);
      assert.equal(await daily.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      console.log('   ✓ Trang chủ, buổi học năm phần, khôi phục khi tải lại, hội thoại mẫu và lịch thi.');

      // On a shared browser, the download and reset must see only this guest.
      await daily.goto(BASE_URL + '/chinh-sach-rieng-tu', { waitUntil: 'domcontentloaded' });
      await id('privacy-export-json-btn').waitFor();
      const foreignKeys = [
        'dondon.progress.' + JSON.stringify(['qa-other', 'dondon_daily_session_v1']),
        'hanu_student_srs_mistake_book_v2_qa-other', 'hanu_classroom_submissions_v1',
      ];
      await daily.evaluate(keys => {
        for (const key of keys) localStorage.setItem(key, '"qa-foreign-data"');
        sessionStorage.setItem('qa-unrelated-session', 'keep');
      }, foreignKeys);
      const [download] = await Promise.all([
        daily.waitForEvent('download'), id('privacy-export-json-btn').click(),
      ]);
      const { readFile } = await import('node:fs/promises');
      const report = await readFile(await download.path(), 'utf8');
      assert.ok(JSON.parse(report).localStorageItems.dondon_daily_session_v1);
      assert.ok(!report.includes('qa-foreign-data'));
      await id('privacy-clear-local-btn').click();
      await id('privacy-confirm-clear-local-btn').click();
      await id('privacy-action-feedback').filter({ hasText: 'Đã xóa' }).waitFor();
      assert.equal(await daily.evaluate(keys =>
        localStorage.getItem('dondon_daily_session_v1') === null &&
        keys.every(key => localStorage.getItem(key) === '"qa-foreign-data"') &&
        sessionStorage.getItem('qa-unrelated-session') === 'keep', foreignKeys), true);
      console.log('   ✓ Xuất và xóa tiến độ của khách giữ nguyên dữ liệu tài khoản khác và lớp học.');
    } finally {
      await daily.close();
    }

    // A fresh browser checks the guest defaults independently of the classroom session.
    const guest = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    guest.on('pageerror', error => pageErrors.push(error.message));
    try {
      const nav = (name) => guest.getByTestId(name);
      await guest.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await nav('home-banner-cta-btn').waitFor();
      const aiCalls = [];
      guest.on('request', request => {
        if (request.url().includes('/api/binbin/chat')) aiCalls.push(request.url());
      });
      await nav('home-tutor-link').click();
      const tutor = nav('personal-tutor');
      await tutor.locator('select').selectOption('1');
      await tutor.getByRole('button', { name: 'AI chữa câu' }).click();
      const target = await tutor.locator('.tutor-writing button[aria-pressed=true]').textContent();
      const draft = '我喜欢' + target + '。';
      await tutor.locator('textarea').fill(draft);
      await tutor.getByText('Câu đã có từ cần luyện.').waitFor();
      assert.equal(await tutor.locator('.tutor-writing a').getAttribute('href'), '/dang-nhap');
      assert.equal(await guest.evaluate(text => JSON.stringify(localStorage).includes(text), draft), false);
      await tutor.getByRole('button', { name: 'Ôn từ', exact: true }).click();
      await tutor.locator('.tutor-answers button').first().click();
      const nextQuestion = tutor.getByRole('button', { name: 'Câu tiếp' });
      await nextQuestion.waitFor();
      assert.ok(await nextQuestion.evaluate(el => el.getBoundingClientRect().bottom < window.innerHeight - 70));
      await nextQuestion.click();
      await tutor.getByText('Câu 2/5').waitFor();
      assert.equal(aiCalls.length, 0);
      await tutor.getByRole('link', { name: /Nghe nhanh/ }).click();
      await tutor.getByText('Câu 1/3').waitFor();
      assert.equal(await tutor.locator('.tutor-prompt [lang]').count(), 0);
      const option = tutor.locator('.tutor-answers button').first();
      assert.ok(await option.isDisabled());
      await tutor.getByRole('button', { name: 'Hiện chữ để đọc thay' }).click();
      await option.click();
      await tutor.locator('.tutor-result').waitFor();
      const lastMode = await guest.evaluate(() => JSON.parse(localStorage.getItem('dondon_tutor_progress_v1')).answers.at(-1).mode);
      assert.equal(lastMode, 'meaning');
      for (let i = 2; i <= 3; i++) {
        await nextQuestion.click();
        await tutor.getByText('Câu ' + i + '/3').waitFor();
        await tutor.getByRole('button', { name: 'Hiện chữ để đọc thay' }).click();
        await option.click();
      }
      await tutor.getByRole('button', { name: 'Xem kết quả' }).click();
      const review = tutor.getByRole('region', { name: 'Nghe lại sau bài ôn' });
      await review.waitFor();
      assert.equal(await review.getByRole('article').count(), 3);
      assert.equal(await tutor.getByText(/Nghe đúng/).count(), 0);
      await tutor.getByRole('button', { name: 'Ôn lại 3 câu' }).click();
      await tutor.getByText('Câu 1/3').waitFor();
      assert.ok(await option.isDisabled());
      assert.equal(await review.count(), 0);
      await tutor.getByRole('link', { name: 'Về gia sư cá nhân' }).click();
      await tutor.getByRole('link', { name: /Hội thoại ở/ }).click();
      await guest.waitForURL('**/shadowing?city=beijing');
      await guest.locator('.city-scene .city-partner').waitFor();
      await guest.getByRole('button', { name: 'Ghép từ' }).click();
      await guest.locator('.city-parts button').first().click();
      await guest.locator('.city-assembly span').waitFor();
      await guest.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      console.log('   ✓ Gia sư khách giữ câu nháp trên trang, chuyển câu và mở nhập vai ghép từ ở Bắc Kinh.');
      await nav('home-picture-expand').click();
      await nav('home-picture-link').waitFor();
      await nav('home-picture-expand').click();
      assert.equal(await nav('home-picture-link').isVisible(), false);
      await nav('home-mobile-dict-input').fill('luyen thanh dieu');
      await nav('home-search-page-practice-tones').waitFor();
      await nav('home-mobile-dict-input').press('Escape');
      const more = nav('app-tabbar-more-btn');
      const study = nav('menu-study-tab');
      const personal = nav('menu-personal-tab');
      assert.deepEqual(await nav('app-tabbar').locator('.study-tab-label').allTextContents(),
        ['Trang chủ', 'Học tập', 'Từ điển', 'Luyện thi', 'Cá nhân']);
      await study.click();
      await nav('student-tab-lesson-tab').waitFor();
      const toolbox = nav('app-tabbar-more-sheet');
      const toolSearch = toolbox.getByRole('searchbox');
      await toolSearch.fill('cai dat');
      await toolbox.getByRole('button', { name: 'Cài đặt', exact: true }).waitFor();
      await toolSearch.press('Escape');
      await toolbox.getByText('Thư viện tranh', { exact: true }).waitFor();
      await guest.keyboard.press('Escape');
      await personal.click();
      assert.equal(await nav('nav-teacher-exams-tab').count(), 0);
      await nav('tabbar-customize').click();
      assert.equal(await nav('pin-tones').getAttribute('aria-disabled'), 'true');
      await nav('pin-lesson').click();
      await nav('pin-tones').click();
      await guest.keyboard.press('Escape');
      await nav('app-tabbar-more-sheet').waitFor({ state: 'detached' });
      assert.ok(await personal.evaluate(el => document.activeElement === el));
      await study.click();
      await nav('tabbar-customize').click();
      await nav('pin-lesson').click();
      await nav('pin-tones').click();
      await nav('nav-order-tones').press('ArrowLeft');
      await nav('nav-move-left').click();
      await nav('nav-save').click();
      await guest.reload({ waitUntil: 'domcontentloaded' });
      await nav('nav-tones-tab').waitFor();
      assert.equal(await nav('app-tabbar').getByRole('button').nth(1).getAttribute('data-testid'), 'nav-tones-tab');
      await nav('nav-tones-tab').click();
      await nav('practice-tone-drill-section').waitFor();
      await more.click();
      await nav('nav-settings-tab').click();
      await guest.waitForURL('**/cai-dat');
      await nav('settings-mobile-switch-role').waitFor();
      await guest.setViewportSize({ width: 1280, height: 800 });
      await nav('nav-tones').waitFor();
      await nav('nav-customize').click();
      await guest.getByRole('button', { name: 'Mặc định', exact: true }).click();
      await nav('nav-save').click();
      await nav('menu-study').click();
      await nav('student-tab-lesson-tab').waitFor();
      await nav('nav-tones-tab').waitFor();
      await nav('nav-drills-tab').click();
      await guest.waitForURL('**/luyen-tap/chon-bai');
      const choices = nav('practice-exercise-cards-grid');
      await choices.waitFor();
      assert.equal(await choices.getByRole('button').count(), 7);
      assert.equal(await nav('sentence-builder-arena').count(), 0);
      await nav('practice-tab-phan-xa-thanh').click();
      await nav('practice-tone-drill-section').waitFor();
      assert.equal(await nav('menu-study').getAttribute('aria-current'), 'page');
      // Keyboard shortcuts must not select answers through the open navigation dialog.
      await guest.setViewportSize({ width: 390, height: 844 });
      await study.click();
      await nav('nav-drills-tab').click();
      await nav('practice-tab-trac-nghiem').click();
      const activeQuiz = nav('speed-test-10-arena');
      await activeQuiz.waitFor();
      await study.click();
      await nav('app-tabbar-more-sheet').waitFor();
      await guest.keyboard.press('1');
      await guest.keyboard.press('Escape');
      await nav('app-tabbar-more-sheet').waitFor({ state: 'detached' });
      assert.match(await activeQuiz.innerText(), /0\/10 câu/);
      console.log('   ✓ Thu gọn trang chủ, tìm nhanh, hủy, lưu và đặt lại lối tắt, mở Cài đặt và chọn bài luyện.');

      // The primary flashcard actions must clear the bottom bar on a short phone.
      await guest.setViewportSize({ width: 375, height: 667 });
      await guest.goto(`${BASE_URL}/flashcard`, { waitUntil: 'domcontentloaded' });
      const dock = nav('app-tabbar');
      const checkAboveDock = async (control) => {
        await control.waitFor();
        await guest.evaluate(() => document.fonts.ready);
        const [box, bar] = await Promise.all([control.boundingBox(), dock.boundingBox()]);
        assert.ok(box && bar && box.y >= 0 && box.y + box.height <= bar.y + 1,
          'Nút thao tác phải nằm trọn phía trên thanh điều hướng ' + JSON.stringify({ box, bar }));
      };
      const mobileFlip = nav('flashcard-flip-toggle-btn');
      await checkAboveDock(mobileFlip);
      await mobileFlip.click();
      await checkAboveDock(nav('srs-grade-row'));
      await nav('flashcard-focus-toggle-btn').click();
      await dock.waitFor({ state: 'hidden' });
      await guest.keyboard.press('Escape');
      await dock.waitFor();
      console.log('   ✓ Nút lật và chấm thẻ vừa màn hình thấp, phím Escape khôi phục điều hướng.');

      await guest.emulateMedia({ reducedMotion: 'reduce' });
      await guest.setViewportSize({ width: 320, height: 640 });
      await guest.goto(BASE_URL + '/viet-chu', { waitUntil: 'domcontentloaded' });
      const writing = nav('writing-studio-page');
      await writing.getByRole('button', { name: 'Tìm từ', exact: true }).click();
      const writingSearch = nav('writing-vocab-search-input');
      assert.ok(await writingSearch.evaluate(input => document.activeElement === input));
      await writingSearch.fill('ming2tian1');
      const tomorrow = nav('writing-word-item-明天');
      await tomorrow.click();
      await nav('writing-hero-char-1').waitFor();
      await traceCharacter(guest, writing, '明', checkAboveDock);
      await tomorrow.getByText('Đang tập').waitFor();
      assert.equal(await nav('writing-practiced-badge').count(), 0);
      await nav('writing-next-char-btn').click();
      await traceCharacter(guest, writing, '天', checkAboveDock);
      await nav('writing-practiced-badge').waitFor();
      const strokeSpeed = writing.locator('.writing-speed select');
      await strokeSpeed.selectOption('380');
      await guest.reload({ waitUntil: 'domcontentloaded' });
      await nav('writing-practiced-badge').waitFor();
      assert.equal(await strokeSpeed.inputValue(), '380', 'Tốc độ nét phải được giữ sau khi tải lại');
      console.log('   ✓ Tìm theo số thanh, viết từng chữ của 明天 và giữ kết quả cùng tốc độ nét sau khi tải lại.');

      await guest.goto(BASE_URL + '/luyen-tap/de-ca-nhan', { waitUntil: 'domcontentloaded' });
      const examFile = nav('personal-exam-file');
      const fileName = 'kiem-tra-ten-tep-dai-'.repeat(5) + 'mau.txt';
      await examFile.setInputFiles({ name: fileName, mimeType: 'text/plain', buffer: Buffer.from('Mẫu thử bố cục') });
      const fileLabel = guest.getByText(fileName, { exact: true });
      await fileLabel.waitFor();
      for (const field of [examFile, fileLabel, nav('personal-audio-files')]) {
        const area = await field.boundingBox();
        assert.ok(area && area.x >= 0 && area.x + area.width <= 321);
      }
      assert.ok(await nav('personal-analyze-btn').isEnabled());
      await guest.getByRole('button', { name: 'Bỏ tệp đề' }).click();
      assert.ok(await nav('personal-analyze-btn').isDisabled());
      console.log('   ✓ Tên tệp dài vừa màn hình 320 px và có thể bỏ chọn trước khi phân tích.');

      // Mobile grammar: the filtered result must survive fast typing, opening and Back.
      await guest.goto(BASE_URL + '/van-hoc', { waitUntil: 'domcontentloaded' });
      const grammarSearch = guest.getByRole('searchbox', { name: 'Tìm điểm ngữ pháp' });
      const filters = guest.getByRole('button', { name: 'Lọc', exact: true });
      const comparison = guest.locator('[data-lesson="hsk2-bi-compare"]');
      await filters.click();
      await guest.getByRole('button', { name: 'HSK 2', exact: true }).click();
      await guest.waitForURL(url => url.searchParams.get('hsk') === '2');
      await filters.click();
      await grammarSearch.pressSequentially('so sanh');
      assert.equal(await grammarSearch.inputValue(), 'so sanh');
      await comparison.click();
      await guest.waitForURL(url => url.searchParams.get('bai') === 'hsk2-bi-compare');
      await checkAboveDock(guest.getByRole('button', { name: 'Danh sách', exact: true }));
      await guest.goBack();
      await guest.locator('[data-lesson="hsk2-bi-compare"]:focus').waitFor();
      await checkAboveDock(comparison);
      assert.equal(await grammarSearch.inputValue(), 'so sanh');
      const clearQuery = guest.getByRole('button', { name: 'Xóa nội dung tìm kiếm' });
      const [inputRect, clearRect] = await Promise.all([grammarSearch.boundingBox(), clearQuery.boundingBox()]);
      assert.ok(clearRect && inputRect && clearRect.y >= inputRect.y && clearRect.y + clearRect.height <= inputRect.y + inputRect.height);
      await clearQuery.click();
      assert.equal(await grammarSearch.inputValue(), '');
      assert.ok(await grammarSearch.evaluate(el => document.activeElement === el));
      console.log('   ✓ Lọc Ngữ pháp trên điện thoại, nhập nhanh và quay lại đúng bài so sánh.');

      await guest.goto(BASE_URL + '/?muc=tien-do', { waitUntil: 'domcontentloaded' });
      await nav('home-calendar-next').waitFor();
      await guest.evaluate(() => { document.documentElement.style.fontSize = '20px'; });
      for (const item of [nav('home-calendar-next'), nav('home-calendar-prev'), guest.locator('.level-trail a').last()]) {
        const bounds = await item.boundingBox();
        assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 321);
      }
      const month = nav('home-study-calendar').locator('[aria-live="polite"]');
      const before = await month.innerText();
      await nav('home-calendar-next').click();
      assert.notEqual(await month.innerText(), before);
      await nav('home-calendar-prev').click();
      assert.equal(await month.innerText(), before);
      console.log('   ✓ Lộ trình và lịch không mất nút khi tăng cỡ chữ lên 125%.');

      await guest.goto(BASE_URL + '/huong-dan', { waitUntil: 'domcontentloaded' });
      const skipLink = guest.locator('a[href="#public-content"]');
      await skipLink.waitFor({ state: 'attached' });
      await guest.evaluate(() => { document.documentElement.style.fontSize = '20px'; });
      await guest.keyboard.press('Tab');
      await guest.locator('a[href="#public-content"]:focus').waitFor();
      // Compare both boxes in the same frame after switching to the larger type.
      const focusArea = await skipLink.evaluate(async link => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const rect = link.getBoundingClientRect();
        const row = document.querySelector('.public-header-row').getBoundingClientRect();
        return {
          left: rect.left, width: rect.width, top: rect.top, height: rect.height,
          rowTop: row.top, rowHeight: row.height,
          reachable: link.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)),
        };
      });
      assert.ok(focusArea.left === 0 && focusArea.width === 320 && focusArea.height === focusArea.rowHeight
        && focusArea.top === focusArea.rowTop && focusArea.reachable, JSON.stringify(focusArea));
      await guest.keyboard.press('Tab');
      await guest.locator('.public-brand:focus').waitFor();
      await guest.keyboard.press('Shift+Tab');
      await guest.keyboard.press('Enter');
      await guest.locator('#public-content:focus').waitFor();
      console.log('   ✓ Dùng Tab để bỏ qua menu và Enter để đến nội dung chính trên màn hình nhỏ.');

      await guest.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
      const hamburger = guest.locator('.public-nav-toggle');
      for (const control of [hamburger, guest.locator('.public-header-start'), nav('guide-tab-giao-vien')]) {
        const box = await control.boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= 321 && box.height >= 44, JSON.stringify(box));
      }
      await hamburger.click();
      await guest.locator('#public-mobile-nav a').first().waitFor();
      await guest.keyboard.press('Escape');
      await guest.locator('.public-nav-toggle[aria-expanded="false"]:focus').waitFor();
      await hamburger.click();
      await guest.locator('#public-mobile-nav a').first().waitFor();
      await guest.evaluate(() => { document.documentElement.style.fontSize = '16px'; });
      await guest.setViewportSize({ width: 1280, height: 720 });
      await guest.locator('.public-desktop-nav a').first().waitFor();
      await guest.locator('#public-mobile-nav[hidden]').waitFor({ state: 'attached' });
      await guest.setViewportSize({ width: 320, height: 640 });
      await guest.locator('.public-nav-toggle[aria-expanded="false"]').waitFor();
      console.log('   ✓ Menu còn đủ nút ở cỡ chữ 200%, đóng khi nhấn Escape hoặc chuyển sang máy tính.');

      await nav('guide-tab-tu-hoc').focus();
      await guest.keyboard.press('End');
      await guest.locator('#guide-tab-giao-vien[aria-selected="true"]:focus').waitFor();
      assert.equal(new URL(guest.url()).searchParams.get('cho'), 'giao-vien');
      assert.equal(new URL(await nav('guide-lookup').getAttribute('href'), guest.url()).searchParams.get('q'), '老师');
      await nav('guide-step-1').click();
      await nav('teacher-google-login-btn').waitFor();
      assert.equal(await nav('auth-entry-teacher').getAttribute('aria-pressed'), 'true');
      await guest.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
      const formFits = await guest.locator('.auth-card').evaluate(async card => {
        await document.fonts.ready;
        return [card, ...card.querySelectorAll('button, h2, h3, section')].every(el => {
          const rect = el.getBoundingClientRect();
          return rect.left >= 0 && rect.right <= 321 && el.scrollWidth <= el.clientWidth + 1;
        });
      });
      assert.ok(formFits, 'Biểu mẫu không được cắt chữ khi phóng to');
      await guest.goBack({ waitUntil: 'domcontentloaded' });
      await guest.locator('#guide-tab-giao-vien[aria-selected="true"]').waitFor();
      await nav('guide-step-3').click();
      const gate = nav('teacher-signin-gate');
      await gate.getByRole('button', { name: 'Đăng nhập giáo viên' }).click();
      await nav('teacher-google-login-btn').waitFor();
      assert.equal(await nav('lesson-builder-room-header').count(), 0);
      assert.equal(await guest.getByText('Đã mở khóa', { exact: true }).count(), 0);
      await guest.keyboard.press('Escape');
      await nav('auth-portal-dialog').waitFor({ state: 'detached' });
      await guest.goto(BASE_URL + '/huong-dan?cho=vao-lop', { waitUntil: 'domcontentloaded' });
      await nav('guide-step-1').click();
      await guest.locator('#join-code-input').waitFor();
      assert.equal(await nav('auth-entry-class').getAttribute('aria-pressed'), 'true');
      console.log('   ✓ Hướng dẫn mở đúng biểu mẫu, khách chưa đăng nhập không thấy trạng thái đã mở khóa.');

      await guest.locator('.study-mobile-header .mobile-account').click();
      await guest.locator('#guide-tab-vao-lop[aria-selected="true"]').waitFor();
      await guest.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
      await guest.locator('.public-footer a[href="/gioi-thieu"]').click();
      await nav('landing-cta-teacher').click();
      await nav('teacher-google-login-btn').waitFor();
      assert.equal(await guest.locator('#auth-modal-title').count(), 1);
      const signInHeading = await guest.locator('#auth-modal-title').boundingBox();
      assert.ok(signInHeading && signInHeading.y >= 0 && signInHeading.y + signInHeading.height <= 640);
      console.log('   ✓ Nút giáo viên ở cuối trang Giới thiệu mở đầu biểu mẫu, ngay cả khi tăng cỡ chữ.');

      await guest.setViewportSize({ width: 1280, height: 720 });
      await guest.goto(BASE_URL + '/van-hoc', { waitUntil: 'domcontentloaded' });
      await guest.locator('#library-tab-grammar').focus();
      for (const [key, id] of [['End', 'literature'], ['Home', 'grammar']]) {
        await guest.keyboard.press(key);
        await guest.locator('#library-tab-' + id + '[aria-selected="true"]:focus').waitFor();
      }
      const grammar = guest.locator('#library-panel-grammar');
      await grammar.getByRole('button', { name: 'Bài sau' }).click();
      const title = grammar.locator('h2:focus').first();
      await title.waitFor();
      const [titleBox, toolbar] = await Promise.all([title.boundingBox(), guest.locator('.study-toolbar').boundingBox()]);
      assert.ok(titleBox && toolbar && titleBox.y >= toolbar.y + toolbar.height && titleBox.y + titleBox.height <= 720);
      console.log('   ✓ Home và End đổi thẻ đúng tiêu điểm, Bài sau hiện đầu bài mới.');
    } finally {
      await guest.close();
    }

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

    const youtubeApiCheck = await page.evaluate(async () => {
      const feedRes = await fetch('/api/youtube/feed?topic=All');
      const lessonRes = await fetch('/api/youtube/lesson?urlOrId=9bZkp7q19f0');
      const scriptRes = await fetch('/api/ai/generate-video-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId: 'dy_e2etest',
          platform: 'douyin',
          title: '成都街头小吃：正宗麻辣烫制作秘诀',
          description: '今天带大家去成都夜市尝一尝最地道的四川麻辣烫，香辣过瘾！',
          channelName: '四川美食探店',
          durationSec: 36,
          hskLevel: 3,
        }),
      });
      const scriptJson = await scriptRes.json();
      const unauthSpeakRes = await fetch('/api/youtube/ai-speaking-eval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionZh: '看完这段视频后，请用视频里的生词说一说你的想法。',
          userAnswerZh: '我每天都努力学习汉语。',
          targetWords: ['学习', '汉语'],
        }),
      });
      return {
        feedStatus: feedRes.status,
        lessonStatus: lessonRes.status,
        scriptStatus: scriptRes.status,
        scriptCueCount: Array.isArray(scriptJson?.cues) ? scriptJson.cues.length : 0,
        scriptLastEndMs:
          Array.isArray(scriptJson?.cues) && scriptJson.cues.length > 0
            ? scriptJson.cues[scriptJson.cues.length - 1].endMs
            : 0,
        unauthSpeakStatus: unauthSpeakRes.status,
      };
    });
    assert.equal(youtubeApiCheck.feedStatus, 200);
    assert.equal(youtubeApiCheck.lessonStatus, 200);
    assert.equal(youtubeApiCheck.scriptStatus, 200);
    assert.equal(youtubeApiCheck.scriptCueCount >= 3, true);
    assert.equal(youtubeApiCheck.scriptLastEndMs, 36000);
    assert.equal(youtubeApiCheck.unauthSpeakStatus, 401);

    assert.deepEqual(
      pageErrors,
      [],
      `Expected zero uncaught browser page errors across E2E flows, found: ${pageErrors.join('; ')}`
    );
    console.log('   ✓ API ghi lỗi trình duyệt trả về HTTP 202, /api/youtube/* đã mount & bảo mật (200/200/401) & không có lỗi runtime nào.');
    console.log('✅ Tất cả 4 bài kiểm thử E2E trên trình duyệt thật (Chromium) đều PASS!');
  } finally {
    await browser.close();
    await serverHandle.stop();
  }
}

runE2EFlows()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ E2E Browser Test Failed:', err);
    process.exit(1);
  });
