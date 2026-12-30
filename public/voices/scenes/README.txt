Mandarin audio for 3D vocabulary and everyday shadowing in DonDon HSK

Synthetic speech generated locally using MyShell.ai MeloTTS (MIT, 2024)
https://github.com/myshell-ai/MeloTTS via sherpa-onnx (vits-melo-tts-zh_en).
One Mandarin voice is shared across both packs for these supplementary clips.

The vocabulary recordings use teaching-oriented pitch contours.
The 60 dialog-* recordings cover the questions and replies in
src/data/shadowingEveryday.ts. The five practice-* recordings complete the
opening exercises. Each line was synthesized as a whole utterance
using its context-specific readings, neutral tones and connected-speech tone
changes. The original pinyin remains visible for study.

The 35 city-* recordings cover the remaining lines for the 18 roleplay
turns in src/data/cityMissions.ts. The request 请给我一杯水。 uses the
existing dual-voice starter deck recording. The six listening exercises
reuse the corresponding dialog-* pairs.

Only rendered audio is included. The exact phrase and filename pairs are
listed in src/data/sceneAudio.json.

The 60 dict-* tracks cover common words, connected tones and polyphonic readings
in src/data/dictionaryAudio.json. They are synthetic Mandarin audio from
the same MeloTTS model. The recordings are packaged locally with DonDon HSK.
Hanzii only provides an optional external search destination.

The idiom-* tracks are the ten daily idioms in the sidebar and picture
library. They use the same local MeloTTS voice, recorded as whole phrases
with connected tones for 不 and 一 and the contextual reading sì for 似
in 光阴似箭. They are available in both voice packs.

The six tip-* tracks use local MeloTTS Mandarin for complete phrases in
src/data/dailyTips.ts, including unstressed le, de and ma. The examples
不是, 一个, 一天 and 你好 reuse dict-not, dict-one, dict-day and hello.

The tone-* tracks are isolated Mandarin syllables for dictionary lookups
and side-by-side tone listening. They were rendered locally with the same
MeloTTS model and pitch-adjusted in Praat. See src/data/readingAudio.json
for the readings. They are never concatenated to synthesize sentences.

The 67 card-* and 107 usage-* tracks complete the picture library.
They use the same local Mandarin model for both voice settings. Each
example was synthesized as a complete sentence. Several single-word
tracks use Praat pitch adjustment to clarify the lexical tone.
