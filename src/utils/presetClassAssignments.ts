import type { UploadedAssignmentPackage } from './assignmentParser';
import type { ClassStudentRecord } from './chineseEngine';
import type { ClassSubmissionRecord } from '../components/classroom/classroomRosterData';

export interface PresetAssignmentOption {
  id: string;
  level: 'HSK 1' | 'HSK 2' | 'HSK 3';
  title: string;
  description: string;
  questionSummary: string;
  build: (options?: {
    teacherName?: string;
    dueDate?: string;
    customTitle?: string;
  }) => UploadedAssignmentPackage;
}

export const PRESET_HSK_ASSIGNMENTS: PresetAssignmentOption[] = [
  {
    id: 'preset-hsk1-greetings',
    level: 'HSK 1',
    title: 'HSK 1 · Chào hỏi & Sinh hoạt hằng ngày',
    description: '2 câu trắc nghiệm, 1 câu sắp xếp, 1 câu đặt câu tự luận (có gợi ý chấm nháp).',
    questionSummary: '4 câu · MC + Sắp xếp + Tự luận',
    build: (options = {}) => ({
      id: `preset-hsk1-greetings-${Date.now()}`,
      fileName: 'HSK1_Chao_hoi_co_ban.txt',
      fileType: 'pasted',
      sessionNumber: 1,
      sessionTitle: options.customTitle?.trim() || 'HSK 1 · Chào hỏi & Sinh hoạt hằng ngày',
      uploadedAt: new Date().toISOString(),
      dueDate: options.dueDate || '',
      teacherName: options.teacherName || 'Giáo viên HSK',
      multipleChoiceList: [
        {
          id: 'p1-mc-1',
          type: 'fill-blank',
          targetWord: '学习',
          prompt: 'Chọn từ thích hợp điền vào chỗ trống:',
          question: '我每天都____汉语。',
          pinyinSentence: 'Wǒ měitiān dōu ____ Hànyǔ.',
          options: [
            { key: 'A', label: '学习 (xuéxí)', isCorrect: true },
            { key: 'B', label: '喝茶 (hē chá)', isCorrect: false },
            { key: 'C', label: '睡觉 (shuìjiào)', isCorrect: false },
            { key: 'D', label: '天气 (tiānqì)', isCorrect: false },
          ],
          explanation: '“学习汉语” nghĩa là học tiếng Trung.',
        },
        {
          id: 'p1-mc-2',
          type: 'meaning',
          targetWord: '朋友',
          prompt: 'Chọn nghĩa tiếng Việt đúng của từ “朋友”:',
          question: '他是我的好朋友。',
          pinyinSentence: 'Tā shì wǒ de hǎo péngyou.',
          options: [
            { key: 'A', label: 'Giáo viên', isCorrect: false },
            { key: 'B', label: 'Bạn bè', isCorrect: true },
            { key: 'C', label: 'Bác sĩ', isCorrect: false },
            { key: 'D', label: 'Học sinh', isCorrect: false },
          ],
          explanation: '“朋友 (péngyou)” nghĩa là bạn bè.',
        },
      ],
      sentenceOrderingList: [
        {
          id: 'p1-so-1',
          targetWord: '喜欢',
          vietnameseMeaning: 'Tôi rất thích uống trà.',
          pinyin: 'Wǒ hěn xǐhuan hē chá.',
          correctTokens: ['我', '很', '喜欢', '喝茶'],
          tokensShuffled: ['喝茶', '我', '喜欢', '很'],
          explanation: 'Cấu trúc Chủ ngữ + 很 + 喜欢 + Tân ngữ.',
          modelSentence: '我很喜欢喝茶',
        },
      ],
      essayList: [
        {
          id: 'p1-es-1',
          targetWord: '学习',
          pinyin: 'xuéxí',
          meaning: 'học tập',
          suggestedPrompt: 'Đặt 1 câu tiếng Trung hoàn chỉnh có chứa từ “学习” (học tập).',
          sampleSentence: '我每天晚上学习汉语。',
          samplePinyin: 'Wǒ měitiān wǎnshang xuéxí Hànyǔ.',
          sampleTranslation: 'Tôi học tiếng Trung mỗi buổi tối.',
        },
      ],
    }),
  },
  {
    id: 'preset-hsk2-daily',
    level: 'HSK 2',
    title: 'HSK 2 · Thời tiết, Du lịch & Sức khỏe',
    description: '2 câu trắc nghiệm, 1 câu sắp xếp, 1 câu tự luận đặt câu.',
    questionSummary: '4 câu · MC + Sắp xếp + Tự luận',
    build: (options = {}) => ({
      id: `preset-hsk2-daily-${Date.now()}`,
      fileName: 'HSK2_Doi_song_hang_ngay.txt',
      fileType: 'pasted',
      sessionNumber: 2,
      sessionTitle: options.customTitle?.trim() || 'HSK 2 · Thời tiết, Du lịch & Sức khỏe',
      uploadedAt: new Date().toISOString(),
      dueDate: options.dueDate || '',
      teacherName: options.teacherName || 'Giáo viên HSK',
      multipleChoiceList: [
        {
          id: 'p2-mc-1',
          type: 'fill-blank',
          targetWord: '准备',
          prompt: 'Chọn từ thích hợp điền vào chỗ trống:',
          question: '下个月我____去北京旅游。',
          pinyinSentence: 'Xià gè yuè wǒ ____ qù Běijīng lǚyóu.',
          options: [
            { key: 'A', label: '准备 (zhǔnbèi)', isCorrect: true },
            { key: 'B', label: '便宜 (piányi)', isCorrect: false },
            { key: 'C', label: '眼睛 (yǎnjing)', isCorrect: false },
            { key: 'D', label: '西瓜 (xīguā)', isCorrect: false },
          ],
          explanation: '“准备 + Động từ” diễn tả dự định, chuẩn bị làm việc gì đó.',
        },
        {
          id: 'p2-mc-2',
          type: 'meaning',
          targetWord: '锻炼',
          prompt: 'Từ “锻炼身体” có nghĩa là gì?',
          question: '爷爷每天早上都去公园锻炼身体。',
          pinyinSentence: 'Yéye měitiān zǎoshang dōu qù gōngyuán duànliàn shēntǐ.',
          options: [
            { key: 'A', label: 'Đi mua sắm', isCorrect: false },
            { key: 'B', label: 'Nấu bữa sáng', isCorrect: false },
            { key: 'C', label: 'Tập thể dục rèn luyện sức khỏe', isCorrect: true },
            { key: 'D', label: 'Đọc báo buổi sáng', isCorrect: false },
          ],
          explanation: '“锻炼身体 (duànliàn shēntǐ)” nghĩa là tập thể dục.',
        },
      ],
      sentenceOrderingList: [
        {
          id: 'p2-so-1',
          targetWord: '已经',
          vietnameseMeaning: 'Anh ấy đã đến sân bay rồi.',
          pinyin: 'Tā yǐjīng dào jīchǎng le.',
          correctTokens: ['他', '已经', '到', '机场了'],
          tokensShuffled: ['到', '机场了', '他', '已经'],
          explanation: 'Phó từ “已经” đứng trước động từ “到”.',
          modelSentence: '他已经到机场了',
        },
      ],
      essayList: [
        {
          id: 'p2-es-1',
          targetWord: '准备',
          pinyin: 'zhǔnbèi',
          meaning: 'chuẩn bị, dự định',
          suggestedPrompt: 'Đặt 1 câu tiếng Trung với từ “准备” (chuẩn bị / dự định).',
          sampleSentence: '我准备今年参加HSK考试。',
          samplePinyin: 'Wǒ zhǔnbèi jīnnián cānjiā HSK kǎoshì.',
          sampleTranslation: 'Tôi dự định năm nay sẽ tham gia kỳ thi HSK.',
        },
      ],
    }),
  },
  {
    id: 'preset-hsk3-spring',
    level: 'HSK 3',
    title: 'HSK 3 · Mùa xuân, Thói quen & Cảm xúc',
    description: '2 câu trắc nghiệm, 1 câu sắp xếp, 1 câu đặt câu có từ khóa HSK 3.',
    questionSummary: '4 câu · MC + Sắp xếp + Tự luận',
    build: (options = {}) => ({
      id: `preset-hsk3-spring-${Date.now()}`,
      fileName: 'HSK3_Mua_xuan_va_thoi_quen.txt',
      fileType: 'pasted',
      sessionNumber: 14,
      sessionTitle: options.customTitle?.trim() || 'HSK 3 · Mùa xuân, Thói quen & Cảm xúc',
      uploadedAt: new Date().toISOString(),
      dueDate: options.dueDate || '',
      teacherName: options.teacherName || 'Giáo viên HSK',
      multipleChoiceList: [
        {
          id: 'p3-mc-1',
          type: 'fill-blank',
          targetWord: '温暖',
          prompt: 'Chọn từ thích hợp điền vào chỗ trống:',
          question: '春天来了，阳光非常____。',
          pinyinSentence: 'Chūntiān lái le, yángguāng fēicháng ____.',
          options: [
            { key: 'A', label: '温暖 (wēnnuǎn)', isCorrect: true },
            { key: 'B', label: '空调 (kōngtiáo)', isCorrect: false },
            { key: 'C', label: '行李箱 (xínglǐxiāng)', isCorrect: false },
            { key: 'D', label: '护照 (hùzhào)', isCorrect: false },
          ],
          explanation: '“温暖 (wēnnuǎn)” dùng để miêu tả ánh nắng hoặc không khí ấm áp.',
        },
        {
          id: 'p3-mc-2',
          type: 'meaning',
          targetWord: '习惯',
          prompt: 'Chọn nghĩa phù hợp nhất của “习惯” trong câu sau:',
          question: '我已经习惯早睡早起了。',
          pinyinSentence: 'Wǒ yǐjīng xíguàn zǎoshuì zǎoqǐ le.',
          options: [
            { key: 'A', label: 'Lo lắng', isCorrect: false },
            { key: 'B', label: 'Quen với / Thói quen', isCorrect: true },
            { key: 'C', label: 'Thay đổi', isCorrect: false },
            { key: 'D', label: 'Quyết định', isCorrect: false },
          ],
          explanation: '“习惯 (xíguàn)” làm động từ có nghĩa là đã quen với việc gì đó.',
        },
      ],
      sentenceOrderingList: [
        {
          id: 'p3-so-1',
          targetWord: '努力',
          vietnameseMeaning: 'Càng học chăm chỉ, tiếng Trung càng tiến bộ.',
          pinyin: 'Yuè nǔlì xuéxí, Hànyǔ yuè jìnbù.',
          correctTokens: ['越努力学习，', '汉语', '越', '进步'],
          tokensShuffled: ['越', '汉语', '进步', '越努力学习，'],
          explanation: 'Cấu trúc “越 A 越 B” diễn tả sự tăng tiến tương ứng.',
          modelSentence: '越努力学习，汉语越进步',
        },
      ],
      essayList: [
        {
          id: 'p3-es-1',
          targetWord: '温暖',
          pinyin: 'wēnnuǎn',
          meaning: 'ấm áp',
          suggestedPrompt: 'Đặt 1 câu tiếng Trung hoàn chỉnh có sử dụng từ “温暖” (ấm áp).',
          sampleSentence: '今天天气很温暖，我们去公园散步吧。',
          samplePinyin: 'Jīntiān tiānqì hěn wēnnuǎn, wǒmen qù gōngyuán sànbù ba.',
          sampleTranslation: 'Hôm nay thời tiết rất ấm áp, chúng ta đi công viên dạo bộ nhé.',
        },
      ],
    }),
  },
];

export function buildPresetAssignmentPackage(
  presetId: string,
  options?: { teacherName?: string; dueDate?: string; customTitle?: string }
): UploadedAssignmentPackage | null {
  const found = PRESET_HSK_ASSIGNMENTS.find((p) => p.id === presetId);
  if (!found) return null;
  return found.build(options);
}

function parseRatioPercent(raw?: string): number | null {
  const m = String(raw || '').match(/(\d+)\s*\/\s*(\d+)/);
  if (!m) return null;
  const total = Number(m[2]);
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.round((Number(m[1]) / total) * 100);
}

/**
 * Pure helper deriving concise Vietnamese weak-skill tags for a student
 * from their roster record and latest submission (for the Teacher Progress Table and CSV export).
 */
export function deriveStudentWeakSkills(
  student: Pick<
    ClassStudentRecord,
    'status' | 'totalPoints' | 'vocabScore' | 'quizScore' | 'pronunciationScore' | 'reviewWords'
  >,
  latestSubmission?: Pick<ClassSubmissionRecord, 'aiGrading' | 'score'>
): string[] {
  if (!student.status || student.status === 'Chưa nộp') {
    return ['Chưa nộp bài'];
  }

  const weak: string[] = [];

  const vocabPct = parseRatioPercent(student.vocabScore);
  if (vocabPct !== null && vocabPct < 75) {
    weak.push('Từ vựng');
  }

  const quizPct = parseRatioPercent(student.quizScore);
  if (quizPct !== null && quizPct < 80) {
    weak.push('Trắc nghiệm & Ngữ pháp');
  }

  if (typeof student.pronunciationScore === 'number' && student.pronunciationScore < 75) {
    weak.push('Phát âm');
  }

  const aiAvg = latestSubmission?.aiGrading?.averageScore;
  if (
    latestSubmission?.aiGrading?.status === 'graded' &&
    typeof aiAvg === 'number' &&
    aiAvg < 80
  ) {
    weak.push('Tự luận / Đặt câu');
  }

  if (Array.isArray(student.reviewWords) && student.reviewWords.length > 0) {
    weak.push(`Từ cần ôn (${student.reviewWords.slice(0, 3).join(', ')})`);
  }

  if (weak.length === 0 && (student.totalPoints ?? 0) < 60) {
    weak.push('Cần ôn tổng hợp');
  }

  return weak;
}
