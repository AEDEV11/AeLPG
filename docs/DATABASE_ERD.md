# Database ERD

This diagram describes the identity/tenant schema and the locally applied Phase 3 supplier,
compliance, branch-operations, catalog, invitation and notification tables. File bytes remain in
private Storage rather than Postgres.

```mermaid
erDiagram
  PROFILE ||--o| USER_PREFERENCE : has
  PROFILE ||--o{ USER_ROLE : receives
  PROFILE ||--o{ USER_ROLE : assigns
  ROLE ||--o{ USER_ROLE : scopes
  ROLE ||--o{ ROLE_PERMISSION : grants
  PERMISSION ||--o{ ROLE_PERMISSION : defines
  SUPPLIER ||--o{ SUPPLIER_MEMBER : contains
  PROFILE ||--o{ SUPPLIER_MEMBER : joins
  PROFILE ||--o{ SUPPLIER_MEMBER : invites
  SUPPLIER_MEMBER ||--o{ SUPPLIER_MEMBER_ROLE : has
  ROLE ||--o{ SUPPLIER_MEMBER_ROLE : grants
  SUPPLIER ||--o{ BRANCH : owns
  SUPPLIER ||--o{ COMPLIANCE_RECORD : submits
  SUPPLIER ||--o{ SUPPLIER_PRODUCT : selects
  SUPPLIER ||--o{ BRANCH_OPERATING_HOURS : scopes
  SUPPLIER ||--o{ BRANCH_SCHEDULE_OVERRIDE : scopes
  SUPPLIER ||--o{ BRANCH_SERVICE_AREA : scopes
  SUPPLIER ||--o{ BRANCH_PRODUCT : scopes
  BRANCH ||--o{ BRANCH_MEMBER : assigns
  BRANCH ||--o{ BRANCH_OPERATING_HOURS : schedules
  BRANCH ||--o{ BRANCH_SCHEDULE_OVERRIDE : overrides
  BRANCH ||--o{ BRANCH_SERVICE_AREA : serves
  BRANCH ||--o{ BRANCH_PRODUCT : lists
  PRODUCT ||--o{ SUPPLIER_PRODUCT : selected
  PRODUCT ||--o{ BRANCH_PRODUCT : offered
  BRANCH_PRODUCT ||--o{ BRANCH_PRODUCT_PRICE_HISTORY : changes
  COMPLIANCE_RECORD ||--o{ COMPLIANCE_DOCUMENT : evidenced_by
  COMPLIANCE_REQUIREMENT ||..o{ COMPLIANCE_RECORD : category_code
  SUPPLIER ||--o{ BRANCH_MEMBER : scopes
  PROFILE ||--o{ BRANCH_MEMBER : joins
  ROLE ||--o{ BRANCH_MEMBER : grants
  PROFILE ||--o{ AUDIT_LOG : acts
  SUPPLIER ||--o{ AUDIT_LOG : scopes
  SUPPLIER ||--o{ SUPPLIER_INVITATION : invites
  BRANCH o|--o{ SUPPLIER_INVITATION : narrows
  PROFILE ||--o{ SUPPLIER_INVITATION : invites
  ROLE ||--o{ SUPPLIER_INVITATION : assigns
  SUPPLIER_INVITATION ||--o{ SUPPLIER_INVITATION_EVENT : records
  PROFILE ||--o{ NOTIFICATION : receives
  SUPPLIER ||--o{ NOTIFICATION : contextualizes
  NOTIFICATION ||--o{ NOTIFICATION_DELIVERY : queues

  PROFILE {
    uuid id PK
    string email UK
    string account_status
  }
  ROLE {
    uuid id PK
    string key UK
    string scope
  }
  PERMISSION {
    uuid id PK
    string key UK
  }
  SUPPLIER {
    uuid id PK
    string name
    string status
  }
  COMPLIANCE_REQUIREMENT {
    uuid id PK
    string code UK
    boolean is_required
    boolean is_active
  }
  COMPLIANCE_RECORD {
    uuid id PK
    uuid supplier_id FK
    string category
    date expires_at
    string status
  }
  COMPLIANCE_DOCUMENT {
    uuid id PK
    uuid supplier_id FK
    uuid record_id FK
    string content_type
    string sha256
    string status
  }
  PRODUCT {
    uuid id PK
    string sku UK
    string brand
    decimal capacity_kg
    string status
  }
  SUPPLIER_PRODUCT {
    uuid supplier_id PK, FK
    uuid product_id PK, FK
    boolean is_active
  }
  BRANCH_OPERATING_HOURS {
    uuid branch_id PK, FK
    uuid supplier_id FK
    int day_of_week PK
    time opens_at
    time closes_at
  }
  BRANCH_SCHEDULE_OVERRIDE {
    uuid id PK
    uuid branch_id FK
    date override_date
    boolean is_closed
    string reason
  }
  BRANCH_SERVICE_AREA {
    uuid id PK
    uuid branch_id FK
    uuid supplier_id FK
    geography coverage
  }
  BRANCH_PRODUCT {
    uuid supplier_id PK, FK
    uuid branch_id PK, FK
    uuid product_id PK, FK
    decimal unit_price
    boolean exchange_required
  }
  BRANCH_PRODUCT_PRICE_HISTORY {
    uuid id PK
    uuid branch_id FK
    uuid product_id FK
    decimal previous_price
    decimal new_price
    string currency
  }
  SUPPLIER_MEMBER {
    uuid id PK
    uuid supplier_id FK
    uuid user_id FK
    string status
  }
  BRANCH {
    uuid id PK
    uuid supplier_id FK
    string name
    string status
  }
  BRANCH_MEMBER {
    uuid id PK
    uuid supplier_id FK
    uuid branch_id FK
    uuid user_id FK
    uuid role_id FK
  }
  AUDIT_LOG {
    uuid id PK
    uuid actor_user_id FK
    uuid supplier_id FK
    string action
    string outcome
  }
  SUPPLIER_INVITATION {
    uuid id PK
    uuid supplier_id FK
    uuid branch_id FK
    string invited_email
    string token_hash UK
    string status
    timestamptz expires_at
  }
  SUPPLIER_INVITATION_EVENT {
    uuid id PK
    uuid invitation_id FK
    string event_type
    string from_status
    string to_status
  }
  NOTIFICATION {
    uuid id PK
    uuid recipient_user_id FK
    string event_type
    string deduplication_key UK
    timestamptz read_at
  }
  NOTIFICATION_DELIVERY {
    uuid id PK
    uuid notification_id FK
    string status
    int attempt_count
    timestamptz next_attempt_at
  }
```

`BRANCH_MEMBER` references `(branch_id,supplier_id)` as a composite foreign key. Supplier member
roles similarly reference `(supplier_member_id,supplier_id)`. These constraints prevent a record
from combining identifiers from different tenants.
