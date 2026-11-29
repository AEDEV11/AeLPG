# Database ERD

This diagram describes the Phase 2 tables that exist in the application database. Supplier
onboarding and business-domain tables remain future work.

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
  BRANCH ||--o{ BRANCH_MEMBER : assigns
  SUPPLIER ||--o{ BRANCH_MEMBER : scopes
  PROFILE ||--o{ BRANCH_MEMBER : joins
  ROLE ||--o{ BRANCH_MEMBER : grants
  PROFILE ||--o{ AUDIT_LOG : acts
  SUPPLIER ||--o{ AUDIT_LOG : scopes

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
```

`BRANCH_MEMBER` references `(branch_id,supplier_id)` as a composite foreign key. Supplier member
roles similarly reference `(supplier_member_id,supplier_id)`. These constraints prevent a record
from combining identifiers from different tenants.
