# Caminho crítico

```mermaid
graph LR
  E71
  E72
  E73
  E74
  E75
  E76
  E77
  E78
  E79
  E80
  E81
  E82
  E83
  E84
  E85
  E86
  E87
  E88
  E89
  E90
  E91
  E92
  E93
  E94
  E95
  E96
  E97
  E98
  E99
  E100
  E101
  E102
  E71 --> E84
  E72 --> E73
  E72 --> E84
  E73 --> E83
  E73 --> E84
  E74 --> E84
  E75 --> E84
  E76 --> E82
  E76 --> E84
  E77 --> E78
  E77 --> E84
  E78 --> E79
  E78 --> E84
  E79 --> E80
  E79 --> E84
  E80 --> E81
  E80 --> E84
  E81 --> E84
  E81 --> E86
  E82 --> E84
  E83 --> E84
  E84 --> E86
  E84 --> E93
  E84 --> E94
  E84 --> E96
  E84 --> E97
  E86 --> E87
  E86 --> E97
  E87 --> E88
  E87 --> E97
  E88 --> E89
  E88 --> E97
  E89 --> E90
  E89 --> E97
  E90 --> E91
  E90 --> E97
  E91 --> E92
  E91 --> E97
  E92 --> E97
  E93 --> E95
  E93 --> E97
  E98 --> E84
  E98 --> E100
  E100 --> E84
  E84 --> E99
  E92 --> E99
  E99 --> E97
  E97 --> E101
  E101 --> E102
```

Caminho crítico: E77 -> E78 -> E79 -> E80 -> E81 -> E84 -> E86 -> E87 -> E88 -> E89 -> E90 -> E91 -> E92 -> E99 -> E97 -> E101 -> E102. Todo publicado (2.9.0 em 8edbac1, 2.10.0 em b94f026, 2.10.2 em c5da5a9, 2.10.4 em e08340c); roadmap encerrado na estratégia v1.12, sem gate pendente.
