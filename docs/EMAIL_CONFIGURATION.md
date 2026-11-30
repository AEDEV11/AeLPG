# Email Configuration

## Local development

Local AeLPG Supabase configures the SMTP catcher (Inbucket) for host port `54425` and its web inbox
for `http://127.0.0.1:54424`. The running AeLPG Inbucket container currently publishes the web UI
but has no host mapping for SMTP port `54425`; a loopback probe was refused. The inbox remains
available at `54424`. Messages remain local and are not sent to external recipients.

If the AeLPG Supabase containers were already running when the port configuration changed, the
existing Inbucket container may not have a host binding for port `54425`. The current integration
runner uses the existing AeLPG Inbucket container's private Docker-network address and port `1025`
when loopback SMTP is unavailable; the full invitation/notification integration passed through
that path. The Supabase stack was not restarted because this working path is verified and a restart
would interrupt local Auth/Storage sessions. If direct host SMTP is later required, review the local
project identity and persistence mounts, then restart only the AeLPG stack without resetting or
removing volumes. The integration runner uses an ephemeral encryption key for that process and
does not write it into `.env`.

For API invitation and notification delivery, configure the ignored local API environment with:

```dotenv
EMAIL_PROVIDER=smtp
SMTP_HOST=127.0.0.1
SMTP_PORT=54425
EMAIL_FROM=no-reply@aelpg.local
NOTIFICATION_ENCRYPTION_KEY=<base64-encoded-32-byte-local-key>
APP_URL=http://localhost:3000
```

Production cannot use this development-only unauthenticated SMTP adapter. For provider Auth
verification emails, keep Supabase Auth's local mail configuration separate from the application's
notification worker. Do not print local keys, tokens, message bodies, or invitation URLs in logs.

## Templates and privacy

The API includes plain-text and responsive HTML versions for staff invitation/resend, supplier
application submitted/approved/rejected/requested, and compliance approved/rejected/expiring/expired
notices. User-provided business text is HTML-escaped. Emails contain no attachments, tracking pixel,
private document, or internal review note. Staff invitation links are fragment-bearing URLs built
from trusted `APP_URL`; encrypted payloads are temporary and removed after processing.

## Production status

Production delivery is disabled by environment validation. The future provider requires a reviewed
adapter (Resend is a candidate only), verified sender domain, secret-manager credentials, bounce and
complaint handling, provider acceptance/delivery semantics, rate limits, retries, retention, privacy
review, and operational alerts. No paid provider or external recipient delivery was activated.
