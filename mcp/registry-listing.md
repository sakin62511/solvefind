# Official MCP Registry listing — ready-to-submit draft (P2-16 §6)

Status: DRAFT ONLY. Do not submit until the Worker is deployed and the
real `workers.dev` URL is known (the registry entry points at the live
endpoint; an entry pointing at a dead URL gets moderated out).

## The listing (`mcp/server.json` — already written, URL placeholder only)

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "io.github.sakin62511/solvefind-mcp",
  "description": "Read-only search over SolveFind's verified-alive tools. No key. No writes.",
  "version": "1.0.0",
  "remotes": [
    { "type": "streamable-http", "url": "https://solvefind-mcp.REPLACE-WITH-REAL-SUBDOMAIN.workers.dev/mcp" }
  ],
  "repository": { "url": "https://github.com/sakin62511/solvefind", "source": "github" }
}
```

- `name` is the GitHub namespace: `io.github.sakin62511/solvefind-mcp`
  (ownership is proved by his GitHub login, no package needed — this is
  a remote-only server, so there is no `packages` entry and no `mcpName`
  marker to add anywhere).
- `description` is 74 characters (registry limit is 100).
- `version` `1.0.0` — versions are immutable per publication; bump it
  for any later re-publish.

## Submission steps (needs his GitHub login tap)

```sh
cd ~/workspace/solvefind/mcp
# 1. Put the real deployed URL in server.json (replace
#    REPLACE-WITH-REAL-SUBDOMAIN). Then validate:
mcp-publisher validate
# 2. Owner's tap: prove the namespace with his GitHub account
mcp-publisher login github
# 3. Publish
mcp-publisher publish
# 4. Confirm it is listed:
curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sakin62511"
```

Install the CLI first if it is not on the machine:
`brew install mcp-publisher`, or download the binary from
`https://github.com/modelcontextprotocol/registry/releases/latest`.
No payment, no key, no paid account at any step.

## Listing copy (what the registry shows)

- Name: `io.github.sakin62511/solvefind-mcp`
- One line: "Read-only search over SolveFind's verified-alive tools. No
  key. No writes."
- Endpoint: the deployed `…/mcp` URL (Streamable HTTP).
- Tools: `search_tools`, `get_tool`, `list_categories`,
  `get_verified_five` — search and read only.

## Pre-submit checklist

- [ ] Worker deployed and `/health` returns `{"ok":true,"verified":733}`
- [ ] Live `POST /mcp` Excel probe returns the same Verified-5 as the website
- [ ] Real workers.dev URL in `mcp/server.json` (placeholder replaced)
- [ ] `mcp-publisher validate` passes
- [ ] Owner present for `mcp-publisher login github`
