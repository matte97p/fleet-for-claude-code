# Changelog

## 0.1.0

**Breaking: Fleet now needs an Anthropic API key.**

- Fleet authenticates only with API-based methods: an Anthropic API key, an API gateway
  token, or Amazon Bedrock / Google Vertex AI / Microsoft Foundry. Anthropic does not allow
  third-party tools built on the Agent SDK to offer claude.ai login, so Fleet no longer uses
  a Claude subscription.
- New command **Fleet: Set Anthropic API Key**: the key is kept in VS Code's secret storage.
- Without API auth a chat does not start and Fleet explains how to set a key.
- Usage is billed to your API account, per token. Set a spend limit on the key in the
  Anthropic Console before running many sessions in parallel.
- Renamed to **Fleet, powered by Claude**. The extension id (`matte97p.claude-fleet`) does
  not change, so existing installs update in place.
