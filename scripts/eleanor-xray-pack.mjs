#!/usr/bin/env node
/**
 * eleanor-xray-pack.mjs — Pipeline MVP Stadio A (ADR-0005 / TASK-FACTORY-02)
 *
 * Trasforma un record di `genova-settimana/data/esercenti.json` e/o un report
 * Chrome CDP `xray.json` (`mediosito/scripts/xray_site.mjs`) in:
 *   1. Diagnosi oggettiva con Pain Score (0-10), Tier consigliato (1/2/3) e
 *      moduli verticali dell'ecosistema Noobucodonosor per il settore specifico.
 *   2. Scheda Raggi-X HTML/Markdown (`eleanor-scheda-raggi-x.html` / `.md`)
 *      mobile-first e stampabile A4 per l'outreach di Eleanor.
 *   3. Bozza SSOT `site.draft.json` conforme a `site.schema.json` (`autosito`),
 *      popolata coi soli fatti reali verificati (Zero invenzioni).
 *
 * Guardie attive:
 *   - Zero dipendenze esterne (Node.js 22 stdlib).
 *   - Governatore hardware `poteri_radar.py --guard` (`nice -n 12`, blocco/serializzazione in PAUSE).
 *   - `execFileSync` senza `shell: true` e validazione URL HTTPS/HTTP ([SECAI-G12, G18]).
 *   - Escape HTML integrale su ogni campo esterno ([SECAI-G18]).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SECTOR_MODULE_MAP = {
  1: {
    label: 'Ferramenta, Impianti & Riparazioni Casa',
    recommendedTier: 3,
    modules: [
      'Orientatore Detrazioni & Normative da PDF (PACK / resuscipack)',
      'Catalogo linee impianto + Preventivatore guidato a 5 campi (mediosito)',
      'Qualificazione richieste sopralluogo ad alto margine (Leslie OS)',
    ],
    showcaseDemoUrl: 'https://noobucodonosor.github.io/Noobucodonosor/?app=resuscipack',
    pageType: 'service',
  },
  2: {
    label: 'Elettronica, PC, Ricambi & Riparazioni Tech',
    recommendedTier: 3,
    modules: [
      'Comparatore Ricondizionati & Usato Garantito (v.i.n.o.)',
      'Stato Riparazione in Laboratorio via QR (ScooterLab Smart Garage)',
      'Ricerca rapida ricambi < 16ms + Router WhatsApp modello/guasto (mediosito)',
    ],
    showcaseDemoUrl: 'https://noobucodonosor.github.io/v.i.n.o./',
    pageType: 'product',
  },
  3: {
    label: 'Merceria, Sartoria, Calzolai, Gioielleria & Moda',
    recommendedTier: 2,
    modules: [
      'Galleria lavorazioni 4:5 da Reel Instagram (kn5)',
      'Orario spezzato live Europe/Rome + Richiesta su misura WhatsApp (mediosito)',
      'Biglietto da visita + QR stampa CMYK 100% K (autosito)',
    ],
    showcaseDemoUrl: 'https://noobucodonosor.github.io/Noobucodonosor/?app=kn5',
    pageType: 'place',
  },
  4: {
    label: 'Casalinghi, Tappezzeria, Cucine, Arredo & Vivaismo',
    recommendedTier: 2,
    modules: [
      'Catalogo ambienti e marchi filtrabile + Preventivatore misure (mediosito)',
      'Schede cura materiali / piante citate da manuali PDF (PACK)',
      'Aggiornamento promozioni stagionali via WhatsApp (WhatsApp-to-PR)',
    ],
    showcaseDemoUrl: 'https://noobucodonosor.github.io/Noobucodonosor/',
    pageType: 'place',
  },
  5: {
    label: 'Cartolerie, Copisterie, Librerie, Musica & Modellismo',
    recommendedTier: 2,
    modules: [
      'Ricerca istantanea catalogo + Consiglio correlato (resuscipack)',
      'Matrice trasparenza tariffe stampa/servizi + Invio file/richiesta (mediosito)',
      ' Eventi culturali del quartiere in automatico (Genova Civica)',
    ],
    showcaseDemoUrl: 'https://noobucodonosor.github.io/resuscipack/',
    pageType: 'place',
  },
  6: {
    label: 'Botteghe Alimentari, Ristoranti, Forni & Pasticcerie',
    recommendedTier: 3,
    modules: [
      'Menu digitale da foto con allergeni e valori nutrizionali CREA (C.I.B.O.)',
      'Area riservata titolare: calcolo Food Cost al grammo dish_bom (C.I.B.O.)',
      'Aggiornamento piatto del giorno o orari con un messaggio WhatsApp',
    ],
    showcaseDemoUrl: 'https://noobucodonosor.github.io/cibo-app/?room=room-1-negozi',
    pageType: 'place',
  },
  7: {
    label: 'Ciclofficine, Auto/Moto, Nautica, Pesca & Outdoor',
    recommendedTier: 3,
    modules: [
      'Stato Lavorazione Mezzo / Cantiere via QR (ScooterLab Smart Garage)',
      'Widget Meteo & Mare live da 199 sensori OMIRL (MedioMeteo Genova)',
      'Vetrina Usato Valutato con punteggio trasparente (v.i.n.o.)',
    ],
    showcaseDemoUrl: 'https://mediometeo-664856461640.europe-west1.run.app',
    pageType: 'service',
  },
  8: {
    label: 'Erboristerie, Farmacie, Ottici, Ortopedie & Veterinari',
    recommendedTier: 3,
    modules: [
      'Orientatore preparati / ausili / servizi verificato su fonti (PACK)',
      'Badge Aperto ora / Turni + Contatto rapido urgenze vs prenotazioni (mediosito)',
      'Zero cookie wall e rispetto rigoroso privacy GDPR (secai)',
    ],
    showcaseDemoUrl: 'https://noobucodonosor.github.io/Noobucodonosor/?app=resuscipack',
    pageType: 'service',
  },
  9: {
    label: 'Studi Professionali, Agenzie & Servizi di Prossimità',
    recommendedTier: 2,
    modules: [
      'Pre-qualifica richieste clienti e raccolta documenti ordinata (Leslie OS + PACK)',
      'Dossier di presentazione PDF 1p/3p per WhatsApp + vCard .vcf (autosito)',
      'Storia della via e contesto civico di sede (Genova Civica)',
    ],
    showcaseDemoUrl: 'https://noobucodonosor.github.io/Noobucodonosor/?app=leslie',
    pageType: 'service',
  },
};

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugifyBrand(input) {
  const cleaned = String(input || 'prospect')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'prospect';
}

export function detectSectorId(rawSector, rawCategory = '') {
  const s = String(rawSector || '').trim();
  const numMatch = s.match(/^([1-9])\b/);
  if (numMatch) return Number(numMatch[1]);

  const combined = `${s} ${rawCategory}`.toLowerCase();
  if (/ferrament|impiant|idraulic|elettric|serrament|edil/.test(combined)) return 1;
  if (/elettronic|informatic|computer|telefoni|ricambi/.test(combined)) return 2;
  if (/sartori|abbigliament|calzol|gioiell|merceri|parrucch|barbier/.test(combined)) return 3;
  if (/arred|cucin|tappezz|vivaio|fior|casalingh/.test(combined)) return 4;
  if (/libreri|cartoleri|copisteri|stampa|music/.test(combined)) return 5;
  if (/ristorant|forno|panific|pasticcer|maceller|pescher|alimentar|bar|gastronom|enotec/.test(combined)) return 6;
  if (/officin|meccanic|moto|ciclo|nautic|pesca|balnear|sport|carrozzer/.test(combined)) return 7;
  if (/farmaci|ortopedi|ottic|erborist|veterinar|estetic|dentist|medic/.test(combined)) return 8;
  return 9;
}

export function normalizePhoneE164(rawPhones = []) {
  for (const raw of rawPhones) {
    if (!raw) continue;
    const digits = String(raw).replace(/[^\d+]/g, '');
    if (digits.startsWith('+39') && digits.length >= 11 && digits.length <= 14) {
      return { e164: digits, confirmed: false };
    }
    const bare = digits.replace(/^\+/, '');
    if (/^(010|0185|3\d{2})\d{5,8}$/.test(bare)) {
      return { e164: `+39${bare}`, confirmed: false };
    }
  }
  return { e164: '+39010000000', confirmed: false, placeholder: true };
}

/**
 * Calcola i difetti oggettivi del sito attuale (o della sua assenza) e il Pain Score (0-10)
 * per prioritizzare l'outreach commerciale di Eleanor.
 */
export function evaluateProspectDiagnosis({ esercente = {}, xray = null } = {}) {
  const sectorId = detectSectorId(esercente.macro_settore || xray?.meta?.macro_settore, esercente.categoria || xray?.meta?.categoria);
  const sectorSpec = SECTOR_MODULE_MAP[sectorId] || SECTOR_MODULE_MAP[9];
  const findings = [];
  let painPoints = 0;

  const rawUrl = String(xray?.url || esercente.url || '').trim();

  if (!rawUrl && !xray) {
    painPoints += 8.5;
    findings.push({
      severity: 'ALTA',
      code: 'NO_WEBSITE',
      text: 'Nessun sito web collegato alla scheda territoriale: chi cerca online orari, catalogo o contatti trova solo directory generiche o concorrenti.',
    });
  } else if (xray && xray.status !== 'OK') {
    painPoints += 9.0;
    findings.push({
      severity: 'CRITICA',
      code: `SITE_${xray.status}`,
      text: `Il sito attuale (${rawUrl}) risulta non raggiungibile o con errore di sicurezza (${xray.status}).`,
    });
  } else if (xray && xray.status === 'OK') {
    const d = xray.desktop || {};
    const m = xray.mobile || null;
    const finalUrl = String(d.finalUrl || rawUrl);
    const overflowPx = Number(m?.mechanisms?.uxHealth?.horizontalOverflowPx || 0);
    const cookieObstructs = Boolean(d.mechanisms?.uxHealth?.cookieBannerObstructsViewport);
    const hasH1 = (d.architecture?.h1s || []).length > 0;
    const hasAtfCta = (d.architecture?.aboveTheFoldCtas || []).length > 0;
    const hasDirectContact = Boolean(d.mechanisms?.clickToCall || d.mechanisms?.directWhatsapp);
    const hasHours = (xray.mergedBusiness?.openingHours || []).length > 0;
    const hasJsonLd = Number(d.business?.jsonLdCount || 0) > 0;

    if (finalUrl.startsWith('http://')) {
      painPoints += 2.5;
      findings.push({
        severity: 'CRITICA',
        code: 'NO_HTTPS',
        text: 'Connessione non protetta (HTTP senza HTTPS): i browser moderni segnalano il sito come "Non sicuro".',
      });
    }
    if (overflowPx > 4) {
      painPoints += 2.5;
      findings.push({
        severity: 'ALTA',
        code: 'MOBILE_OVERFLOW',
        text: `Su smartphone (390px) la pagina sborda lateralmente di ${overflowPx}px, rendendo faticosa la lettura e il tocco dei pulsanti.`,
      });
    }
    if (cookieObstructs) {
      painPoints += 1.5;
      findings.push({
        severity: 'MEDIA',
        code: 'COOKIE_WALL',
        text: 'Un banner cookie/tracker copre la prima schermata appena si apre il sito (eliminabile usando architettura privacy-first senza tracker).',
      });
    }
    if (!hasDirectContact) {
      painPoints += 2.0;
      findings.push({
        severity: 'ALTA',
        code: 'NO_CLICK_TO_CONTACT',
        text: 'Mancano pulsanti rapidi "Chiama ora" o "Scrivici su WhatsApp" cliccabili da telefono.',
      });
    }
    if (!hasAtfCta || !hasH1) {
      painPoints += 1.5;
      findings.push({
        severity: 'MEDIA',
        code: 'WEAK_FIRST_5S',
        text: 'Nella prima schermata non è subito chiaro cosa fa l’attività, in che zona opera e quale azione compiere nei primi 5 secondi.',
      });
    }
    if (!hasHours) {
      painPoints += 1.0;
      findings.push({
        severity: 'MEDIA',
        code: 'NO_CLEAR_HOURS',
        text: 'Gli orari di apertura non sono leggibili in modo strutturato (nessun indicatore "Aperto ora").',
      });
    }
    if (!hasJsonLd) {
      painPoints += 0.5;
      findings.push({
        severity: 'BASSA',
        code: 'NO_SCHEMA_ORG',
        text: 'Assenti i dati strutturati Schema.org (LocalBusiness) per i motori di ricerca.',
      });
    }
  } else if (rawUrl.startsWith('http://')) {
    painPoints += 6.5;
    findings.push({
      severity: 'ALTA',
      code: 'HTTP_LEGACY_URL',
      text: `L'indirizzo registrato (${rawUrl}) usa ancora HTTP non cifrato: richiede radiografia completa e adeguamento mobile.`,
    });
  }

  const painScore = Math.round(Math.min(10, Math.max(1, painPoints)) * 10) / 10;
  let recommendedTier = sectorSpec.recommendedTier;
  if (!esercente.cosa_trovi && findings.length <= 2 && recommendedTier === 3) {
    recommendedTier = 2;
  }

  return {
    businessName: esercente.nome || xray?.meta?.nome || xray?.desktop?.title || 'Attività Locale',
    comune: esercente.comune || xray?.meta?.comune || 'Genova',
    quartiere: esercente.quartiere || '',
    categoria: esercente.categoria || xray?.meta?.categoria || sectorSpec.label,
    sectorId,
    sectorLabel: sectorSpec.label,
    currentUrl: rawUrl || null,
    xrayQualityScore: typeof xray?.qualityScore === 'number' ? xray.qualityScore : null,
    painScore,
    priorityBand: painScore >= 7 ? 'CALDO (Stadio A -> B)' : painScore >= 4.5 ? 'TIEPIDO' : 'BASSO',
    recommendedTier,
    recommendedModules: sectorSpec.modules,
    showcaseDemoUrl: sectorSpec.showcaseDemoUrl,
    streetHistoryHook: esercente.personaggio_via || null,
    findings,
  };
}

/**
 * Filtra e ordina un array `esercenti.json` di `genova-settimana` per dare a Eleanor
 * la lista prioritaria dei prospect indipendenti su cui ha più senso intervenire.
 */
export function triageEsercentiForEleanor(esercenti = [], { sectorId = null, comune = null, limit = 20 } = {}) {
  const scored = [];
  for (const item of esercenti) {
    if (!item || item.indipendente === false) continue;
    const itemSector = detectSectorId(item.macro_settore, item.categoria);
    if (sectorId && itemSector !== Number(sectorId)) continue;
    if (comune && String(item.comune || '').toLowerCase() !== String(comune).toLowerCase()) continue;

    const url = String(item.url || '').trim();
    const hasPhone = Boolean(String(item.telefono || '').trim());
    if (!hasPhone && !url) continue; // serve almeno un recapito verificabile per contattare

    let triageScore = 0;
    let reason = '';
    if (!url) {
      triageScore = 8.5;
      reason = 'Senza sito web ma con telefono pubblico attivo';
    } else if (url.startsWith('http://')) {
      triageScore = 9.0;
      reason = 'Sito legacy su HTTP non sicuro (ottimo candidato per X-Ray)';
    } else if (/facebook\.com|instagram\.com|paginegialle/i.test(url)) {
      triageScore = 8.0;
      reason = 'Usa solo pagina social/directory invece di un sito proprietario';
    } else {
      triageScore = 6.0;
      reason = 'Sito esistente da passare a xray_site.mjs per verifica mobile/cookie';
    }

    if (item.cosa_trovi && String(item.cosa_trovi).split(/\s+/).length >= 3) {
      triageScore += 0.5;
    }

    scored.push({
      nome: item.nome,
      comune: item.comune,
      categoria: item.categoria,
      sectorId: itemSector,
      telefono: item.telefono || '',
      url: url || null,
      triageScore: Math.min(10, triageScore),
      reason,
    });
  }

  return scored
    .sort((a, b) => b.triageScore - a.triageScore || a.nome.localeCompare(b.nome, 'it'))
    .slice(0, Math.max(1, limit));
}

/**
 * Genera una bozza `site.draft.json` conforme a `autosito/templates/site.schema.json`
 * usando ESCLUSIVAMENTE i fatti reali estratti (Zero invenzioni).
 */
export function buildDraftSiteJson({ esercente = {}, xray = null, diagnosis = null, today = null } = {}) {
  const diag = diagnosis || evaluateProspectDiagnosis({ esercente, xray });
  const slug = slugifyBrand(`${diag.businessName}-${diag.comune}`);
  const sectorSpec = SECTOR_MODULE_MAP[diag.sectorId] || SECTOR_MODULE_MAP[9];

  const rawPhones = [
    ...(xray?.mergedBusiness?.phones || []),
    ...(esercente.telefono ? [esercente.telefono] : []),
  ];
  const phoneInfo = normalizePhoneE164(rawPhones);

  const rawEmails = (xray?.mergedBusiness?.emails || []).filter((e) => !e.endsWith('.example'));
  const emailCurrent = rawEmails[0] || `info@${slug}.example`;

  const realHours = [
    ...(xray?.mergedBusiness?.openingHours || []),
    ...(esercente.orari ? [esercente.orari] : []),
  ].filter(Boolean);

  const pendingConfirmations = [
    'Confermare nome titolare/legale rappresentante e P.IVA per il footer',
    'Fornire o selezionare 4-6 fotografie reali ad alta risoluzione (zero stock generico)',
  ];
  if (phoneInfo.placeholder) {
    pendingConfirmations.push('Confermare numero di telefono principale e recapito WhatsApp');
  } else {
    pendingConfirmations.push(`Confermare che il recapito ${phoneInfo.e164} sia abilitato alle richieste clienti`);
  }
  if (!rawEmails.length) {
    pendingConfirmations.push(`Sostituire l'email segnaposto ${emailCurrent} con l'indirizzo reale`);
  }
  if (!realHours.length) {
    pendingConfirmations.push('Confermare orari feriali, eventuale orario spezzato e giorno di chiusura');
  }
  if (!esercente.indirizzo) {
    pendingConfirmations.push('Confermare via e numero civico esatti della sede');
  }

  const realH1 = `${diag.categoria} a ${diag.comune}`;
  const cosaTrovi = String(esercente.cosa_trovi || '').trim();
  const dateStr = today || new Date().toISOString().slice(0, 10);

  return {
    schemaVersion: '1.0.0',
    updatedAt: dateStr,
    meta: {
      lang: 'it',
      pageType: sectorSpec.pageType,
      siteKind: 'other',
      title: `${diag.businessName} — ${diag.categoria} a ${diag.comune}`,
      description: cosaTrovi
        ? `${diag.businessName} a ${diag.comune}: ${cosaTrovi}. Contatti diretti, orari e richieste rapide.`
        : `${diag.businessName}, ${diag.categoria.toLowerCase()} a ${diag.comune}. Contatti verificati e informazioni operative.`,
      themeColor: '#1c364d',
    },
    brand: {
      slug,
      name: diag.businessName,
      founder: 'Da confermare col titolare',
      baseLocation: [esercente.indirizzo, diag.comune].filter(Boolean).join(', '),
      contact: {
        domain: `https://${slug}.preview.example`,
        domainStatus: 'staging',
        phone_e164: phoneInfo.e164,
        phone_status: 'unconfirmed',
        email_current: emailCurrent,
        email_recommended: `contatti@${slug}.it`,
        formEndpoint: null,
      },
      palette: {
        bg: '#f6f4ef',
        surface: '#ffffff',
        ink: '#15181e',
        accent: '#1c364d',
      },
    },
    content: {
      navigation: [
        { label: 'Reparti e Servizi', href: '#servizi' },
        { label: 'Orari e Sede', href: '#sede' },
        { label: 'Richiedi Informazioni', href: '#contatti' },
      ],
      hero: {
        headline: realH1,
        subheadline: cosaTrovi
          ? `Riferimento a ${diag.comune} per: ${cosaTrovi}.`
          : `Attività presente a ${diag.comune}. Bozza tecnica basata esclusivamente sui dati pubblici esistenti.`,
        primaryCtaLabel: 'Scrivici su WhatsApp',
        secondaryCtaLabel: 'Chiama in sede',
        heroImage: {
          slot: 'CLIENT-SLOT:hero-sede-reale',
          status: 'stand-in',
        },
      },
      sections: [
        {
          id: 'servizi',
          heading: `Cosa trovi da ${diag.businessName}`,
          factualItems: cosaTrovi ? cosaTrovi.split(/\s+/).filter(Boolean) : [],
          recommendedTier: diag.recommendedTier,
          candidateModules: diag.recommendedModules,
        },
        {
          id: 'sede',
          heading: `Sede e orari a ${diag.comune}`,
          openingHoursRaw: realHours,
          streetHistoryHook: diag.streetHistoryHook,
          coordinates:
            typeof esercente.lat === 'number' && typeof esercente.lon === 'number'
              ? { lat: esercente.lat, lon: esercente.lon }
              : null,
        },
      ],
      footer: {
        vatNumbers: xray?.mergedBusiness?.vatNumbers || [],
        privacyNote: 'Zero tracker pubblicitari e zero cookie di profilazione.',
      },
    },
    governance: {
      aiActRiskClass: diag.recommendedTier >= 3 ? 'limited-risk' : 'minimal-risk',
      runtimeAiUsed: diag.recommendedTier >= 3,
      releaseStatus: 'draft',
      humanApprover: 'Pending Human Checkpoint',
      copyConstraints: {
        headlineMaxChars: 68,
        bannedTerms: ['leader di settore', 'eccellenza assoluta', 'esperienza unica', 'soluzioni a 360 gradi'],
      },
      pendingClientConfirmations: pendingConfirmations,
    },
    build_pipeline: {
      strict_assets: true,
      auto_strip_standin_credits: true,
      strip_internal_notes_on_export: true,
      generate_vcard: true,
      qr_targets: ['cmyk', 'brand_svg', 'cta_svg'],
    },
  };
}

/**
 * Renderizza la Scheda Raggi-X HTML (autonoma, mobile-first e pronta per `--print-to-pdf` A4).
 */
export function renderEleanorXrayHtml(diagnosis) {
  const findingsHtml = diagnosis.findings.length
    ? diagnosis.findings
        .map(
          (f) => `
        <li>
          <span class="sev sev-${escapeHtml(f.severity.toLowerCase())}">${escapeHtml(f.severity)}</span>
          <span>${escapeHtml(f.text)}</span>
        </li>`,
        )
        .join('')
    : '<li><span class="sev sev-bassa">OK</span><span>Nessuna criticità tecnica grave rilevata sul dominio attuale.</span></li>';

  const modulesHtml = (diagnosis.recommendedModules || [])
    .map((m) => `<li>${escapeHtml(m)}</li>`)
    .join('');

  return `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Scheda Raggi-X — ${escapeHtml(diagnosis.businessName)}</title>
  <style>
    :root { --bg:#f6f4ef; --card:#ffffff; --ink:#15181e; --muted:#4e5664; --slate:#1c364d; --accent:#c44922; --border:#dcd7cc; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--ink); line-height: 1.5; padding: 20px; }
    .sheet { max-width: 780px; margin: 0 auto; background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 28px; }
    .eyebrow { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin: 0 0 6px; }
    h1 { font-size: 1.6rem; margin: 0 0 6px; line-height: 1.2; }
    .sub { color: var(--muted); margin: 0 0 20px; font-size: 0.98rem; }
    .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 22px; }
    .metric { border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; }
    .metric strong { display: block; font-size: 1.35rem; font-variant-numeric: tabular-nums; color: var(--slate); }
    .metric span { font-size: 0.84rem; color: var(--muted); }
    h2 { font-size: 1.1rem; margin: 22px 0 10px; border-top: 1px solid var(--border); padding-top: 16px; }
    ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
    li { display: flex; gap: 10px; align-items: baseline; font-size: 0.95rem; }
    .sev { font-size: 0.72rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; flex-shrink: 0; }
    .sev-critica, .sev-alta { background: #fde8e2; color: #9e3818; }
    .sev-media { background: #fef3c7; color: #92400e; }
    .sev-bassa { background: #e6f5ec; color: #1b7a46; }
    .mods li::before { content: "→"; color: var(--slate); font-weight: 700; }
    .cta-box { margin-top: 24px; padding: 16px; background: var(--bg); border-radius: 8px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
    .btn { display: inline-block; background: var(--slate); color: #fff; text-decoration: none; padding: 10px 16px; border-radius: 8px; font-weight: 600; font-size: 0.92rem; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: 0; padding: 0; max-width: 100%; } }
  </style>
</head>
<body>
  <main class="sheet">
    <p class="eyebrow">Diagnosi Tecnica Oggettiva · Eleanor × Noobucodonosor</p>
    <h1>${escapeHtml(diagnosis.businessName)}</h1>
    <p class="sub">${escapeHtml(diagnosis.categoria)} · ${escapeHtml(diagnosis.comune)}${diagnosis.currentUrl ? ` · <code>${escapeHtml(diagnosis.currentUrl)}</code>` : ' · Nessun sito web registrato'}</p>

    <div class="metrics">
      <div class="metric">
        <strong>${escapeHtml(diagnosis.painScore)} / 10</strong>
        <span>Urgenza intervento (${escapeHtml(diagnosis.priorityBand)})</span>
      </div>
      <div class="metric">
        <strong>Tier ${escapeHtml(diagnosis.recommendedTier)}</strong>
        <span>Pacchetto consigliato</span>
      </div>
      <div class="metric">
        <strong>${diagnosis.xrayQualityScore !== null ? `${escapeHtml(diagnosis.xrayQualityScore)} / 100` : 'N/D'}</strong>
        <span>Punteggio tecnico sito attuale</span>
      </div>
    </div>

    <h2>1. Cosa vede oggi un cliente dal telefono</h2>
    <ul>${findingsHtml}</ul>

    <h2>2. Moduli pronti innestabili nel nuovo sito (costo fisso ~€0)</h2>
    <ul class="mods">${modulesHtml}</ul>

    <div class="cta-box">
      <div>
        <strong>Prova dal vivo un modulo simile già funzionante</strong><br />
        <small>Senza registrazione né cookie banner invasivi</small>
      </div>
      <a class="btn" href="${escapeHtml(diagnosis.showcaseDemoUrl)}">Apri Demo Live</a>
    </div>
  </main>
</body>
</html>
`;
}

export function checkMacHardwareGuard() {
  const radarScript = path.join(os.homedir(), '.gemini', 'config', 'skills', 'poteri', 'scripts', 'poteri_radar.py');
  if (!fs.existsSync(radarScript)) {
    return { available: false, state: 'UNKNOWN', recommendedWorkers: 1 };
  }
  try {
    const out = execFileSync('python3', [radarScript, '--guard', '--json'], {
      encoding: 'utf8',
      timeout: 5000,
    });
    const parsed = JSON.parse(out);
    return { available: true, ...(parsed.macGuard || {}) };
  } catch {
    return { available: false, state: 'UNKNOWN', recommendedWorkers: 1 };
  }
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      opts[key] = next;
      i += 1;
    } else {
      opts[key] = true;
    }
  }
  return opts;
}

function runCli() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts['triage-esercenti']) {
    const srcPath = path.resolve(String(opts['triage-esercenti']));
    const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
    const top = triageEsercentiForEleanor(raw, {
      sectorId: opts.sector ? Number(opts.sector) : null,
      comune: opts.comune || null,
      limit: opts.limit ? Number(opts.limit) : 15,
    });
    process.stdout.write(`${JSON.stringify(top, null, 2)}\n`);
    return;
  }

  let esercente = {};
  if (opts['esercenti-file'] && opts.prospect) {
    const list = JSON.parse(fs.readFileSync(path.resolve(String(opts['esercenti-file'])), 'utf8'));
    const q = String(opts.prospect).toLowerCase();
    esercente = list.find((e) => String(e.nome || '').toLowerCase().includes(q)) || { nome: String(opts.prospect) };
  } else if (opts.name) {
    esercente = {
      nome: String(opts.name),
      comune: opts.comune ? String(opts.comune) : 'Genova',
      categoria: opts.categoria ? String(opts.categoria) : '',
      macro_settore: opts.sector ? String(opts.sector) : '',
      url: opts['live-url'] ? String(opts['live-url']) : '',
    };
  }

  let xray = null;
  if (opts['from-xray']) {
    xray = JSON.parse(fs.readFileSync(path.resolve(String(opts['from-xray'])), 'utf8'));
  } else if (opts['live-url']) {
    const targetUrl = new URL(String(opts['live-url']));
    if (!/^https?:$/i.test(targetUrl.protocol)) {
      throw new Error('Sono ammessi solo URL http:// o https://');
    }
    const guard = checkMacHardwareGuard();
    if (guard.state === 'PAUSE' && !opts['force-under-load']) {
      throw new Error(
        `Mac 16GB Guard in stato PAUSE (${guard.reason || 'memoria compressa alta'}). Chiudi tab pesanti o passa --from-xray offline (o --force-under-load per 1 singolo URL serializzato).`,
      );
    }
    const xrayScript = path.join(os.homedir(), '.gemini', 'config', 'skills', 'mediosito', 'scripts', 'xray_site.mjs');
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'eleanor-xray-'));
    execFileSync('nice', ['-n', '12', process.execPath, xrayScript, '--url', targetUrl.href, '--out', tmpOut, '--subpages', '1'], {
      stdio: 'inherit',
      timeout: 45000,
    });
    const generated = fs.readdirSync(tmpOut).find((f) => f.endsWith('.json'));
    if (generated) {
      xray = JSON.parse(fs.readFileSync(path.join(tmpOut, generated), 'utf8'));
    }
  }

  if (!esercente.nome && !xray) {
    console.error(
      'Uso:\n' +
        '  node scripts/eleanor-xray-pack.mjs --triage-esercenti <esercenti.json> [--sector 1..9] [--comune Genova] [--limit 15]\n' +
        '  node scripts/eleanor-xray-pack.mjs --name "Officina Rossi" --comune Rapallo --sector 7 [--from-xray xray.json] --out ./out-dir\n' +
        '  node scripts/eleanor-xray-pack.mjs --esercenti-file <esercenti.json> --prospect "Nome" --out ./out-dir',
    );
    process.exit(1);
  }

  const diagnosis = evaluateProspectDiagnosis({ esercente, xray });
  const siteDraft = buildDraftSiteJson({ esercente, xray, diagnosis });
  const html = renderEleanorXrayHtml(diagnosis);

  const outDir = path.resolve(String(opts.out || path.join(os.tmpdir(), `eleanor-pack-${siteDraft.brand.slug}`)));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'diagnosis.json'), `${JSON.stringify(diagnosis, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'site.draft.json'), `${JSON.stringify(siteDraft, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'eleanor-scheda-raggi-x.html'), html);

  process.stdout.write(
    `${JSON.stringify(
      {
        slug: siteDraft.brand.slug,
        painScore: diagnosis.painScore,
        recommendedTier: diagnosis.recommendedTier,
        outDir,
      },
      null,
      2,
    )}\n`,
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli();
}
