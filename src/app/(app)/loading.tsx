// Squelette affiché immédiatement au changement de page, le temps que le serveur réponde.
// Sa présence permet aussi à Next.js de précharger les pages (rendues dynamiquement) au survol des liens.
function Bar({ className }: { className: string }) {
  return <div className={`skeleton rounded-md ${className}`} />;
}

export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Chargement…</span>
      <div className="mb-6 flex flex-col gap-2">
        <Bar className="h-6 w-44" />
        <Bar className="h-4 w-72 max-w-full" />
      </div>
      <Bar className="mb-5 h-10 w-full max-w-xl rounded-xl" />
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-soft">
        <div className="mb-5 flex items-center justify-between gap-4">
          <Bar className="h-9 w-56 rounded-lg" />
          <Bar className="h-5 w-24" />
        </div>
        <div className="flex flex-col gap-4">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Bar className="h-4 w-4 rounded-full" />
              <Bar className="h-4 flex-1" />
              <Bar className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
