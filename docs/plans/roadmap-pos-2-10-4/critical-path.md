# Caminho crítico

```mermaid
graph LR
  E103
  E104
  E105
  E106
  E107
  E108
  E109
  E110
  E111
  E112
  E113
  E114
  E115
  E116
  E117
  E118
  E119
  E120
  E121
  E122
  E123
  E124
  E125
  E126
  E127
  E128
  E129
  E103 --> E106
  E103 --> E108
  E103 --> E109
  E103 --> E110
  E103 --> E112
  E103 --> E114
  E103 --> E115
  E103 --> E118
  E103 --> E119
  E104 --> E121
  E104 --> E124
  E108 --> E109
  E108 --> E113
  E108 --> E116
  E108 --> E118
  E109 --> E112
  E109 --> E118
  E110 --> E111
  E110 --> E116
  E110 --> E118
  E111 --> E116
  E114 --> E118
  E118 --> E119
  E119 --> E120
  E119 --> E121
  E120 --> E121
  E120 --> E125
  E121 --> E122
  E121 --> E123
  E121 --> E124
  E121 --> E125
  E121 --> E127
  E121 --> E129
  E129 --> E124
  E122 --> E128
  E123 --> E128
  E125 --> E126
  BLQ1["BLQ-1: I1 suspenso com a execução no WSL (DEC-028)"]
  BLQ1 --> E106
```

Caminho crítico: E103 -> E108 -> E109 -> E118 -> E119 -> E120 -> E121 -> E122 -> E128. Próximo gate por trilha: ver `state.md`.
