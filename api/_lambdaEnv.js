/**
 * © 2026 MyDebugger Contributors – MIT License
 *
 * @sparticuz/chromium only unpacks the system libraries Chromium needs (libnss3 etc.) when it sees an
 * AWS Lambda runtime variable, and it checks at import time. Vercel functions run on the same Amazon
 * Linux images (Node 20+ on AL2023, Node 18 on AL2) without setting it, so set it before that import.
 */
if (process.env.VERCEL && !process.env.AWS_EXECUTION_ENV && !process.env.AWS_LAMBDA_JS_RUNTIME) {
  process.env.AWS_LAMBDA_JS_RUNTIME = Number(process.versions.node.split('.')[0]) >= 20 ? 'nodejs22.x' : 'nodejs18.x';
}
