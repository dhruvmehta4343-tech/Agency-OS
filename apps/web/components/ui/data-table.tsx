import type { ReactNode } from "react";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  headerClassName?: string;
  hideBelow?: "sm" | "md" | "lg";
}

interface DataTableProps<T> {
  columns: Array<DataTableColumn<T>>;
  rows: T[];
  rowKey: (row: T) => string;
  emptyState?: ReactNode;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  emptyState,
  className = "",
}: DataTableProps<T>) {
  if (rows.length === 0 && emptyState) {
    return <div className={className}>{emptyState}</div>;
  }

  // The table only renders at md and up, so only an lg floor can drop a column from it.
  const tableColumns = columns.filter((col) => col.hideBelow !== "lg");
  // Stacked cards replace the table below md, so any column with a floor is dropped there.
  const cardColumns = columns.filter((col) => !col.hideBelow);

  return (
    <div className={className}>
      <table className="hidden md:table w-full text-sm">
        <thead>
          <tr className="border-b border-border-subtle">
            {tableColumns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${col.headerClassName ?? ""}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              {tableColumns.map((col) => (
                <td key={col.key} className={`px-3 py-2.5 ${col.className ?? ""}`}>
                  {col.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => (
          <div
            key={rowKey(row)}
            className="rounded-xl border border-border-subtle bg-card p-3 shadow-sm"
          >
            {cardColumns.map((col) => (
              <div key={col.key} className={col.className}>
                <div className="text-xs font-medium text-slate-400 dark:text-slate-500">
                  {col.header}
                </div>
                <div className="text-sm">{col.cell(row)}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
