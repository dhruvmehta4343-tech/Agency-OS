import { STAGE_MAP } from "@/lib/constants";
import type { ContentStatus } from "@/types/database";

export function StatusBadge({ status }: { status: ContentStatus }) {
  const meta = STAGE_MAP[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}
