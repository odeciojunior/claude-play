# Caminho crítico

```mermaid
graph LR
  E132
  E133
  E134
  E135
  E136
  E137
  E138
  E139
  E140
  E141
  E142
  E132 --> E139
  E132 --> E140
  E133 --> E134
  E133 --> E140
  E134 --> E138
  E134 --> E140
  E134 --> E141
  E135 --> E137
  E135 --> E140
  E137 --> E138
  E137 --> E140
  E137 --> E142
  E140 --> E141
  E142 --> E140
  BLQ1["BLQ-1: Autorização do dono em pessoa para o gasto do lote de confirmação e a cópia do token (DEC-004)"]
  BLQ1 --> E141
```

Caminho crítico: E135 -> E137 -> E142 -> E140 -> E141. Próximo gate por trilha: ver `state.md`.
