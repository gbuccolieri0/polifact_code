import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { POLITICIANS, VERDICT_META } from '../data/mockData';
import { useApp } from '../context/AppContext';
import { GlossaryTerm, ProfileAvatarButton, ReadingModeSwitch } from '../components/CommonUI';

export const PoliticiansListPage: React.FC = () => {
  const { followedPoliticians, openPolitician } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'Tutti' | 'Governo' | 'Opposizione'>('Tutti');

  const filtered = Object.values(POLITICIANS).filter((p) => {
    const matchArea = filter === 'Tutti' || p.area === filter;
    const q = query.toLowerCase();
    const matchQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.party.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q);
    return matchArea && matchQ;
  });

  return (
    <div className="animate-view px-4 pt-4 pb-6">
      <header className="flex items-center justify-between mb-4">
        <div>
          <h1 className="font-serif text-[22px] font-bold text-ink leading-tight">Politici</h1>
          <p className="text-[12px] text-muted mt-0.5">
            Cosa promettono nei video vs. cosa votano davvero.
          </p>
        </div>
        <ProfileAvatarButton />
      </header>

      <div className="flex items-center gap-2 bg-white border border-hairline focus-within:border-slateInst rounded-xl px-3 py-2.5 mb-3 shadow-xs">
        <Search className="w-4 h-4 text-muted shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cerca per nome, carica o partito..."
          className="w-full bg-transparent text-[13px] text-ink focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-2 mb-4">
        {(['Tutti', 'Governo', 'Opposizione'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium border transition ${
              filter === f
                ? 'bg-slateInst text-white border-slateInst'
                : 'bg-white text-muted border-hairline'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {filtered.map((p) => {
          const followed = followedPoliticians.includes(p.id);
          return (
            <article
              key={p.id}
              onClick={() => openPolitician(p.id)}
              className="bg-white rounded-2xl border border-hairline p-3.5 flex items-center gap-3 shadow-xs hover:border-slateInst/40 transition cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-paper border border-hairline flex items-center justify-center font-serif font-bold text-[15px] text-slateInst shrink-0">
                {p.initials}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[14px] font-semibold text-ink truncate">{p.name}</h3>
                  {followed && (
                    <span className="text-[9.5px] font-semibold text-tealInst bg-tealInst/10 px-1.5 py-0.5 rounded">
                      Seguito
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-muted truncate">{p.role}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10.5px] font-medium text-ink/80 bg-paper border border-hairline px-2 py-0.5 rounded-md">
                    {p.party}
                  </span>
                  <span className="text-[10.5px] text-muted">{p.verificationsCount} verifiche</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted shrink-0" />
            </article>
          );
        })}
        {filtered.length === 0 && (
          <p className="text-center text-[13px] text-muted py-8">Nessun profilo trovato.</p>
        )}
      </div>
    </div>
  );
};

export const PoliticianDetailPage: React.FC = () => {
  const {
    currentPoliticianId,
    setPoliticiView,
    followedPoliticians,
    toggleFollowPolitician,
    isSimple,
    openVerification,
  } = useApp();

  if (!currentPoliticianId || !POLITICIANS[currentPoliticianId]) {
    return <PoliticiansListPage />;
  }

  const p = POLITICIANS[currentPoliticianId];
  const followed = followedPoliticians.includes(p.id);

  return (
    <div className="animate-view pb-6">
      <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setPoliticiView('list')}
          className="flex items-center gap-1 text-[13px] font-medium text-slateInst"
        >
          <ChevronLeft className="w-4 h-4" />
          Politici
        </button>
        <ReadingModeSwitch />
        <button
          type="button"
          onClick={() => toggleFollowPolitician(p.id)}
          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
            followed
              ? 'bg-tealInst text-white'
              : 'bg-white border border-hairline text-slateInst'
          }`}
        >
          {followed ? '✓ Seguito' : '+ Segui'}
        </button>
      </div>

      <div className="px-4 pt-4">
        <div className="bg-white rounded-2xl border border-hairline p-4 mb-4 shadow-xs flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-full bg-paper border border-hairline flex items-center justify-center font-serif font-bold text-[19px] text-slateInst shrink-0">
            {p.initials}
          </div>
          <div className="min-w-0">
            <h2 className="font-serif text-[20px] font-bold text-ink leading-tight">{p.name}</h2>
            <p className="text-[12px] font-medium text-slateInst mt-0.5">{p.role}</p>
            <p className="text-[11px] text-muted mt-0.5">
              {p.party} • {p.area}
            </p>
          </div>
        </div>

        <section className="mb-5">
          <h3 className="font-serif text-[17px] font-semibold text-ink mb-2.5">
            Cosa dice vs. Come vota
          </h3>
          <div className="space-y-3">
            {p.votesVsWords.map((vw) => (
              <div key={vw.topic} className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-[12.5px] font-semibold text-slateInst">{vw.topic}</span>
                  <span
                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                      vw.alignment === 'Coerente' ? 'badge-confermato' : 'badge-impreciso'
                    }`}
                  >
                    {vw.alignment}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 mb-2.5">
                  <div className="bg-paper rounded-xl p-2.5 border border-hairline">
                    <p className="text-[9.5px] uppercase font-bold text-muted mb-1">Ha detto</p>
                    <p className="font-serif text-[12px] text-ink leading-snug italic">
                      {vw.saidQuote}
                    </p>
                  </div>
                  <div className="bg-paper rounded-xl p-2.5 border border-slateInst/20">
                    <p className="text-[9.5px] uppercase font-bold text-slateInst mb-1">Ha votato</p>
                    {isSimple ? (
                      <>
                        <p className="text-[12px] font-semibold text-ink leading-snug">
                          {vw.voteSimple}
                        </p>
                        <p className="text-[9.5px] text-muted mt-1.5">{vw.voteDate}</p>
                      </>
                    ) : (
                      <>
                        <p className="text-[12.5px] font-bold text-ink">{vw.voteOutcome}</p>
                        <p className="text-[10.5px] text-muted leading-tight mt-1">{vw.voteAct}</p>
                        <p className="text-[9.5px] text-muted mt-1.5">{vw.voteDate}</p>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-[12px] text-muted leading-relaxed">
                  {isSimple ? vw.simpleNote : vw.techNote}{' '}
                  {!isSimple && vw.glossaryKey && (
                    <span className="ml-1">
                      (<GlossaryTerm termKey={vw.glossaryKey} />)
                    </span>
                  )}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="font-serif text-[17px] font-semibold text-ink mb-2">
            Ultime frasi verificate
          </h3>
          <div className="space-y-2.5">
            {p.history.map((h, idx) => {
              const vm = VERDICT_META[h.verdict];
              return (
                <div
                  key={idx}
                  onClick={() => h.verificationId && openVerification(h.verificationId, false)}
                  className={`bg-white rounded-xl border border-hairline p-3 ${
                    h.verificationId ? 'cursor-pointer hover:border-slateInst/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10.5px] text-muted">{h.date}</span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${vm.cls}`}>
                      {vm.label}
                    </span>
                  </div>
                  <p className="font-serif text-[13.5px] text-ink leading-snug">{h.quote}</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
