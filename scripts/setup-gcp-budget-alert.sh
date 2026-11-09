#!/usr/bin/env bash
# ==============================================================================
# Don Don HSK — Thiết lập Cảnh báo Ngân sách Google Cloud (Mặc định: 5 USD/tháng)
# ==============================================================================
set -euo pipefail

PROJECT_ID="${FIREBASE_PROJECT_ID:-gen-lang-client-0729047629}"
MONTHLY_BUDGET_USD="${MONTHLY_BUDGET_USD:-5}"
BUDGET_DISPLAY_NAME="${BUDGET_DISPLAY_NAME:-DonDon-HSK-Monthly-${MONTHLY_BUDGET_USD}USD-Alert}"

echo "🔍 Đang kiểm tra tài khoản thanh toán (Billing Account) của project: ${PROJECT_ID}..."
BILLING_ACCOUNT="$(gcloud billing projects describe "${PROJECT_ID}" --format="value(billingAccountName)" 2>/dev/null || true)"
BILLING_ACCOUNT_ID="${BILLING_ACCOUNT#billingAccounts/}"

if [ -z "${BILLING_ACCOUNT_ID}" ]; then
  echo "❌ Không tìm thấy Billing Account liên kết với project ${PROJECT_ID} (hoặc chưa đăng nhập gcloud)."
  echo "   Hãy chạy: gcloud auth login && BILLING_ACCOUNT_ID=01XXXX-XXXXXX-XXXXXX bash scripts/setup-gcp-budget-alert.sh"
  exit 1
fi

echo "💰 Đang tạo cảnh báo ngân sách ${MONTHLY_BUDGET_USD} USD/tháng (cảnh báo ở mốc 50%, 90% và 100%)..."
gcloud billing budgets create \
  --billing-account="${BILLING_ACCOUNT_ID}" \
  --display-name="${BUDGET_DISPLAY_NAME}" \
  --budget-amount="${MONTHLY_BUDGET_USD}USD" \
  --filter-projects="projects/${PROJECT_ID}" \
  --threshold-rule=percent=0.5 \
  --threshold-rule=percent=0.9 \
  --threshold-rule=percent=1.0

echo "✅ Đã bật cảnh báo ngân sách ${MONTHLY_BUDGET_USD} USD/tháng cho project ${PROJECT_ID}!"
