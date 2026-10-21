import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function TableWrap({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("table-wrap", className)}>{children}</div>;
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return <table className={cn("table", className)}>{children}</table>;
}

type Align = "left" | "center" | "right";

const ALIGN: Record<Align, string> = { left: "text-left", center: "text-center", right: "text-right" };

export function Th({ align = "left", className, ...props }: ThHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return <th scope="col" className={cn(ALIGN[align], className)} {...props} />;
}

export function Td({ align = "left", className, ...props }: TdHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return <td className={cn(ALIGN[align], className)} {...props} />;
}

export function EmptyRow({ colSpan, message = "Belum ada data." }: { colSpan: number; message?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-muted">
        {message}
      </td>
    </tr>
  );
}

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <TableWrap>
      <Table>
        <tbody>
          {Array.from({ length: rows }).map((_, rowIndex) => (
            <tr key={rowIndex}>
              {Array.from({ length: cols }).map((__, colIndex) => (
                <td key={colIndex} className="px-4 py-3">
                  <div className="skeleton h-4 w-full" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

export function TableFootRow({ children }: { children: ReactNode }) {
  return (
    <tfoot style={{ backgroundColor: "rgb(var(--surface-muted))" }}>
      <tr>{children}</tr>
    </tfoot>
  );
}