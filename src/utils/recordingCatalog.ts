import lessonTracks from '../data/lessonAudio.json';
import sceneTracks from '../data/sceneAudio.json';
import dictionaryTracks from '../data/dictionaryAudio.json';
import revisions from '../data/voiceRevisions.json';

const supplemental: Record<string, string> = { ...sceneTracks, ...dictionaryTracks, '你好': 'hello' };

function sceneUrl(name: string): string {
  // A new query invalidates only the corrected tracks in the offline CacheFirst store.
  const version = revisions[name as keyof typeof revisions];
  return '/voices/scenes/' + name + '.mp3' + (version ? '?v=' + version : '');
}

export function recordingFor(text: string, voice: 'xiaoxiao' | 'yunxi'): string | null {
  const key = text.normalize('NFC').replace(/\s+/g, '');
  if (Object.hasOwn(lessonTracks, key)) return `/voices/${voice}/${lessonTracks[key as keyof typeof lessonTracks]}.mp3`;
  if (Object.hasOwn(supplemental, key)) return sceneUrl(supplemental[key]);
  // A period can follow a headword. Keep questions distinct from statements.
  const word = key === '你好吗？' || key === '你好吗?' ? '你好吗' : key.replace(/[.。]$/, '');
  if (Object.hasOwn(dictionaryTracks, word)) return sceneUrl(dictionaryTracks[word as keyof typeof dictionaryTracks]);
  return null;
}

export const offlineRecordings = [...new Set([
  ...Object.values(supplemental).map(sceneUrl),
  ...Object.values(lessonTracks).flatMap(name => ['xiaoxiao', 'yunxi'].map(voice => '/voices/' + voice + '/' + name + '.mp3')),
])];
