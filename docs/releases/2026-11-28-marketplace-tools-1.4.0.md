# Nota de atualização: marketplace-tools 1.4.0

Data: 2026-11-28. Sobre a 1.3.0. Entrega o item **D2a** do entregável **E50** do roadmap pós-2.6.0 (`REQ-015`, issue #29).

## O que muda

- **Validação de `commands/` e caminhos customizados no `lint-plugin.mjs` (E50, #29, DEC-013, DEC-024):** o validador passa a emitir `FAIL` (com referência à #29) quando o plugin possui pasta `commands/` ou declara as chaves `commands` ou `skills` no `plugin.json`, até que a checagem completa de `allowed-tools` em commands exista.
- As chaves `agents`, `hooks` e `mcpServers` permanecem fora desse disparo (`DEC-024`).

## Como atualizar

```bash
claude plugin marketplace update claude-play
claude plugin update marketplace-tools@claude-play
```

Depois rode `/reload-plugins` e confira a versão `1.4.0` no cache do marketplace.

## Se algo quebrar

Prefira corrigir adiante numa `1.4.x`. Em último caso, existe a branch `volta/marketplace-tools-1.4.1` com o conteúdo da 1.3.0 (decisão explícita do dono).
