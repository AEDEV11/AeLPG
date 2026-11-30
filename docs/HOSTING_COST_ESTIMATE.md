# Private staging hosting cost estimate

**Estimate date:** 2026-11-30. Prices are USD, before tax, data transfer overages, custom domains,
SMTP, support add-ons, and future usage. This is a planning estimate, not a quote. No resources were
created and no charges were incurred by this task.

For AELPG-INFRA-002, the owner authorized a `$0/month` recurring spend cap. The estimate below is
therefore not authorized for provisioning. Any plan upgrade or billable service remains blocked
until the owner approves a new cap.

| Service                                     | Planning assumption                                                                                         |            Approx. monthly cost |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------: |
| GitHub public repository + existing Actions | Current repository is public; no paid seat estimate included. Monitor account Actions usage.                |                    Not included |
| Vercel                                      | Pro team/project starting price; low staging traffic within included usage credit                           |                             $20 |
| Railway API                                 | 0.5 GB memory continuously allocated, 0.10 average vCPU, low egress                                         |                             ~$7 |
| Railway ClamAV                              | 4 GB memory continuously allocated to match local scanner ceiling, 0.15 average vCPU, 2 GB signature volume |                            ~$43 |
| Railway PostGIS                             | 1 GB memory continuously allocated, 0.15 average vCPU, 10 GB volume                                         |                            ~$15 |
| Railway plan                                | Hobby subscription includes the first $5 of monthly resource use; usage above that is billed                | Included in Railway usage total |
| Supabase Auth + private Storage             | One staging project on Pro; one Micro compute covered by the plan compute credit                            |                             $25 |
| **Estimated service total**                 | Excludes GitHub seats and assumes resource use stays near the estimates above                               |                 **~$110/month** |

The GitHub connector verified the repository is public. Branch rules and Actions usage still need
review, but the earlier private-repository seat estimate does not apply to the observed visibility.
The approximately `$110/month` hosting baseline assumes paid Vercel Pro, Railway resources, and
Supabase Pro; the owner has not authorized any of that spend.

Railway's published resource rates are $10/GB-month RAM, $20/vCPU-month, $0.15/GB-month volume,
and $0.05/GB egress. Memory is the main estimate driver because a long-running 4 GB scanner
allocation is roughly $40/month before CPU/storage. Railway's Hobby $5 fee is a minimum monthly
usage commitment, not a $5 cap. Actual CPU utilization and billing must be monitored with a spend
limit before provisioning.

Vercel lists Pro from $20/month and a $20 included usage credit. Vercel Authentication is available
on all plans and is the intended staging protection; this estimate assumes Pro for team/project use,
not because protection itself requires Pro. Password protection is a separate paid option. Supabase
lists Pro from $25/month;
paid organizations receive $10/month compute credit, and a Free project can pause after a week of
inactivity. GitHub Free currently includes 2,000 Actions minutes/month and Team includes 3,000;
overage is possible if the included amount is exceeded.

The PostGIS service is a pinned single-node container, not a managed high-availability database
plan. Daily volume backups, restore tests, and monitoring are required; backups add variable cost.
No budget recommendation includes a paid SMTP sender or custom domain. A lower no-cost Vercel or
Supabase plan may not provide the desired business/team controls or always-on staging behavior.

Pricing and feature references: [Vercel](https://vercel.com/pricing), [Railway resource pricing](https://docs.railway.com/pricing/plans), [Supabase](https://supabase.com/pricing), [GitHub plans](https://github.com/pricing), [GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [GitHub environment availability](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments), and [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
