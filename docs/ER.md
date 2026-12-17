# ER-диаграмма

```mermaid
erDiagram
    login_attempts {
        varchar key
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations {
        varchar name
        varchar slug
        varchar timezone
        text description
        varchar phone
        varchar email
        varchar address
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    roles {
        varchar name PK
    }
    branches {
        varchar name
        varchar address
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ branches : "organization_id"
    directions {
        varchar name
        text description
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ directions : "organization_id"
    news {
        varchar title
        text body
        datetime publish_at
        varchar audience
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ news : "organization_id"
    students {
        varchar name
        date birth_date
        varchar phone
        varchar address
        varchar gender
        date enrolled_on
        varchar rank
        varchar status
        date medical_issued
        date medical_until
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ students : "organization_id"
    subscription_types {
        varchar name
        varchar kind
        numeric price
        integer duration_days
        integer visits
        integer freeze_days
        text description
        varchar status
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ subscription_types : "organization_id"
    users {
        varchar email
        varchar name
        text password_hash
        varchar role FK
        boolean active
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ users : "organization_id"
    roles ||--o{ users : "role"
    appeals {
        uuid user_id FK
        varchar subject
        text body
        varchar status
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ appeals : "organization_id"
    users ||--o{ appeals : "user_id"
    audit_logs {
        uuid user_id FK
        varchar action
        varchar entity
        uuid entity_id
        json changes
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ audit_logs : "organization_id"
    users ||--o{ audit_logs : "user_id"
    coaches {
        varchar name
        varchar phone
        varchar specialization
        varchar qualification
        varchar education
        varchar status
        uuid user_id FK
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ coaches : "organization_id"
    users ||--o{ coaches : "user_id"
    competitions {
        varchar name
        date date
        varchar location
        uuid direction_id FK
        varchar level
        varchar organizer
        text description
        varchar status
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    directions ||--o{ competitions : "direction_id"
    organizations ||--o{ competitions : "organization_id"
    files {
        varchar name
        varchar storage_key
        varchar content_type
        integer size
        uuid student_id FK
        uuid owner_id FK
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ files : "organization_id"
    users ||--o{ files : "owner_id"
    students ||--o{ files : "student_id"
    halls {
        varchar name
        uuid branch_id FK
        integer capacity
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    branches ||--o{ halls : "branch_id"
    organizations ||--o{ halls : "organization_id"
    notifications {
        uuid user_id FK
        varchar title
        text body
        boolean read
        varchar event_key
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    users ||--o{ notifications : "user_id"
    organizations ||--o{ notifications : "organization_id"
    parents {
        varchar name
        varchar phone
        varchar email
        uuid user_id FK
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ parents : "organization_id"
    users ||--o{ parents : "user_id"
    password_resets {
        uuid user_id FK
        varchar token_hash
        datetime expires_at
        boolean used
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ password_resets : "organization_id"
    users ||--o{ password_resets : "user_id"
    subscriptions {
        uuid student_id FK
        uuid type_id FK
        date starts_on
        date ends_on
        integer remaining
        numeric price
        integer freeze_limit
        varchar status
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    students ||--o{ subscriptions : "student_id"
    organizations ||--o{ subscriptions : "organization_id"
    subscription_types ||--o{ subscriptions : "type_id"
    user_sessions {
        uuid user_id FK
        varchar token_hash
        varchar csrf_hash
        datetime expires_at
        varchar user_agent
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    users ||--o{ user_sessions : "user_id"
    organizations ||--o{ user_sessions : "organization_id"
    achievements {
        uuid student_id FK
        uuid competition_id FK
        varchar name
        date date
        varchar result
        varchar award
        text description
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    competitions ||--o{ achievements : "competition_id"
    students ||--o{ achievements : "student_id"
    organizations ||--o{ achievements : "organization_id"
    competition_participants {
        uuid competition_id FK
        uuid student_id FK
        varchar status
        varchar result
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ competition_participants : "organization_id"
    students ||--o{ competition_participants : "student_id"
    competitions ||--o{ competition_participants : "competition_id"
    groups {
        varchar name
        uuid direction_id FK
        uuid coach_id FK
        uuid hall_id FK
        varchar age_category
        varchar level
        integer capacity
        numeric price
        text description
        varchar status
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    coaches ||--o{ groups : "coach_id"
    directions ||--o{ groups : "direction_id"
    halls ||--o{ groups : "hall_id"
    organizations ||--o{ groups : "organization_id"
    parent_students {
        uuid parent_id FK
        uuid student_id FK
        varchar relationship
        boolean primary_contact
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    parents ||--o{ parent_students : "parent_id"
    students ||--o{ parent_students : "student_id"
    organizations ||--o{ parent_students : "organization_id"
    payments {
        uuid student_id FK
        uuid subscription_id FK
        numeric amount
        varchar method
        varchar comment
        varchar idempotency_key
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    subscriptions ||--o{ payments : "subscription_id"
    students ||--o{ payments : "student_id"
    organizations ||--o{ payments : "organization_id"
    subscription_freezes {
        uuid subscription_id FK
        date starts_on
        date ends_on
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ subscription_freezes : "organization_id"
    subscriptions ||--o{ subscription_freezes : "subscription_id"
    subscription_members {
        uuid subscription_id FK
        uuid student_id FK
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    students ||--o{ subscription_members : "student_id"
    subscriptions ||--o{ subscription_members : "subscription_id"
    organizations ||--o{ subscription_members : "organization_id"
    group_students {
        uuid group_id FK
        uuid student_id FK
        varchar status
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ group_students : "organization_id"
    groups ||--o{ group_students : "group_id"
    students ||--o{ group_students : "student_id"
    recurring_schedules {
        uuid group_id FK
        integer weekday
        varchar local_time
        integer duration_minutes
        date until_date
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    groups ||--o{ recurring_schedules : "group_id"
    organizations ||--o{ recurring_schedules : "organization_id"
    refunds {
        uuid payment_id FK
        numeric amount
        varchar reason
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ refunds : "organization_id"
    payments ||--o{ refunds : "payment_id"
    training_sessions {
        uuid group_id FK
        uuid coach_id FK
        uuid hall_id FK
        datetime starts_at
        datetime ends_at
        varchar status
        uuid recurring_id FK
        varchar note
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    recurring_schedules ||--o{ training_sessions : "recurring_id"
    groups ||--o{ training_sessions : "group_id"
    halls ||--o{ training_sessions : "hall_id"
    organizations ||--o{ training_sessions : "organization_id"
    coaches ||--o{ training_sessions : "coach_id"
    applications {
        varchar parent_name
        varchar phone
        varchar email
        varchar child_name
        integer child_age
        uuid direction_id FK
        uuid group_id FK
        text comment
        varchar status
        datetime consent_at
        uuid owner_id FK
        uuid student_id FK
        uuid trial_session_id FK
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    users ||--o{ applications : "owner_id"
    organizations ||--o{ applications : "organization_id"
    groups ||--o{ applications : "group_id"
    students ||--o{ applications : "student_id"
    directions ||--o{ applications : "direction_id"
    training_sessions ||--o{ applications : "trial_session_id"
    attendance {
        uuid session_id FK
        uuid student_id FK
        varchar status
        varchar comment
        uuid subscription_id FK
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    subscriptions ||--o{ attendance : "subscription_id"
    organizations ||--o{ attendance : "organization_id"
    students ||--o{ attendance : "student_id"
    training_sessions ||--o{ attendance : "session_id"
    application_history {
        uuid application_id FK
        varchar status
        varchar comment
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    organizations ||--o{ application_history : "organization_id"
    applications ||--o{ application_history : "application_id"
    integration_receipts {
        varchar source
        uuid external_id
        uuid application_id FK
        uuid organization_id FK
        uuid id PK
        datetime created_at
        datetime updated_at
    }
    applications ||--o{ integration_receipts : "application_id"
    organizations ||--o{ integration_receipts : "organization_id"
```