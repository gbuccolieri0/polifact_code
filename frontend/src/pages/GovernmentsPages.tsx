import React, { useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';
import { GOV_ORDER, GOVERNMENTS } from '../data/mockData';
import { useApp } from '../context/AppContext';
import { GlossaryTerm, ProfileAvatarButton, ReadingModeSwitch } from '../components/CommonUI';

export const GovernmentDetailPage: React.FC = () => {
  const {
    selectedGovId,
    setSelectedGovId,
    setGoverniView,
    isSimple,
    setReadingMode,
    highlightLawId,
    clearHighlightLawId,
  } = useApp();

  const gov = GOVERNMENTS[selectedGovId] || GOVERNMENTS.meloni;

  useEffect(() => {
    if (!highlightLawId) return;
    const el = document.getElementById(`law-${highlightLawId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('deeplink-highlight');
    }
    clearHighlightLawId();
  }, [highlightLawId, selectedGovId, clearHighlightLawId]);

  return (
    <div className="animate-view pb-6">
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="font-serif text-[22px] font-bold text-ink leading-tight">Governi</h1>
            <p className="text-[11.5px] text-muted">Cos’hanno fatto davvero, in sintesi o nei dati.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGoverniView('compare')}
              className="px-3 py-2 rounded-xl bg-slateInst text-white text-[11.5px] font-semibold shadow-xs"
            >
              Confronta
            </button>
            <ProfileAvatarButton />
          </div>
        </div>

        {/* Timeline Governi */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
          {GOV_ORDER.map((id) => {
            const gItem = GOVERNMENTS[id];
            const active = id === gov.id;
            const startY = gItem.dates.split('–')[0].trim().slice(-4);
            const endY = gItem.dates.includes('carica')
              ? 'oggi'
              : gItem.dates.split('–')[1].trim().slice(-4);
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedGovId(id)}
                className={`shrink-0 px-3.5 py-2 rounded-xl border text-left transition ${
                  active
                    ? 'bg-slateInst text-white border-slateInst shadow-xs'
                    : 'bg-white text-ink border-hairline'
                }`}
              >
                <p className="text-[12.5px] font-semibold leading-none">{gItem.shortName}</p>
                <p className={`text-[9.5px] mt-1 ${active ? 'text-white/80' : 'text-muted'}`}>
                  {startY}–{endY}
                </p>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] font-medium text-muted">Livello di dettaglio:</span>
          <ReadingModeSwitch />
        </div>
      </div>

      <div className="px-4 space-y-4 mt-2">
        <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h2 className="font-serif text-[19px] font-bold text-ink">{gov.fullName}</h2>
            <span className="shrink-0 text-[10.5px] font-mono font-semibold text-slateInst bg-paper border border-hairline px-2 py-0.5 rounded-lg">
              {gov.days}
            </span>
          </div>
          <p className="text-[12px] text-muted">{gov.dates}</p>
          <p className="text-[11.5px] text-ink/85 mt-1">
            <strong className="font-semibold">Partiti:</strong> {gov.coalition}
          </p>

          <div className="mt-3 pt-3 border-t border-hairline">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted mb-2">
              Contesto del periodo
            </p>
            <div className="flex flex-wrap gap-1.5">
              {gov.contextPills.map((pill) => (
                <span
                  key={pill}
                  className="text-[11px] font-medium text-slateInst bg-[#1E3A5F]/[0.06] border border-slateInst/15 px-2.5 py-1 rounded-full"
                >
                  {pill}
                </span>
              ))}
            </div>
          </div>
        </section>

        {isSimple ? (
          <section className="bg-white rounded-2xl border border-tealInst/30 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-[17.5px] font-bold text-ink">In 30 secondi</h3>
              <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                L’essenziale
              </span>
            </div>
            <div className="space-y-2.5 text-[12.5px] leading-relaxed">
              <div className="bg-paper rounded-xl p-3 border border-hairline">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-0.5">
                  1. In che situazione ha governato
                </p>
                <p className="text-ink">{gov.simpleSummary.situation}</p>
              </div>
              <div className="bg-paper rounded-xl p-3 border border-hairline">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-0.5">
                  2. Cosa ha fatto per i cittadini
                </p>
                <p className="text-ink">{gov.simpleSummary.citizens}</p>
              </div>
              <div className="bg-paper rounded-xl p-3 border border-hairline">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slateInst mb-0.5">
                  3. Come sono andati prezzi e conti
                </p>
                <p className="text-ink">{gov.simpleSummary.economy}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReadingMode('tech')}
              className="w-full py-2.5 rounded-xl bg-[#1E3A5F]/[0.06] hover:bg-[#1E3A5F]/[0.11] text-[12px] font-semibold text-slateInst transition"
            >
              Apri i grafici economici (Italia vs. Area Euro) →
            </button>
          </section>
        ) : (
          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-serif text-[17px] font-semibold text-ink">Ingresso vs. Uscita</h3>
              <div className="flex items-center gap-2.5 text-[10.5px]">
                <span className="flex items-center gap-1 font-semibold text-slateInst">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slateInst inline-block" />
                  Italia
                </span>
                <span className="flex items-center gap-1 font-medium text-tealInst">
                  <span className="w-2.5 h-2.5 rounded-xs bg-tealInst inline-block" />
                  Area Euro
                </span>
              </div>
            </div>
            <div className="space-y-2.5">
              {gov.metrics.map((m) => {
                const itDelta = +(m.itOut - m.itIn).toFixed(1);
                const euDelta = +(m.euOut - m.euIn).toFixed(1);
                const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
                const maxAbs = Math.max(
                  Math.abs(m.itIn),
                  Math.abs(m.itOut),
                  Math.abs(m.euIn),
                  Math.abs(m.euOut),
                  10
                );
                const itBarW = Math.min(100, Math.max(10, Math.round((Math.abs(m.itOut) / maxAbs) * 100)));
                const euBarW = Math.min(100, Math.max(10, Math.round((Math.abs(m.euOut) / maxAbs) * 100)));

                return (
                  <div key={m.key} className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[13px] font-semibold text-ink">
                        {m.glossary ? <GlossaryTerm termKey={m.glossary} label={m.label} /> : m.label}
                      </span>
                      <span className="text-[10px] text-muted">{m.source}</span>
                    </div>
                    <div className="space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between text-[11.5px] mb-1">
                          <span className="font-semibold text-slateInst">Italia</span>
                          <div className="font-mono num-tabular flex items-center gap-1.5">
                            <span className="text-muted text-[11px]">
                              {m.itIn}
                              {m.unit} →
                            </span>
                            <span className="font-semibold text-ink">
                              {m.itOut}
                              {m.unit}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-paper border border-hairline font-semibold text-slateInst">
                              {fmt(itDelta)}
                            </span>
                          </div>
                        </div>
                        <div className="h-2 bg-paper border border-hairline/70 rounded-full overflow-hidden">
                          <div className="h-full bg-slateInst rounded-full" style={{ width: `${itBarW}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[11.5px] mb-1">
                          <span className="font-medium text-tealInst">Media Area Euro</span>
                          <div className="font-mono num-tabular flex items-center gap-1.5">
                            <span className="text-muted text-[11px]">
                              {m.euIn}
                              {m.unit} →
                            </span>
                            <span className="font-semibold text-ink">
                              {m.euOut}
                              {m.unit}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-paper border border-hairline font-medium text-tealInst">
                              {fmt(euDelta)}
                            </span>
                          </div>
                        </div>
                        <div className="h-2 bg-paper border border-hairline/70 rounded-full overflow-hidden">
                          <div className="h-full bg-tealInst rounded-full" style={{ width: `${euBarW}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Leggi Bandiera */}
        <section>
          <h3 className="font-serif text-[17px] font-semibold text-ink mb-2.5">
            {isSimple ? 'Le leggi principali: cosa cambia per te' : 'Leggi Bandiera (MEF vs. Effettivo)'}
          </h3>
          <div className="space-y-3">
            {gov.laws.map((law) => (
              <article
                key={law.id}
                id={`law-${law.id}`}
                className="bg-white rounded-2xl border border-hairline p-4 shadow-xs transition-all"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="text-[14px] font-bold text-ink leading-snug">{law.title}</h4>
                  <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${law.statusCls}`}>
                    {law.status}
                  </span>
                </div>

                {isSimple ? (
                  <>
                    <div className="space-y-2 text-[12px] bg-paper rounded-xl border border-hairline p-3 mb-2.5">
                      <p>
                        <strong className="text-slateInst">Chi riguarda:</strong> {law.forYouWho}
                      </p>
                      <p>
                        <strong className="text-tealInst">Cosa cambia in pratica:</strong>{' '}
                        {law.forYouChange}
                      </p>
                      <p>
                        <strong className="text-muted">Chi resta fuori:</strong> {law.forYouOut}
                      </p>
                    </div>
                    <p className="text-[11.5px] text-muted leading-relaxed">{law.costAnalogy}</p>
                  </>
                ) : (
                  <>
                    <p className="text-[12px] text-muted leading-relaxed mb-3">{law.objective}</p>
                    <div className="bg-paper rounded-xl border border-hairline p-2.5 mb-2.5 space-y-2">
                      <div>
                        <div className="flex justify-between text-[10.5px] mb-1">
                          <span className="text-muted">
                            Costo stimato <GlossaryTerm termKey="relazione-mef" label="MEF" />
                          </span>
                          <span className="font-mono font-semibold text-ink num-tabular">
                            {law.estimatedCost}
                          </span>
                        </div>
                        <div className="h-2 bg-hairline rounded-full overflow-hidden">
                          <div className="h-full bg-slateInst/60 rounded-full" style={{ width: `${law.estPct}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10.5px] mb-1">
                          <span className="font-semibold text-tealInst">Costo effettivo</span>
                          <span className="font-mono font-semibold text-slateInst num-tabular">
                            {law.actualCost}
                          </span>
                        </div>
                        <div className="h-2 bg-hairline rounded-full overflow-hidden">
                          <div className="h-full bg-tealInst rounded-full" style={{ width: `${law.actPct}%` }} />
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-muted">
                      <strong className="text-ink">
                        <GlossaryTerm termKey="decreto-attuativo" label="Attuazione" />:
                      </strong>{' '}
                      {law.decretiNote}
                    </p>
                  </>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export const GovernmentComparePage: React.FC = () => {
  const { compareGovA, setCompareGovA, compareGovB, setCompareGovB, setGoverniView, isSimple } =
    useApp();

  const govA = GOVERNMENTS[compareGovA];
  const govB = GOVERNMENTS[compareGovB];

  return (
    <div className="animate-view pb-6">
      <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setGoverniView('detail')}
          className="flex items-center gap-1 text-[13px] font-medium text-slateInst"
        >
          <ChevronLeft className="w-4 h-4" />
          Governi
        </button>
        <ReadingModeSwitch />
      </div>

      <div className="px-4 pt-4">
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          <div className="bg-white rounded-xl border border-slateInst/30 p-2.5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slateInst mb-1">
              Governo A
            </label>
            <select
              value={compareGovA}
              onChange={(e) => setCompareGovA(e.target.value)}
              className="w-full bg-paper border border-hairline rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-ink"
            >
              {GOV_ORDER.map((id) => (
                <option key={id} value={id}>
                  {GOVERNMENTS[id].shortName}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-muted mt-1.5">{govA.dates}</p>
          </div>

          <div className="bg-white rounded-xl border border-tealInst/35 p-2.5">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-tealInst mb-1">
              Governo B
            </label>
            <select
              value={compareGovB}
              onChange={(e) => setCompareGovB(e.target.value)}
              className="w-full bg-paper border border-hairline rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-ink"
            >
              {GOV_ORDER.map((id) => (
                <option key={id} value={id}>
                  {GOVERNMENTS[id].shortName}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-muted mt-1.5">{govB.dates}</p>
          </div>
        </div>

        {isSimple ? (
          <>
            <h3 className="font-serif text-[17px] font-semibold text-ink mb-2.5">
              In sintesi: cosa è successo
            </h3>
            <div className="space-y-2.5 mb-5">
              {(
                [
                  { k: 'prezzi', label: 'Costo della vita' },
                  { k: 'lavoro', label: 'Lavoro' },
                  { k: 'conti', label: 'Conti dello Stato' },
                  { k: 'debito', label: 'Debito pubblico' },
                ] as const
              ).map((row) => (
                <div key={row.k} className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs">
                  <p className="text-[12px] font-bold text-ink mb-2">{row.label}</p>
                  <div className="grid grid-cols-2 gap-2.5 text-[11.5px] leading-snug">
                    <div className="bg-paper rounded-xl p-2.5 border border-slateInst/20">
                      <p className="text-[10px] font-bold text-slateInst mb-1">{govA.shortName}</p>
                      <p className="text-ink">{govA.simpleCompare[row.k]}</p>
                    </div>
                    <div className="bg-paper rounded-xl p-2.5 border border-tealInst/25">
                      <p className="text-[10px] font-bold text-tealInst mb-1">{govB.shortName}</p>
                      <p className="text-ink">{govB.simpleCompare[row.k]}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <h3 className="font-serif text-[17px] font-semibold text-ink mb-2.5">
              Variazione nel mandato (Italia vs. UE)
            </h3>
            <div className="space-y-2.5 mb-5">
              {govA.metrics.map((mA, idx) => {
                const mB = govB.metrics[idx];
                const dA = +(mA.itOut - mA.itIn).toFixed(1);
                const dB = +(mB.itOut - mB.itIn).toFixed(1);
                const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
                return (
                  <div key={mA.key} className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs">
                    <p className="text-[12.5px] font-semibold text-ink mb-2.5">
                      {mA.glossary ? <GlossaryTerm termKey={mA.glossary} label={mA.label} /> : mA.label}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-paper rounded-xl p-2.5 border border-slateInst/20">
                        <p className="text-[10px] font-bold text-slateInst">{govA.shortName}</p>
                        <p className="font-mono text-[15px] font-bold text-ink num-tabular">
                          {fmt(dA)} <span className="text-[10px] font-normal text-muted">{mA.unit}</span>
                        </p>
                        <p className="text-[10px] text-muted num-tabular">
                          {mA.itIn} → {mA.itOut}
                        </p>
                      </div>
                      <div className="bg-paper rounded-xl p-2.5 border border-tealInst/25">
                        <p className="text-[10px] font-bold text-tealInst">{govB.shortName}</p>
                        <p className="font-mono text-[15px] font-bold text-ink num-tabular">
                          {fmt(dB)} <span className="text-[10px] font-normal text-muted">{mB.unit}</span>
                        </p>
                        <p className="text-[10px] text-muted num-tabular">
                          {mB.itIn} → {mB.itOut}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <h3 className="font-serif text-[17px] font-semibold text-ink mb-2">
          Chi ha emanato e cambiato cosa
        </h3>
        <div className="space-y-4">
          {[
            { gov: govA, color: 'text-slateInst', border: 'border-slateInst/25', pillBg: 'bg-[#1E3A5F]/[0.08]' },
            { gov: govB, color: 'text-tealInst', border: 'border-tealInst/30', pillBg: 'bg-[#0F766E]/[0.08]' },
          ].map(({ gov, color, border, pillBg }) => (
            <div key={gov.id}>
              <p className={`text-[11px] font-bold uppercase tracking-wider ${color} mb-2`}>
                Atti del {gov.fullName}
              </p>
              <div className="space-y-2">
                {gov.laws.map((l) => (
                  <div key={l.id} className={`bg-white rounded-xl border ${border} p-3`}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className={`text-[10px] font-bold ${color} ${pillBg} px-2 py-0.5 rounded`}>
                        {gov.shortName} • {l.actionType}
                      </span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${l.statusCls}`}>
                        {l.status}
                      </span>
                    </div>
                    <p className="text-[13px] font-bold text-ink">{l.title}</p>
                    <p className="text-[11.5px] text-muted mt-1 leading-relaxed">{l.changeSummary}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
