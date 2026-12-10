# Caminho crítico

```mermaid
graph LR
  E143
  E144
  E145
  E146
  E147
  E148
  E149
  E150
  E151
  E152
  E153
  E154
  E155
  E156
  E157
  E158
  E143 --> E146
  E144 --> E145
  E144 --> E147
  E144 --> E148
  E144 --> E157
  E145 --> E148
  E146 --> E153
  E147 --> E155
  E148 --> E153
  E149 --> E151
  E150 --> E149
  E152 --> E154
  E154 --> E155
  E156 --> E158
  E157 --> E158
```

Caminho crítico: E144 -> E145 -> E148 -> E153 (E156 a E158 não o alongam: E144 -> E157 -> E158 e E156 -> E158). Próximo gate por trilha: ver `state.md`.
