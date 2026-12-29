# Phase 7 — Commercial readiness checklist

Scope: public website and commercial disclosures. No course changes, billing activation, vendor configuration, account migrations or production signoff.

## Implemented in this pass

- Dedicated /faq, reusing the approved homepage questions; /image-credits serves the existing credit register directly.
- Contact page links to support resources and renders the configured address only when CONTACT_EMAIL is supplied at build time.
- Script-free branded 404 for HTML browser navigation; correct HTTP status and HEAD behavior. Missing assets and API routes retain non-HTML responses. Health and authorization behavior are unchanged.
- Canonical and social metadata for the public page manifest; sitemap uses PUBLIC_ORIGIN, never an untrusted Host header. FAQ and image credits join it automatically. Private/session and lesson-fragment routes emit noindex; robots discourages API crawling. Indexing directives are not authorization.
- Existing accessibility settings remain in the storefront; browser checks cover help pages and the 404.

## Before accepting real payments

1. Confirm the legal seller (proposed Mejor Tech LLC), 9 Diamonds trade name, support/privacy email, business address, and applicable jurisdiction. Configure the existing CONTACT_EMAIL and PUBLIC_ORIGIN values with the verified address and final site origin.
2. Approve [terms](terms-of-service-draft.md), [privacy notice](privacy-notice-draft.md), and [refund policy](refund-policy-draft.md). Confirm actual data processing, vendor and cookie inventory, retention, access durations, refund rules, and applicable customer rights. These are internal drafts, never public URLs or sitemap entries.
3. Publish the approved pages, link them in the footer and show applicable terms, price, access duration and refund conditions at the relevant registration or checkout decision point. Keep effective dates/versions and appropriate assent evidence. Review on desktop and mobile. Do not activate commercial payment merely because drafts exist.
4. Verify the monitored support workflow, actual domain/canonical URLs, mobile and desktop browser accessibility, live checkout and delivery, recovery and refund reconciliation. Complete existing commercial release evidence only with actual verification.

General review references: [FTC, Protecting Personal Information: A Guide for Business](https://www.ftc.gov/business-guidance/resources/protecting-personal-information-guide-business) for data inventory, retention and safeguards; [FTC, .com Disclosures](https://www.ftc.gov/system/files/documents/plain-language/bus41-dot-com-disclosures-information-about-online-advertising.pdf) for presenting important limitations before purchase. These are review references, not a determination of legal compliance. Obtain jurisdiction-appropriate review before adoption.
