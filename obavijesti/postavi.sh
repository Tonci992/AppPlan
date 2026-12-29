#!/usr/bin/env bash
# Postavlja obavijesti na mobitel. Pokreće se u Google Cloud Shellu, može se ponoviti bez štete.
set -euo pipefail
P=app-plan-3573d; cd "$(dirname "$0")"
kraj(){ echo; echo "STALO: $1"; exit 1; }
gcloud config set project "$P" --quiet >/dev/null 2>&1 || kraj "Nemaš pristup projektu $P. Prijavi se računom kojim otvaraš Firebase."
gcloud services enable cloudbilling.googleapis.com --quiet || kraj "Ne mogu uključiti usluge na projektu. Provjeri da si prijavljen kao vlasnik projekta."
[ "$(gcloud billing projects describe "$P" --format='value(billingEnabled)' 2>/dev/null)" = "True" ] || kraj "Projekt još nije na plaćenom planu (Blaze)."
echo "1/5 Uključujem potrebne usluge…"
gcloud services enable cloudfunctions.googleapis.com run.googleapis.com eventarc.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com cloudscheduler.googleapis.com secretmanager.googleapis.com pubsub.googleapis.com --quiet
L=$(gcloud firestore databases describe --database='(default)' --format='value(locationId)')
case "$L" in eur3) R=europe-west1;; nam5|nam7) R=us-central1;; *) R=$L;; esac
echo "module.exports='$R';" > functions/regija.js
echo "2/5 Baza je u: $L, obavijesti idu iz: $R"
(cd functions && npm install --no-audit --no-fund --silent)
echo "3/5 Ključ za slanje…"
if gcloud secrets versions access latest --secret=HRAST_VAPID >/dev/null 2>&1; then echo "    već postoji"; else
  gcloud secrets describe HRAST_VAPID >/dev/null 2>&1 || gcloud secrets create HRAST_VAPID --replication-policy=automatic --quiet
  (cd functions && node -e 'process.stdout.write(JSON.stringify(require("web-push").generateVAPIDKeys()))') | gcloud secrets versions add HRAST_VAPID --data-file=- --quiet
fi
echo "4/5 Postavljam na Firebase, traje nekoliko minuta…"
F=firebase; command -v firebase >/dev/null 2>&1 || F="npx --yes firebase-tools"
D(){ $F deploy --only functions:obavijesti --project "$P" --non-interactive --force; }
D || { echo "Prvo postavljanje zna zapeti dok se dozvole ne upišu. Čekam 2 minute i pokušavam ponovno…"; sleep 120; D; } || kraj "Postavljanje nije uspjelo. Pošalji Claudeu zadnjih 20 redaka."
echo "5/5 Uključujem gumb u aplikaciji…"
JAVNI=$(gcloud secrets versions access latest --secret=HRAST_VAPID | node -pe 'JSON.parse(require("fs").readFileSync(0)).publicKey')
curl -sf -X PATCH "https://firestore.googleapis.com/v1/projects/$P/databases/(default)/documents/postavke/obavijesti" -H "Authorization: Bearer $(gcloud auth print-access-token)" -H 'Content-Type: application/json' -d "{\"fields\":{\"vapid\":{\"stringValue\":\"$JAVNI\"}}}" >/dev/null || kraj "Ključ nije upisan u bazu. Pokreni istu naredbu još jednom."
echo; echo "GOTOVO. Obavijesti su postavljene."
