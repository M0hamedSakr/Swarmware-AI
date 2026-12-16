import type { ReactNode } from "react";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  cellClassName?: string;
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowKey: (row: T) => string;
  emptyState?: ReactNode;
  minWidthClassName?: string;
}

export function DataTable<T>({
  columns,
  data,
  getRowKey,
  emptyState,
  minWidthClassName = "min-w-[640px]",
}: DataTableProps<T>) {
  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface-white">
      <table className={`w-full ${minWidthClassName} border-collapse text-left text-sm`}>
        <thead>
          <tr className="border-b border-border-subtle bg-surface-gray text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-4 py-3 ${
                  col.align === "right" ? "text-right" : "text-left"
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {data.map((row) => (
            <tr
              key={getRowKey(row)}
              className="transition-colors duration-100 hover:bg-soft-cyan/30"
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-4 py-3 ${
                    col.align === "right" ? "text-right" : "text-left"
                  } ${col.cellClassName ?? ""}`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
