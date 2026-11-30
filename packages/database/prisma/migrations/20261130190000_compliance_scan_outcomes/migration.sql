ALTER TYPE public.compliance_scan_status ADD VALUE IF NOT EXISTS 'SCANNING';
ALTER TYPE public.compliance_scan_status ADD VALUE IF NOT EXISTS 'SCANNER_UNAVAILABLE';
ALTER TYPE public.compliance_scan_status ADD VALUE IF NOT EXISTS 'TIMED_OUT';
