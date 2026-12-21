import { cancelChineseSpeech, getSpeechGeneration, speakChineseAsync } from './speech';

type Controls = {
  play: typeof speakChineseAsync;
  stop: () => void;
  generation: () => number;
};
const speech = { play: speakChineseAsync, stop: cancelChineseSpeech, generation: getSpeechGeneration };
export type Playback = { id: number; stage: 'first' | 'pause' | 'second' | 'error'; pair: boolean; text: string };

// A single player owns all the buttons in the review. A different app feature
// can also take the speech channel, including during the gap between words.
export function createPairPlayer(onStage: (state: Playback | null) => void, audio: Controls = speech) {
  let runId = 0;
  let owner: number | undefined;
  let resume: (() => void) | undefined;

  function stop() {
    runId++;
    resume?.();
    if (owner === audio.generation()) audio.stop();
    owner = undefined;
  }

  async function play(id: number, first: string, second?: string) {
    stop();
    const run = runId;
    const pair = !!second;
    let text = first;
    try {
      for (const stage of ['first', 'second'] as const) {
        if (stage === 'second') {
          if (!second) break;
          onStage({ id, stage: 'pause', pair, text });
          await new Promise<void>(resolve => {
            const timer = setTimeout(finish, 450);
            function finish() { clearTimeout(timer); resume = undefined; resolve(); }
            resume = finish;
          });
          if (run !== runId) return;
          if (owner !== audio.generation()) break;
          text = second;
        }
        onStage({ id, stage, pair, text });
        let unavailable = false;
        const playback = audio.play(text, undefined, { onUnavailable: () => { unavailable = true; } });
        owner = audio.generation();
        await playback;
        if (run !== runId) return;
        if (owner !== audio.generation()) break;
        if (unavailable) {
          owner = undefined;
          onStage({ id, stage: 'error', pair, text });
          return;
        }
      }
      owner = undefined;
      onStage(null);
    } catch {
      if (run !== runId) return;
      stop();
      onStage({ id, stage: 'error', pair, text });
    }
  }
  return { play, stop };
}
