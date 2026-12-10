# Caminho crítico

```mermaid
graph LR
  E159
  E160
  E161
  E162
  E163
  E164
  E165
  E166
  E159 --> E160
  E159 --> E163
  E160 --> E163
  E161 --> E162
  E162 --> E163
  E163 --> E164
  E164 --> E165
  BLQ1["BLQ-1: pos-2-15-2 não publicado e release/pos-2.16.0 inexistente; E159 precisa do entregável 158 de roadmap-pos-2-15-2, E166 do entregável 148 de roadmap-pos-2-15-2, e todos da publicação inteira"]
  BLQ1 --> E159
  BLQ1 --> E160
  BLQ1 --> E161
  BLQ1 --> E162
  BLQ1 --> E163
  BLQ1 --> E164
  BLQ1 --> E165
  BLQ1 --> E166
```

Caminho crítico: E159 -> E160 -> E163 -> E164 -> E165. Próximo gate por trilha: ver `state.md`.
