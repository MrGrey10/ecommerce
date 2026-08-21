export function PreviewBar({ returnTo, status }: { returnTo: string; status: string }) {
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-ink-900 px-6 py-3 text-paper">
      <p className="type-micro">
        Draft preview · this version is {status} and is not visible to anyone else
      </p>
      <a
        href={`/api/preview/exit?to=${encodeURIComponent(returnTo)}`}
        className="rounded-sm border border-paper/40 px-3 py-1 type-micro hover:border-paper"
      >
        Exit preview
      </a>
    </div>
  );
}
