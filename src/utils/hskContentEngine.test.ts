import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTENT_TAXONOMY_SUMMARY,
  HskContentRepository,
  PUBLIC_DOMAIN_LITERATURE,
  STRUCTURED_GRAMMAR_LIBRARY,
  validateContentDraftForPublish,
} from './hskContentEngine';

describe('HSK Content & Learning Engine (Prompt 05)', () => {
  it('defines all 12 structured content categories and public-domain literature works', () => {
    assert.equal(CONTENT_TAXONOMY_SUMMARY.length, 12);
    assert.ok(STRUCTURED_GRAMMAR_LIBRARY.length >= 3);
    assert.ok(PUBLIC_DOMAIN_LITERATURE.length >= 3);
    for (const work of PUBLIC_DOMAIN_LITERATURE) {
      assert.equal(work.license, 'Public Domain');
      assert.ok(work.lines.length >= 2);
      assert.ok(work.keyVocabulary.length >= 2);
    }
  });

  it('prevents AI-generated drafts from being published directly without review and supports versioning + soft delete', () => {
    const repo = new HskContentRepository();
    const aiDraft = repo.create({
      type: 'reading',
      hskLevel: 3,
      topic: 'Du lịch',
      title: 'Bài đọc ngắn về Bắc Kinh',
      hanziBody: '我去年秋天去北京旅游了。',
      pinyinBody: 'Wǒ qùnián qiūtiān qù Běijīng lǚyóu le.',
      meaningVi: 'Mùa thu năm ngoái tôi đi du lịch Bắc Kinh.',
      generatedByAi: true,
      authorName: 'Giáo viên A',
    });

    assert.equal(aiDraft.status, 'draft');
    assert.equal(aiDraft.isOfficialHskList, false);
    assert.equal(aiDraft.version, 1);

    // Không cho xuất bản trực tiếp bản nháp AI chưa qua bước review
    assert.throws(() => repo.publish(aiDraft.id, 'Giáo viên A'), /kiểm duyệt/);

    // Duyệt chuyên môn rồi mới xuất bản
    const reviewed = repo.markReviewed(aiDraft.id, 'Giáo viên A');
    assert.equal(reviewed.status, 'reviewed');
    assert.equal(reviewed.version, 2);

    const published = repo.publish(aiDraft.id, 'Giáo viên A');
    assert.equal(published.status, 'published');
    assert.equal(published.version, 3);

    // Gỡ xuất bản & xóa mềm giữ nguyên lịch sử
    const unpublished = repo.unpublish(aiDraft.id, 'Giáo viên A');
    assert.equal(unpublished.status, 'draft');

    const deleted = repo.softDelete(aiDraft.id, 'Giáo viên A');
    assert.equal(deleted.status, 'archived');
    assert.ok(deleted.deletedAt);
    assert.equal(repo.list().length, 0);
    assert.equal(repo.list({ includeDeleted: true }).length, 1);
    assert.equal(deleted.history.length, 5);
  });

  it('validates content drafts strictly and safely imports valid JSON records', () => {
    const bad = validateContentDraftForPublish({
      title: 'ab',
      hanziBody: 'no hanzi here',
      meaningVi: '',
      hskLevel: 9 as any,
    });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.length >= 3);

    const repo = new HskContentRepository();
    const result = repo.importFromJson(
      JSON.stringify([
        {
          type: 'vocabulary',
          hskLevel: 2,
          topic: 'Gia đình',
          title: 'Từ vựng gia đình',
          hanziBody: '爸爸妈妈很爱我。',
          meaningVi: 'Bố mẹ rất yêu tôi.',
        },
        { title: 'Invalid without hanzi', hanziBody: 'abc', meaningVi: 'x', hskLevel: 1 },
      ]),
      'Biên tập viên'
    );
    assert.equal(result.imported, 1);
    assert.equal(result.skipped, 1);
    assert.equal(repo.list().length, 1);
  });
});
