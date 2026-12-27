import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  LogOut,
  MessageSquarePlus,
  ShieldCheck,
} from 'lucide-react';
import { POLITICIANS, TOPUP_PACKS, VERIFICATIONS } from '../data/mockData';
import { useApp } from '../context/AppContext';
import { adminFetchOverviewLive, type AdminOverviewResponse } from '../services/api';
import { usePwaInstall } from '../hooks/usePwaInstall';
import type { PlanId } from '../types/polifact';
import { ProfileAvatarButton } from '../components/CommonUI';

export const CompassPage: React.FC = () => {
  const {
    verifications,
    savedVerifications,
    followedPoliticians,
    politicianDirectoryCache,
    openVerification,
    openPolitician,
    setActiveModal,
    notifyComingSoon,
    toggleNotifyComingSoon,
    showToast,
  } = useApp();
  const { isStandalone, isIos, isAndroid, canPrompt, triggerInstall } = usePwaInstall();
  const [showCompassInstallHelp, setShowCompassInstallHelp] = useState(false);

  const savedList = savedVerifications
    .map((id) => verifications[id] || VERIFICATIONS[id])
    .filter(Boolean);
  const followedList = followedPoliticians
    .map((id) => politicianDirectoryCache[id] || POLITICIANS[id])
    .filter(Boolean);

  const upcoming = [
    {
      id: 'eu-governments',
      title: 'Confronto con Governi Europei (UE)',
      tag: 'Confronto UE',
      desc: 'Affianca l’Italia a Spagna (Sánchez), Francia e Germania nello stesso periodo su economia, lavoro, bollette e riforme da Eurostat e fonti ufficiali UE.',
    },
    {
      id: 'swipe',
      title: 'Bussola Elettorale "Alla Cieca"',
      tag: 'Pre-elettorale',
      desc: 'Leggi proposte anonime senza nomi né partiti e scopri a chi sei davvero più vicino.',
    },
    {
      id: 'alerts',
      title: 'Alert "Parole vs. Voti in Aula"',
      tag: 'Notifiche',
      desc: 'Ti avvisiamo quando un politico che segui vota in modo opposto a quanto detto in un video.',
    },
    {
      id: 'decreti',
      title: 'Osservatorio Leggi Operative',
      tag: 'Trasparenza',
      desc: 'Scopri quali leggi annunciate sono davvero entrate in vigore e quali sono rimaste sulla carta.',
    },
  ];

  return (
    <div className="animate-view px-4 pt-4 pb-6 space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-[22px] font-bold text-ink leading-tight">Bussola</h1>
          <p className="text-[12px] text-muted mt-0.5">Il tuo archivio e gli strumenti in arrivo.</p>
        </div>
        <ProfileAvatarButton />
      </header>

      <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
        <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
          Personalizzazione
        </span>
        <h2 className="font-serif text-[17px] font-bold text-ink mt-1">Sezioni tematiche su misura</h2>
        <p className="text-[11.5px] text-muted mt-1 leading-relaxed">
          Scegli i temi che ti interessano (Immigrazione, Manifestazioni, Sanità, Casa…) oppure crea
          una sezione Pro con confronto dati.
        </p>
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'topics' })}
          className="mt-3 w-full py-2.5 rounded-xl bg-slateInst text-white text-[12px] font-semibold"
        >
          Esplora catalogo sezioni
        </button>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-serif text-[17px] font-semibold text-ink">Verifiche salvate</h3>
          <span className="text-[11px] font-mono text-muted">{savedList.length}</span>
        </div>
        <div className="space-y-2">
          {savedList.map((v) => (
            <div
              key={v.id}
              onClick={() => openVerification(v.id, false)}
              className="bg-white rounded-xl border border-hairline p-3 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slateInst">{v.politicianName}</p>
                <p className="font-serif text-[13.5px] font-medium text-ink truncate">{v.title}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted shrink-0" />
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-serif text-[17px] font-semibold text-ink">Politici seguiti</h3>
          <span className="text-[11px] font-mono text-muted">{followedList.length}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {followedList.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openPolitician(p.id)}
              className="bg-white rounded-xl border border-hairline p-2.5 flex items-center gap-2.5 text-left"
            >
              <span className="w-9 h-9 rounded-full bg-paper border border-hairline flex items-center justify-center font-serif font-bold text-[12px] text-slateInst shrink-0">
                {p.initials}
              </span>
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-ink truncate">{p.name}</p>
                <p className="text-[10px] text-muted truncate">{p.party}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-baseline justify-between mb-2.5">
          <h3 className="font-serif text-[17px] font-semibold text-ink">Funzionalità in arrivo</h3>
          <span className="text-[10.5px] text-muted">Dicci cosa ti piace</span>
        </div>
        <div className="space-y-2.5">
          {upcoming.map((u) => {
            const notified = !!notifyComingSoon[u.id];
            return (
              <div key={u.id} className="bg-white rounded-2xl border border-hairline p-3.5 shadow-xs">
                <span className="text-[10px] font-semibold text-slateInst bg-[#1E3A5F]/[0.07] px-2 py-0.5 rounded-full">
                  {u.tag}
                </span>
                <h4 className="text-[13.5px] font-bold text-ink mt-1.5">{u.title}</h4>
                <p className="text-[11.5px] text-muted leading-relaxed mt-1">{u.desc}</p>
                <button
                  type="button"
                  onClick={() => toggleNotifyComingSoon(u.id)}
                  className={`mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold border transition ${
                    notified
                      ? 'bg-tealInst/10 text-tealInst border-tealInst/30'
                      : 'bg-paper text-slateInst border-hairline'
                  }`}
                >
                  {notified ? '✓ Interesse registrato • Ti avviseremo' : 'Mi interessa • Avvisami al lancio'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
      {/* Card Feedback Generale (Beta) */}
      <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-slateInst bg-slateInst/10 px-2 py-0.5 rounded-full">
            Beta Feedback
          </span>
          <h3 className="font-serif text-[16px] font-bold text-ink mt-1">
            Aiutaci a migliorare VotoChiaro
          </h3>
          <p className="text-[11.5px] text-muted mt-0.5 leading-snug">
            Manca qualcosa o hai un suggerimento? Diccelo in 10 secondi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'feedback' })}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-tealInst text-white text-[11.5px] font-semibold"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          Scrivi
        </button>
      </section>

      {!isStandalone && showCompassInstallHelp && (
        <div className="animate-view bg-white rounded-2xl border border-tealInst/30 p-3.5 text-[11.5px] text-ink space-y-1.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slateInst">Come installare VotoChiaro</span>
            <button
              type="button"
              onClick={() => setShowCompassInstallHelp(false)}
              className="text-muted text-xs px-1"
            >
              ✕
            </button>
          </div>
          {isIos ? (
            <p className="text-muted leading-snug">
              Su <strong>Safari (iPhone/iPad)</strong>: tocca <strong>Condividi</strong> (icona ↑ in
              basso) → <strong>Aggiungi alla schermata Home</strong> → <strong>Aggiungi</strong>.
            </p>
          ) : isAndroid ? (
            <p className="text-muted leading-snug">
              Su <strong>Chrome (Android)</strong>: tocca <strong>⋮</strong> in alto a destra →{' '}
              <strong>Installa app</strong> (o <em>Aggiungi a schermata Home</em>). Così potrai
              anche condividere i Reel direttamente verso VotoChiaro.
            </p>
          ) : (
            <p className="text-muted leading-snug">
              Clicca l’icona <strong>Installa</strong> nella barra degli indirizzi (o dal menu del
              browser → <em>Salva e condividi → Installa app</em>).
            </p>
          )}
        </div>
      )}

      <footer className="pt-1 pb-2 text-center text-[11px] text-muted flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        {!isStandalone && (
          <>
            <button
              type="button"
              onClick={async () => {
                if (canPrompt) {
                  const res = await triggerInstall();
                  if (res === 'accepted') showToast('VotoChiaro installata!');
                  else if (res === 'manual') setShowCompassInstallHelp(true);
                } else {
                  setShowCompassInstallHelp((v) => !v);
                }
              }}
              className="inline-flex items-center gap-1 font-semibold text-tealInst hover:underline"
            >
              <Download className="w-3 h-3" />
              Installa app
            </button>
            <span>•</span>
          </>
        )}
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'legal', initialTab: 'privacy' })}
          className="hover:text-slateInst hover:underline"
        >
          Privacy Policy (GDPR)
        </button>
        <span>•</span>
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'legal', initialTab: 'terms' })}
          className="hover:text-slateInst hover:underline"
        >
          Termini & Disclaimer AI
        </button>
      </footer>
    </div>
  );
};

export const ProfilePage: React.FC = () => {
  const {
    previousTab,
    switchTab,
    canGoBack,
    backLabel,
    goBack,
    isAdmin,
    user,
    userInitials,
    qaHistory,
    updateUserProfile,
    selectPlan,
    extraVideoCredits,
    buyTopupPack,
    adminSwitchPlan,
    logout,
    setActiveModal,
    showToast,
  } = useApp();
  const { isStandalone, isIos, isAndroid, canPrompt, triggerInstall } = usePwaInstall();
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [alertsEnabled, setAlertsEnabled] = useState(user.alertsEnabled);
  const [adminOverview, setAdminOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingAdmin, setLoadingAdmin] = useState(false);

  useEffect(() => {
    setName(user.name);
    setEmail(user.email);
    setAlertsEnabled(user.alertsEnabled);
  }, [user.name, user.email, user.alertsEnabled]);

  const plans: { id: PlanId; name: string; price: string; badge: string; highlights: string[] }[] = [
    {
      id: 'free',
      name: 'Piano Free',
      price: '€0/mese',
      badge: 'Base',
      highlights: [
        'Verifica Reel e clip brevi fino a 3 minuti',
        'Accesso base a domande e approfondimenti sulle fonti ufficiali',
        'Archivio 621 Politici, Parole vs. Voti, Governi e Bilancio sempre aperti',
      ],
    },
    {
      id: 'cittadino',
      name: 'Piano Cittadino',
      price: '€4,99/mese',
      badge: 'Esteso',
      highlights: [
        'Verifica video più lunghi fino a 6 minuti con maggiore capacità di analisi',
        'Accesso esteso a domande',
        'Tutti i Dossier Tematici (Immigrazione, Sanità, Pensioni & Lavoro INPS…)',
      ],
    },
    {
      id: 'pro',
      name: 'Piano Pro',
      price: '€12,99/mese',
      badge: 'Massimo',
      highlights: [
        'Verifica interviste e dibattiti fino a 15 minuti con la massima capacità',
        'Accesso massimo alle domande*',
        'Builder Sezioni Pro su dati ufficiali ed export dossier PDF',
      ],
    },
  ];

  const handleLoadAdminOverview = () => {
    setLoadingAdmin(true);
    adminFetchOverviewLive()
      .then((data) => setAdminOverview(data))
      .catch(() => {})
      .finally(() => setLoadingAdmin(false));
  };

  return (
    <div className="animate-view pb-8">
      <div className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-hairline px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => goBack(() => switchTab(previousTab || 'verifica', false))}
          className="flex items-center gap-1 text-[13px] font-medium text-slateInst max-w-[130px]"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span className="truncate">{canGoBack && backLabel ? backLabel : 'Indietro'}</span>
        </button>
        <span className="text-[12.5px] font-semibold text-ink">Profilo & Opzioni</span>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-muted hover:text-ink"
        >
          <LogOut className="w-3.5 h-3.5" />
          Esci
        </button>
      </div>

      <div className="px-4 pt-4 space-y-5">
        {/* Pannello Esclusivo ADMIN TESTER (visibile solo a buccolieri79@gmail.com) */}
        {isAdmin && (
          <section className="bg-white rounded-2xl border-2 border-amber-400/80 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-700" />
                <h3 className="font-serif text-[16px] font-bold text-ink">
                  Pannello Admin Tester
                </h3>
              </div>
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full">
                Solo Admin
              </span>
            </div>
            <p className="text-[11.5px] text-muted leading-snug">
              Cambia piano in diretta su Firestore per testare Free (3 min), Cittadino (6 min),
              Ricariche e Pro (15 min). Gli altri utenti vedono invece la lista d’attesa Beta.
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(['free', 'cittadino', 'pro'] as const).map((pl) => (
                <button
                  key={pl}
                  type="button"
                  onClick={() => void adminSwitchPlan({ plan: pl })}
                  className={`py-2 rounded-xl text-[11.5px] font-semibold border transition ${
                    user.plan === pl
                      ? 'bg-slateInst text-white border-slateInst'
                      : 'bg-paper text-ink border-hairline'
                  }`}
                >
                  {pl === 'free' ? 'Free (3m)' : pl === 'cittadino' ? 'Citt. (6m)' : 'Pro (15m)'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void adminSwitchPlan({ extra_video_credits: extraVideoCredits + 5 })
                }
                className="py-1.5 rounded-xl bg-tealInst/10 text-tealInst text-[11px] font-semibold border border-tealInst/25"
              >
                +5 video extra ({extraVideoCredits})
              </button>
              <button
                type="button"
                onClick={() => void adminSwitchPlan({ reset_usage: true })}
                className="py-1.5 rounded-xl bg-paper text-slateInst text-[11px] font-semibold border border-hairline"
              >
                Azzera contatori
              </button>
            </div>

            <div className="pt-2 border-t border-hairline">
              <button
                type="button"
                disabled={loadingAdmin}
                onClick={handleLoadAdminOverview}
                className="w-full py-2 rounded-xl bg-paper hover:bg-slateInst/5 border border-hairline text-[11.5px] font-semibold text-slateInst"
              >
                {loadingAdmin
                  ? 'Caricamento da Firestore…'
                  : adminOverview
                  ? 'Aggiorna Feedback & Lista d’attesa'
                  : 'Visualizza Feedback & Lista d’attesa (live)'}
              </button>

              {adminOverview && (
                <div className="mt-3 space-y-2.5 text-[11px]">
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div className="bg-paper rounded-xl p-2 border border-hairline">
                      <p className="font-mono text-[15px] font-bold text-slateInst">
                        {adminOverview.feedback_ai_total}
                      </p>
                      <p className="text-[9.5px] text-muted">Feedback AI</p>
                    </div>
                    <div className="bg-paper rounded-xl p-2 border border-hairline">
                      <p className="font-mono text-[15px] font-bold text-tealInst">
                        {adminOverview.feedback_app_total}
                      </p>
                      <p className="text-[9.5px] text-muted">Feedback App</p>
                    </div>
                    <div className="bg-paper rounded-xl p-2 border border-hairline">
                      <p className="font-mono text-[15px] font-bold text-amber-700">
                        {adminOverview.waitlist_total}
                      </p>
                      <p className="text-[9.5px] text-muted">Waitlist Piani</p>
                    </div>
                  </div>

                  {Object.keys(adminOverview.waitlist_by_plan).length > 0 && (
                    <div className="bg-paper rounded-xl p-2.5 border border-hairline">
                      <p className="font-bold text-ink mb-1">Interesse per piano:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(adminOverview.waitlist_by_plan).map(([k, v]) => (
                          <span
                            key={k}
                            className="bg-white border border-hairline px-2 py-0.5 rounded-full font-mono text-[10px]"
                          >
                            {k}: <strong>{v}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {adminOverview.feedback_app_recent.slice(0, 3).map((fb, idx) => (
                    <div key={idx} className="bg-paper rounded-xl p-2.5 border border-hairline">
                      <p className="font-semibold text-ink">
                        ★{fb.rating}/5 • {fb.category}{' '}
                        <span className="font-normal text-muted">{fb.created_at}</span>
                      </p>
                      <p className="text-muted mt-0.5">{fb.message}</p>
                    </div>
                  ))}

                  {adminOverview.feedback_ai_recent.slice(0, 3).map((fb, idx) => (
                    <div key={idx} className="bg-paper rounded-xl p-2.5 border border-hairline">
                      <p className="font-semibold text-ink">
                        {fb.helpful ? '👍 Utile' : `👎 ${fb.reason || 'Da migliorare'}`} •{' '}
                        {fb.target_type.toUpperCase()}
                      </p>
                      <p className="text-muted truncate">{fb.question}</p>
                      {fb.comment && <p className="text-ink mt-0.5 italic">«{fb.comment}»</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Dati Account con Avatar circolare */}
        <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-slateInst text-white flex items-center justify-center font-serif font-bold text-[17px] shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-[18px] font-bold text-ink leading-tight truncate">
                {user.name}
              </h2>
              <p className="text-[11.5px] text-muted truncate">{user.email}</p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateUserProfile({
                name: name.trim() || user.name,
                email: email.trim() || user.email,
                alertsEnabled,
              });
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted mb-1">
                Nome e Cognome
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-paper border border-hairline rounded-xl px-3 py-2 text-[13px] text-ink focus:outline-none focus:border-slateInst"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-paper border border-hairline rounded-xl px-3 py-2 text-[13px] text-ink focus:outline-none focus:border-slateInst"
              />
            </div>
            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-[12.5px] text-ink font-medium">Notifiche voti politici seguiti</span>
              <input
                type="checkbox"
                checked={alertsEnabled}
                onChange={(e) => setAlertsEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#0F766E]"
              />
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-paper hover:bg-hairline/50 border border-hairline text-[12.5px] font-semibold text-slateInst transition"
            >
              Salva modifiche profilo
            </button>
          </form>
        </section>

        {/* Ricariche Video Una Tantum */}
        <section className="bg-white rounded-2xl border border-hairline p-4 shadow-xs">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div>
              <h3 className="font-serif text-[17px] font-bold text-ink">
                Ricariche video (senza abbonamento)
              </h3>
              <p className="text-[11.5px] text-muted mt-0.5">
                Livello Cittadino (video fino a 6 min, fino a 10 punti) senza rinnovo mensile.
              </p>
            </div>
            <span className="shrink-0 text-[10.5px] font-mono font-semibold text-tealInst bg-tealInst/10 px-2 py-1 rounded-lg">
              {extraVideoCredits} extra
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {TOPUP_PACKS.map((pk) => (
              <button
                key={pk.id}
                type="button"
                onClick={() => buyTopupPack(pk.videos, pk.price)}
                className={`bg-paper hover:bg-[#1E3A5F]/[0.06] border ${
                  pk.tag === 'Più scelto' ? 'border-tealInst' : 'border-hairline'
                } rounded-xl p-2.5 text-center transition`}
              >
                <span className="block text-[8.5px] font-bold uppercase text-tealInst mb-0.5">
                  {pk.tag || '\u00A0'}
                </span>
                <p className="font-mono text-[15px] font-bold text-ink leading-none">{pk.videos}</p>
                <p className="text-[10px] text-muted mt-0.5">video</p>
                <p className="mt-2 text-[11.5px] font-bold text-slateInst bg-white border border-hairline rounded-lg py-1">
                  {pk.price}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* Abbonamenti Mensili (descrizione pulita in stile Gemini) */}
        <section>
          <h3 className="font-serif text-[17px] font-semibold text-ink mb-2">Abbonamenti mensili</h3>
          <div className="space-y-2.5">
            {plans.map((pl) => {
              const active = user.plan === pl.id;
              return (
                <div
                  key={pl.id}
                  onClick={() => selectPlan(pl.id)}
                  className={`bg-white rounded-2xl border ${
                    active ? 'border-tealInst ring-1 ring-tealInst/30' : 'border-hairline'
                  } p-3.5 cursor-pointer transition`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[14px] font-bold text-ink">{pl.name}</span>
                      <span className="text-[9.5px] font-semibold text-slateInst bg-[#1E3A5F]/[0.07] px-2 py-0.5 rounded-full">
                        {pl.badge}
                      </span>
                      {active && (
                        <span className="text-[9.5px] font-bold uppercase text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                          Attivo
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[12.5px] font-semibold text-slateInst shrink-0">
                      {pl.price}
                    </span>
                  </div>
                  <ul className="space-y-1 text-[11.5px] text-muted leading-snug">
                    {pl.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-1.5">
                        <span className="text-tealInst font-bold mt-[1px]">•</span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          <p className="text-[10px] text-muted mt-1.5 px-1">
            *Accesso massimo soggetto a Fair Use per uso personale (protezione anti-abuso).
          </p>
        </section>

        {/* Voci compatte (stile Gemini): Cronologia + Utilizzo nascosto + Privacy/GDPR + Feedback */}
        <section className="bg-white rounded-2xl border border-hairline overflow-hidden shadow-xs divide-y divide-hairline">
          <button
            type="button"
            onClick={() => setActiveModal({ type: 'history' })}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-paper/70 transition text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-slateInst/10 text-slateInst flex items-center justify-center shrink-0">
                <History className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-ink">Le tue domande & chat</p>
                <p className="text-[11px] text-muted truncate">
                  {qaHistory.length > 0
                    ? `${qaHistory.length} ${
                        qaHistory.length === 1 ? 'conversazione salvata' : 'conversazioni salvate'
                      } • Riprendi il discorso`
                    : 'Riguarda e continua le tue domande passate'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setActiveModal({ type: 'usage' })}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-paper/70 transition text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-tealInst/10 text-tealInst flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-ink">Utilizzo del piano</p>
                <p className="text-[11px] text-muted truncate">
                  Controlla la tua quota giornaliera e del periodo
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted shrink-0" />
          </button>

          {!isStandalone && (
            <div>
              <button
                type="button"
                onClick={async () => {
                  if (canPrompt) {
                    const res = await triggerInstall();
                    if (res === 'accepted') {
                      showToast('VotoChiaro installata sulla schermata Home!');
                    } else if (res === 'manual') {
                      setShowInstallGuide(true);
                    }
                  } else {
                    setShowInstallGuide((v) => !v);
                  }
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-paper/70 transition text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-tealInst/10 text-tealInst flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink">Installa l’app sul telefono</p>
                    <p className="text-[11px] text-muted truncate">
                      {canPrompt
                        ? 'Aggiungi VotoChiaro alla schermata Home in 1 tap'
                        : 'Apri come app e condividi i Reel più velocemente'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted shrink-0" />
              </button>

              {showInstallGuide && (
                <div className="animate-view mx-4 mb-3.5 rounded-xl bg-paper border border-hairline p-3 text-[11.5px] text-muted leading-snug space-y-1">
                  {isIos ? (
                    <p>
                      <strong className="text-ink">iPhone / iPad (Safari):</strong> tocca{' '}
                      <strong>Condividi</strong> (icona ↑ in basso) →{' '}
                      <strong>Aggiungi alla schermata Home</strong> → <strong>Aggiungi</strong>.
                    </p>
                  ) : isAndroid ? (
                    <p>
                      <strong className="text-ink">Android (Chrome):</strong> tocca{' '}
                      <strong>⋮</strong> in alto a destra → <strong>Installa app</strong> (o{' '}
                      <em>Aggiungi a schermata Home</em>). Una volta installata, potrai inviare
                      Reel direttamente da Instagram/TikTok con <em>Condividi → VotoChiaro</em>.
                    </p>
                  ) : (
                    <p>
                      <strong className="text-ink">Desktop (Chrome / Edge):</strong> clicca l’icona{' '}
                      <strong>Installa</strong> nella barra degli indirizzi oppure apri il menu del
                      browser → <em>Salva e condividi → Installa app</em>.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setActiveModal({ type: 'legal', initialTab: 'privacy' })}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-paper/70 transition text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-slateInst/10 text-slateInst flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-ink">
                  Privacy, Termini & Disclaimer (GDPR)
                </p>
                <p className="text-[11px] text-muted truncate">
                  Informativa dati, fonti AI e gestione account
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setActiveModal({ type: 'feedback' })}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-paper/70 transition text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-paper border border-hairline text-tealInst flex items-center justify-center shrink-0">
                <MessageSquarePlus className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-ink">Invia un feedback</p>
                <p className="text-[11px] text-muted truncate">
                  Suggerimenti o segnalazioni su VotoChiaro
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted shrink-0" />
          </button>
        </section>
      </div>
    </div>
  );
};
