# Caminho crítico

```mermaid
graph LR
  E55
  E56
  E57
  E58
  E59
  E60
  E61
  E62
  E63
  E64
  E65
  E66
  E67
  E68
  E69
  E70
  E55 --> E56
  E56 --> E57
  E57 --> E58
  E58 --> E59
  E59 --> E63
  E60 --> E64
  E61 --> E66
  E62 --> E66
  E63 --> E64
  E64 --> E65
  E65 --> E66
  E66 --> E67
  E66 --> E69
  E68 --> E66
  E69 --> E67
  E64 --> E70
  E70 --> E66
```

Caminho crítico: E55 -> E56 -> E57 -> E58 -> E59 -> E63 -> E64 -> E65 -> E66 -> E69 -> E67. Próximo gate por trilha: ver `state.md`.
