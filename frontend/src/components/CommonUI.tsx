import React from 'react';
import { User } from 'lucide-react';
import { GLOSSARY } from '../data/mockData';
import { useApp } from '../context/AppContext';

export const ProfileAvatarButton: React.FC = () => {
  const { isAuthenticated, openAuthModal, openProfilePage, isPaidPlan, isAdmin, userInitials } =
    useApp();

  if (!isAuthenticated) {
    return (
      <button
        type="button"
        onClick={() => openAuthModal('login')}
        aria-label="Accedi o crea account"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border-2 border-slateInst text-slateInst text-[12px] font-semibold shadow-xs hover:bg-slateInst/5 transition shrink-0"
      >
        <User className="w-3.5 h-3.5" />
        Accedi
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openProfilePage}
      aria-label="Apri Profilo e Opzioni"
      className="relative w-9 h-9 rounded-full bg-white border-2 border-slateInst flex items-center justify-center font-serif font-bold text-[13px] text-slateInst shadow-xs hover:bg-slateInst/5 transition shrink-0"
    >
      {userInitials}
      <span
        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-paper ${
          isAdmin ? 'bg-amber-500' : isPaidPlan ? 'bg-tealInst' : 'bg-slateInst'
        }`}
      />
    </button>
  );
};

export const ReadingModeSwitch: React.FC = () => {
  const { isSimple, setReadingMode } = useApp();
  return (
    <div className="inline-flex items-center p-0.5 rounded-full bg-white border border-hairline">
      <button
        type="button"
        onClick={() => setReadingMode('simple')}
        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
          isSimple ? 'bg-tealInst text-white' : 'text-muted hover:text-ink'
        }`}
      >
        In sintesi
      </button>
      <button
        type="button"
        onClick={() => setReadingMode('tech')}
        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
          !isSimple ? 'bg-slateInst text-white' : 'text-muted hover:text-ink'
        }`}
      >
        Numeri e dati
      </button>
    </div>
  );
};

export const GlossaryTerm: React.FC<{ termKey: string; label?: string }> = ({ termKey, label }) => {
  const { setActiveGlossaryKey } = useApp();
  const entry = GLOSSARY[termKey];
  return (
    <button
      type="button"
      className="glossary-term inline"
      onClick={(e) => {
        e.stopPropagation();
        setActiveGlossaryKey(termKey);
      }}
    >
      {label || entry?.term || termKey}
    </button>
  );
};

export const GlossaryModal: React.FC = () => {
  const { activeGlossaryKey, setActiveGlossaryKey } = useApp();
  if (!activeGlossaryKey) return null;
  const entry = GLOSSARY[activeGlossaryKey];
  if (!entry) return null;

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-5 bg-ink/30 backdrop-blur-[1px]"
      onClick={() => setActiveGlossaryKey(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-view w-full max-w-[320px] bg-white rounded-2xl border border-hairline p-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <div>
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
              {entry.category}
            </span>
            <h4 className="font-serif text-[17px] font-bold text-ink mt-1.5">{entry.term}</h4>
          </div>
          <button
            type="button"
            onClick={() => setActiveGlossaryKey(null)}
            className="w-7 h-7 rounded-full bg-paper text-muted flex items-center justify-center text-xs"
          >
            ✕
          </button>
        </div>
        <p className="text-[13px] text-ink/90 leading-relaxed">{entry.def}</p>
      </div>
    </div>
  );
};

export const ToastBanner: React.FC = () => {
  const { toastMessage } = useApp();
  if (!toastMessage) return null;
  return (
    <div className="pointer-events-none absolute bottom-20 left-4 right-4 z-50 flex justify-center">
      <div className="bg-ink text-white text-xs font-medium px-4 py-2.5 rounded-full shadow-lg text-center">
        {toastMessage}
      </div>
    </div>
  );
};
