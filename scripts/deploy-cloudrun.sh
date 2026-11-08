#!/usr/bin/env bash
# ==============================================================================
# HANU × 阮文受 — Production Deployment Script (PR #7 + Firestore Rules + App Check + Cloud Run)
# ==============================================================================
set -euo pipefail

SERVICE_NAME="${SERVICE_NAME:-hanu-hsk3-classroom}"
REGION="${REGION:-asia-southeast1}"
FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-gen-lang-client-0729047629}"
TEACHER_EMAIL_ALLOWLIST="${TEACHER_EMAIL_ALLOWLIST:-teacher@example.edu.vn}"
AI_DAILY_LIMIT="${AI_DAILY_LIMIT:-60}"
ENFORCE_APP_CHECK="${ENFORCE_APP_CHECK:-true}"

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

if [ -z "${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY:-}" ]; then
  echo "⚠️ CẢNH BÁO: VITE_RECAPTCHA_ENTERPRISE_SITE_KEY chưa được thiết lập."
  echo "   Hãy truyền VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=6Lc... khi chạy script này để bật App Check."
  exit 1
fi

if [ -z "${RATE_LIMIT_HMAC_SECRET:-}" ]; then
  RATE_LIMIT_HMAC_SECRET="$(openssl rand -hex 32)"
  echo "-> Đã sinh tự động RATE_LIMIT_HMAC_SECRET (32 bytes hex)."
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
gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --project "${FIREBASE_PROJECT_ID}" \
  --region "${REGION}" \
  --allow-unauthenticated \
  --set-build-env-vars="VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY}" \
  --set-env-vars="NODE_ENV=production,FIREBASE_PROJECT_ID=${FIREBASE_PROJECT_ID},ENFORCE_APP_CHECK=${ENFORCE_APP_CHECK},VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY},TEACHER_EMAIL_ALLOWLIST=${TEACHER_EMAIL_ALLOWLIST},AI_DAILY_LIMIT=${AI_DAILY_LIMIT},RATE_LIMIT_HMAC_SECRET=${RATE_LIMIT_HMAC_SECRET}" \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest"

echo "✅ Hoàn tất triển khai HANU HSK lên Cloud Run & cập nhật Firestore Rules!"
