import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => (
  <div className="rounded-xl border border-[#1E293B] bg-[#0D121C] px-6 py-12 text-center flex flex-col items-center">
    <div className="w-11 h-11 rounded-lg bg-[#121826] border border-[#1E293B] flex items-center justify-center text-[#64748B] mb-4">
      {icon}
    </div>
    <h3 className="text-base font-semibold text-[#F8FAFC]">{title}</h3>
    <p className="text-sm text-[#94A3B8] max-w-md mt-1.5 leading-relaxed">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
