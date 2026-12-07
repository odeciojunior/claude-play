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
  E1 --> E8
  E1 --> E9
  E2 --> E3
  E2 --> E9
  E3 --> E7
  E3 --> E9
  E3 --> E10
  E4 --> E6
  E4 --> E9
  E6 --> E7
  E6 --> E9
  E9 --> E10
  BLQ1["BLQ-1: Autorização do dono em pessoa para o gasto do lote de confirmação e a cópia do token (DEC-004)"]
  BLQ1 --> E10
```

Caminho crítico: E2 -> E3 -> E9 -> E10. Próximo gate por trilha: ver `state.md`.
