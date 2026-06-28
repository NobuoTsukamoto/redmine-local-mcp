# Security Policy

## Supported Versions

This project is currently pre-1.0. Security fixes are applied to the latest main branch.

## Reporting a Vulnerability

Do not create a public issue for suspected credential leaks or exploitable behavior.

If this repository is published under an organization, use that organization's private vulnerability reporting channel. Otherwise, contact the repository owner privately and include:

- A short description of the issue
- Steps to reproduce, when applicable
- The affected Redmine permissions or MCP tool
- Whether a real API key or private Redmine URL may have been exposed

## Operational Notes

- Use a dedicated Redmine API key with the smallest practical permissions.
- Keep `REDMINE_ENABLE_WRITE=false` unless write tools are intentionally needed.
- Never commit `.env` or machine-specific MCP client configuration containing secrets.
