#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Deploy Don Don HSK (web app + API) to Google Cloud Run.
#
# Run it in Google Cloud Shell (https://shell.cloud.google.com), which already
# has gcloud and git and is signed in to your Google account:
#
#   git clone https://github.com/tubinbin-sketch/Don-Don-hsk.git
#   cd Don-Don-hsk
#   bash scripts/deploy-cloud-run.sh
#
# The first run enables the APIs, creates an image repository and asks for the
# Gemini API key (stored in Secret Manager, never in the code). Later runs
# just rebuild and redeploy. Settings can be passed as environment variables:
#
#   PROJECT_ID=...  REGION=asia-southeast1  SERVICE=don-don-hsk
#   TEACHER_EMAIL_ALLOWLIST="co.thu@gmail.com,thay.nam@gmail.com"
#   VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=...   (REQUIRED — enforces Firebase App Check)
#   ALLOWED_ORIGINS="https://your-domain.vn" (optional, extra trusted sites)
# ---------------------------------------------------------------------------
set -euo pipefail

cd "$(dirname "$0")/.."

# Firebase project & named Firestore database of this app (from firebase-applet-config.json):
# Cloud Run must run in the same project to read Firestore without extra keys.
DEFAULT_PROJECT="$(sed -n 's/.*"projectId": *"\([^"]*\)".*/\1/p' firebase-applet-config.json | head -1)"
DEFAULT_FIRESTORE_DB="$(sed -n 's/.*"firestoreDatabaseId": *"\([^"]*\)".*/\1/p' firebase-applet-config.json | head -1)"
PROJECT_ID="${PROJECT_ID:-${DEFAULT_PROJECT:-$(gcloud config get-value project 2>/dev/null)}}"
FIRESTORE_DATABASE_ID="${FIRESTORE_DATABASE_ID:-${DEFAULT_FIRESTORE_DB:-ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7}}"
REGION="${REGION:-asia-southeast1}"          # Singapore: closest region to Vietnam
SERVICE="${SERVICE:-don-don-hsk}"
REPO="${REPO:-dondon}"
RECAPTCHA_KEY="$(printf '%s' "${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY:-}" | tr -d '[:space:]')"
LOWER_RECAPTCHA_KEY="$(printf '%s' "${RECAPTCHA_KEY}" | tr '[:upper:]' '[:lower:]')"
LOWER_ENFORCE="$(printf '%s' "${ENFORCE_APP_CHECK:-true}" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "Không xác định được Google Cloud project. Chạy lại với PROJECT_ID=<id-du-an>." >&2
  exit 1
fi

if [[ "${LOWER_ENFORCE}" == "false" ]]; then
  echo "LỖI BẢO MẬT: Không được phép đặt ENFORCE_APP_CHECK=false ở môi trường Production." >&2
  exit 1
fi

if [[ -z "${RECAPTCHA_KEY}" || ${#RECAPTCHA_KEY} -lt 20 || "${LOWER_RECAPTCHA_KEY}" == "disabled" || "${LOWER_RECAPTCHA_KEY}" == "false" || "${LOWER_RECAPTCHA_KEY}" == "none" ]]; then
  echo "LỖI BẢO MẬT: Thiếu hoặc không hợp lệ VITE_RECAPTCHA_ENTERPRISE_SITE_KEY (>= 20 ký tự)." >&2
  echo "Dừng triển khai trước khi build vì Production bắt buộc bật Firebase App Check (fail-closed)." >&2
  exit 1
fi

echo "▶ Project: ${PROJECT_ID} · Firestore DB: ${FIRESTORE_DATABASE_ID} · Region: ${REGION} · Service: ${SERVICE}"
gcloud config set project "${PROJECT_ID}" >/dev/null

echo "▶ Bật các dịch vụ cần thiết (lần đầu mất ~1 phút)…"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com \
  firestore.googleapis.com firebaseappcheck.googleapis.com --quiet

if ! gcloud artifacts repositories describe "${REPO}" --location="${REGION}" >/dev/null 2>&1; then
  echo "▶ Tạo kho image ${REPO}…"
  gcloud artifacts repositories create "${REPO}" --repository-format=docker \
    --location="${REGION}" --description="Don Don HSK images" --quiet
fi

# --- Secrets (stored ONLY in Secret Manager) ---------------------------------
ensure_secret() {
  local name="$1" prompt="$2" generate="${3:-}"
  if gcloud secrets describe "${name}" >/dev/null 2>&1; then
    return
  fi
  local value=""
  if [[ -n "${generate}" ]]; then
    value="$(head -c 48 /dev/urandom | base64 | tr -d '\n/+=' | head -c 48)"
  else
    read -r -s -p "${prompt}: " value
    echo
  fi
  if [[ -z "${value}" ]]; then
    echo "LỖI: Secret bắt buộc '${name}' không được để trống." >&2
    exit 1
  fi
  printf '%s' "${value}" | gcloud secrets create "${name}" --data-file=- --replication-policy=automatic --quiet
}

ensure_secret gemini-api-key "Dán Gemini API key (lấy ở https://aistudio.google.com/apikey)"
ensure_secret rate-limit-hmac-secret "" generate

# Cloud Run's runtime service account must be able to read the secrets and Firestore.
PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
for secret in gemini-api-key rate-limit-hmac-secret; do
  gcloud secrets add-iam-policy-binding "${secret}" \
    --member="serviceAccount:${RUNTIME_SA}" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
done
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUNTIME_SA}" --role=roles/datastore.user --condition=None --quiet >/dev/null
# Teacher sign-up sets a custom "teacher" claim on the Firebase user.
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUNTIME_SA}" --role=roles/firebaseauth.admin --condition=None --quiet >/dev/null
# Server verifies Firebase App Check tokens.
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUNTIME_SA}" --role=roles/firebaseappcheck.tokenVerifier --condition=None --quiet >/dev/null || true

# --- Build ---------------------------------------------------------------------
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${SERVICE}:$(git rev-parse --short=12 HEAD 2>/dev/null || date +%s)"
echo "▶ Build image ${IMAGE} (khoảng 3–6 phút)…"
gcloud builds submit --config cloudbuild.yaml \
  --substitutions="_IMAGE=${IMAGE},_RECAPTCHA_SITE_KEY=${RECAPTCHA_KEY}" .

# --- Runtime settings (Production ALWAYS fail-closed) --------------------------
ENV_FILE="$(mktemp)"
trap 'rm -f "${ENV_FILE}"' EXIT
cat >"${ENV_FILE}" <<EOF
NODE_ENV: "production"
FIREBASE_PROJECT_ID: "${PROJECT_ID}"
FIRESTORE_DATABASE_ID: "${FIRESTORE_DATABASE_ID}"
ENFORCE_APP_CHECK: "true"
STRICT_FIRESTORE_AI_QUOTA: "true"
STRICT_SHARED_RATE_LIMIT: "true"
VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: "${RECAPTCHA_KEY}"
TEACHER_EMAIL_ALLOWLIST: "${TEACHER_EMAIL_ALLOWLIST:-}"
SUPER_ADMIN_EMAIL_ALLOWLIST: "${SUPER_ADMIN_EMAIL_ALLOWLIST:-}"
ALLOWED_ORIGINS: "${ALLOWED_ORIGINS:-}"
VITE_SITE_URL: "${VITE_SITE_URL:-}"
AI_DAILY_LIMIT: "${AI_DAILY_LIMIT:-60}"
MAX_SUBMISSION_ATTEMPTS: "${MAX_SUBMISSION_ATTEMPTS:-1}"
EOF

SECRETS="GEMINI_API_KEY=gemini-api-key:latest,RATE_LIMIT_HMAC_SECRET=rate-limit-hmac-secret:latest"

echo "▶ Deploy lên Cloud Run…"
gcloud run deploy "${SERVICE}" \
  --image="${IMAGE}" \
  --region="${REGION}" \
  --allow-unauthenticated \
  --port=8080 \
  --cpu=1 --memory=1Gi \
  --min-instances=0 --max-instances=5 \
  --concurrency=40 --timeout=60s \
  --env-vars-file="${ENV_FILE}" \
  --set-secrets="${SECRETS}" \
  --quiet

URL="$(gcloud run services describe "${SERVICE}" --region="${REGION}" --format='value(status.url)')"
echo
echo "✅ Đã deploy: ${URL}"
echo "   Kiểm tra health: ${URL}/healthz"
echo "   Kiểm tra App Check: ${URL}/api/public-config"
echo
echo "Việc cần làm 1 lần: thêm tên miền sau vào Firebase Console → Authentication →"
echo "Settings → Authorized domains để đăng nhập Google hoạt động:"
echo "   ${URL#https://}"
if [[ -z "${TEACHER_EMAIL_ALLOWLIST:-}" ]]; then
  echo
  echo "Lưu ý: chưa có email giáo viên nào (TEACHER_EMAIL_ALLOWLIST). Chạy lại với"
  echo '   TEACHER_EMAIL_ALLOWLIST="email1@gmail.com,email2@gmail.com" VITE_RECAPTCHA_ENTERPRISE_SITE_KEY="6Lc..." bash scripts/deploy-cloud-run.sh'
fi
