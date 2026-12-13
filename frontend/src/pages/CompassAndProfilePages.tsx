import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { POLITICIANS, TOPUP_PACKS, VERIFICATIONS } from '../data/mockData';
import { useApp } from '../context/AppContext';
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
  } = useApp();

  const savedList = savedVerifications
    .map((id) => verifications[id] || VERIFICATIONS[id])
    .filter(Boolean);
  const followedList = followedPoliticians
    .map((id) => politicianDirectoryCache[id] || POLITICIANS[id])
    .filter(Boolean);

  const upcoming = [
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
    user,
    userInitials,
    updateUserProfile,
    selectPlan,
    extraVideoCredits,
    buyTopupPack,
    dailyRequestsUsed,
    freeDailyLimit,
    resetDemoLimit,
  } = useApp();

  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [alertsEnabled, setAlertsEnabled] = useState(user.alertsEnabled);

  const plans: { id: PlanId; name: string; price: string; desc: string }[] = [
    {
      id: 'free',
      name: 'Piano Free',
      price: '€0/mese',
      desc: 'Video fino a 3 min (fino a 10 punti verificati), archivio 621 Politici e Schede Governo.',
    },
    {
      id: 'cittadino',
      name: 'Piano Cittadino',
      price: '€4,99/mese',
      desc: 'Video fino a 6 min (35/mese), domande illimitate e Dossier Sezioni personalizzati.',
    },
    {
      id: 'pro',
      name: 'Piano Pro',
      price: '€12,99/mese',
      desc: 'Video e interviste fino a 15 min (illimitati), Builder Sezioni Pro su DB ufficiale ed export PDF.',
    },
  ];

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
        <span className="w-14" />
      </div>

      <div className="px-4 pt-4 space-y-5">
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

        {/* Abbonamenti Mensili */}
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
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] font-bold text-ink">{pl.name}</span>
                      {active && (
                        <span className="text-[9.5px] font-bold uppercase text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
                          Attivo
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[12.5px] font-semibold text-slateInst">
                      {pl.price}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-muted leading-snug">{pl.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Test limite Free */}
        <section className="bg-paper rounded-xl border border-hairline p-3 text-[11px] text-muted flex items-center justify-between">
          <div>
            <p className="font-semibold text-ink">Test limite Free</p>
            <p>
              Richieste oggi:{' '}
              <span className="font-mono">
                {dailyRequestsUsed}/{freeDailyLimit}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={resetDemoLimit}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-hairline font-semibold text-slateInst"
          >
            Azzera
          </button>
        </section>
      </div>
    </div>
  );
};
