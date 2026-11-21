#!/usr/bin/env bash
# ==============================================================================
# Don Don HSK — Production Deployment Script (PR #7 + Firestore Rules + App Check + Cloud Run)
# ==============================================================================
set -euo pipefail

SERVICE_NAME="${SERVICE_NAME:-don-don-hsk}"
REGION="${REGION:-asia-southeast1}"
FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-gen-lang-client-0729047629}"
FIRESTORE_DATABASE_ID="${FIRESTORE_DATABASE_ID:-ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7}"
TEACHER_EMAIL_ALLOWLIST="${TEACHER_EMAIL_ALLOWLIST:-}"
ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-}"
AI_DAILY_LIMIT="${AI_DAILY_LIMIT:-60}"
LOWER_ENFORCE="$(printf '%s' "${ENFORCE_APP_CHECK:-true}" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')"

if [ "${LOWER_ENFORCE}" = "false" ]; then
  echo "LỖI BẢO MẬT: Không được phép đặt ENFORCE_APP_CHECK=false ở Production." >&2
  exit 1
fi
ENFORCE_APP_CHECK="true"

echo "======================================================================"
echo "🚀 1/5: Đồng bộ nhánh main & gộp PR #7 (đã bao gồm PR #6) nếu đang mở"
echo "======================================================================"
if command -v gh >/dev/null 2>&1 && [ -d .git ]; then
  PR7_STATE="$(gh pr view 7 --json state -q .state 2>/dev/null || echo "NONE")"
  if [ "$PR7_STATE" = "OPEN" ]; then
    echo "-> Đang gộp PR #7 vào nhánh chính..."
    gh pr merge 7 --merge --delete-branch
    git pull --ff-only origin main
  else
    echo "-> PR #7 trạng thái: $PR7_STATE (bỏ qua bước gộp hoặc đã được gộp)."
  fi
fi

echo "======================================================================"
echo "🛡️ 2/5: Kiểm tra khóa reCAPTCHA Enterprise cho Firebase App Check"
echo "======================================================================"
if [ -z "${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY:-}" ]; then
  if command -v gcloud >/dev/null 2>&1; then
    echo "-> Đang tìm hoặc tạo khóa reCAPTCHA Enterprise Web Site Key trên project ${FIREBASE_PROJECT_ID}..."
    EXISTING_KEY="$(gcloud recaptcha keys list --project="${FIREBASE_PROJECT_ID}" --format="value(name)" --filter="displayName=hanu-hsk3-web" 2>/dev/null | head -n 1 || true)"
    if [ -n "$EXISTING_KEY" ]; then
      VITE_RECAPTCHA_ENTERPRISE_SITE_KEY="${EXISTING_KEY##*/}"
      echo "-> Sử dụng khóa reCAPTCHA Enterprise hiện có: ${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY}"
    else
      CREATED_KEY="$(gcloud recaptcha keys create \
        --project="${FIREBASE_PROJECT_ID}" \
        --display-name="hanu-hsk3-web" \
        --web \
        --allow-all-domains \
        --integration-type=SCORE \
        --format="value(name)" 2>/dev/null || true)"
      if [ -n "$CREATED_KEY" ]; then
        VITE_RECAPTCHA_ENTERPRISE_SITE_KEY="${CREATED_KEY##*/}"
        echo "-> Đã tạo khóa reCAPTCHA Enterprise mới: ${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY}"
        echo "   Lưu ý: Hãy vào Firebase Console -> App Check -> Apps -> Web App -> Register với reCAPTCHA Enterprise bằng khóa này."
      fi
    fi
  fi
fi

TRIMMED_RECAPTCHA="$(printf '%s' "${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY:-}" | tr -d '[:space:]')"
LOWER_RECAPTCHA="$(printf '%s' "${TRIMMED_RECAPTCHA}" | tr '[:upper:]' '[:lower:]')"
if [ -z "${TRIMMED_RECAPTCHA}" ] || [ "${#TRIMMED_RECAPTCHA}" -lt 20 ] || [ "${LOWER_RECAPTCHA}" = "disabled" ] || [ "${LOWER_RECAPTCHA}" = "false" ] || [ "${LOWER_RECAPTCHA}" = "none" ]; then
  echo "⚠️ LỖI BẢO MẬT: VITE_RECAPTCHA_ENTERPRISE_SITE_KEY thiếu hoặc không hợp lệ (>= 20 ký tự)." >&2
  echo "   Dừng deploy trước khi build vì Production bắt buộc bật Firebase App Check (fail-closed)." >&2
  exit 1
fi
VITE_RECAPTCHA_ENTERPRISE_SITE_KEY="${TRIMMED_RECAPTCHA}"

# Đảm bảo rate-limit-hmac-secret nằm trong Secret Manager (KHÔNG truyền qua env var thường)
if ! gcloud secrets describe rate-limit-hmac-secret --project "${FIREBASE_PROJECT_ID}" >/dev/null 2>&1; then
  GENERATED_HMAC="$(openssl rand -hex 32)"
  printf '%s' "${GENERATED_HMAC}" | gcloud secrets create rate-limit-hmac-secret \
    --project "${FIREBASE_PROJECT_ID}" \
    --data-file=- \
    --replication-policy=automatic --quiet
  echo "-> Đã tạo secret rate-limit-hmac-secret trong Secret Manager."
fi

if ! gcloud secrets describe gemini-api-key --project "${FIREBASE_PROJECT_ID}" >/dev/null 2>&1; then
  echo "⚠️ LỖI: Secret gemini-api-key chưa tồn tại trong Secret Manager trên project ${FIREBASE_PROJECT_ID}." >&2
  exit 1
fi

echo "======================================================================"
echo "📜 3/5: Kiểm tra & Đăng file firestore.rules lên Firebase"
echo "======================================================================"
npx eslint firestore.rules
if command -v firebase >/dev/null 2>&1 || command -v npx >/dev/null 2>&1; then
  npx --yes firebase-tools deploy --only firestore:rules --project "${FIREBASE_PROJECT_ID}"
fi

echo "======================================================================"
echo "🧪 4/5: Chạy kiểm thử tự động & Build bản Production"
echo "======================================================================"
npm test
VITE_RECAPTCHA_ENTERPRISE_SITE_KEY="${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY}" npm run build

echo "======================================================================"
echo "☁️ 5/5: Triển khai lên Google Cloud Run (${SERVICE_NAME} - ${REGION})"
echo "======================================================================"
IMAGE="${REGION}-docker.pkg.dev/${FIREBASE_PROJECT_ID}/dondon/${SERVICE_NAME}:$(git rev-parse --short=12 HEAD 2>/dev/null || date +%s)"
gcloud builds submit --project "${FIREBASE_PROJECT_ID}" --config cloudbuild.yaml \
  --substitutions="_IMAGE=${IMAGE},_RECAPTCHA_SITE_KEY=${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY}" .

ENV_FILE="$(mktemp)"
trap 'rm -f "${ENV_FILE}"' EXIT
cat >"${ENV_FILE}" <<EOF
NODE_ENV: "production"
FIREBASE_PROJECT_ID: "${FIREBASE_PROJECT_ID}"
FIRESTORE_DATABASE_ID: "${FIRESTORE_DATABASE_ID}"
ENFORCE_APP_CHECK: "true"
STRICT_FIRESTORE_AI_QUOTA: "true"
STRICT_SHARED_RATE_LIMIT: "true"
VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: "${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY}"
TEACHER_EMAIL_ALLOWLIST: "${TEACHER_EMAIL_ALLOWLIST}"
ALLOWED_ORIGINS: "${ALLOWED_ORIGINS}"
AI_DAILY_LIMIT: "${AI_DAILY_LIMIT}"
MAX_SUBMISSION_ATTEMPTS: "1"
EOF

gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE}" \
  --project "${FIREBASE_PROJECT_ID}" \
  --region "${REGION}" \
  --allow-unauthenticated \
  --port=8080 \
  --cpu=1 --memory=1Gi \
  --min-instances=0 --max-instances=5 \
  --concurrency=40 --timeout=60s \
  --env-vars-file="${ENV_FILE}" \
  --set-secrets="GEMINI_API_KEY=gemini-api-key:latest,RATE_LIMIT_HMAC_SECRET=rate-limit-hmac-secret:latest" \
  --quiet

echo "✅ Hoàn tất triển khai Don Don HSK lên Cloud Run & cập nhật Firestore Rules!"
