import React from 'react';

export function PageSkeleton({
  variant = 'dashboard',
}: {
  variant?: 'dashboard' | 'table' | 'cards' | 'simple';
}) {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading page">
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-48 bg-[#E2E8F0] rounded-xl" />
          <div className="h-4 w-72 bg-[#EEF2F6] rounded-lg" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-10 w-24 bg-[#E2E8F0] rounded-full" />
          <div className="h-10 w-32 bg-[#2563EB]/20 rounded-full" />
        </div>
      </div>

      {/* KPI metric tiles row */}
      {variant !== 'simple' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-4 shadow-bento space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-24 bg-[#EEF2F6] rounded-md" />
                <div className="w-7 h-7 bg-[#F1F5F9] rounded-full" />
              </div>
              <div className="h-6 w-32 bg-[#E2E8F0] rounded-lg" />
              <div className="h-3 w-20 bg-[#F8FAFC] rounded-md" />
            </div>
          ))}
        </div>
      )}

      {/* Main content body skeleton */}
      {variant === 'table' ? (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-bento p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="h-10 w-64 bg-[#F1F5F9] rounded-full" />
            <div className="h-10 w-44 bg-[#F1F5F9] rounded-full" />
          </div>
          <div className="space-y-3 pt-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-12 w-full bg-[#F8FAFC] border border-[#EEF2F6] rounded-xl"
              />
            ))}
          </div>
        </div>
      ) : variant === 'cards' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div
              key={i}
              className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-4 shadow-bento space-y-3"
            >
              <div className="h-28 w-full bg-[#F1F5F9] rounded-xl" />
              <div className="h-4 w-3/4 bg-[#E2E8F0] rounded-md" />
              <div className="h-5 w-1/2 bg-[#EEF2F6] rounded-md" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-bento p-6 h-80 flex flex-col justify-between">
            <div className="h-5 w-40 bg-[#E2E8F0] rounded-lg" />
            <div className="h-44 w-full bg-[#F8FAFC] rounded-2xl" />
          </div>
          <div className="lg:col-span-4 bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-bento p-6 h-80 space-y-4">
            <div className="h-5 w-32 bg-[#E2E8F0] rounded-lg" />
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-10 w-full bg-[#F8FAFC] rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
