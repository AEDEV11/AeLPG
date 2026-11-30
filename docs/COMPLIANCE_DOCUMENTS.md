# Supplier Compliance Documents

## Local storage controls

The local `supplier-compliance` Supabase Storage bucket is private, accepts PDF/JPEG/PNG and is capped
at 4 MiB. The API validates claimed MIME type, extension, file signature, size and tenant ownership.
Uploads use opaque, non-overwriting quarantine paths and cache control `0`. The API reads the stored
object back, binds scanning to its SHA-256 and byte length, and records scan state against that exact
document version. Review, download and eligibility require `CLEAN`; downloads are authorized and
streamed with no-store headers. Storage access uses the server-side Supabase secret; no signed object
URL is exposed.

Local scanning is provided by the pinned ClamAV 1.5.5 image. The scanner is loopback-bound, isolated
from the application database network, health checked, resource bounded, and fail closed when
unavailable or timed out. Synthetic PDF/JPEG/PNG fixtures scanned clean and the standard EICAR test
signature was detected at the scanner boundary. The end-to-end local Auth/Storage run verified a
stored document's scan result, checksum and clean review gate. Test documents are fictional and are
not genuine evidence. File signature checks identify file format; they do not detect malware or prove
document authenticity.

## Required release controls

Before accepting real evidence, production must provision and monitor a supported scanner (ClamAV or
an approved equivalent) with defined image/version pinning, signature update cadence, timeouts,
fail-closed behavior, quarantine/retention policy, incident response and audit. The production
scanner and production Storage policies have not been exercised. Storage service credentials,
access logging, retention/deletion, backup and restoration controls remain open. Uploads whose
metadata transaction fails are removed where possible; if cleanup itself fails, an operator alert is
returned. `pnpm db:local:verified -- storage:local:reconcile` performs a read-only comparison of
quarantine object keys with database metadata. It reports counts without printing keys or deleting
anything; the final local check found zero missing or orphaned objects. There is no automated repair
or approved historical-document retention period, so operators must review and audit any cleanup
before deletion.

Software eligibility and review states do not establish compliance with Philippine LPG, privacy, or
other requirements. Qualified legal and regulatory review is outstanding.
