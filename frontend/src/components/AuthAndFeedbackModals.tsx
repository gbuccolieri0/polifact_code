import React, { useState } from 'react';
import { Check, Loader2, Mail, Star } from 'lucide-react';
import {
  mapFirebaseAuthError,
  registerWithEmail,
  resetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../services/firebase';
import { submitAppFeedbackLive, submitWaitlistLive } from '../services/api';
import { useApp } from '../context/AppContext';

export const AuthModalContent: React.FC<{
  initialMode?: 'login' | 'signup' | 'reset';
  reason?: string;
  onClose: () => void;
}> = ({ initialMode = 'login', reason, onClose }) => {
  const { showToast, setActiveModal } = useApp();
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithGoogle();
      showToast('Accesso effettuato con Google');
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'reset') {
        if (!email.trim()) {
          setError('Inserisci la tua email per ricevere il link di ripristino.');
          return;
        }
        await resetPasswordEmail(email);
        setResetSent(true);
        showToast('Email di ripristino inviata');
        return;
      }
      if (mode === 'signup') {
        if (name.trim().length < 2) {
          setError('Inserisci il tuo nome (almeno 2 caratteri).');
          return;
        }
        if (password.length < 6) {
          setError('La password deve avere almeno 6 caratteri.');
          return;
        }
        await registerWithEmail(name, email, password);
        showToast('Account creato! Benvenuto su VotoChiaro');
        onClose();
        return;
      }
      await signInWithEmail(email, password);
      showToast('Bentornato su VotoChiaro');
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
            Account gratuito • Beta
          </span>
          <h3 className="font-serif text-[20px] font-bold text-ink mt-1.5">
            {mode === 'login'
              ? 'Accedi a VotoChiaro'
              : mode === 'signup'
              ? 'Crea il tuo account'
              : 'Ripristina password'}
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

      {reason && (
        <p className="text-[12px] text-slateInst bg-[#1E3A5F]/[0.06] border border-slateInst/15 rounded-xl px-3 py-2 leading-snug">
          {reason}
        </p>
      )}

      {mode !== 'reset' && (
        <>
          <div className="grid grid-cols-2 gap-1.5 bg-paper p-1 rounded-xl border border-hairline">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-1.5 rounded-lg text-[12px] font-semibold transition ${
                mode === 'login' ? 'bg-white text-ink shadow-2xs' : 'text-muted'
              }`}
            >
              Accedi
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`py-1.5 rounded-lg text-[12px] font-semibold transition ${
                mode === 'signup' ? 'bg-white text-ink shadow-2xs' : 'text-muted'
              }`}
            >
              Crea account
            </button>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-paper border border-hairline text-[13px] font-semibold text-ink flex items-center justify-center gap-2.5 shadow-2xs transition disabled:opacity-60"
          >
            <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            Continua con Google
          </button>

          <div className="flex items-center gap-2 text-[10.5px] text-muted">
            <span className="flex-1 h-px bg-hairline" />
            <span>oppure con email</span>
            <span className="flex-1 h-px bg-hairline" />
          </div>
        </>
      )}

      {resetSent ? (
        <div className="bg-tealInst/10 border border-tealInst/30 rounded-2xl p-4 space-y-2 text-center">
          <Mail className="w-6 h-6 text-tealInst mx-auto" />
          <p className="text-[13px] font-semibold text-ink">Link inviato a {email}</p>
          <p className="text-[11.5px] text-muted leading-relaxed">
            Controlla la posta (anche nello spam) per impostare una nuova password, poi torna qui ad
            accedere.
          </p>
          <button
            type="button"
            onClick={() => {
              setResetSent(false);
              setMode('login');
            }}
            className="mt-2 px-4 py-2 rounded-xl bg-slateInst text-white text-[12px] font-semibold"
          >
            Torna al Login
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted mb-1">
                Nome e Cognome
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Es. Marco Rossi"
                className="w-full bg-paper border border-hairline focus:border-slateInst rounded-xl px-3 py-2 text-[13px] text-ink focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@esempio.it"
              className="w-full bg-paper border border-hairline focus:border-slateInst rounded-xl px-3 py-2 text-[13px] text-ink focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError('');
                    }}
                    className="text-[11px] font-semibold text-slateInst hover:underline"
                  >
                    Password dimenticata?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Almeno 6 caratteri' : 'La tua password'}
                className="w-full bg-paper border border-hairline focus:border-slateInst rounded-xl px-3 py-2 text-[13px] text-ink focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-[#FEE2E2]/80 text-[#991B1B] text-[11.5px] px-3 py-2 leading-snug">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-slateInst text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login'
              ? 'Accedi'
              : mode === 'signup'
              ? 'Crea account gratis'
              : 'Invia link di ripristino'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className="w-full py-1.5 text-[12px] font-medium text-muted"
            >
              ← Torna all’accesso
            </button>
          )}
        </form>
      )}

      <p className="text-[10.5px] text-center text-muted leading-snug pt-1">
        Continuando accetti i{' '}
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'legal', initialTab: 'terms' })}
          className="text-slateInst font-semibold underline"
        >
          Termini e Disclaimer AI
        </button>{' '}
        e la{' '}
        <button
          type="button"
          onClick={() => setActiveModal({ type: 'legal', initialTab: 'privacy' })}
          className="text-slateInst font-semibold underline"
        >
          Privacy Policy (GDPR)
        </button>
        .
      </p>
    </div>
  );
};

export const AppFeedbackModalContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { user, activeTab, showToast } = useApp();
  const [rating, setRating] = useState(5);
  const [category, setCategory] = useState('Funzione mancante');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(user.email || '');
  const [busy, setBusy] = useState(false);

  const categories = ['Funzione mancante', 'Design / Semplicità', 'Dati / Fonti', 'Segnala bug'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await submitAppFeedbackLive({
        rating,
        category,
        message: message.trim() || `Valutazione ${rating}/5 (${category})`,
        page: activeTab,
        email,
      });
      showToast('Grazie! Feedback salvato per il team VotoChiaro');
      onClose();
    } catch {
      showToast('Impossibile inviare ora, riprova tra poco');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
            VotoChiaro Beta
          </span>
          <h3 className="font-serif text-[19px] font-bold text-ink mt-1.5">
            Dicci cosa ne pensi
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

      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-1.5">
          Come ti stai trovando?
        </p>
        <div className="flex items-center gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition ${
                n <= rating
                  ? 'bg-amber-50 border-amber-300 text-amber-500'
                  : 'bg-paper border-hairline text-muted/40'
              }`}
            >
              <Star className={`w-5 h-5 ${n <= rating ? 'fill-amber-400' : ''}`} />
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-1.5">
          Argomento
        </p>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 rounded-full text-[11.5px] font-medium border transition ${
                category === c
                  ? 'bg-slateInst text-white border-slateInst'
                  : 'bg-paper text-ink border-hairline'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
          Cosa vorresti in più o cosa miglioreresti?
        </label>
        <textarea
          rows={3}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Es. Vorrei vedere anche i sindaci, oppure migliorare la ricerca..."
          className="w-full bg-paper border border-hairline focus:border-slateInst rounded-xl p-3 text-[12.5px] text-ink focus:outline-none resize-none"
        />
      </div>

      {!user.email && (
        <div>
          <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted mb-1">
            Email (opzionale, se vuoi risposta)
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@esempio.it"
            className="w-full bg-paper border border-hairline focus:border-slateInst rounded-xl px-3 py-2 text-[12.5px] text-ink focus:outline-none"
          />
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full py-2.5 rounded-xl bg-tealInst text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        Invia feedback
      </button>
    </form>
  );
};

export const WaitlistModalContent: React.FC<{
  planId: 'cittadino' | 'pro' | 'pack-5' | 'pack-10' | 'pack-20';
  label: string;
  price: string;
  onClose: () => void;
}> = ({ planId, label, price, onClose }) => {
  const { user, showToast } = useApp();
  const [email, setEmail] = useState(user.email || '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      await submitWaitlistLive({ plan_id: planId, email, note });
      setDone(true);
      showToast('Interesse registrato! Ti avviseremo al lancio');
    } catch {
      showToast('Impossibile salvare ora, riprova tra poco');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="py-3 text-center space-y-3">
        <div className="w-11 h-11 rounded-full bg-tealInst/15 text-tealInst flex items-center justify-center mx-auto">
          <Check className="w-6 h-6" />
        </div>
        <h3 className="font-serif text-[19px] font-bold text-ink">Sei in lista prioritaria!</h3>
        <p className="text-[12.5px] text-muted leading-relaxed">
          Abbiamo registrato il tuo interesse per <strong>{label}</strong> ({price}). Ti scriveremo
          a <strong>{email}</strong> appena attiviamo i pagamenti, con uno sconto riservato ai primi
          utenti Beta.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-slateInst text-white text-[13px] font-semibold"
        >
          Torna a VotoChiaro
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-tealInst bg-tealInst/10 px-2 py-0.5 rounded-full">
            Beta Gratuita • In arrivo
          </span>
          <h3 className="font-serif text-[19px] font-bold text-ink mt-1.5">{label}</h3>
          <p className="text-[12px] font-semibold text-slateInst">{price}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full bg-paper border border-hairline flex items-center justify-center text-muted"
        >
          ✕
        </button>
      </div>

      <p className="text-[12px] text-muted leading-relaxed">
        VotoChiaro è attualmente in <strong>Beta Gratuita</strong> e non addebita nulla. Lascia la tua
        email se vorresti attivare questo piano appena usciamo dalla Beta (avrai priorità e prezzo
        lancio).
      </p>

      <div>
        <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted mb-1">
          La tua email
        </label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nome@esempio.it"
          className="w-full bg-paper border border-hairline focus:border-slateInst rounded-xl px-3 py-2 text-[13px] text-ink focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted mb-1">
          Quale funzione ti interessa di più? (opzionale)
        </label>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Es. Video fino a 15 min, Dossier su misura..."
          className="w-full bg-paper border border-hairline focus:border-slateInst rounded-xl px-3 py-2 text-[12.5px] text-ink focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="w-full py-2.5 rounded-xl bg-tealInst text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        Mi interessa — Avvisami al lancio
      </button>
    </form>
  );
};
