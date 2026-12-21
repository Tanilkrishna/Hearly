# Hearly — Stage 0 Closure Review
**Decision:** CONDITIONAL GO to engineering foundation; NO GO to public/real-data pilot until hard gates verified.
**Baseline:** HEARLY_MASTER_SPECIFICATION.md v1.0 (proposed, awaiting explicit approval). This review is based on the discussion, not a source-code audit.

## Workstream reconciliation
| Stage | Draft delivered | Closure disposition |
|---|---|---|
| S0.1 Market | competitor research, cost, evidence, interviews and pilot | Desktop research done; interviews, real demand/payment validation pending |
| S0.2 Stakeholders | customer, owner, staff, ops requirements | Consolidated; staff UI deferred |
| S0.3 Functional | 14 core modules | Consolidated into F01–F14 with acceptance |
| S0.4 Data | logical dictionary, lifecycle, indexes | Reconciled in Section 6; physical schema awaiting implementation |
| S0.5 AI/audio | capability research, candidate providers, dataset and gates | No practical benchmark performed |
| S0.6 Quality | workload, performance, security, availability and tests | Proposed targets, no test evidence |
| S0.7 Governance | phased DPDP/CERT-In planning, data retention and consent | Legal review and vendor contract/endpoint approvals required |
| S0.8 Architecture | modular monolith, API, workers, deployment | Proposed; dependencies and local builds not selected/tested |
| S0.9 Scope | pilot scope, roadmap, gates | Consolidated; approval required before freeze |

## Changes and conflicts resolved
| Earlier ambiguity | Governing v1.0 decision |
|---|---|
| 5-second recording vs max 30s | Encourage short input without cutting off customers; hard upper limit 30s validated server side |
| Voice-only vs inclusive feedback | Voice-first with text and rating alternatives |
| Earlier 7–14 day estimate vs full privacy/testing | 18–29 working days excluding external delays; no guaranteed delivery date |
| P1 correction/complaint/dashboard/export potentially deferred | Basic critical versions P0 because pilot must show business value, correct AI and test rights; advanced versions deferred |
| Multiple business settings language fields | Single authoritative preferred language |
| One location now vs multi-branch architecture | Single active location enforced for pilot, relations designed for eventual growth |
| Short-lived session linked to historical feedback | Credential expiration distinct from minimal noncredential mapping, retention and cohort aggregation |
| Session page visits vs response rates | Track invitations and experiment arm; unavailable if no reliable denominator |
| Original vs generated content | Separate immutable revisions with explicit active reference and human correction provenance |
| Complaint changes vs AI reruns | Owner operational state never overwritten by model |
| Upload success vs submission success | Confirm after database transaction; orphan cleanup reconciles object store |
| Direct upload vs server-mediated | Bounded server-mediated initial choice; direct uploads only after measurement |
| Job delivery vs provider exactly-once claims | At-least-once external execution, fenced conditional result commit, per-attempt cost tracking |
| Deletion vs delayed AI and backups | Generation fence, block processing, retention exceptions, restore reconciliation |
| 30-day audio and logs vs statutory obligations | Ordinary audio 30d proposed only; security logs design 365d; legal review of applicable holds and DPDP rule 8(3) |
| Unauthenticated feedback vs truly anonymous | No account required but content potentially identifying |
| Short reference vs secure retrieval | Separate cryptographic private capability; no guessing by reference |
| 23 logical tables vs changes | No fixed count; normalize final schema around responsibilities and constraints |
| Sarvam selected vs benchmarks pending | Primary candidate only; compare and contract-review before final provider choice |
| Prior hosted Whisper proposal vs current guidance | Use supported model versions; gpt-transcribe comparison based on earlier research, reverify |
| Pilot budget vs pricing | ₹2,000/month illustrative envelope; provider/hosting quotes and actual unit costs outstanding |
| Baseline release vs validated commercial product | Separate engineering and market gates; billing after evidence |

## Outstanding decision register
| ID | Decision/evidence | Deadline | Blocking |
|---|---|---|---|
| O1 | Confirm v1.0 scope and name as working name | Before S1.1 freeze | Foundation approval |
| O2 | Select supported runtime/dependencies/auth library; test integration and session model | S1.1–S1.2 | Foundation/auth |
| O3 | Real Android/iOS recording validation and parser bounds | S1.4 | Pilot |
| O4 | Consented 180-clip benchmark, provider selection, actual expense | S1.5 | Pilot |
| O5 | Validate legal roles, notices, adult-only pilot, retention, provider contracts/data regions | Before any real customer processing | Real data |
| O6 | Recruit and interview prospective businesses, select pilot cohort and experiment assignment | Before S2 | Pilot recruitment |
| O7 | Domain/trademark clearance | Before public branding | Public launch |
| O8 | Choose hosting/storage, backup/RPO and actual budget | Before deployment | Pilot |
| O9 | Validate security, privacy requests, failure recovery, workload, accessibility, CI | S1.7–S1.8 | Pilot |
| O10 | Demonstrate adoption, actionable feedback, renewal willingness, economics | S2–S3 | Commercial release |

## Stage 0 gate
- PASS (draft evidence): all nine workstreams accounted for in consolidated specification; key contradictions resolved; scope and deferred backlog defined; implementation and verification sequence defined.
- PENDING: user approval of baseline, final physical schema, supported dependency/provider choices, device/AI benchmarks, actual legal review, brand clearance, real business interviews.
- NOT RUN: implementation tests, migrations, deployment, end-to-end, load, security and recovery tests.
- NO CLAIM: market validation, compliance certification, provider quality or commercial readiness.

## Authorization and next action
Proceed with S1.1 only after accepting the proposed baseline (or recording changes). The foundation may be built and tested using isolated synthetic/consented test fixtures; no production customer onboarding, provider transfers of customer data or public launch until required gates close. Each future stage reports actual files, commands, outcomes, limitations and requirement traceability; no fabricated test results. If running locally, stop and report blocked dependency/network/API access instead of substituting fake production functionality.
