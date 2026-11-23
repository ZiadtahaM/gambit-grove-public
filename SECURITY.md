# Security policy

Gambit Grove is under active development and has **not** completed a production security review.

Please avoid posting exploitable vulnerabilities, API keys, access tokens, or private user information in public issues. Contact the repository maintainer privately through an appropriate channel agreed with them.

## Known review priorities (not an exhaustive audit)

- Tutor chat session ownership and authorization
- Rate limits and cost controls for LLM, transcription, and speech endpoints
- Audio upload limits and safe error responses
- Authentication and access control for social and room features
- WebSocket access and information exposure
- Environment variable and Git history secret scanning
- CORS configuration and production deployment settings

Do not use real credentials or sensitive personal information in test fixtures.
