interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      className={`animate-pulse motion-reduce:animate-none rounded-md bg-slate-200 dark:bg-slate-800 ${className}`}
    />
  );
}
