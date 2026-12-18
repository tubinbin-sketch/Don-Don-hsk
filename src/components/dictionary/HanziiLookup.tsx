import { ExternalLink } from 'lucide-react';

// Public SearchAction published by Hanzii. Only a short dictionary headword,
// never a paragraph, video link, credentials or speech transcript.
export function hanziiWordUrl(value: string): string | null {
  const word = value.trim().normalize('NFC');
  if (!/^\p{Script=Han}{1,16}$/u.test(word)) return null;
  return 'https://hanzii.net/search/word/' + encodeURIComponent(word) + '?hl=vi';
}

export function HanziiLookup({ word }: { word: string }) {
  const href = hanziiWordUrl(word);
  if (!href) return null;
  return (
    <a
      href={href}
      rel="noopener noreferrer"
      target="_blank"
      referrerPolicy="no-referrer"
      aria-label={`Tra trên Hanzii từ ${word} (mở thẻ mới)`}
      title="Mở từ này trên Hanzii trong thẻ mới"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-primary-text underline decoration-current/40 underline-offset-4 hover:bg-primary-soft"
    >
      Tra trên Hanzii <ExternalLink size={15} aria-hidden="true" />
    </a>
  );
}
