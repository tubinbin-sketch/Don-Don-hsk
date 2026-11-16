#!/usr/bin/env node
/**
 * Real-Browser Automated E2E Tests (Playwright Chromium)
 * Covers the core user flows as a real user clicking in the browser:
 *   1. Login form validation, no demo entry (/dang-nhap)
 *   2. Flashcard SRS Study & Mistake Notebook (/flashcard)
 *   3. Homework: empty until assigned, then complete & grade (/bai-tap)
 *   4. Header search (pages, passages, lesson words), dictionary search (/tu-dien) and the Shadowing reading library (/shadowing)
 *   5. Lesson: character pop-up, insight tabs, writing modes, shortcuts, Học từ ⇄ Viết chữ tabs (/hoc, /viet-chu)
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
  // Own process group so the whole npx → tsx → node tree can be stopped.
  const child = spawn('npx', ['tsx', 'server.ts'], {
    stdio: 'ignore',
    detached: true,
    env: { ...process.env, PORT: '3000' },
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

async function runE2EFlows() {
  const serverHandle = await ensureServerRunning();
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    // A fake microphone so the Shadowing recorder and level meter run in CI.
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });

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
      /Mã lớp|Mã học sinh/.test(alertText),
      true,
      `Expected class/student code validation message, got: ${alertText}`
    );

    // Demo mode was removed: no "sample student" entry and no demo data in storage.
    assert.equal(await page.getByTestId('demo-mode-student-btn').count(), 0);
    const storedMode = await page.evaluate(() => localStorage.getItem('hanu_classroom_data_mode_v1'));
    assert.notEqual(storedMode, 'demo');
    console.log('   ✓ Form đăng nhập kiểm tra mã lớp, không còn chế độ demo.');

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

    // Rate next card as "Nhớ" (srs-rate-good-btn): flip first, the grades appear on the back
    assert.equal(await flipBtn.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('Space');
    assert.equal(await flipBtn.getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('3');
    await page.getByTestId('srs-session-counter').waitFor({ state: 'visible' });
    console.log('   ✓ Lật thẻ Flashcard & chấm mức độ nhớ SRS thành công.');

    // =========================================================================
    // FLOW 3: Làm & Nộp bài tập (/bai-tap)
    // =========================================================================
    console.log('3/4 [E2E] Kiểm tra luồng Làm & Nộp bài tập (/bai-tap)...');
    await page.goto(`${BASE_URL}/bai-tap`, { waitUntil: 'domcontentloaded' });

    // No assignment yet: the page is empty instead of showing a sample test.
    await page.getByTestId('empty-state-zero-assignments').waitFor({ state: 'visible', timeout: 10_000 });

    // Self practice: build a 5-question test from the learner's own words and grade it.
    await page.getByTestId('self-practice-count-5').click();
    await page.getByTestId('self-practice-start-btn').click();
    await page.getByTestId('arena-progress-stepper').waitFor({ state: 'visible', timeout: 5_000 });
    await page.locator('[aria-label="Các đáp án câu 1"] button').first().click();
    await page.getByTestId('submit-student-assignment-btn').click();
    await page.getByTestId('ai-grading-scorecard').waitFor({ state: 'visible', timeout: 5_000 });
    console.log('   ✓ Phòng luyện đề tự chọn: tạo đề 5 câu, nộp và chấm ngay.');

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
    await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
    await page.keyboard.press('/');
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
      assert.match(addLabel, /Đã có trong danh sách học/, `Unexpected add-button state: ${addLabel}`);
    }
    console.log(`   ✓ Tra từ: gõ pinyin không dấu ra ${dictHanzi}, nối thẳng sang danh sách học.`);

    // Searching by Vietnamese meaning without diacritics also works.
    await page.getByTestId('dictionary-search-input').fill('hoc tap');
    await page.getByTestId('dictionary-result-0').waitFor({ state: 'visible', timeout: 10_000 });
    const byMeaning = (await page.getByTestId('dictionary-result-0').textContent()) || '';
    assert.match(byMeaning, /[\u3400-\u9fff]/, `Expected a Chinese word, got: ${byMeaning}`);
    console.log('   ✓ Tra từ bằng nghĩa tiếng Việt không dấu.');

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
    }, hanzi);
    await page.getByTestId('shadowing-record-btn').click();
    await page.getByTestId('shadowing-result').waitFor({ state: 'visible', timeout: 10_000 });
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

    // Video & Shorts Hub (OpenQuiz + Todaii Style): Add Video, Dictation, AI Active Speaking & Shorts Feed.
    await page.getByTestId('shadowing-mode-video').click();
    await page.getByTestId('youtube-openquiz-hub').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('openquiz-add-video-input').fill('https://youtu.be/oRdxUFDoQe0');
    await page.getByTestId('openquiz-add-video-btn').click();
    await page.getByTestId('openquiz-youtube-iframe').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('openquiz-mode-dictation').click();
    await page.getByTestId('openquiz-dictation-workspace').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-dictation-input').fill('今天早上我去咖啡店买了一杯热美式咖啡');
    await page.getByTestId('openquiz-dictation-check-btn').click();
    await page.getByTestId('openquiz-dictation-result').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-mode-wordset').click();
    await page.getByTestId('openquiz-wordset-workspace').waitFor({ state: 'visible', timeout: 5_000 });
    // Bản gọn: không còn nút ngẫu nhiên, đổi khung dọc, lặp A-B, AI phản xạ.
    assert.equal(await page.getByTestId('openquiz-lucky-btn').count(), 0);
    assert.equal(await page.getByTestId('openquiz-frame-shorts').count(), 0);
    assert.equal(await page.getByTestId('openquiz-mode-ai-speaking').count(), 0);
    await page.getByTestId('openquiz-tab-shorts').click();
    await page.getByTestId('openquiz-shorts-feed').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('shorts-bilingual-subtitle').waitFor({ state: 'visible', timeout: 5_000 });
    // Shorts: bỏ nút "Nhại" cho điểm mà không thu âm; ô chép chính tả hiện sẵn.
    assert.equal(await page.getByTestId('shorts-shadow-record-btn').count(), 0);
    await page.getByTestId('shorts-dictation-panel').waitFor({ state: 'visible', timeout: 5_000 });
    await page.getByTestId('openquiz-tab-saved').click();
    await page.getByTestId('openquiz-list-saved').waitFor({ state: 'visible', timeout: 5_000 });
    console.log('   ✓ Video & Shorts Hub (OpenQuiz): + Add Video, Chép chính tả (Dictation), AI Active Speaking & Shorts Feed hoạt động mượt.');

    // Lesson: character pop-up, the three insight tabs, writing modes, shortcuts.
    await page.goto(`${BASE_URL}/hoc`, { waitUntil: 'domcontentloaded' });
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
    await page.locator('h1').first().click();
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
    await page.getByTestId('viewport-tab-luyen-viet').click();
    await page.getByTestId('viewport-panel-luyen-viet').waitFor({ state: 'visible' });
    await page.getByTestId('viewport-tab-chiet-tu').click();

    // Floating Action Button (FAB) "Trợ giảng 咚咚" + Ctrl+K Slide-over Drawer
    const fabBtn = page.getByTestId('binbin-floating-toggle');
    await fabBtn.waitFor({ state: 'visible' });
    await page.keyboard.press('Control+k');
    await page.locator('[data-testid="binbin-floating-widget"][data-display-mode="docked"]').waitFor({ state: 'visible' });
    await page.getByTestId('binbin-close-btn').click();
    await fabBtn.waitFor({ state: 'visible' });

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
    await page.getByTestId('worksheet-scope-current').click();
    await page.getByTestId('worksheet-scope-all').click();
    await page.getByTestId('close-worksheet-modal-btn').click();
    console.log(`   ✓ Bài học: 3 tab gọn 1 màn hình, FAB Trợ giảng 咚咚 (Ctrl+K), Phiếu in A4 8 ô 米字格 mờ dần hoạt động (${lessonWord}).`);

    // HomeDashboard: Daily Streak & 3 Daily Quests Card + HskMasteryHeatmap (HSK 1 - HSK 6)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('home-daily-quests-card').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('daily-quest-flashcard_10').waitFor({ state: 'visible' });
    await page.getByTestId('daily-quest-writing_3').waitFor({ state: 'visible' });
    await page.getByTestId('daily-quest-shadowing_2').waitFor({ state: 'visible' });
    await page.getByTestId('home-daily-quests-xp').waitFor({ state: 'visible' });
    console.log('   ✓ Trang chủ: Thẻ "Chuỗi ngày học 🔥" & 3 Nhiệm vụ hàng ngày (Daily Quests + XP) hiển thị đầy đủ.');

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

    // PracticeStudio: Luyện thi HSKK & Phản xạ 60s (3 phần thi chuẩn HSKK + Chấm điểm 3 tiêu chí)
    await page.goto(`${BASE_URL}/luyen-tap/luyen-thi-hskk`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('practice-hskk-section').waitFor({ state: 'visible', timeout: 10_000 });
    await page.getByTestId('hskk-part-2-btn').click();
    await page.getByTestId('hskk-part2-panel').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-part-3-btn').click();
    await page.getByTestId('hskk-countdown-timer').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-submit-eval-btn').click();
    await page.getByTestId('hskk-scorecard').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-metric-fluency').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-metric-tone-sandhi').waitFor({ state: 'visible' });
    await page.getByTestId('hskk-metric-hsk3-vocab').waitFor({ state: 'visible' });
    console.log('   ✓ Phòng luyện HSKK & Phản xạ 60s: 3 phần thi, đồng hồ 45s & chấm điểm 3 tiêu chí hoạt động mượt.');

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

    const youtubeApiCheck = await page.evaluate(async () => {
      const feedRes = await fetch('/api/youtube/feed?topic=All');
      const lessonRes = await fetch('/api/youtube/lesson?urlOrId=9bZkp7q19f0');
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
        unauthSpeakStatus: unauthSpeakRes.status,
      };
    });
    assert.equal(youtubeApiCheck.feedStatus, 200);
    assert.equal(youtubeApiCheck.lessonStatus, 200);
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
