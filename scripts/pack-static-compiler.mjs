#!/usr/bin/env node
/**
 * pack-static-compiler.mjs — Compilatore Statico Orientatore Citato (ADR-0005 / TASK-FACTORY-04)
 *
 * Distilla schede tecniche/normative verificate (stile `PACK` / `resuscipack`)
 * in due artefatti statici client-side a costo infrastrutturale €0:
 *   1. `verified-kb.json`: chunk documentali sanificati + indice inverso lessicale.
 *   2. `diagnostic-tree.json`: albero decisionale pre-preventivo in cui OGNI esito
 *      deve citare almeno un `sourceId` realmente presente nella KB (Fail-Closed
 *      contro allucinazioni e riferimenti orfani).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PRIVATE_LEAK_RE = /(\/(?:Users|home)\/[a-zA-Z0-9._-]+|AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z]{20,})/;

export function tokenizeItalian(text) {
  return [
    ...new Set(
      String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((tok) => tok.length >= 3),
    ),
  ];
}

/**
 * Valida e compila i documenti sorgente + i percorsi diagnostici.
 * Fallisce (Fail-Closed) se un documento contiene path/segreti privati o se un
 * esito diagnostico non cita una fonte esistente.
 */
export function compileVerifiedPack({ sector, sources = [], questions = [], outcomes = [] }) {
  if (!Array.isArray(sources) || sources.length === 0) {
    throw new Error('PACK compiler: almeno una fonte verificata è obbligatoria');
  }
  if (!Array.isArray(outcomes) || outcomes.length === 0) {
    throw new Error('PACK compiler: almeno un esito diagnostico è obbligatorio');
  }

  const sourceMap = new Map();
  const normalizedSources = sources.map((src) => {
    const id = String(src.id || '').trim();
    const title = String(src.title || '').trim();
    const reference = String(src.reference || '').trim();
    const summary = String(src.summary || '').trim();

    if (!id || !title || !summary) {
      throw new Error(`PACK compiler: fonte incompleta (${id || 'senza-id'})`);
    }
    if (PRIVATE_LEAK_RE.test(`${title} ${reference} ${summary}`)) {
      throw new Error(`PACK compiler [SECAI-G08]: rilevato path privato o segreto nella fonte ${id}`);
    }
    if (sourceMap.has(id)) {
      throw new Error(`PACK compiler: ID fonte duplicato ${id}`);
    }

    const entry = {
      id,
      title,
      reference,
      summary,
      tokens: tokenizeItalian(`${title} ${reference} ${summary}`),
    };
    sourceMap.set(id, entry);
    return entry;
  });

  const invertedIndex = {};
  for (const src of normalizedSources) {
    for (const tok of src.tokens) {
      if (!invertedIndex[tok]) invertedIndex[tok] = [];
      invertedIndex[tok].push(src.id);
    }
  }

  const normalizedOutcomes = outcomes.map((out) => {
    const citations = Array.isArray(out.citations) ? out.citations : [];
    if (citations.length === 0) {
      throw new Error(`PACK compiler [Zero-Hallucinations]: l'esito "${out.id}" non cita alcuna fonte`);
    }
    for (const cid of citations) {
      if (!sourceMap.has(cid)) {
        throw new Error(`PACK compiler [Zero-Hallucinations]: l'esito "${out.id}" cita fonte inesistente "${cid}"`);
      }
    }
    return {
      id: String(out.id),
      match: out.match || {},
      title: String(out.title),
      recommendation: String(out.recommendation),
      priceBand: String(out.priceBand || ''),
      whatsappIntent: String(out.whatsappIntent || out.title),
      citations,
    };
  });

  return {
    verifiedKb: {
      schemaVersion: '1.0.0',
      sector: String(sector || 'general'),
      sources: normalizedSources.map(({ tokens: _t, ...pub }) => pub),
      invertedIndex,
    },
    diagnosticTree: {
      schemaVersion: '1.0.0',
      sector: String(sector || 'general'),
      questions,
      outcomes: normalizedOutcomes,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const inFile = process.argv[2];
  const outDir = process.argv[3];
  if (!inFile || !outDir) {
    console.error('Uso: node scripts/pack-static-compiler.mjs <input-spec.json> <out-dir>');
    process.exit(1);
  }
  const spec = JSON.parse(fs.readFileSync(path.resolve(inFile), 'utf8'));
  const { verifiedKb, diagnosticTree } = compileVerifiedPack(spec);
  const resolvedOut = path.resolve(outDir);
  fs.mkdirSync(resolvedOut, { recursive: true });
  fs.writeFileSync(path.join(resolvedOut, 'verified-kb.json'), `${JSON.stringify(verifiedKb, null, 2)}\n`);
  fs.writeFileSync(path.join(resolvedOut, 'diagnostic-tree.json'), `${JSON.stringify(diagnosticTree, null, 2)}\n`);
  console.log(`PACK static artifacts compilati in ${resolvedOut} (${verifiedKb.sources.length} fonti, ${diagnosticTree.outcomes.length} esiti)`);
}
