export default function PortalLoading() {
  return (
    <div className="space-y-6 animate-pulse motion-reduce:animate-none">
      <div className="space-y-2">
        <div className="h-7 w-60 rounded-lg bg-slate-200" />
        <div className="h-4 w-80 max-w-full rounded-md bg-slate-200/80" />
      </div>
      <div className="flex gap-2">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="h-8 w-28 rounded-lg bg-slate-200" />
        ))}
      </div>
      <div className="space-y-4">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="h-56 rounded-2xl border border-slate-200 bg-white p-6"
          />
        ))}
      </div>
    </div>
  );
}
