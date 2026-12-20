import React from 'react';

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div className={`rounded-md skeleton-shimmer ${className}`} aria-hidden="true" />
);

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="space-y-3 py-2" aria-label="Loading content">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 py-2 border-b border-[#1E293B]">
        <SkeletonBlock className="h-4 w-1/3" />
        <SkeletonBlock className="h-4 w-1/4" />
        <SkeletonBlock className="h-4 w-1/6 ml-auto" />
      </div>
    ))}
  </div>
);
