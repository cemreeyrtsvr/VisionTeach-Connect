// Visual-only toast (aria-hidden). Screen readers get the same text from the polite live region;
// never call this directly — use useAnnounce(), which renders it through VoiceProvider.
export function Toast({ text }: { text: string | null }) {
  return <div className={'toast' + (text ? ' show' : '')} aria-hidden="true">{text}</div>;
}
