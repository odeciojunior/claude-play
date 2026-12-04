# Spec E119 -- Dividir o roadmap-release.js: filho de spec e plano

**Roadmap:** docs/plans/roadmap-pos-2-10-4/
**Card:** E119 (docs/plans/2026-12-04-roadmap-pos-2-10-4.md, seção "### E119"); plano-fonte N11 (docs/plans/2026-12-03-plano-release-pos-2-10-4.md:184).
**Requisitos:** REQ-016, REQ-027, REQ-065, REQ-066. **Decisões:** DEC-008 (D1), DEC-020, DEC-022.

## Intenção

O `roadmap-release.js` tem 286.255 caracteres LF, 245 abaixo do orçamento de 286.500 da DEC-045 do pós-2.8.0 (`workflow/discovery-slices.test.mjs:122`). Esta entrega tira do arquivo o trecho de spec e plano e o põe num workflow filho, `productivity-tools:release-specplan`, chamado pelo pai com `workflow()`, com as mesmas chamadas contadas no caminho feliz (REQ-065) e retomada equivalente (REQ-066). Pela DEC-008 o primeiro passo é medir o ganho líquido; abaixo de 15.000 caracteres a D1 reabre antes de qualquer desenho.

Esta spec é escrita antes da publicação da 2.11.0 e não é integrada agora (DEC-022): a implementação só começa depois da 2.11.0 publicada e do E118 integrado (dependências do card).

## Medida do ganho líquido (DEC-008)

**Resultado: 41.360 caracteres LF líquidos liberados no pai, acima do limiar de 15.000. A D1 continua de pé e o desenho segue.** O pai iria de 286.255 para cerca de 244.895 caracteres, abaixo da meta de 255.000 do card.

Base medida: commit `4c61bd1942623b19ac6b66fc63bf8f13d7971ae1` (branch `feat/pos-2-10-4-E119`), blob `72e1e9dc1258791870a4eea1605da1c8a3d5e067` de `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`, 286.255 caracteres LF, sem CRLF na cópia medida. O arquivo está congelado até este card (DEC-020; bloco "do not" de `state.md`), então a base não se move até a implementação.

| Parcela | Corte recomendado (linhas 2613 a 2929) | Corte do plano N11 (2613 a 2938) |
|---|---|---|
| Trecho de spec e plano | 28.563 | 29.058 |
| Funções puras de topo usadas só pelo trecho (fecho transitivo) | 13.938 (15 unidades) | 15.062 (17 unidades) |
| Cola no pai (esboço medido, conservador) | -1.141 | -1.122 |
| **Ganho líquido** | **41.360** | **42.998** |
| Pai depois | 244.895 | 243.257 |

As 15 unidades do corte recomendado: `matchesCriterion` (366), `evidenceGaps` (395), `loadPlanEmit` (487), `tasksFromPlan` (506), `evidenceFromPlan` (523), `frozenTaskDiffs` (528), `checkPlanLoad` (540), `externalGaps` (831), `evidenceExternalGaps` (854), `blankCommand` (891), `approveKey` (1193), `stopOrCarry` (1197), `specCardMismatch` (1215), `checkSpecLoad` (1236) e o bloco inteiro do embed de `lib/routing.mjs` (`rtScope`, `rtUp`, `route`, 1276 a 1331). O corte do plano leva também `planFingerprint` (794) e `rebindCommitted` (923). Conferência: as linhas 2613 a 2939 do plano somam 29.154 caracteres, o mesmo valor do N11.

Piso pessimista: mesmo sem mover nenhuma função de topo, o trecho menos a cola dá 27.422, ainda acima de 15.000. Se o bloco de `routing.mjs` tiver de ficar no pai, o ganho cai para 39.179. A conclusão não depende das aproximações da medida.

Funções de topo que o filho usa e que ficam no pai (o filho leva cópias, sem ganho nem custo no pai): `parseVerifyTag`, `normalizePlanAc`, `blocking`, `fmt`, `reviewTruth`, `effortFor`, `repeatRule`, `commandKey`, `shq`, `oneLine` e o embed de `lib/plan-digest.mjs`, 19.558 caracteres no total. Além delas, o filho reconstrói as closures que o trecho usa (`C`, `Cs`, `Cn`, `reviewLoop` sobre `runReviewLoop`, `readSlices`, `runPrompt`, `op`, `fail`, `skipRev`).

### Método

1. Normalizar CRLF para LF e localizar o trecho pelos marcadores, não por número de linha: começa em `  // ---------- Spec (native author` e termina na linha anterior a `  // A note is consumed only when written` (corte recomendado) ou a `  const heldEvidence = ` (corte do plano).
2. Unidades de topo movíveis: cada `function` ou `async function` de coluna 0, com os comentários logo acima, até a primeira linha `}`; cada bloco `// <embed ...>` a `// </embed>` conta como uma unidade inteira.
3. Usos são contados só em código: comentários e o texto fixo de strings e templates saem, as expressões `${...}` ficam, e `...` (spread) não conta como acesso a propriedade. Uma unidade sai do pai quando nenhum nome dela é usado fora do trecho e das unidades já movidas, e algum é usado dentro; repete até não mudar nada.
4. Cola: um esboço da chamada ao filho no pai, com um campo de `args` por nome livre do trecho declarado antes dele e uma desestruturação por nome declarado no trecho e usado depois. O esboço superestima de propósito: os nomes livres incluem chaves de objeto e as saídas incluem nomes curtos de outros escopos.
5. Ganho líquido = trecho + unidades movidas - cola.

### Comandos

Salve o script abaixo fora do repositório (por exemplo `/tmp/measure-e119.mjs`; não é commitado) e rode, na raiz do repositório:

```
git show 4c61bd1942623b19ac6b66fc63bf8f13d7971ae1:plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js > /tmp/rr-base.js
node /tmp/measure-e119.mjs /tmp/rr-base.js
node /tmp/measure-e119.mjs /tmp/rr-base.js held
```

Saída esperada: `"net": 41360` no primeiro e `"net": 42998` no segundo, com `"below": false` nos dois. Rodado sobre o arquivo do branch depois da divisão, o mesmo script não se aplica (o trecho não está mais lá); o tamanho final é conferido pelos testes de tamanho do AC3.

```js
// Ganho líquido do E119 (spec, seção Medida). Uso: node measure-e119.mjs <roadmap-release.js> [fim: note|held]
import { readFileSync } from 'node:fs';
const src = readFileSync(process.argv[2], 'utf8').replace(/\r\n/g, '\n');
const L = src.split('\n'), len = (a, b) => L.slice(a, b + 1).join('\n').length + 1; // linhas a..b (0-based) com o \n final
const at = re => L.findIndex(l => re.test(l));
const a = at(/^  \/\/ -{10} Spec \(native author/);
const b = (process.argv[3] === 'held' ? at(/^  const heldEvidence = /) : at(/^  \/\/ A note is consumed only when written/)) - 1;
// Só código: tira comentários e o texto fixo de strings e templates, mantém as expressões ${...}.
const code = t => { let o = '', st = []; for (let i = 0; i < t.length; i++) { const c = t[i], top = st[st.length - 1];
  if (top === '`') { if (c === '\\') i++; else if (c === '`') st.pop(); else if (c === '$' && t[i + 1] === '{') { st.push('{'); i++; o += ' ' } continue }
  if (top === "'" || top === '"') { if (c === '\\') i++; else if (c === top || c === '\n') st.pop(); continue }
  if (c === '/' && t[i + 1] === '/') { while (i < t.length && t[i] !== '\n') i++; o += '\n'; continue }
  if (c === '`' || c === "'" || c === '"') { st.push(c); o += ' '; continue }
  if (t.startsWith('...', i)) { o += '   '; i += 2; continue } // spread não é acesso a propriedade
  if (c === '{' && st.length) st.push('{'); if (c === '}' && top === '{') st.pop(); o += c } return o };
const ids = t => new Set([...code(t).matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g)].map(m => m[0]));
const uses = (t, n) => [...code(t).matchAll(new RegExp(`(?<![\\w$.])${n.replace(/\$/g, '\\$')}(?![\\w$])`, 'g'))].length;
// Unidades de topo movíveis: function de coluna 0 (com os comentários logo acima) e blocos <embed> inteiros.
const units = []; for (let i = 0; i < L.length; i++) {
  if (/^\/\/ <embed /.test(L[i])) { const e = L.findIndex((l, j) => j > i && /^\/\/ <\/embed>/.test(l));
    const body = L.slice(i, e + 1).join('\n'); units.push({ names: [...body.matchAll(/^(?:async )?function ([\w$]+)/gm)].map(m => m[1]), s: i, e }); i = e; continue }
  const m = /^(?:async )?function ([\w$]+)/.exec(L[i]); if (!m) continue;
  let s = i; while (s > 0 && /^\/\//.test(L[s - 1])) s--; units.push({ names: [m[1]], s, e: L.findIndex((l, j) => j > i && l === '}') }) }
const txt = (from, to, skip) => L.filter((_, i) => i >= from && i <= to && !skip.some(u => i >= u.s && i <= u.e)).join('\n');
const region = L.slice(a, b + 1).join('\n'); let moved = [], grew = true;
while (grew) { grew = false; for (const u of units) { if (moved.includes(u)) continue;
  const rest = txt(0, L.length - 1, [{ s: a, e: b }, u, ...moved]), inside = region + '\n' + moved.map(v => txt(v.s, v.e, [])).join('\n');
  if (u.names.every(n => uses(rest, n) === 0) && u.names.some(n => uses(inside, n) > 0)) { moved.push(u); grew = true } } }
// Cópias no filho: unidades de topo que o trecho (ou o que saiu) usa e que ficam no pai; fecho transitivo.
const copies = []; for (let more = true; more;) { more = false; const need = region + '\n' + [...moved, ...copies].map(v => txt(v.s, v.e, [])).join('\n');
  for (const u of units) if (!moved.includes(u) && !copies.includes(u) && u.names.some(n => uses(need, n) > 0)) { copies.push(u); more = true } }
// Cola: nomes livres do trecho declarados fora dele (const/let/var, campos do args do filho) e saídas usadas depois dele.
const decl = t => new Set([...code(t).matchAll(/\b(?:const|let|var)\s+([\w$]+)/g)].map(m => m[1]));
const local = new Set([...decl(region), ...[...code(region).matchAll(/\(([^()]*)\)\s*=>|([\w$]+)\s*=>|\[([^\]]*)\]\s+of/g)].flatMap(m => (m[1] ?? m[2] ?? m[3] ?? '').match(/[\w$]+/g) || [])]);
const before = decl(L.slice(0, a).join('\n')), after = ids(L.slice(b + 1).join('\n'));
const free = [...ids(region)].filter(n => before.has(n) && !local.has(n)).sort();
const outs = [...decl(region)].filter(n => after.has(n)).sort();
const glue = `  // ---------- Spec and plan: child workflow productivity-tools:release-specplan
  const sp = await workflow('productivity-tools:release-specplan', { childOf: RUN_TAG, ${free.join(', ')} })
  if (!sp) return fail('infra', 'spec and plan: null child workflow')
  OPS.push(...sp.ops); out.reviews.push(...sp.reviews); out.concerns.push(...sp.concerns); out.acceptedRisks.push(...sp.acceptedRisks); human.push(...sp.human)
  if (sp.doNow) out.doNow = sp.doNow
  if (sp.failKind) return fail(sp.failKind, sp.msg)
  const { ${outs.join(', ')} } = sp
  ;({ spec, plan, specRef } = sp); Object.assign(out, sp.outFields)
`;
const R = len(a, b), P = moved.reduce((s, u) => s + len(u.s, u.e), 0), G = glue.length;
console.log(JSON.stringify({ totalLF: src.length, region: [a + 1, b + 1], regionChars: R, moved: moved.map(u => u.names.join('+') + `@${u.s + 1}-${u.e + 1}:${len(u.s, u.e)}`), movedChars: P, copies: copies.map(u => u.names.join('+') + `@${u.s + 1}-${u.e + 1}`), copiesChars: copies.reduce((s, u) => s + len(u.s, u.e), 0), free, outs, glueChars: G, net: R + P - G, parentAfter: src.length - (R + P - G), threshold: 15000, below: R + P - G < 15000 }, null, 1));
```

Limites conhecidos da medida: é léxica, sem parser (o repositório não tem um, e a medida não instala dependência); um nome citado só em texto fixo de string não conta como uso, e o arquivo não chama função por nome em texto. A cola real só se conhece na implementação; o teste de tamanho do AC3 fecha a conta.

## Escopo

Dentro:

- A medida acima (feita nesta spec).
- O filho `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js` com o trecho de spec e plano, as unidades movidas e as cópias de que precisa.
- No pai: a chamada ao filho e a cola do contrato.
- `plugin.json` (`workflows`), `SKILL.md` (`compatibility` e o lançamento de reserva), `references/operator.md` (a frase do lançamento de reserva por scriptPath, linha 129), `preflight.mjs` (limite de bytes por arquivo de `workflows`), os executores simulados de teste e `tools/measure`.
- Testes de paridade, de retomada, de tamanho e do preflight dos critérios.

Fora:

- Leituras em paralelo e a limpeza dos ramos só-agy (E120).
- O `coordinator.js` (N10) e qualquer mudança de texto de prompt nos caminhos vivos.
- Publicação, tag, push e as execuções do cenário fixo (E121; DEC-015).
- `dropStaleBound`, `recordCommands` e a peça 2 do REQ-113, que só ficam destravados.

O que não fazer:

- Não acrescentar, remover, condicionar nem trocar de modelo ou esforço nenhuma chamada `agent()` (REQ-027, REQ-065): a divisão só muda onde o código mora.
- Não mudar o texto de nenhum prompt; os rótulos continuam `${E}:spec`, `${E}:spec-load<k>`, `${E}:plan-review<n>` e assim por diante.
- Não pôr `import` no filho nem chamar `workflow()` dentro dele (um nível só; docs/reports/2026-11-30-sonda-composicao-workflows.md:105).
- Não mexer nos locks dentro do filho: locks e o estado `BOUND`, `AUTH` e `NOTES_READ` ficam no pai (N11, "locks só no pai").
- Não rodar `claude -p`, a CLI agy nem push; não rodar a suíte inteira com o gate do Windows em paralelo (porta fixa 48731, `state.md`).

## Desenho

**Corte e contrato.** O trecho vai das linhas 2613 a 2929 do pai (R1): de `// ---------- Spec (native author` até o fim do laço de revisão do plano (`if (!planLoop.ok) return fail(...)`, `roadmap-release.js:2929`). As linhas 2930 a 2938 (consumo da nota, `out.plan`, `planRef`, `out.acOpen`, `log`, `planFingerprint`, `BOUND[E]`, `rebindCommitted` sobre `AUTH.items`) ficam no pai, que as roda sobre o retorno do filho. O pai chama `workflow('productivity-tools:release-specplan', args)` dentro de `try`; uma exceção vira `fail('infra', 'spec and plan: ' + mensagem)`. `args` leva só dados: o marcador de guarda, o contexto da entrega (`E`, `card`, `cardAc`, `cardRef`, `noteE`, `execNote`, `blqIds` como lista), as flags do `setup` que o trecho lê (`nativeSpec`, `nativePlan`, `committedTasks`), os caminhos (`wt`, `br`, `WT`, `RM`, `AP`, `pluginRoot`, `TARGET`), os textos já montados (`NO_ASK`, `ONE_CMD`, `OWNER_DEC`, `DECIDE`, `TRAILER`, o bloco comum de `C()`, `Cs()` e `Cn()`), `RUN_TAG`, `LANG`, `TASK_LOCKS`, `MAXFIX`, `acceptRisks`, `approveRulings` e o registro da execução anterior que `skipRev` lê (`K0`). O retorno é `{failKind, msg, doNow, ops, specData, spec, plan, planLoad, reviews, concerns, acceptedRisks, skips, human, rulings, decisions, committedTasks, hasPlanFile, blob0, planBlobNow, specSkip, planSkip}`; o pai empurra `ops` em `OPS`, `reviews` e `concerns` em `out`, `human` em `human`, e devolve `fail(failKind, msg)` quando `failKind` vem preenchido. A lista exata de campos sai da implementação e é fixada por teste (R2).

**AC1, caminho feliz igual.** `workflow/fixtures/flow-exec.mjs:12-14` monta hoje só o pai com `new AsyncFunction('args', 'agent', 'parallel', 'phase', 'log', 'budget', SRC)`. Ele ganha o parâmetro `workflow` e um stub que reproduz a sonda: despacha `productivity-tools:release-specplan` para o texto do filho, avaliado com os mesmos `agent`, `parallel`, `phase`, `log` e `budget` (o journal é o mesmo, como na sonda, linha 7 do relatório), passa `args` por `structuredClone`, devolve o retorno por `structuredClone`, lança exceção para nome desconhecido e lança a exceção de neto se o filho chamar `workflow()`. O teste novo em `workflow/flow.test.mjs` roda o caminho feliz de um entregável no executor e compara a sequência `[label, model, effort]` de todas as chamadas com uma lista literal gravada a partir da base congelada (commit da medida), antes da mudança; a lista entra no teste na primeira tarefa do plano, rodada sobre o pai ainda inteiro, e a mesma asserção tem de passar depois da divisão.

**AC2, retomada equivalente.** No mesmo `flow.test.mjs`, dois casos com o journal de `flow-exec.mjs` (`makeJournal`, linhas 26 em diante): (a) spec e plano reaproveitados (`setup.nativeSpec` e `setup.nativePlan` verdadeiros, sem nota), morte depois do plano e retomada; (b) plano com tarefas já commitadas e nota do dono (`frozen`, `roadmap-release.js:2785`), com o autor reescrevendo uma tarefa congelada, o que tem de parar em `plan-frozen-tasks`. Em cada caso o resultado (`status`, `operatorActions`, `cached` e a sequência de rótulos) é gravado na base e comparado depois da divisão, como no AC1. Os testes que já cobrem retomada e tarefas congeladas continuam passando sem mudança de asserção.

**AC3, tamanho por arquivo.** `workflow/size.test.mjs` mantém as asserções atuais do pai (teto de 300.000 da DEC-003 e folga acima de 10.000 da DEC-034, `size.test.mjs:8-24`) e ganha duas: o pai com até 255.000 caracteres LF (definição de pronto do card) e o filho com até 120.000 caracteres LF (R4), as duas medidas com `workflowChars`. O orçamento de 286.500 de `discovery-slices.test.mjs:122` fica como está (a divisão só o afasta). O texto de `.claude/rules/workflows-and-lib.md` (linha 14) passa a citar o teto do filho.

**AC4, preflight por arquivo de `workflows`.** Hoje `preflight.mjs:906-914` mede só `roadmap-release.js` contra `MAX_WORKFLOW_LAUNCH_BYTES` (`preflight.mjs:488`). Passa a ler a lista `workflows` do `plugin.json` do plugin (`.claude-plugin/plugin.json:11`, caminhos relativos à raiz do plugin, que fica duas pastas acima de `skills/roadmap-release`) e a pôr em `errors` cada arquivo listado acima de 524.288 bytes, com o caminho e o tamanho na mensagem. Um `plugin.json` ilegível ou sem `workflows` mantém a medida atual do arquivo do pai. `checkMarketplaceClones` (`preflight.mjs:505-529`) continua comparando só o pai (fora do card). O teste novo em `scripts/preflight.test.mjs` monta um plugin falso com dois arquivos em `workflows`, um deles acima do limite, e espera o erro; outro caso com os dois abaixo espera nenhum erro de tamanho.

**AC5, conferências sem custo do arnês.** Em `tools/measure/run-batch.mjs`, `checkLoopWorkflow` (linha 1010) procura `sc.call` e o bloco `// <pure>` (`extractPure`, linha 1000) no texto do pai; as chamadas `reviewLoop('spec'` e `reviewLoop('plan'` passam para o filho. O arnês passa a receber o texto do pai e do filho: para `spec-review` e `plan-review` lê o filho (que tem o próprio bloco `// <pure>` com `runReviewLoop`), para `task-review` e `final-review` lê o pai. `assertArmsCurrent` (linha 882) confere o modelo de braço contra os dois textos. A leitura do arquivo instalado (`run-batch.mjs:2463-2475`) e a constante `WORKFLOW` de `tools/measure/checkpoint.mjs:16` passam a resolver também o filho. `node --test "tools/measure/**/*.test.mjs"` cobre: o filho é lido, e a falta dele é um `UsageError` com o caminho.

**Código compartilhado.** As funções de topo que pai e filho usam (lista na Medida) saem do bloco `// <pure>` do pai para um módulo puro novo em `plugins/productivity-tools/lib/` (sem `import` nem API do Node, DEC-058), embutido nos dois arquivos por `embed.mjs`, que passa a ter o filho na lista de alvos de `--check` (R3). `runReviewLoop` e `readSlices` entram no mesmo módulo se o filho os usar sem mudança; se não couberem (dependem de closures do pai), o filho os reconstrói com os dados de `args`. O embed de `lib/plan-digest.mjs` também é posto no filho. `workflow/load-pure.mjs` aceita o caminho do filho (já aceita `scriptPath`, linha 9), e os testes das funções movidas carregam do filho.

**Registro e guarda.** `plugin.json` (`workflows`) ganha `./skills/roadmap-release/workflow/release-specplan.js`. O `meta` do filho tem `name: 'release-specplan'` e uma descrição curta com "never call directly"; o filho recusa rodar sem o marcador de guarda em `args` (a sonda mostrou que esconder não é possível, linha 114 do relatório). O teste de registro de `flow.test.mjs:3953` passa a exigir os dois arquivos. Como o pai chama o filho por dentro, a regra `Workflow(productivity-tools:release-workflow)` do `SKILL.md` continua bastando (relatório da sonda, linha 58; DEC-049/DEC-275 intactas).

**SKILL.md.** O `compatibility` (`SKILL.md:4`) passa a citar 2.1.332, a versão em que a sonda viu `workflow()` compor workflows de plugin (o relatório não mede versão mínima). O lançamento de reserva por `scriptPath` (`SKILL.md:46`) sai, porque um pai lançado por caminho não alcança o filho pelo nome (R5): quando o lançamento pelo nome falha, o passo informa o erro literal, diz que a skill exige o Claude Code da versão do `compatibility` e para, sem outra tentativa.

**Executores de teste.** Os executores que montam o script com `new AsyncFunction(...)` sem `workflow` ganham o stub do AC1: `workflow/fixtures/flow-exec.mjs:14`, `workflow/load-slices.test.mjs:21` e `workflow/discovery-slices.test.mjs:14` confirmados; o plano lista os demais com `grep -rn "AsyncFunction(" plugins/productivity-tools/skills/roadmap-release tools/measure` (o N11 conta cinco).

## Deixado para o plano

- A lista exata de campos de `args` e do retorno, a partir da implementação, com o teste que a fixa.
- O nome do módulo puro novo e quais funções cabem nele sem mudança de texto.
- A ordem das tarefas, com a gravação das listas de paridade (AC1, AC2) como primeira tarefa, sobre o pai ainda inteiro.
- A lista completa dos executores de teste que ganham o stub.

```json data
{
  "schema": "spec/1",
  "id": "E119",
  "title": "Dividir o roadmap-release.js: filho de spec e plano",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o caminho feliz no executor simulado, quando roda antes e depois, então a sequência de rótulos, modelos e esforços é a mesma {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma retomada com spec e plano reaproveitados e tarefas congeladas, quando roda no executor simulado, então o resultado é equivalente {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dados o pai e o filho, quando os testes de tamanho rodam, então cada arquivo respeita o seu limite {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um arquivo listado em workflows acima de 524.288 bytes (SRC-02), quando o preflight roda, então reprova {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado o filho extraído, quando as conferências sem custo do arnês rodam, então leem pai e filho e passam {verify: test; evidence: node --test \"tools/measure/**/*.test.mjs\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde termina o trecho que vai para o filho?",
      "decision": "Nas linhas 2613 a 2929 (até o fim do laço de revisão do plano); as linhas 2930 a 2938, que escrevem NOTES_READ, BOUND e AUTH, ficam no pai e rodam sobre o retorno do filho.",
      "basis": "O N11 manda o estado de autorização e os locks ficarem no pai; o ganho medido é 41.360 com este corte e 42.998 com o do plano, os dois acima de 15.000.",
      "alternative": "O corte do plano N11 (até a linha 2938 ou 2939), com BOUND e AUTH passados e devolvidos pelo filho.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual a forma do contrato entre pai e filho?",
      "decision": "args leva só dados (contexto da entrega, flags do setup, caminhos, textos já montados, marcador de guarda); o filho reconstrói as closures; o retorno é um objeto com failKind, msg, doNow, ops, specData, spec, plan, reviews, concerns, acceptedRisks, skips e o estado que o pai lê depois; a lista exata é fixada por teste.",
      "basis": "A sonda mostrou que args e retorno passam intactos por JSON e que funções não atravessam; o N11 define as chaves de saída.",
      "alternative": "Passar o estado inteiro do pai serializado e devolver o estado inteiro alterado.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o filho recebe as funções que também ficam no pai, sem import?",
      "decision": "Por um módulo puro novo em plugins/productivity-tools/lib/, embutido nos dois arquivos por embed.mjs, com o filho na lista de alvos de --check.",
      "basis": "O N11 pede cópias geradas por embed.mjs com --check; a DEC-058 exige fontes puras, e o embed já mantém três alvos em sincronia.",
      "alternative": "Cópia manual no filho com um teste que compara os textos das duas cópias.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual o limite de tamanho do filho e como o pai é conferido?",
      "decision": "Filho até 120.000 caracteres LF; pai até 255.000 numa asserção nova, mantendo o teto de 300.000, a folga acima de 10.000 e o orçamento de 286.500 já em vigor.",
      "basis": "120.000 é o teto que o coordinator.js já usa; 255.000 é a meta do card; as asserções antigas vêm de decisões registradas e não precisam mudar.",
      "alternative": "O mesmo teto de 300.000 do pai para o filho.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que fazer com o lançamento de reserva por scriptPath do SKILL.md?",
      "decision": "Retirar o lançamento de reserva: quando o lançamento pelo nome falha, o passo informa o erro literal, diz que a skill exige o Claude Code da versão do `compatibility` e para, sem outra tentativa.",
      "basis": "Um pai lançado por caminho não alcança o filho pelo nome (N11); manter a reserva levaria a uma execução que falha na fase Spec depois de gastar a discovery e o preflight.",
      "alternative": "Manter a reserva só para mode dry-run, que não chega à fase Spec.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "O filho é lançado direto, sem o marcador de guarda em args.",
      "expected": "O filho recusa e devolve um erro que diz para lançar productivity-tools:release-workflow; nenhum agente roda."
    },
    {
      "id": "C2",
      "input": "workflow() lança exceção (nome desconhecido ou erro de sintaxe no filho).",
      "expected": "O pai captura e termina o entregável com fail('infra', ...) e a mensagem literal; as outras entregas seguem como em qualquer falha infra."
    },
    {
      "id": "C3",
      "input": "Retomada com resumeFromRunId depois de o processo morrer dentro do filho.",
      "expected": "As chamadas do filho já concluídas voltam do journal e as seguintes rodam ao vivo, na mesma ordem de rótulos de antes da divisão."
    },
    {
      "id": "C4",
      "input": "Cópia de trabalho em CRLF no Windows.",
      "expected": "Os testes de tamanho medem LF; o preflight mede bytes em disco de cada arquivo de workflows, CRLF incluído."
    }
  ]
}
```
