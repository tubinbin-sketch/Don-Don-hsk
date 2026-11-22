#!/usr/bin/env node
/**
 * Fail-closed build guard for Vercel production deployments.
 *
 * Ensures that production builds on Vercel always bundle a real reCAPTCHA
 * Enterprise site key for Firebase App Check and never disable App Check
 * enforcement. Local and preview builds are allowed to proceed.
 */

const isVercelProduction = process.env.VERCEL_ENV === 'production';

if (!isVercelProduction) {
  process.exit(0);
}

const enforceFlag = String(process.env.ENFORCE_APP_CHECK || '').trim().toLowerCase();
if (enforceFlag === 'false' || enforceFlag === '0' || enforceFlag === 'off') {
  console.error(
    '[prebuild] BLOCKED: ENFORCE_APP_CHECK cannot be disabled in Vercel production.'
  );
  process.exit(1);
}

const siteKey = String(
  process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY ||
    process.env.RECAPTCHA_ENTERPRISE_SITE_KEY ||
    ''
).trim();

const looksInvalid =
  !siteKey ||
  siteKey.length < 20 ||
  /^(your|replace|placeholder|dummy|test|example|changeme)/i.test(siteKey) ||
  siteKey.includes('YOUR_') ||
  siteKey.includes('REPLACE_');

if (looksInvalid) {
  console.error(
    '[prebuild] BLOCKED: Missing or placeholder VITE_RECAPTCHA_ENTERPRISE_SITE_KEY in Vercel production environment.'
  );
  process.exit(1);
}

process.exit(0);
