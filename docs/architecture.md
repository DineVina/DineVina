# DineVina — C4 Architecture (PA5)

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

**Implementation baseline:** `dev` at `cc93a51` (2026-12-22). **Scope:** implemented F1–F9 and the documented deployment. This document updates the PA4 frontend component view and aligns the system context, container and component diagrams with the integrated application. Solid arrows indicate the normal implemented path; dashed arrows indicate an optional or configuration-dependent integration. Components are grouped by responsibility and reference the source modules that implement each group.

### Diagram legend

All seven diagrams use the same neutral palette. Colour supports the text label in each box and is never the only cue. Red is reserved for warnings and errors; no diagram currently shows one.

| Colour | Role | Label in the box |
| --- | --- | --- |
| Dark blue, white text | People and their devices | `PERSON`, `USER DEVICE`, or a role name inside the "People" group |
| Dark green, white text | DineVina system, containers, deployed artifacts and infrastructure nodes | `SOFTWARE SYSTEM`, `CONTAINER`, `CONTAINER INSTANCE`, `DEPLOYED ARTIFACTS`, `INFRASTRUCTURE NODE` |
| Light green | Components inside a container (Level 3) | `COMPONENT`, or the feature codes `F1`–`F9` that the component implements |
| Light blue | Application database, shared API clients and persistence layer | `CONTAINER`, `CONTAINER INSTANCE` or `COMPONENT` |
| Light amber | Optional or configuration-dependent parts | `OPTIONAL …`, or `F9 candidate extension` |
| Grey | Outside the boundary of the current diagram | `EXTERNAL …`, `DELIVERY SYSTEM`, `ARTIFACT STORE` |

A cylinder is a data store. A large outlined box is a system, container or deployment boundary.

## 1. System context — C4 Level 1

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

```mermaid
flowchart LR
    Guest["PERSON<br/>Guest / Customer<br/>Find and book restaurants"]
    Staff["PERSON<br/>Restaurant partner staff<br/>Manage owned restaurants"]
    Admin["PERSON<br/>Administrator<br/>Moderate and audit records"]
    DV["SOFTWARE SYSTEM<br/>DineVina<br/>Restaurant booking platform"]
    Mail["EXTERNAL SYSTEM<br/>Gmail SMTP<br/>Account and reservation emails"]
    AI["EXTERNAL SYSTEM<br/>AI provider / Gemini<br/>Optional explanation and guide embeddings"]
    Guest -->|Browses and uses customer workflows| DV
    Staff -->|Operates restaurant workflows| DV
    Admin -->|Moderates and audits| DV
    DV -.->|Sends configured email| Mail
    DV -.->|Requests inference or embeddings| AI
    classDef person fill:#164e63,color:#fff,stroke:#164e63
    classDef system fill:#0f766e,color:#fff,stroke:#0f766e
    classDef external fill:#e5e7eb,color:#1f2937,stroke:#64748b
    class Guest,Staff,Admin person
    class DV system
    class Mail,AI external
```

DineVina serves three user roles. Public discovery (F3), published menus (F4) and active promotions (F8) are available to guests; protected workflows require the appropriate authenticated role (F1). Partner access is restricted to assigned restaurants. Email and AI providers support specific workflows when configured.

## 2. Containers — C4 Level 2

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

```mermaid
flowchart LR
    subgraph People["People"]
        direction TB
        Customer["Customer"]
        Partner["Partner staff"]
        Admin["Administrator"]
    end
    subgraph DineVina["DineVina software system"]
        direction LR
        subgraph Portals["Browser applications — independently built React / TypeScript / Vite SPAs"]
            direction TB
            Web["CONTAINER<br/>Customer portal<br/>apps/web<br/>Search, booking, events, AI"]
            Staff["CONTAINER<br/>Partner portal<br/>apps/partner<br/>Venue, menu, booking, promotion"]
            Mod["CONTAINER<br/>Admin portal<br/>apps/admin<br/>Moderation and support"]
        end
        API["CONTAINER<br/>FastAPI backend<br/>Python / SQLAlchemy<br/>REST API, auth and business rules"]
        DB[("CONTAINER<br/>Application database<br/>PostgreSQL 17<br/>Users, venue data, workflow records")]
        Worker["OPTIONAL CONTAINER<br/>Cancellation email worker<br/>Python process"]
        Index[("OPTIONAL DATA STORE<br/>LanceDB guide index<br/>Read-only local artifact")]
    end
    SMTP["EXTERNAL<br/>Gmail SMTP"]
    AI["EXTERNAL<br/>Gemini / configured AI provider"]
    Customer -->|Uses| Web
    Partner -->|Uses| Staff
    Admin -->|Uses| Mod
    Web -->|HTTPS JSON via Nginx| API
    Staff -->|HTTPS JSON via Nginx| API
    Mod -->|HTTPS JSON via Nginx| API
    API -->|SQLAlchemy / SQL| DB
    API -.->|Account email| SMTP
    API -.->|Explanation / embeddings| AI
    API -.->|Retrieves guides| Index
    Worker -.->|Reads outbox / updates delivery| DB
    Worker -.->|Sends cancellation notice| SMTP
    classDef person fill:#164e63,color:#fff,stroke:#164e63
    classDef container fill:#0f766e,color:#fff,stroke:#0f766e
    classDef data fill:#dbeafe,color:#1e3a8a,stroke:#3b82f6
    classDef optional fill:#fef3c7,color:#713f12,stroke:#d97706
    classDef external fill:#e5e7eb,color:#1f2937,stroke:#64748b
    class Customer,Partner,Admin person
    class Web,Staff,Mod,API container
    class DB data
    class Worker,Index optional
    class SMTP,AI external
    style DineVina fill:#f8fafc,stroke:#94a3b8
    style Portals fill:#ecfdf5,stroke:#99d5c6
```

- All three portal bundles import `packages/shared`, a build-time library of UI, types, constants and typed API clients. It is compiled into each application and has no independently deployed process.
- FastAPI implements a modular monolith with one application database. The browser never queries PostgreSQL directly. The optional email worker runs as a separate process using the same database outbox; it is not a second application API.
- Recommendation ranking uses current approved venue and availability data. LLM explanation failure falls back to deterministic text. Guide retrieval is a separate implemented endpoint that requires a configured embedding key and compatible local index; a restaurant catalog prototype and OCR are not runtime dependencies.

## 3. Customer portal components — C4 Level 3

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

```mermaid
flowchart LR
    U["PERSON<br/>Guest or authenticated customer"]
    subgraph Customer["CONTAINER: apps/web — React browser application"]
        App["COMPONENT<br/>App / SiteHeader<br/>Navigation, criteria and session state"]
        subgraph Views["Customer feature views"]
            direction TB
            Discovery["F3 / F4 / F8<br/>DiscoveryFilters / VenueCard<br/>VenueDetailPage / offers"]
            Booking["F5<br/>BookingFlow / BookingModal<br/>Availability and table reservation"]
            Events["F6<br/>EventBookingModal<br/>Event inquiry form"]
            Workspace["F5 / F6<br/>WorkspaceModal<br/>CustomerReservations, CustomerEvents"]
            Assist["F9<br/>RecommenderModal<br/>RecommenderResults"]
        end
        Account["F1<br/>AccountModal / CustomerLoginPage<br/>Profile / verify / reset"]
        Client["COMPONENT<br/>Shared API clients<br/>Auth / reservation / event<br/>promotion / recommendation"]
        App --> Discovery
        App --> Booking
        App --> Events
        App --> Workspace
        App --> Assist
        App --> Account
        Discovery --> Client
        Booking --> Client
        Events --> Client
        Workspace --> Client
        Account --> Client
        Assist --> Client
        Assist -.->|Recommended date / time / party size| Booking
    end
    API["EXTERNAL CONTAINER<br/>FastAPI REST API"]
    U --> App
    Client -->|JSON requests with credentials| API
    classDef person fill:#164e63,color:#fff,stroke:#164e63
    classDef component fill:#d1fae5,color:#064e3b,stroke:#14b8a6
    classDef shared fill:#dbeafe,color:#1e3a8a,stroke:#3b82f6
    classDef external fill:#e5e7eb,color:#1f2937,stroke:#64748b
    class U person
    class App,Discovery,Booking,Events,Workspace,Assist,Account component
    class Client shared
    class API external
    style Customer fill:#f8fafc,stroke:#94a3b8
    style Views fill:#fff,stroke:#cbd5e1
```

The customer SPA loads public venue/filter data from `/api/venues` and `/api/venues/filters`. It loads approved-menu details and active offers from venue and promotion endpoints (`LivePromotionsSection`). Restaurant details open as a page at `/nha-hang/:id` (`VenueDetailPage`, `venueRoute.ts`). Booking and event requests are persisted by the backend; workspace views display server-returned statuses and history. F9 preserves search criteria when handing off to F5 or returning to F3. Account views use server-backed sessions rather than local role switching.

## 4. Partner portal components — C4 Level 3

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

```mermaid
flowchart LR
    U["PERSON<br/>Authenticated partner staff"]
    subgraph Partner["CONTAINER: apps/partner — React browser application"]
        App["COMPONENT<br/>App / PartnerAuthPage<br/>Session restoration, owned-venue scope and tabs"]
        subgraph Views["Partner operating views"]
            direction TB
            Venue["F2<br/>PartnerOnboarding<br/>Venue profile / submit"]
            Menu["F4<br/>PartnerMenu<br/>Menu editing"]
            Reservations["F5<br/>PartnerReservations<br/>Reservation decisions"]
            Events["F6<br/>PartnerEvents / PartnerEventDetail<br/>Proposals / confirm"]
            Dashboard["F7<br/>PartnerF7Panel<br/>Hours / slots / dashboard"]
            Promo["F8<br/>PartnerPromotions<br/>Draft / revision / submit"]
        end
        Client["COMPONENT<br/>Shared API clients<br/>Auth / venue / menu<br/>reservation / event / F7 / promotion"]
        App --> Venue
        App --> Menu
        App --> Reservations
        App --> Events
        App --> Dashboard
        App --> Promo
        App --> Client
        Venue --> Client
        Menu --> Client
        Reservations --> Client
        Events --> Client
        Dashboard --> Client
        Promo --> Client
    end
    API["EXTERNAL CONTAINER<br/>FastAPI REST API"]
    U --> App
    Client -->|Authenticated JSON| API
    classDef person fill:#164e63,color:#fff,stroke:#164e63
    classDef component fill:#d1fae5,color:#064e3b,stroke:#14b8a6
    classDef shared fill:#dbeafe,color:#1e3a8a,stroke:#3b82f6
    classDef external fill:#e5e7eb,color:#1f2937,stroke:#64748b
    class U person
    class App,Venue,Menu,Reservations,Events,Dashboard,Promo component
    class Client shared
    class API external
    style Partner fill:#f8fafc,stroke:#94a3b8
    style Views fill:#fff,stroke:#cbd5e1
```

The UI sends actions to `/api/partner/*`. Server authorization checks ownership through database memberships for every protected operation. F7 availability and F5/F6 capacity changes use the same backend inventory. The proposal form displays the lowest remaining capacity across selected slots; the backend checks each slot at proposal and confirmation time. F8 revisions and moderation decisions are retrieved from the API.

## 5. Administrator portal components — C4 Level 3

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

```mermaid
flowchart LR
    U["PERSON<br/>Authenticated administrator"]
    subgraph Admin["CONTAINER: apps/admin — React browser application"]
        App["COMPONENT<br/>App / AdminSignInPage<br/>Session, role and tab navigation"]
        subgraph Views["Administration views"]
            direction TB
            Venues["F2<br/>AdminVenues / AdminVenueDetail<br/>Approve / return / suspend"]
            Promos["F8<br/>AdminPromotions / AdminPromotionDetail<br/>Approve / reject / suspend"]
            Res["F5<br/>AdminReservations / AdminAuditDetail<br/>Search / audit history"]
            Event["F6<br/>AdminEvents<br/>Audit / cancellation decision"]
        end
        Client["COMPONENT<br/>Shared API clients<br/>Auth / venue / promotion<br/>reservation / event"]
        App --> Venues
        App --> Promos
        App --> Res
        App --> Event
        App --> Client
        Venues --> Client
        Promos --> Client
        Res --> Client
        Event --> Client
    end
    API["EXTERNAL CONTAINER<br/>FastAPI REST API"]
    U --> App
    Client -->|Authenticated JSON| API
    classDef person fill:#164e63,color:#fff,stroke:#164e63
    classDef component fill:#d1fae5,color:#064e3b,stroke:#14b8a6
    classDef shared fill:#dbeafe,color:#1e3a8a,stroke:#3b82f6
    classDef external fill:#e5e7eb,color:#1f2937,stroke:#64748b
    class U person
    class App,Venues,Promos,Res,Event component
    class Client shared
    class API external
    style Admin fill:#f8fafc,stroke:#94a3b8
    style Views fill:#fff,stroke:#cbd5e1
```

The admin portal calls `/api/admin/*` with the administrator session. Venue and promotion moderation include reasons and audit records. The reservation view is a support/audit workflow; the event view also supports cancellation decisions within the F6 state machine.

## 6. Backend components — C4 Level 3

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

```mermaid
flowchart LR
    Clients["EXTERNAL CONTAINERS<br/>Customer, partner and admin portals"]
    subgraph Backend["CONTAINER: FastAPI application — backend/app"]
        Entry["COMPONENT<br/>HTTP routes / Pydantic contracts<br/>main.py / event_service.py<br/>rag_service.py / schemas.py"]
        Security["F1 / SECURITY<br/>security.py / auth.py<br/>auth_service / email_verification"]
        subgraph Domain["Domain modules"]
            direction TB
            Catalog["F2 / F3 / F4 / F8<br/>onboarding / discovery routes<br/>filter taxonomy / menu / promotions"]
            Inventory["F5 / F6 / F7<br/>reservations / events<br/>capacity / availability"]
            Assist["F9<br/>recommendation_service<br/>Grounded ranking and fallback"]
            Guides["F9 candidate extension<br/>rag_service<br/>Public guide retrieval"]
        end
        Data["COMPONENT<br/>SQLAlchemy persistence<br/>database.py / models.py<br/>versioned migrations"]
        Entry -->|Portal and actor checks| Security
        Entry --> Catalog
        Entry --> Inventory
        Entry --> Assist
        Entry --> Guides
        Security -->|Accounts and memberships| Data
        Catalog -->|Approved data and revisions| Data
        Inventory -->|Reservations, allocations, status history| Data
        Assist -->|Current approved data| Data
        Assist -->|Live availability and F6 holds| Inventory
    end
    DB[("EXTERNAL CONTAINER<br/>PostgreSQL 17")]
    SMTP["EXTERNAL SYSTEM<br/>Gmail SMTP"]
    AI["EXTERNAL SYSTEM<br/>Configured LLM / Gemini"]
    Index[("OPTIONAL STORE<br/>LanceDB guide index")]
    Clients -->|HTTP / JSON| Entry
    Data -->|SQL| DB
    Security -.->|Account email| SMTP
    Assist -.->|Optional explanation| AI
    Guides -.->|Query embedding| AI
    Guides -.->|Read retrieved guide chunks| Index
    classDef component fill:#d1fae5,color:#064e3b,stroke:#14b8a6
    classDef shared fill:#dbeafe,color:#1e3a8a,stroke:#3b82f6
    classDef optional fill:#fef3c7,color:#713f12,stroke:#d97706
    classDef external fill:#e5e7eb,color:#1f2937,stroke:#64748b
    class Entry,Security,Catalog,Inventory,Assist component
    class Data shared
    class Guides,Index optional
    class Clients,DB,SMTP,AI external
    style Backend fill:#f8fafc,stroke:#94a3b8
    style Domain fill:#fff,stroke:#cbd5e1
```

The API verifies signed sessions and role/venue permissions. Catalog modules comprise `onboarding_service.py`, discovery routes in `main.py`, `filter_taxonomy.py`, `menu_service.py` and `promotions_service.py`; inventory modules comprise `reservations_service.py`, `event_service.py`, `event_capacity.py` and `availability_service.py`. Domain modules share a SQLAlchemy persistence layer and versioned PostgreSQL migrations. F2/F4/F8 moderation and published data are visible through F3 only when valid. F5 reservations and F6 event allocations use F7 slot availability; transactions acquire locks in the documented order before writing reservations or confirmed event allocations. The cancellation worker consumes the persisted email outbox separately; F1 email delivery uses SMTP when configured. Guide retrieval returns sourced public guide excerpts and is configuration-dependent.

## 7. Deployment view — production topology

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

```mermaid
flowchart LR
    Browser["USER DEVICE<br/>Customer / Partner / Admin browser"]
    subgraph GCP["DEPLOYMENT NODE: Google Cloud VM"]
        Nginx["INFRASTRUCTURE NODE<br/>Nginx + TLS<br/>DuckDNS role domains"]
        Static["DEPLOYED ARTIFACTS<br/>Three Vite / React static bundles"]
        Pg[("CONTAINER INSTANCE<br/>PostgreSQL 17<br/>Localhost listener")]
        Ssh["INFRASTRUCTURE NODE<br/>SSH server<br/>Database tunnel endpoint"]
        Nginx -->|Serves matching portal assets| Static
        Ssh -->|Local PostgreSQL connection| Pg
    end
    subgraph AWS["DEPLOYMENT NODE: AWS EC2"]
        API["CONTAINER INSTANCE<br/>FastAPI / Uvicorn<br/>Docker image from GHCR"]
        Tunnel["INFRASTRUCTURE NODE<br/>SSH tunnel container<br/>Internal Docker network"]
        Worker["OPTIONAL INSTANCE<br/>Cancellation email worker"]
        RAG[("OPTIONAL STORE<br/>LanceDB local volume")]
        API -->|SQL via tunnel| Tunnel
        Worker -.->|Outbox SQL via tunnel| Tunnel
        API -.->|Guide retrieval| RAG
    end
    Github["DELIVERY SYSTEM<br/>GitHub Actions / GHCR"]
    SMTP["EXTERNAL<br/>Gmail SMTP"]
    AI["EXTERNAL<br/>Gemini / optional LLM provider"]
    HF["ARTIFACT STORE<br/>Hugging Face dataset<br/>Reviewed guide index snapshots"]
    Browser -->|HTTPS, same-origin /api| Nginx
    Nginx -->|HTTP API proxy| API
    Tunnel -->|SSH encrypted forwarding| Ssh
    Github -->|Build and deploy portal bundles| Static
    Github -->|Publish image and roll out| API
    API -.->|Account email| SMTP
    Worker -.->|Cancellation email| SMTP
    API -.->|HTTPS when configured| AI
    HF -.->|Controlled index import| RAG
    classDef person fill:#164e63,color:#fff,stroke:#164e63
    classDef container fill:#0f766e,color:#fff,stroke:#0f766e
    classDef data fill:#dbeafe,color:#1e3a8a,stroke:#3b82f6
    classDef optional fill:#fef3c7,color:#713f12,stroke:#d97706
    classDef external fill:#e5e7eb,color:#1f2937,stroke:#64748b
    class Browser person
    class API,Static,Nginx,Ssh,Tunnel container
    class Pg data
    class Worker,RAG optional
    class Github,SMTP,AI,HF external
    style GCP fill:#f8fafc,stroke:#94a3b8
    style AWS fill:#f8fafc,stroke:#94a3b8
```

| Portal | Public domain | Workspace |
| --- | --- | --- |
| Customer | `dinevina.duckdns.org` | `apps/web` |
| Partner | `dinevina-partner.duckdns.org` | `apps/partner` |
| Admin | `dinevina-admin.duckdns.org` | `apps/admin` |

The documented hosting configuration serves each portal from GCP Nginx and proxies `/api/` to the API on EC2. The database lives on GCP and is accessed through an SSH tunnel on the EC2 backend network. This deployment view records the configured topology and deployment documentation; optional SMTP and RAG components require their own runtime configuration. Supabase remains isolated from application runtime, and the old Vercel fallback does not serve the current three-portal architecture. See open reliability issue [#67](https://github.com/DineVina/DineVina/issues/67) for remaining availability dependencies.

## 8. Implementation traceability and demo explanation

Performed by: Võ Mỹ Ngọc | Reviewed by: Pending team review | Edited by: Võ Mỹ Ngọc

| Group | Implementation evidence |
| --- | --- |
| F1 accounts and roles | [F1 auth documentation](f1-account-auth.md), [authentication ADR](adr/0005-f1-real-authentication-and-venue-memberships.md) |
| F2 profiles and moderation | [Onboarding](f2-venue-onboarding.md), `backend/app/onboarding_service.py` |
| F3 discovery | [F3 spec](../src/specs/002-f3-venue-discovery/spec.md), [UC-C04 tests](test-cases/f3-venue-discovery.md) |
| F4 menus | [Menu management](f4-menu-management.md), `backend/app/menu_service.py` |
| F5 reservation lifecycle | [Reservation concurrency](f5-reservation-concurrency-and-lifecycle.md), `backend/app/reservations_service.py` |
| F6 event requests | [F6 guide](f6-event-inquiry-guide.md), [Event allocations ADR](adr/0006-f6-event-inquiries-and-slot-allocations.md) |
| F7 availability | [Availability invariants](f7-availability-and-dashboard-invariants.md), `backend/app/availability_service.py` |
| F8 promotions | [F8 guide](f8-promotions.md), [F8 test cases](test-cases/f8-promotions.md) |
| F9 intelligent assistance | [Recommendation guide](f9-recommendations.md), [RAG/OCR status](f9-rag-ocr.md) |
| Deployment | [Portal hosting](../deployment/gcp-frontend/README.md), [GCP database](../deployment/gcp-database.md), [backend compose](../deployment/compose.prod.yaml) |

**Technical overview for the PA5 demo:** DineVina is implemented as three independently built React portals backed by one modular FastAPI application. The same PostgreSQL database enforces consistent moderation, booking and capacity state. PostgreSQL-backed accounts, signed sessions, role checks and membership-based authorization protect operations. The F8 demonstration illustrates that architecture: partner submission writes a pending revision; administrator approval changes the published revision while preserving audit history; the customer portal then retrieves only the approved active promotion. F9 uses current approved venue data and live capacity for ranking, with optional grounded explanations and a deterministic fallback. The team uses Spec Kit to connect each feature specification, implementation plan and tasks to backend and Playwright tests. All five CI checks passed on [PR #213](https://github.com/DineVina/DineVina/pull/213), the latest change included in this baseline.
