# Role and Permission Matrix

Permissions are seeded in PostgreSQL and declared in
`packages/constants/src/authorization.ts`. Server guards and database functions enforce them;
frontend visibility is not an authorization boundary.

## Role grants

| Role                       | Scope        | Seeded permissions                                                                                                                                                                                                                                   |
| -------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPER_ADMIN`              | Platform     | All registered platform permissions. Only the restricted bootstrap CLI can assign/remove this role.                                                                                                                                                  |
| `PLATFORM_ADMIN`           | Platform     | `user.read`, `user.manage`, `role.read`, `role.assign`, `permission.read`, `supplier.read/manage/verify`, `catalog.manage`, `branch.read/manage`, `member.read/invite/manage`, `audit.read`, `settings.manage`. Does not get `role.assign.platform`. |
| `FINANCE_ADMIN`            | Platform     | `user.read`, `audit.read`                                                                                                                                                                                                                            |
| `COMPLIANCE_OFFICER`       | Platform     | `supplier.read`, `supplier.verify`, `branch.read`, `member.read`, `audit.read`                                                                                                                                                                       |
| `SUPPORT_ADMIN`            | Platform     | `user.read`, `supplier.read`, `branch.read`, `member.read`, `audit.read`                                                                                                                                                                             |
| `MARKETING_ADMIN`          | Platform     | `supplier.read`, `branch.read`                                                                                                                                                                                                                       |
| `AUDITOR`                  | Platform     | `user.read`, `role.read`, `permission.read`, `supplier.read`, `branch.read`, `member.read`, `audit.read`                                                                                                                                             |
| `SUPPLIER_OWNER`           | One supplier | `supplier.read/manage`, `branch.read/manage`, `member.read/invite/manage`, `catalog.manage`, `settings.manage`                                                                                                                                       |
| `SUPPLIER_ADMIN`           | One supplier | `supplier.read`, `branch.read/manage`, `member.read/invite/manage`, `catalog.manage`                                                                                                                                                                 |
| `INVENTORY_MANAGER`        | One supplier | `supplier.read`, `branch.read`                                                                                                                                                                                                                       |
| `SALES_PERSONNEL`          | One supplier | `supplier.read`, `branch.read`                                                                                                                                                                                                                       |
| `DISPATCHER`               | One supplier | `supplier.read`, `branch.read`                                                                                                                                                                                                                       |
| `DELIVERY_PERSONNEL`       | One supplier | `supplier.read`                                                                                                                                                                                                                                      |
| `ACCOUNTANT`               | One supplier | `supplier.read`                                                                                                                                                                                                                                      |
| `BRANCH_MANAGER`           | One branch   | `branch.read/manage`, `member.read/manage`                                                                                                                                                                                                           |
| `CUSTOMER`                 | Own account  | `profile.read.own`, `profile.update.own`                                                                                                                                                                                                             |
| `BUSINESS_CUSTOMER`        | Own account  | `profile.read.own`, `profile.update.own`                                                                                                                                                                                                             |
| `BUSINESS_ACCOUNT_MANAGER` | Own account  | `profile.read.own`, `profile.update.own`                                                                                                                                                                                                             |

`role.assign.platform` is granted only to `SUPER_ADMIN` in the seed. Platform assignment functions
also prohibit self-assignment and keep `SUPER_ADMIN` changes CLI-only. Supplier owners do not inherit
platform privileges. Branch managers do not inherit supplier-wide or unrelated branch access.

Invitation operations revalidate these grants in PostgreSQL. Owners and supplier administrators may
invite only roles within their supplier authority. A branch manager may invite or revoke staff only
inside a branch where the member has `member.manage`; the target role must be branch scoped and
cannot confer supplier-wide rights. Invitation flows cannot create platform roles or transfer the
last active supplier owner. Existing applicable membership conflicts require a separate authorized
membership workflow; acceptance never silently replaces an existing role.

## Permission registry

The current registry contains:

`profile.read.own`, `profile.update.own`, `user.read`, `user.manage`, `role.read`, `role.assign`,
`role.assign.platform`, `permission.read`, `supplier.read`, `supplier.manage`, `supplier.verify`,
`catalog.manage`, `branch.read`, `branch.manage`, `member.read`, `member.invite`, `member.manage`,
`audit.read`, and `settings.manage`.

`catalog.manage` is granted to platform administrators and supplier owner/admin roles. Platform use
manages the shared product master; supplier-scoped use only manages which active catalog entries the
supplier carries. Pricing, inventory, and public availability remain out of scope.

Future namespaces such as `inventory.*`, `order.*`, `payment.*`, and `delivery.*` belong to later
phases and are not implemented here.
