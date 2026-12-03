import React from 'react';

export function ArtDecoDivider({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D4AF6A]/60 to-[#D4AF6A]/80" />
      <div className="w-2.5 h-2.5 rotate-45 border border-[#D4AF6A]" />
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D4AF6A]/60 to-[#D4AF6A]/80" />
    </div>
  );
}

export function ArtDecoBox({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`relative border border-[#D4AF6A]/55 bg-[#081726]/90 p-6 sm:p-8 ${className}`}>
      <div
        className="pointer-events-none absolute inset-1.5 border border-[#D4AF6A]/30"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute top-1 left-1 w-2 h-2 border-t border-l border-[#D4AF6A]"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute top-1 right-1 w-2 h-2 border-t border-r border-[#D4AF6A]"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute bottom-1 left-1 w-2 h-2 border-b border-l border-[#D4AF6A]"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute bottom-1 right-1 w-2 h-2 border-b border-r border-[#D4AF6A]"
        aria-hidden="true"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
