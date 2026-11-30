# Private staging hosting cost estimate

**Estimate date:** 2026-11-30. Prices are USD, before tax, data transfer overages, custom domains,
SMTP, support add-ons, and future usage. This is a planning estimate, not a quote. No resources were
created and no charges were incurred by this task.

| Service                                      | Planning assumption                                                                                                                                                                |            Approx. monthly cost |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------: |
| GitHub private repository + existing Actions | Private branch protections require an eligible paid plan; Team is $4/user/month. Private environment required-review gates require Enterprise Cloud. Seat count/plan not verified. |                    Not included |
| Vercel                                       | Pro team/project starting price; low staging traffic within included usage credit                                                                                                  |                             $20 |
| Railway API                                  | 0.5 GB memory continuously allocated, 0.10 average vCPU, low egress                                                                                                                |                             ~$7 |
| Railway ClamAV                               | 4 GB memory continuously allocated to match local scanner ceiling, 0.15 average vCPU, 2 GB signature volume                                                                        |                            ~$43 |
| Railway PostGIS                              | 1 GB memory continuously allocated, 0.15 average vCPU, 10 GB volume                                                                                                                |                            ~$15 |
| Railway plan                                 | Hobby subscription includes the first $5 of monthly resource use; usage above that is billed                                                                                       | Included in Railway usage total |
| Supabase Auth + private Storage              | One staging project on Pro; one Micro compute covered by the plan compute credit                                                                                                   |                             $25 |
| **Estimated service total**                  | Excludes GitHub seats and assumes resource use stays near the estimates above                                                                                                      |                 **~$110/month** |

For the repository's desired private visibility, GitHub Free is insufficient for protected branch
rules. GitHub Team currently costs $4/user/month and supports protected branches/private environment
access; GitHub's current plan documentation limits required-reviewer environment gates to public
repositories on Free/Pro/Team, so private-repository environment approvals require Enterprise Cloud.
Until the owner selects the account plan and reviewer model, budget the staging baseline as
**~$110/month plus GitHub seats**: Team adds $4 per seat, while an Enterprise Cloud reviewer gate
adds $21 per seat. If deployments stay manual with no GitHub environment secrets, Team can provide
the private branch checks; keep owner approval in the documented manual release procedure.

Railway's published resource rates are $10/GB-month RAM, $20/vCPU-month, $0.15/GB-month volume,
and $0.05/GB egress. Memory is the main estimate driver because a long-running 4 GB scanner
allocation is roughly $40/month before CPU/storage. Railway's Hobby $5 fee is a minimum monthly
usage commitment, not a $5 cap. Actual CPU utilization and billing must be monitored with a spend
limit before provisioning.

Vercel lists Pro from $20/month and a $20 included usage credit. The plan uses Vercel Authentication
for deployment protection; password protection would add a separate $20/project/month. Supabase lists Pro from $25/month;
paid organizations receive $10/month compute credit, and a Free project can pause after a week of
inactivity. GitHub Free currently includes 2,000 Actions minutes/month and Team includes 3,000;
overage is possible if the included amount is exceeded.

The PostGIS service is a pinned single-node container, not a managed high-availability database
plan. Daily volume backups, restore tests, and monitoring are required; backups add variable cost.
No budget recommendation includes a paid SMTP sender or custom domain. A lower no-cost Vercel or
Supabase plan may not provide the desired business/team controls or always-on staging behavior.

Pricing and feature references: [Vercel](https://vercel.com/pricing), [Railway resource pricing](https://docs.railway.com/pricing/plans), [Supabase](https://supabase.com/pricing), [GitHub plans](https://github.com/pricing), [GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [GitHub environment availability](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments), and [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
