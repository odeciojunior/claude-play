# Log

<!-- roadmap:log -->
| Data | Entregável | O que aconteceu | Evidência |
|---|---|---|---|
| 2026-12-06 | - | pendência retirada: (dono) routedReview com revisor de tarefa sonnet: aceitar ou proibir o rebaixamento sem medição (D6, REQ-035) | `E9` |
| 2026-12-06 | E3 | E3 integrado na release (merge --no-ff); closedIds revertido, o lib fica igual ao de c2a856f8; a revisão opus simulou 17 sequências e nenhum achado duro que volta passa pela regra antiga; o teste novo falha com o módulo de 7f320ceb; G7 verde com 3824 testes | `a032348f7359d86dd018db3c050f5a7eead371ad` |
| 2026-12-06 | E10 | E10 integrado na release (merge --no-ff); a revisão opus achou que recusar reviewLogs sem sha256 derrubaria o workflow (crítico, DEC-014); duas rodadas de correção; G7 verde com 3823 testes; D8 (plan-tool) segue com o dono | `58fa084705bcf5786d83b8bde44e364368227f53` |
| 2026-12-06 | E10 | DEC-014 ratificada por delegação ao opus (regra do dono de 2026-12-03): o revisor opus do E10 recomendou manter a entrada sem sha256 na checagem de existência; a recusa do card derrubaria toda execução com entregável integrado | `decisions.md` |
| 2026-12-06 | E8 | E8 integrado na release (merge --no-ff); --seed-defect grava em scenario.seedDefects e não mais em scenario.seeded; os dois testes novos falham no make-scenario.mjs de 7f320ceb; revisão opus sem defeito, só o achado menor sobre aggregate.json que virou pendência; G7 verde com 3816 testes | `41dae3e12fceffea2cc4acc8c121a1d4d399c7c1` |
| 2026-12-06 | E7 | E7 integrado na release (merge --no-ff); capture.mjs volta à entrada síncrona e perde as cinco funções assíncronas; revisão opus sem defeito, entrada idêntica à de c2a856f8; G7 verde com 3814 testes; a prova de Windows fica para o G8 do E11 | `fd4c5d90365f1acb00f548657e4dbdf5020a47fb` |
| 2026-12-06 | E2 | E2 integrado na release (merge --no-ff); parseAuthorizeExternal recusa scope e reason; a revisão opus testou 44 entradas sem achar forma de alargar item e pediu a mensagem do erro sem o conselho de reescrever como item simples, o que a rodada de correção fez; G7 verde com 3816 testes | `37b38a318f9f11d9f08fe5ac8594064551204e6d` |
| 2026-12-06 | E6 | E6 integrado na release (merge --no-ff); G7 verde pela primeira vez (3816 testes, 0 falhas); os três testes herdados passam sem mudança; CLAUDE.md do plugin virou .claude/rules/productivity-tools.md; as quatro pendências voltaram ao rastreio do pos-2.10.4 pelo CLI | `36700a8f64347d1a9c5a7b37a13f2938501a9fcc` |
| 2026-12-06 | E4 | E4 integrado na release (merge --no-ff); a revisão opus pediu 6 frases de c2a856f8 de volta e a rodada de correção as devolveu, mais a frase de que delegado de decisão também não autoriza pela pessoa; o FF/I3 pegou duas linhas longas no G7, corrigidas; G7 só com as 3 falhas herdadas do E6 | `5f4bc4b4dd1e0fbbf5cb9e23a73c3a8ad962aca6` |
| 2026-12-06 | E5 | E5 integrado na release (merge --no-ff); revisão opus ready to merge; teste comportamental de escolha de skill: 6 de 6 como em c2a856f8; G7 com as 3 falhas herdadas do E6 | `bb19c21c3af24970cdeafa634006842248b030d2` |
| 2026-12-06 | E1 | E1 integrado na release/correcoes-p0-p3 (merge --no-ff); sem spec e plano em arquivo: o card serviu de spec e o implementador, a revisão opus de esforço alto e os gates G2 a G7 pelo capture.mjs fizeram o resto; G7 com 3813 testes passando e 3 falhas, as três herdadas que o E6 corrige | `73492351cbff3e48ea06033ce937cc741f96d082` |
| 2026-12-06 | - | Roadmap criado | `../2026-12-06-roadmap-correcoes-p0-p3.md` |
<!-- /roadmap:log -->
