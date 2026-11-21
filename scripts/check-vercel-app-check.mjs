// Stops a Vercel production build when Firebase App Check cannot work.
//
// The server always enforces App Check in production (see
// shouldEnforceAppCheck in server/middleware/authAndRateLimitMiddleware.ts).
// Without a reCAPTCHA Enterprise site key the client sends no App Check token,
// so every authenticated /api request fails with 401. The Cloud Run pipeline
// already checks this before it builds; this script does the same for Vercel.
// The key rule is the same as isValidRecaptchaSiteKey().

if (process.env.VERCEL_ENV !== 'production') {
  process.exit(0);
}

const key = (process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY || '').trim();
const lower = key.toLowerCase();
const valid = key.length >= 20 && !['disabled', 'false', 'none'].includes(lower);

if (!valid) {
  console.error(
    '[check-vercel-app-check] VITE_RECAPTCHA_ENTERPRISE_SITE_KEY is missing or invalid for the Production environment. ' +
      'Production enforces Firebase App Check, so this build would answer 401 to every signed-in API request. ' +
      'Add the reCAPTCHA Enterprise site key in Vercel → Settings → Environment Variables (Production), then redeploy.'
  );
  process.exit(1);
}
