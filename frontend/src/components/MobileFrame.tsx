import React, { useEffect, useRef } from 'react';
import { Compass, Landmark, ShieldCheck, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TabId } from '../types/polifact';
import { GlossaryModal, ToastBanner } from './CommonUI';
import { ModalsRoot } from './Modals';

const NAV_ITEMS: { id: TabId; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'verifica', label: 'Verifica', Icon: ShieldCheck },
  { id: 'politici', label: 'Politici', Icon: Users },
  { id: 'governi', label: 'Governi', Icon: Landmark },
  { id: 'bussola', label: 'Bussola', Icon: Compass },
];

export const MobileFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeTab, verificaView, politiciView, governiView, switchTab } = useApp();
  const viewportRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
  }, [activeTab, verificaView, politiciView, governiView]);

  return (
    <div className="stage-wrapper">
      <div className="phone-frame">
        {/* Status bar visibile solo nel frame desktop */}
        <div className="hidden sm:flex items-center justify-between px-6 pt-2.5 pb-1 bg-[#FAF9F6] text-[11px] font-semibold text-ink select-none shrink-0 z-20">
          <span>09:41</span>
          <div className="w-20 h-4 bg-ink rounded-full" />
          <div className="flex items-center gap-1.5 text-ink">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2 18h3v4H2v-4zm5-4h3v8H7v-8zm5-4h3v12h-3V10zm5-6h3v18h-3V4z" />
            </svg>
            <svg className="w-4 h-3.5" viewBox="0 0 24 14" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="1" y="2" width="18" height="10" rx="2" />
              <rect x="3" y="4" width="12" height="6" rx="1" fill="currentColor" stroke="none" />
              <path d="M22 5v4" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        {/* Viewport Scrollabile */}
        <main ref={viewportRef} className="flex-1 overflow-y-auto no-scrollbar relative pb-20 bg-paper">
          {children}
        </main>

        {/* Bottom Navigation Bar (4 Tab) */}
        <nav className="shrink-0 bg-white/95 backdrop-blur border-t border-hairline px-2 pt-1.5 pb-2.5 sm:pb-3.5 z-30">
          <div className="grid grid-cols-4 gap-1">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchTab(id)}
                  className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                    isActive
                      ? 'text-slateInst font-semibold bg-[#1E3A5F]/[0.07]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-[21px] h-[21px] mb-0.5" />
                  <span className="text-[11px] font-medium">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <ModalsRoot />
        <GlossaryModal />
        <ToastBanner />
      </div>
    </div>
  );
};
