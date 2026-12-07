# Portões E140: candidata 2.15.2 e volta 2.15.3

## Registro da volta

- Branch: `volta/productivity-tools-2.15.3` (só local, não enviada).
- SHA da volta: `8f1e31b455429fc062e3803b7968b73cbad81f99`.
- SHA da candidata (pai da volta): `5623944100e36811032288ad63f3387c78600636`.
- Conteúdo: fora de `docs/`, a árvore da tag `productivity-tools--v2.15.0` (commit `3047834aabe6fba8937912c657e1f4bf3cab2511`), com a versão `2.15.3` nos três lugares.

Saída de `git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md`:

```
README.md
plugins/productivity-tools/.claude-plugin/plugin.json
plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs
```
