import React, { useState } from 'react';
import { BarChart3, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

function barTone(pct: number): string {
  if (pct >= 95) return 'bg-red-500';
  if (pct >= 75) return 'bg-amber-500';
  return 'bg-tealInst';
}

export const UsageModalContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { user, usageSummary, extraVideoCredits, setActiveModal } = useApp();

  const planLabel =
    user.plan === 'pro'
      ? 'Piano Pro (Massimo)'
      : user.plan === 'cittadino'
      ? 'Piano Cittadino (Esteso)'
      : 'Piano Free (Base)';

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
            <BarChart3 className="w-3 h-3" />
            {planLabel}
          </span>
          <h3 className="font-serif text-[20px] font-bold text-ink mt-1.5">Utilizzo del piano</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full bg-paper border border-hairline flex items-center justify-center text-muted"
        >
          ✕
        </button>
      </div>

      <div className="bg-paper rounded-2xl border border-hairline p-4 space-y-3.5">
        {/* Finestra giornaliera (anti-bot, presente su tutti i piani) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-ink">Utilizzo di oggi</span>
            <span className="font-mono font-semibold text-slateInst">
              {usageSummary.todayPct}%
            </span>
          </div>
          <div className="w-full h-2 bg-white border border-hairline/80 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barTone(
                usageSummary.todayPct
              )}`}
              style={{ width: `${Math.max(usageSummary.todayPct > 0 ? 4 : 0, usageSummary.todayPct)}%` }}
            />
          </div>
          <p className="text-[10.5px] text-muted">Si ripristina automaticamente domani.</p>
        </div>

        {/* Finestra di periodo (Settimanale per Free, Mensile Video + Domande per Cittadino/Pro) */}
        {user.plan === 'free' ? (
          <div className="space-y-1.5 pt-3 border-t border-hairline">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-ink">Utilizzo settimanale</span>
              <span className="font-mono font-semibold text-slateInst">
                {usageSummary.weeklyPct}%
              </span>
            </div>
            <div className="w-full h-2 bg-white border border-hairline/80 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barTone(
                  usageSummary.weeklyPct
                )}`}
                style={{
                  width: `${Math.max(usageSummary.weeklyPct > 0 ? 4 : 0, usageSummary.weeklyPct)}%`,
                }}
              />
            </div>
            <p className="text-[10.5px] text-muted">Si rinnova ogni lunedì.</p>
          </div>
        ) : (
          <>
            <div className="space-y-1.5 pt-3 border-t border-hairline">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-ink">Analisi video (mese)</span>
                <span className="font-mono font-semibold text-slateInst">
                  {usageSummary.videosMonthPct}%
                </span>
              </div>
              <div className="w-full h-2 bg-white border border-hairline/80 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barTone(
                    usageSummary.videosMonthPct
                  )}`}
                  style={{
                    width: `${Math.max(
                      usageSummary.videosMonthPct > 0 ? 4 : 0,
                      usageSummary.videosMonthPct
                    )}%`,
                  }}
                />
              </div>
              <p className="text-[10.5px] text-muted">
                Durata fino a {user.plan === 'pro' ? '15' : '6'} minuti • Si rinnova il 1° del mese.
              </p>
            </div>

            <div className="space-y-1.5 pt-3 border-t border-hairline">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-ink">Domande (mese)</span>
                <span className="font-mono font-semibold text-slateInst">
                  {usageSummary.qaMonthPct}%
                </span>
              </div>
              <div className="w-full h-2 bg-white border border-hairline/80 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barTone(
                    usageSummary.qaMonthPct
                  )}`}
                  style={{
                    width: `${Math.max(
                      usageSummary.qaMonthPct > 0 ? 4 : 0,
                      usageSummary.qaMonthPct
                    )}%`,
                  }}
                />
              </div>
              <p className="text-[10.5px] text-muted">Si rinnova il 1° del mese.</p>
            </div>
          </>
        )}

        {extraVideoCredits > 0 && (
          <div className="pt-3 border-t border-hairline flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-tealInst">Ricariche video extra</span>
            <span className="font-mono font-bold text-tealInst">
              {extraVideoCredits} disponibili • non scadono
            </span>
          </div>
        )}
      </div>

      <p className="text-[10.5px] text-muted leading-relaxed">
        L’archivio dei 621 Politici, Parole vs. Voti e le schede Governi non consumano mai la tua
        quota.
      </p>

      {user.plan !== 'pro' && (
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'topup' })}
          className="w-full py-2.5 rounded-xl bg-slateInst text-white text-[12.5px] font-semibold"
        >
          Scopri le ricariche video
        </button>
      )}
    </div>
  );
};

export const LegalModalContent: React.FC<{
  initialTab?: 'privacy' | 'terms';
  onClose: () => void;
}> = ({ initialTab = 'privacy', onClose }) => {
  const { isAuthenticated, deleteAccount } = useApp();
  const [tab, setTab] = useState<'privacy' | 'terms'>(initialTab);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slateInst bg-slateInst/10 px-2 py-0.5 rounded-full">
            <ShieldCheck className="w-3 h-3" />
            Trasparenza & GDPR
          </span>
          <h3 className="font-serif text-[20px] font-bold text-ink mt-1.5">
            Privacy, Termini & Disclaimer
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full bg-paper border border-hairline flex items-center justify-center text-muted"
        >
          ✕
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5 bg-paper p-1 rounded-xl border border-hairline">
        <button
          type="button"
          onClick={() => setTab('privacy')}
          className={`py-1.5 rounded-lg text-[12px] font-semibold transition ${
            tab === 'privacy' ? 'bg-white text-ink shadow-2xs' : 'text-muted'
          }`}
        >
          Privacy (GDPR)
        </button>
        <button
          type="button"
          onClick={() => setTab('terms')}
          className={`py-1.5 rounded-lg text-[12px] font-semibold transition ${
            tab === 'terms' ? 'bg-white text-ink shadow-2xs' : 'text-muted'
          }`}
        >
          Termini & AI
        </button>
      </div>

      {tab === 'privacy' ? (
        <div className="space-y-3 text-[12px] text-ink/90 leading-relaxed">
          <div className="bg-paper rounded-xl border border-hairline p-3 space-y-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst">
              1. Titolare del trattamento e contatti
            </p>
            <p className="text-muted">
              VotoChiaro (versione Beta indipendente —{' '}
              <span className="font-mono text-ink">votochiaro.app</span>). Per qualsiasi richiesta
              relativa alla privacy o ai tuoi dati personali scrivi a{' '}
              <a
                href="mailto:privacy@votochiaro.app"
                className="text-tealInst font-semibold underline"
              >
                privacy@votochiaro.app
              </a>{' '}
              (per informazioni generali:{' '}
              <a
                href="mailto:info@votochiaro.app"
                className="text-tealInst font-semibold underline"
              >
                info@votochiaro.app
              </a>
              ).
            </p>
          </div>

          <div className="bg-paper rounded-xl border border-hairline p-3 space-y-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst">
              2. Dati raccolti e finalità
            </p>
            <ul className="list-disc pl-4 text-muted space-y-1">
              <li>
                <strong>Account (Firebase Authentication):</strong> nome, indirizzo email e preferenze
                salvate (verifiche salvate, politici seguiti, sezioni scelte).
              </li>
              <li>
                <strong>Cronologia domande & chat:</strong> per gli utenti registrati le domande e
                gli approfondimenti di <em>Continua il discorso</em> sono salvati privatamente nel
                proprio account (Firestore UE) per poterli riaprire da telefono o PC; restano
                conservati finché non li elimini singolarmente, svuoti la cronologia o cancelli
                l’account. Per gli ospiti restano solo in locale sul browser (<code>localStorage</code>).
              </li>
              <li>
                <strong>Anti-abuso e prova gratuita:</strong> codice anonimo del dispositivo e hash
                crittografico giornaliero non reversibile (SHA-256) per prevenire abusi automatici;
                non salviamo mai indirizzi IP in chiaro.
              </li>
              <li>
                <strong>Feedback e lista d’attesa Beta:</strong> inviati solo su tua iniziativa per
                migliorare l’app. Nessun dato viene mai venduto o ceduto a terzi per profilazione
                politica o pubblicitaria.
              </li>
            </ul>
          </div>

          <div className="bg-paper rounded-xl border border-hairline p-3 space-y-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst">
              3. Infrastruttura UE e conservazione
            </p>
            <p className="text-muted">
              Database e servizi principali sono ospitati su <strong>Google Cloud / Firebase</strong>{' '}
              in regione Europa (Milano `europe-west8` / EU). I file audio e i frame temporanei
              estratti dai video vengono eliminati automaticamente entro <strong>24 ore</strong>.
            </p>
          </div>

          <div className="bg-paper rounded-xl border border-hairline p-3 space-y-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst">
              4. I tuoi diritti (Artt. 15–22 GDPR)
            </p>
            <p className="text-muted">
              Hai diritto in qualsiasi momento di accedere ai tuoi dati, rettificarli o chiederne la
              cancellazione immediata direttamente qui sotto o via email.
            </p>
          </div>

          {isAuthenticated && (
            <div className="pt-1">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-2.5 rounded-xl border border-red-200 bg-red-50/60 hover:bg-red-50 text-red-700 text-[12px] font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Elimina il mio account e tutti i miei dati (GDPR)
                </button>
              ) : (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 space-y-2">
                  <p className="text-[11.5px] font-semibold text-red-900">
                    Confermi di voler eliminare definitivamente il tuo account e le tue preferenze?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setConfirmDelete(false)}
                      className="py-2 rounded-lg bg-white border border-hairline text-[11.5px] font-semibold text-ink"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleConfirmDelete()}
                      className="py-2 rounded-lg bg-red-600 text-white text-[11.5px] font-semibold disabled:opacity-60"
                    >
                      {deleting ? 'Eliminazione…' : 'Sì, elimina tutto'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3 text-[12px] text-ink/90 leading-relaxed">
          <div className="bg-paper rounded-xl border border-hairline p-3 space-y-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst">
              1. Metodologia e Neutralità Anti-Bias
            </p>
            <p className="text-muted">
              VotoChiaro valuta esclusivamente singole dichiarazioni fattuali confrontandole con
              fonti istituzionali pubbliche (<strong>ISTAT, INPS, Eurostat, Normattiva, MEF, Camera
              dei Deputati, Senato, Banca d’Italia, UPB</strong>). Non esprime opinioni politiche né
              indicazioni di voto.
            </p>
          </div>

          <div className="bg-paper rounded-xl border border-hairline p-3 space-y-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst">
              2. Trasparenza sull’Intelligenza Artificiale (EU AI Act, Art. 50)
            </p>
            <p className="text-muted">
              Ai sensi dell’Art. 50 del Regolamento (UE) 2024/1689 (EU AI Act), segnaliamo in modo
              esplicito in ogni scheda che le sintesi e l’estrazione delle affermazioni sono
              generate con il supporto di sistemi AI (Google Gemini) ancorati a documenti ufficiali.
              Nonostante i controlli automatici, possono verificarsi imprecisioni o aggiornamenti
              normativi molto recenti: per questo ogni scheda include{' '}
              <strong>link diretti alle fonti originali</strong> per la verifica autonoma e il
              pulsante di segnalazione (<code>👎</code>).
            </p>
          </div>

          <div className="bg-paper rounded-xl border border-hairline p-3 space-y-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst">
              3. Copyright e Contenuti Video
            </p>
            <p className="text-muted">
              VotoChiaro non ospita né ridistribuisce i video originali delle piattaforme social.
              Conserva solo trascrizioni sintetiche/testuali e citazioni di documenti pubblici a
              scopo informativo e di cronaca/critica civica, rimandando sempre al link originale.
            </p>
          </div>

          <div className="bg-paper rounded-xl border border-hairline p-3 space-y-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slateInst">
              4. Uso corretto del servizio (Fair Use)
            </p>
            <p className="text-muted">
              L’uso dell’app è destinato a finalità personali e informative. Sono vietati scraping
              automatizzati, bot o condivisione impropria degli account; i piani prevedono limiti
              giornalieri e periodici anti-abuso per garantire la sostenibilità del servizio.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
