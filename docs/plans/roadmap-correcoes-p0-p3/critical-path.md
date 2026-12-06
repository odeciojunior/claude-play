# Caminho crítico

```mermaid
graph LR
  E1
  E2
  E3
  E4
  E5
  E6
  E7
  E8
  E9
  E10
  E11
  E12
  E1 --> E2
  E1 --> E3
  E1 --> E4
  E1 --> E5
  E1 --> E6
  E1 --> E7
  E1 --> E8
  E1 --> E10
  E1 --> E11
  E2 --> E9
  E2 --> E11
  E3 --> E9
  E3 --> E11
  E4 --> E11
  E5 --> E11
  E6 --> E11
  E7 --> E11
  E11 --> E12
  BLQ1["BLQ-1: Dono não decidiu o histórico da base: Co-Authored-By nos 6 commits (A9) e dados privados do plano P0-P3 (K2)"]
  BLQ1 --> E12
```

Caminho crítico: E1 -> E2 -> E11 -> E12. Próximo gate por trilha: ver `state.md`.
