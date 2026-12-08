/**
 * A speech bubble's curved tail, drawn below the bubble so the bubble reads as an icon speaking. Its colours come from
 * the bubble's --bubble-bg and --bubble-border (see .speech-tail in globals.css). `flip` points it right instead of left.
 */
export function SpeechTail({ className, flip = false }: { className: string; flip?: boolean }) {
  return (
    <svg className={`speech-tail ${className}${flip ? " speech-tail-flip" : ""}`} width="18" height="13" viewBox="0 0 18 13" aria-hidden>
      <path className="fill" d="M17 0 Q11 8 1 12 Q7 6 6 0 Z" />
      <path className="stroke" d="M17 0 Q11 8 1 12 Q7 6 6 0" />
    </svg>
  );
}
