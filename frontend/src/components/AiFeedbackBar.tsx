import React, { useEffect, useState } from 'react';
import { Check, ThumbsDown, ThumbsUp } from 'lucide-react';
import { submitAiFeedbackLive } from '../services/api';
import { useApp } from '../context/AppContext';

interface AiFeedbackBarProps {
  targetType: 'qa' | 'reel';
  targetId: string;
  question: string;
  className?: string;
}

const NEGATIVE_REASONS = [
  'Troppo generica',
  'Mancano leggi/dati',
  'Troppo tecnica',
  'Dati imprecisi',
];

export const AiFeedbackBar: React.FC<AiFeedbackBarProps> = ({
  targetType,
  targetId,
  question,
  className = '',
}) => {
  const { showToast } = useApp();
  const [status, setStatus] = useState<'idle' | 'asking_reason' | 'sent'>('idle');
  const [selectedReason, setSelectedReason] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setStatus('idle');
    setSelectedReason('');
    setComment('');
  }, [targetId, question]);

  const sendFeedback = (helpful: boolean, reason = '', text = '') => {
    if (submitting) return;
    setSubmitting(true);
    submitAiFeedbackLive({
      helpful,
      target_type: targetType,
      target_id: targetId,
      question,
      reason,
      comment: text,
    })
      .then(() => {
        setStatus('sent');
        showToast('Grazie per il feedback!');
      })
      .catch(() => {
        setStatus('sent');
        showToast('Feedback registrato');
      })
      .finally(() => setSubmitting(false));
  };

  if (status === 'sent') {
    return (
      <div
        className={`flex items-center gap-1.5 text-[11.5px] font-medium text-tealInst bg-tealInst/5 border border-tealInst/20 rounded-xl px-3 py-2 ${className}`}
      >
        <Check className="w-3.5 h-3.5 shrink-0" />
        Grazie! Il tuo feedback ci aiuta a migliorare VotoChiaro.
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-xl border border-hairline px-3 py-2.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-muted">
          Questa risposta è stata esaustiva?
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={() => sendFeedback(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-paper hover:bg-tealInst/10 border border-hairline hover:border-tealInst/30 text-[11px] font-semibold text-ink transition"
          >
            <ThumbsUp className="w-3 h-3 text-tealInst" />
            Sì
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => setStatus('asking_reason')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
              status === 'asking_reason'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-paper hover:bg-amber-50 border-hairline text-ink'
            }`}
          >
            <ThumbsDown className="w-3 h-3 text-amber-700" />
            Da migliorare
          </button>
        </div>
      </div>

      {status === 'asking_reason' && (
        <div className="animate-view mt-2.5 pt-2.5 border-t border-hairline space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {NEGATIVE_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedReason(r)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border transition ${
                  selectedReason === r
                    ? 'bg-slateInst text-white border-slateInst'
                    : 'bg-paper text-ink border-hairline'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Cosa mancava o vorresti in più? (opzionale)"
              className="flex-1 bg-paper border border-hairline focus:border-slateInst rounded-lg px-2.5 py-1.5 text-[11.5px] text-ink focus:outline-none"
            />
            <button
              type="button"
              disabled={submitting}
              onClick={() => sendFeedback(false, selectedReason || 'Altro', comment)}
              className="px-3 py-1.5 rounded-lg bg-slateInst text-white text-[11px] font-semibold shrink-0 disabled:opacity-60"
            >
              Invia
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
