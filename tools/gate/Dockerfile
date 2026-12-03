# Imagem do gate em Linux (E100). O linux-run.mjs a constroi sem contexto (Dockerfile pelo stdin) e
# deriva a tag deste conteudo: mudar o arquivo gera outra imagem.
FROM node:26-bookworm

RUN apt-get update \
 && apt-get install -y --no-install-recommends git python3 lsof \
 && rm -rf /var/lib/apt/lists/*

# safe.directory: o repositorio montado do host nao pertence ao usuario do container.
# A identidade e generica: os testes criam commits em repositorios temporarios.
RUN git config --system --add safe.directory '*' \
 && git config --system user.name gate \
 && git config --system user.email gate@example.invalid \
 && git config --system init.defaultBranch main

USER node
