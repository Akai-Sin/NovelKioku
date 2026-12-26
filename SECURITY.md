# Security Policy

NovelKioku is open-source software for a private library of Vietnamese web novel translations. Public source code does not mean public library data.

## Supported development scope

NovelKioku is in active pre-release development. Security review targets the current main branch. There is no officially supported production release or guaranteed maintenance period yet. See [project status](PROJECT_STATUS.md) for verified milestones and remaining readiness gates.

The development preview uses synthetic content. Isolated testing is not production security certification. Do not use the project with real library data until its hosted authorization, encryption, private storage and independent recovery requirements have been verified.

## Reporting a vulnerability

Please report suspected vulnerabilities privately. Use the repository's [Security Advisories page](https://github.com/Akai-Sin/NovelKioku/security/advisories) and select **Report a vulnerability** if private vulnerability reporting is available. If that option is unavailable, request a private reporting channel from the repository maintainer through an established contact, without disclosing vulnerability details publicly.

Do not open a public issue, pull request, discussion or paste containing a suspected vulnerability, credentials, private translations, personal data or exploit material. Never send live tokens, encryption keys, database passwords or actual library contents in a report.

A useful private report contains:

- The affected component and tested commit or version.
- A concise description of the expected and observed behavior.
- Minimal reproduction steps using only synthetic data in a local, authorized environment.
- The potential impact, prerequisites and suggested mitigation, if known.
- Sanitized supporting evidence with sensitive values removed.

Test only systems and accounts you own or have explicit permission to test. Do not access other users' data, disrupt services, attempt destructive operations, or incur provider charges. Stop testing if you encounter actual private information.

The maintainer will assess reports, prioritize remediation and coordinate appropriate disclosure. No fixed response or remediation deadline, bounty or authorization to test live services is promised by this policy. Please avoid publishing actionable details before a remediation and disclosure plan has been agreed.

## Security and privacy commitments

- Vietnamese translations only; Japanese originals and bilingual chapter bodies must not be retained.
- Server-side admission and least-privilege data access; no client-selected owner or storage credentials.
- Private object storage, authenticated encryption and immutable revision integrity.
- Independent, verified recovery before enabling real data or new persistent entities.
- No secrets or private content in public source, CI logs, artifacts, caches or previews.
- Frozen dependencies, reviewed pinned CI actions, strict TypeScript and security regression checks.

See the [security overview](docs/policies/security-overview.md), [engineering rules](AGENTS.md), [testing guide](TESTING.md) and [readiness matrix](docs/phases/04-security/phase-04-readiness.md) for the actual boundaries and verification process. Report security issues through the private reporting route above, not through the ordinary development workflow.
