import { WordModel } from '../toys/WordModel';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle, Mic, Snail, Square, Volume2 } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { generateContextualDialogue } from '../../utils/hskStudyHelpers';
import { cancelChineseSpeech, getSpeechGeneration, getSlowSpeechRate, speakChineseAsync } from '../../utils/speech';
import { PronunciationResultBanner, usePronunciationPractice } from '../PronunciationPracticeWidget';
import { SlideIllustration } from '../SlideIllustration';
import { HighlightWord } from './WordInsightTabs';

interface Props {
  slide: VocabSlide;
  showPinyin: boolean;
  showMeaning: boolean;
  rate: number;
  onUpdateImage: (url: string) => void;
}

export function LessonExample({ slide, showPinyin, showMeaning, rate, onUpdateImage }: Props) {
  const [dialogue, setDialogue] = useState(false);
  const [reading, setReading] = useState<number | null>(null);
  const [fullConversation, setFullConversation] = useState(false);
  const owner = useRef<number | null>(null);
  const sentence = (slide.exampleHanzi || '').replace(/\s+/g, '');
  const turns = dialogue ? generateContextualDialogue(slide).turns : [];
  const practice = usePronunciationPractice(sentence, slide.examplePinyin, slide.id, (result) => {
    try {
      const key = 'hanu_student_reading_eval_history_v2';
      const history = JSON.parse(localStorage.getItem(key) || '[]');
      const timestamp = Date.now();
      history.unshift({
        id: 'sp-' + timestamp, timestamp, hanzi: slide.hanzi, targetSentence: sentence,
        transcript: result.transcript, score: result.score, feedback: result.feedback,
      });
      localStorage.setItem(key, JSON.stringify(history.slice(0, 50)));
      window.dispatchEvent(new CustomEvent('hanu_reading_history_updated'));
    } catch { /* practice also works with storage disabled */ }
  });

  // A different word, the mic or a second tap may take ownership mid-sentence.
  const stop = () => {
    if (owner.current === getSpeechGeneration()) cancelChineseSpeech();
    owner.current = null;
  };
  useEffect(() => stop, []);

  const play = async (index: number, all = false, speed = rate) => {
    const toggleOff = reading === index && all === fullConversation;
    stop();
    setReading(null);
    setFullConversation(false);
    if (toggleOff) return;
    setFullConversation(all);
    const end = all ? turns.length : index + 1;
    for (let i = index; i < end; i++) {
      setReading(i);
      let unavailable = false;
      const playback = speakChineseAsync(i < 0 ? sentence : turns[i].hanziLine, speed, {
        onUnavailable: () => { unavailable = true; },
      });
      const generation = getSpeechGeneration();
      owner.current = generation;
      await playback;
      if (owner.current !== generation) return;
      if (unavailable || generation !== getSpeechGeneration()) break;
    }
    owner.current = null;
    setReading(null);
    setFullConversation(false);
  };

  const toggleMode = () => {
    stop();
    setDialogue(!dialogue);
    setReading(null);
    setFullConversation(false);
  };
  const togglePractice = () => {
    cancelChineseSpeech();
    practice.startOrStopPractice();
  };
  return (
    <div data-testid="scene-and-example-column">
      {dialogue ? (
        <div className="lesson-dialogue" data-testid="contextual-dialogue-panel">
          <div className="lesson-example-tools">
            <button type="button" data-testid="col3-tab-example" onClick={toggleMode}>Quay lại ví dụ</button>
            <button type="button" data-testid="play-dialogue-karaoke-btn"
              onClick={() => { if (fullConversation) { stop(); setFullConversation(false); setReading(null); } else void play(0, true); }}>
              {fullConversation ? <Square size={15} /> : <Volume2 size={17} />}
              {fullConversation ? 'Dừng' : 'Nghe hội thoại'}
            </button>
          </div>
          {turns.map((turn, i) => (
            <button type="button" key={i} className="lesson-turn" data-testid={`dialogue-turn-${i}`}
              aria-pressed={reading === i} onClick={() => void play(i)}>
              <small>{turn.speakerName}</small>
              <span lang="zh-Hans" className="font-hanzi"><HighlightWord text={turn.hanziLine} word={slide.hanzi} /></span>
              {showPinyin && <span className="font-dondon text-base" data-testid={`dialogue-pinyin-${i}`}>{turn.pinyinLine}</span>}
              {showMeaning && <span data-testid={`dialogue-meaning-${i}`}>{turn.meaningLine}</span>}
              {reading === i ? <Square size={16} /> : <Volume2 size={17} />}
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="lesson-example" data-testid="scene-example-card">
            <div data-testid="inline-slide-illustration" className="lesson-picture">
              <SlideIllustration illustrationKey={slide.illustrationKey} hanzi={slide.hanzi} pinyin={showPinyin ? slide.pinyin : ''}
                meaning={showMeaning ? slide.meaning : ''} exampleHanzi={slide.exampleHanzi} exampleMeaning={slide.exampleMeaning}
                imageUrl={slide.imageUrl} onUpdateImageUrl={onUpdateImage} />
            </div>
            <div className="lesson-example-copy">
              <p data-testid="scene-example-hanzi" lang="zh-Hans" className="font-hanzi">
                <HighlightWord text={sentence} word={slide.hanzi} />
              </p>
              {showPinyin && <p className="font-dondon text-base text-primary-text">{slide.examplePinyin}</p>}
              {showMeaning && <p>{slide.exampleMeaning}</p>}
              {!sentence ? <p className="text-ink-muted">Từ này chưa có câu ví dụ.</p> : (
              <div className="lesson-example-tools">
                <button type="button" disabled={practice.isRecording} onClick={() => void play(-1)}>
                  {reading === -1 ? <Square size={15} /> : <Volume2 size={17} />}
                  {reading === -1 ? 'Dừng' : 'Nghe câu'}
                </button>
                <button type="button" disabled={practice.isRecording} onClick={() => void play(-2, false, getSlowSpeechRate(rate))}
                  aria-label="Nghe chậm câu ví dụ">{reading === -2 ? <Square size={16} /> : <Snail size={17} />}</button>
                <button type="button" onClick={togglePractice} aria-pressed={practice.isRecording} data-testid="lesson-sentence-practice">
                  <Mic size={16} />{practice.isRecording ? 'Dừng thu' : 'Đọc câu'}
                </button>
              </div>
              )}
            </div>
          </div>
          <PronunciationResultBanner result={practice.result} error={practice.error} targetHanzi={sentence}
            onClose={practice.clearResult} onRetry={togglePractice} testId="speech-eval-result-card" />
          {sentence && <div className="lesson-example-links">
            <WordModel word={slide.hanzi} library />
            <button type="button" data-testid="toggle-contextual-dialogue-btn" onClick={toggleMode} disabled={practice.isRecording}>
              <MessageCircle size={16} /> Hội thoại
            </button>
            <Link to={`/tu-dien?dich=${encodeURIComponent(sentence)}`}>Dịch câu <ArrowRight size={15} /></Link>
          </div>}
        </>
      )}
    </div>
  );
}
