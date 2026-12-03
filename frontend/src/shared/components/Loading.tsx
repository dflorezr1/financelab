export function LoadingMessage({ className, text }: { className: string; text: string }) {
  return <p className={className} aria-live="polite">{text}</p>;
}

export function LoadingPanel({ className, text }: { className: string; text: string }) {
  return (
    <section aria-live="polite" className={className}>
      <p>{text}</p>
    </section>
  );
}
