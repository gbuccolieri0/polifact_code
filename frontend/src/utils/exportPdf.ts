/**
 * Motore Export PDF Editoriale VotoChiaro (Piano Pro / Admin Tester) — €0, zero librerie pesanti.
 * Genera un documento HTML/CSS editoriale ad alta leggibilità con link cliccabili reali (Normattiva,
 * Camera, Eurostat, INPS) e apre la finestra nativa "Salva come PDF" tramite iframe dedicato
 * (evita blocchi popup del browser e mantiene intatta la pagina dell'app).
 */
import type {
  CustomTopic,
  FollowUpMessage,
  Government,
  QaAnswer,
  VerificationItem,
  VoteVsWord,
} from '../types/polifact';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function verdictBadgeHtml(verdict: string): string {
  const map: Record<string, { label: string; bg: string; color: string }> = {
    confermato: { label: 'Confermato dai dati', bg: '#DCFCE7', color: '#166534' },
    impreciso: { label: 'Impreciso / Manca contesto', bg: '#FEF3C7', color: '#92400E' },
    smentito: { label: 'Smentito dalle fonti', bg: '#FEE2E2', color: '#991B1B' },
    opinione: { label: 'Opinione / Non verificabile', bg: '#F3F4F6', color: '#374151' },
  };
  const m = map[verdict] || map.opinione;
  return `<span class="badge" style="background:${m.bg};color:${m.color}">${esc(m.label)}</span>`;
}

function printHtmlAsPdf(docTitle: string, bodyHtml: string): boolean {
  const today = new Date().toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const fullHtml = `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>${esc(docTitle)} — VotoChiaro</title>
  <style>
    @page { size: A4; margin: 16mm 15mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #111827;
      background: #FFFFFF;
      margin: 0;
      padding: 0;
      font-size: 10.5pt;
      line-height: 1.5;
    }
    .masthead {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #1E3A5F;
      padding-bottom: 8px;
      margin-bottom: 16px;
    }
    .brand {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 20pt;
      font-weight: 700;
      color: #1E3A5F;
      line-height: 1;
    }
    .brand-sub {
      font-size: 8.5pt;
      color: #0F766E;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-top: 3px;
    }
    .meta-right {
      text-align: right;
      font-size: 8.5pt;
      color: #4B5563;
    }
    h1 {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 17pt;
      margin: 0 0 6px 0;
      color: #111827;
      line-height: 1.25;
    }
    h2 {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 12.5pt;
      color: #1E3A5F;
      margin: 18px 0 8px 0;
      border-bottom: 1px solid #E5E7EB;
      padding-bottom: 4px;
    }
    p { margin: 0 0 8px 0; }
    .subtitle { color: #4B5563; font-size: 9.5pt; margin-bottom: 12px; }
    .card {
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 11px 13px;
      margin-bottom: 10px;
      background: #FAF9F6;
      break-inside: avoid;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 8.5pt;
      font-weight: 700;
    }
    .quote {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 11.5pt;
      font-style: italic;
      color: #111827;
      margin: 6px 0 8px 0;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin: 8px 0;
    }
    .box {
      background: #FFFFFF;
      border: 1px solid #E5E7EB;
      border-radius: 6px;
      padding: 7px 9px;
    }
    .box-label {
      font-size: 7.5pt;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      font-weight: 700;
      color: #4B5563;
      margin-bottom: 2px;
    }
    .box-val {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11pt;
      font-weight: 700;
      color: #1E3A5F;
    }
    .source-line {
      font-size: 8.5pt;
      color: #0F766E;
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px dashed #D1D5DB;
    }
    a { color: #0F766E; text-decoration: underline; word-break: break-all; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0 12px 0; font-size: 9.5pt; }
    th, td { border: 1px solid #E5E7EB; padding: 6px 8px; text-align: left; }
    th { background: #1E3A5F; color: #FFFFFF; font-weight: 600; }
    ul { margin: 4px 0 10px 18px; padding: 0; }
    li { margin-bottom: 5px; }
    .transcript {
      font-size: 9pt;
      color: #374151;
      background: #FAF9F6;
      border: 1px solid #E5E7EB;
      border-radius: 6px;
      padding: 10px;
      white-space: pre-line;
    }
    .footer {
      margin-top: 22px;
      padding-top: 8px;
      border-top: 1px solid #E5E7EB;
      font-size: 8pt;
      color: #6B7280;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="masthead">
    <div>
      <div class="brand">Voto<span style="color:#0F766E">Chiaro</span></div>
      <div class="brand-sub">Scheda di verifica civica • Fonti ufficiali IT / UE</div>
    </div>
    <div class="meta-right">
      Generato il ${esc(today)}<br />
      <strong>votochiaro.app</strong>
    </div>
  </div>
  ${bodyHtml}
  <div class="footer">
    <span>Analisi generata da AI su documenti ufficiali (EU AI Act Art. 50) • VotoChiaro Pro</span>
    <span>Valutazione riferita esclusivamente ai dati e agli atti citati</span>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return false;
  }

  doc.open();
  doc.write(fullHtml);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  }, 220);

  return true;
}

export function exportVerificationPdf(item: VerificationItem, polVotes: VoteVsWord[] = []): boolean {
  const claimsHtml = item.claims
    .map(
      (c, i) => `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <strong>Affermazione ${i + 1} di ${item.claims.length}</strong>
          ${verdictBadgeHtml(c.verdict)}
        </div>
        <div class="quote">${esc(c.quote)}</div>
        <p><strong>Il punto:</strong> ${esc(c.simpleExplanation)}</p>
        <p><strong>Impatto concreto:</strong> ${esc(c.realLifeImpact)}</p>
        <div class="grid-2">
          <div class="box">
            <div class="box-label">${esc(c.declaredLabel || 'Dichiarato')}</div>
            <div class="box-val">${esc(c.declaredValue)}</div>
            <div style="font-size:8.5pt;color:#4B5563">${esc(c.declaredSub)}</div>
          </div>
          <div class="box" style="border-color:#0F766E">
            <div class="box-label" style="color:#0F766E">${esc(c.officialLabel || 'Dato ufficiale')}</div>
            <div class="box-val">${esc(c.officialValue)}</div>
            <div style="font-size:8.5pt;color:#4B5563">${esc(c.officialSub)}</div>
          </div>
        </div>
        <div class="source-line">
          <strong>Fonte ufficiale:</strong> ${esc(c.source.entity)} — ${esc(c.source.doc)} (${esc(c.source.date)}, ${esc(c.source.code)})<br />
          ${c.source.url ? `<a href="${esc(c.source.url)}">${esc(c.source.url)}</a>` : ''}
        </div>
      </div>`
    )
    .join('');

  const votesHtml =
    polVotes.length > 0
      ? `<h2>Parole vs. Voti in Aula — ${esc(item.politicianName)}</h2>` +
        polVotes
          .slice(0, 3)
          .map(
            (v) => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong>${esc(v.topic)}</strong>
              <span class="badge" style="background:${v.alignment === 'Coerente' ? '#DCFCE7' : '#FEF3C7'};color:${v.alignment === 'Coerente' ? '#166534' : '#92400E'}">${esc(v.alignment)}</span>
            </div>
            <div class="grid-2">
              <div class="box"><div class="box-label">Ha detto (${esc(v.saidDate)})</div><div>${esc(v.saidQuote)}</div></div>
              <div class="box"><div class="box-label">Ha votato (${esc(v.voteDate)})</div><div><strong>${esc(v.voteSimple)}</strong><br /><span style="font-size:8.5pt;color:#4B5563">${esc(v.voteAct)}</span></div></div>
            </div>
            <p style="font-size:9.5pt;color:#374151">${esc(v.simpleNote)}</p>
            ${v.sourceUrl ? `<div class="source-line">Atto ufficiale: <a href="${esc(v.sourceUrl)}">${esc(v.sourceUrl)}</a></div>` : ''}
          </div>`
          )
          .join('')
      : '';

  const transcriptHtml =
    item.transcript && item.transcript.trim().length > 20
      ? `<h2>Trascrizione estratta dal video</h2><div class="transcript">${esc(item.transcript)}</div>`
      : '';

  const body = `
    <h1>${esc(item.title)}</h1>
    <p class="subtitle">
      <strong>${esc(item.politicianName)}</strong> • ${esc(item.platform)} ${item.duration ? `(${esc(item.duration)})` : ''} • ${esc(item.date)}<br />
      ${item.coverageLabel ? `Copertura: ${esc(item.coverageLabel)}<br />` : ''}
      ${item.sourceUrl && item.sourceUrl.startsWith('http') ? `Video originale: <a href="${esc(item.sourceUrl)}">${esc(item.sourceUrl)}</a>` : ''}
    </p>
    <h2>Affermazioni verificate (${item.claims.length})</h2>
    ${claimsHtml}
    ${votesHtml}
    ${transcriptHtml}
  `;
  return printHtmlAsPdf(`Verifica — ${item.politicianName}`, body);
}

export function exportQaPdf(qa: QaAnswer, followUps: FollowUpMessage[] = []): boolean {
  const pointsHtml = `<ul>${qa.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`;
  const linksHtml =
    qa.sourceLinks && qa.sourceLinks.length > 0
      ? `<h2>Fonti ufficiali consultate</h2><ul>${qa.sourceLinks
          .map((l) => `<li><strong>${esc(l.title)}:</strong> <a href="${esc(l.url)}">${esc(l.url)}</a></li>`)
          .join('')}</ul>`
      : '';
  const followHtml =
    followUps.length > 0
      ? `<h2>Approfondimenti (Continua il discorso)</h2>` +
        followUps
          .map(
            (m) => `
          <div class="card">
            <p><strong>Domanda:</strong> ${esc(m.q)}</p>
            <p>${esc(m.a)}</p>
            <div class="source-line">Fonte: ${esc(m.source)}${
              m.sourceLinks?.length
                ? '<br />' + m.sourceLinks.map((l) => `<a href="${esc(l.url)}">${esc(l.url)}</a>`).join(' • ')
                : ''
            }</div>
          </div>`
          )
          .join('')
      : '';

  const body = `
    <p class="subtitle">${esc(qa.badge)}</p>
    <h1>«${esc(qa.question)}»</h1>
    ${qa.intro ? `<p>${esc(qa.intro)}</p>` : ''}
    <div class="card">${pointsHtml}</div>
    ${linksHtml}
    ${followHtml}
  `;
  return printHtmlAsPdf(`Risposta — ${qa.question.slice(0, 40)}`, body);
}

export function exportTopicPdf(topic: CustomTopic): boolean {
  const metricsHtml =
    topic.metrics?.length
      ? `<table><thead><tr><th>Indicatore</th><th>Valore</th><th>Variazione / Contesto</th></tr></thead><tbody>${topic.metrics
          .map((m) => `<tr><td>${esc(m.label)}</td><td><strong>${esc(m.value)}</strong></td><td>${esc(m.delta)}</td></tr>`)
          .join('')}</tbody></table>`
      : '';
  const lawsHtml =
    topic.latestLaws?.length
      ? `<h2>Leggi e provvedimenti principali</h2>` +
        topic.latestLaws
          .map(
            (l) => `
          <div class="card">
            <strong>${esc(l.title)}</strong> ${l.year ? `(${esc(l.year)})` : ''} ${l.status ? `— <em>${esc(l.status)}</em>` : ''}
            <p style="margin-top:4px">${esc(l.summary)}</p>
          </div>`
          )
          .join('')
      : '';
  const govHtml =
    topic.governmentsTimeline?.length
      ? `<h2>Cosa hanno fatto gli ultimi Governi</h2><ul>${topic.governmentsTimeline
          .map((g) => `<li><strong>${esc(g.govName)} (${esc(g.period)}):</strong> ${esc(g.action)}</li>`)
          .join('')}</ul>`
      : '';

  const body = `
    <p class="subtitle">Dossier Tematico • ${esc(topic.category)} • Fonti: ${esc(topic.source)}${
      topic.sourceUrl ? ` (<a href="${esc(topic.sourceUrl)}">${esc(topic.sourceUrl)}</a>)` : ''
    }</p>
    <h1>${esc(topic.name)}</h1>
    <p>${esc(topic.simpleText || topic.desc)}</p>
    ${topic.trendNote ? `<p><strong>Andamento:</strong> ${esc(topic.trendNote)}</p>` : ''}
    <h2>Indicatori ufficiali</h2>
    ${metricsHtml}
    ${lawsHtml}
    ${govHtml}
  `;
  return printHtmlAsPdf(`Dossier — ${topic.name}`, body);
}

export function exportGovernmentPdf(gov: Government): boolean {
  const metricsRows = (gov.metrics || [])
    .map(
      (m) =>
        `<tr><td>${esc(m.label)}</td><td>${esc(m.itIn)}${esc(m.unit)} → <strong>${esc(m.itOut)}${esc(m.unit)}</strong></td><td>${esc(m.euIn)}${esc(m.unit)} → ${esc(m.euOut)}${esc(m.unit)}</td><td>${esc(m.source)}</td></tr>`
    )
    .join('');
  const budgetHtml =
    gov.budgetProposals?.length
      ? `<h2>Leggi e Proposte di Bilancio</h2>` +
        gov.budgetProposals
          .map(
            (b) => `
          <div class="card">
            <strong>${esc(b.title)}</strong> ${b.size ? `(${esc(b.size)})` : ''} — <em>${esc(b.status)}</em>
            <p style="margin-top:4px">${esc(b.summary)}</p>
            ${b.keyMeasures?.length ? `<ul>${b.keyMeasures.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}
          </div>`
          )
          .join('')
      : '';
  const lawsHtml =
    gov.laws?.length
      ? `<h2>Leggi bandiera</h2>` +
        gov.laws
          .map(
            (l) => `
          <div class="card">
            <strong>${esc(l.title)}</strong> — <em>${esc(l.status)}</em>
            <p style="margin-top:4px">${esc(l.changeSummary)}</p>
            <p style="font-size:9pt;color:#4B5563">Costo stimato: ${esc(l.estimatedCost)} • Effettivo: ${esc(l.actualCost)}</p>
          </div>`
          )
          .join('')
      : '';

  const body = `
    <p class="subtitle">${esc(gov.dates)} (${esc(gov.days)}) • Coalizione: ${esc(gov.coalition)}</p>
    <h1>${esc(gov.fullName)}</h1>
    <div class="card">
      <p><strong>Contesto:</strong> ${esc(gov.simpleSummary.situation)}</p>
      <p><strong>Cittadini:</strong> ${esc(gov.simpleSummary.citizens)}</p>
      <p><strong>Conti:</strong> ${esc(gov.simpleSummary.economy)}</p>
    </div>
    <h2>Indicatori Eurostat (Italia vs. Area Euro)</h2>
    <table>
      <thead><tr><th>Indicatore</th><th>Italia (Ingresso → Uscita)</th><th>Area Euro</th><th>Fonte</th></tr></thead>
      <tbody>${metricsRows}</tbody>
    </table>
    ${budgetHtml}
    ${lawsHtml}
  `;
  return printHtmlAsPdf(`Scheda — ${gov.fullName}`, body);
}
