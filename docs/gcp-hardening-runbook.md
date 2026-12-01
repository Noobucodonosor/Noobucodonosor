# Runbook GCP Hardening & Cost-Control (ADR-0004)

Comandi operativi per completare il Livello 1 (Hard Spend Cap) e l'autenticazione keyless WIF su Google Cloud Platform.

## 1. Workload Identity Federation (Keyless OIDC per GitHub Actions)

Sostituisce completamente le chiavi JSON statiche dei Service Account, vincolando il rilascio dei token esclusivamente al repository `Noobucodonosor/Noobucodonosor` sul branch `main`.

```bash
export PROJECT_ID="<TUO_GCP_PROJECT_ID>"
export PROJECT_NUMBER="<TUO_GCP_PROJECT_NUMBER>"
export POOL_ID="github-actions-pool"
export PROVIDER_ID="github-oidc-provider"
export SA_NAME="github-deployer"
export SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud iam service-accounts create "${SA_NAME}" --project="${PROJECT_ID}"

gcloud iam workload-identity-pools create "${POOL_ID}" \
  --project="${PROJECT_ID}" \
  --location="global" \
  --display-name="GitHub Actions Pool"

gcloud iam workload-identity-pools providers create-oidc "${PROVIDER_ID}" \
  --project="${PROJECT_ID}" \
  --location="global" \
  --workload-identity-pool="${POOL_ID}" \
  --display-name="GitHub OIDC" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository == 'Noobucodonosor/Noobucodonosor' && assertion.ref == 'refs/heads/main'"

gcloud iam service-accounts add-iam-policy-binding "${SA_EMAIL}" \
  --project="${PROJECT_ID}" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.repository/Noobucodonosor/Noobucodonosor"
```

Configura poi come **Repository Variables** su GitHub (`Settings → Secrets and variables → Actions → Variables`):
- `GCP_PROJECT_ID`: `<TUO_GCP_PROJECT_ID>`
- `GCP_WIF_PROVIDER`: `projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github-actions-pool/providers/github-oidc-provider`
- `GCP_SERVICE_ACCOUNT`: `github-deployer@<TUO_GCP_PROJECT_ID>.iam.gserviceaccount.com`

## 2. Hard Spend Cap (Livello 1 — Cloud Billing Budget API)

Imposta un tetto mensile rigido (es. $2/mese, tarato all'80–90% del limite massimo tollerato) con `creditTypesTreatment: EXCLUDE_ALL_CREDITS` sul solo servizio Cloud Run, più un alert Pub/Sub dedicato al network egress (non coperto dallo Spend Cap nativo).

```bash
export BILLING_ACCOUNT_ID="<TUO_BILLING_ACCOUNT_ID>"

gcloud billing budgets create \
  --billing-account="${BILLING_ACCOUNT_ID}" \
  --display-name="Noobucodonosor Cloud Run Spend Cap" \
  --budget-amount=2USD \
  --calendar-period=month \
  --credit-types-treatment=exclude-all-credits \
  --filter-projects="projects/${PROJECT_ID}" \
  --threshold-rule=percent=0.5 \
  --threshold-rule=percent=0.8 \
  --threshold-rule=percent=1.0
```

> **Nota:** verifica in Cloud Console → Billing → Budgets & alerts che il Spend Cap sia collegato al servizio Cloud Run (regione Tier 1 `us-central1`) e che un topic Pub/Sub notifichi eventuali anomalie di network egress.

---

## Addendum 1 dicembre 2026 — rilievi della revisione delle skill

Tre interventi non si fanno nel repository. Vanno eseguiti su Google Cloud e
verificati, perché il codice da solo non li può garantire.

### A. Chiavi di firma: impostarle, o due difese su tre si rompono in scala-a-zero

`ALTCHA_HMAC_KEY` e `APPROVAL_SECRET` hanno come default `crypto.randomBytes(32)`
**per processo**. Con `--min-instances=0` e `--max-instances=2`, una challenge ALTCHA
firmata da un'istanza non supera la verifica su un'altra, e un link «Approva» di ntfy
firmato da un'istanza poi spenta risponde `invalid_signature`. Non è un buco di
sicurezza: è un auto-blocco degli utenti legittimi.

Lo stato è ora osservabile su `/api/health` (`altchaKeySource`, `approvalSecretSource`):
`ephemeral` significa che la variabile non è impostata.

```bash
# Verifica cosa è davvero impostato sul servizio
gcloud run services describe noobucodonosor-hub --region=us-central1 \
  --format="yaml(spec.template.spec.containers[0].env)"

# Se risultano assenti: generare e impostare (una volta sola)
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create altcha-hmac-key --data-file=-
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create approval-secret --data-file=-
gcloud run services update noobucodonosor-hub --region=us-central1 \
  --set-secrets=ALTCHA_HMAC_KEY=altcha-hmac-key:latest,APPROVAL_SECRET=approval-secret:latest
```

**Criterio di accettazione:** `/api/health` riporta `altchaKeySource: "env"` e
`approvalSecretSource: "env"`; due richieste consecutive dopo un cold start superano
entrambe la verifica ALTCHA.

Resta un limite dichiarato: `pending` e `seenChallenges` sono mappe in memoria, quindi
per istanza. Con due istanze, un'approvazione decisa su una non risolve una richiesta in
attesa sull'altra. Con `max-instances=2` è accettabile; se si alza, serve uno store
condiviso.

### B. Artifact Registry: policy di pulizia

Il workflow spinge un'immagine per commit in `cloud-run-source-deploy`, senza policy.
La franchigia è **0,5 GiB-mese per account di fatturazione** su tutti i progetti
collegati — quindi condivisa con `basilico`, `mediometeo` e gli altri — e oltre quella
soglia si paga circa `$0,10` per GiB-mese anche senza un solo visitatore. Un'immagine
`node:22-alpine` con il progetto sta attorno ai 150-250 MB: la soglia cade dopo tre o
quattro deploy.

```bash
# 1. Misura reale, su TUTTI i progetti dell'account di fatturazione
gcloud artifacts repositories list --format="table(name,sizeBytes)"

# 2. Policy di conservazione: tieni le ultime 2 versioni per pacchetto
cat > /tmp/ar-cleanup.json <<'JSON'
[{"name":"keep-recent","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":2}}]
JSON
gcloud artifacts repositories set-cleanup-policies cloud-run-source-deploy \
  --location=us-central1 --policy=/tmp/ar-cleanup.json

# 3. Solo DOPO aver mostrato la lista e ottenuto conferma esplicita:
#    cancellare i digest non referenziati dall'ultima revisione attiva di Cloud Run.
```

**Criterio di accettazione:** la somma dei `sizeBytes` di tutti i progetti dell'account
resta sotto 0,5 GB, e un deploy successivo non la fa risalire.

### C. Regione: `us-central1` non porta nessun vantaggio economico

La scelta seguiva un guardrail secondo cui la franchigia Cloud Run sarebbe «Always Free»
solo in `us-central1`. La documentazione dice altro: la franchigia è **basata sui prezzi
di us-central1**, aggregata **per account di fatturazione**, e applicata come sconto a
consumo con prezzi Tier 1. `europe-west8` (Milano) ed `europe-west9` (Parigi) sono
**entrambe Tier 1**. Per un pubblico a Genova e Rapallo, `us-central1` aggiunge circa
100-150 ms di andata e ritorno per niente.

**Non è una modifica di una riga** e per questo non è inclusa nella patch: l'URL del
servizio contiene la regione ed è inciso in tre punti, uno dei quali rompe
l'applicazione in silenzio.

Sequenza corretta:

1. Deploy in `europe-west8` affiancato all'attuale, senza spegnere niente.
2. Annotare il nuovo URL `https://noobucodonosor-hub-<numero>.europe-west8.run.app`.
3. Aggiornare **tutti e tre** i riferimenti: `showcase.config.json`
   (`gatewayBaseUrl`), `web/ai-client.js` (`DEFAULT_CLOUD_RUN_GATEWAY`) e soprattutto
   `connect-src` nella `Content-Security-Policy` di `web/index.html` — se si dimentica
   quest'ultimo, il browser blocca ogni chiamata al gateway senza errori visibili
   nell'interfaccia.
4. Verificare la plancia a mano, poi eliminare il servizio in `us-central1` e aggiornare
   `GCP_REGION` nel workflow e la motivazione in ADR-0004.

**Criterio di accettazione:** i playground funzionano dalla plancia pubblica con il nuovo
URL, e la console del browser non mostra violazioni di CSP.
