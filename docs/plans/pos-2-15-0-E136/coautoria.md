# E136 -- pesquisa da chave de coautoria

includeCoAuthoredBy vale

Data da consulta: 2026-12-07

Página consultada: https://code.claude.com/docs/en/settings

Essa página já não traz a tabela de chaves; ela aponta para a referência: "To look up a specific key, go to [All settings](https://code.claude.com/docs/en/settings-reference.md), which lists every key with the file you set it in, its default, and an example."

Fonte da chave: https://code.claude.com/docs/en/settings-reference (lida em `settings-reference.md`, seção "Git and attribution").

Trechos citados:

- Índice: "| [`includeCoAuthoredBy`](#includecoauthoredby) | Deprecated; use `attribution` to hide or change commit and PR attribution | Git and attribution | Any file |"
- "Deprecated since v2.0.62, when [`attribution`](#attribution) replaced it. Claude Code still reads it, but new configurations should set `attribution`."
- "Claude Code still honors `includeCoAuthoredBy: false` from settings files that predate `attribution`, but ignores it once you set `attribution.commit` or `attribution.pr`."
- "`false`: Claude Code omits both the commit trailer and the pull request attribution text, unless `attribution` sets `commit` or `pr`, in which case the [`attribution`](#attribution) rules apply"

## Precedência

`attribution` prevalece sobre `includeCoAuthoredBy`: "Once you set `commit` or `pr`, Claude Code ignores the deprecated `includeCoAuthoredBy` setting and uses its default text for whichever of the two you left unset."

## Diferenças em relação ao preflight (para o dono)

- A página também ignora `includeCoAuthoredBy` quando só `attribution.pr` está definido (o commit fica com o texto padrão). A regra R1 da spec olha só `attribution.commit`, e o preflight segue R1: com `attribution.pr` definido, sem `attribution.commit` e com `includeCoAuthoredBy: false`, ele devolve `trailerDisabled: true`, enquanto o Claude Code poria o trailer padrão.
- A página aceita `attribution: false` (desde a v2.1.281) para desligar tudo: "To turn off the commit trailer, pull request text, and session link that Claude Code adds, set `attribution` to `false`." O preflight não lê essa forma, nem antes nem depois desta tarefa.
