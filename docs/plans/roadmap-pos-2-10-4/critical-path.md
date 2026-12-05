# Caminho crítico

```mermaid
graph LR
  E103
  E104
  E105
  E106["E106 (descartado, DEC-058)"]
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
  E130["E130 (backlog)"]
  E131["E131 (backlog)"]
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
  E125 --> E130
  E129 --> E131
```

Caminho crítico: E103 -> E108 -> E109 -> E118 -> E119 -> E120 -> E121 -> E122 -> E128 (cumprido com a 2.13.0). E130 e E131 são backlog depois da 2.13.0, fora do caminho crítico (DEC-059), implementados na release branch (DEC-060). Próximo marco da trilha engineering: lote pago e publicação da versão que os leva, ambos com o dono (DEC-015). Próximo gate por trilha: ver `state.md`.
