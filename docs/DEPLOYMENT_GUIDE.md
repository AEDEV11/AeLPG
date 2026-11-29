# Deployment Guide

No deployment target is configured. The workflow currently runs quality checks only; it does not
deploy to staging or production.

Before a staging deployment, choose and document hosting, secret management, database ownership,
backup/restore, monitoring, logging, rollback, and migration coordination. Use a separate staging
environment and synthetic data.

Production deployment, live payment processing, and live LPG operations require owner approval and
the security, operational, legal, supplier, and release reviews in the release checklist planned for
a later phase.
