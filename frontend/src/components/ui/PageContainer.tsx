import type { ReactNode } from "react";

interface PageContainerProps {
  children: ReactNode;
  maxWidthClassName?: string;
}

export function PageContainer({
  children,
  maxWidthClassName = "max-w-7xl",
}: PageContainerProps) {
  return (
    <div className={`mx-auto w-full ${maxWidthClassName} space-y-6`}>
      {children}
    </div>
  );
}
