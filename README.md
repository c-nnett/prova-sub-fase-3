# AgendaBeleza API

API REST de agendamento e gerenciamento para serviços de beleza e bem-estar. Tech Challenge Java, Fase 3
(Substitutiva), FIAP. Só o backend faz parte do escopo.

| | |
|---|---|
| **API em produção** | https://143-95-161-158.sslip.io/api/v1 |
| **Swagger** | https://143-95-161-158.sslip.io/swagger-ui.html |
| **Javadoc** | https://c-nnett.github.io/prova-sub-fase-3/ |
| **Documentação Técnica** | [docs/documentacao-tecnica.md](docs/documentacao-tecnica.md) |
| **Relatório Técnico** | [docs/relatorio-tecnico.md](docs/relatorio-tecnico.md) |

## Funcionalidades

1. **Cadastro de estabelecimentos:** dados, endereço, fuso, horários de funcionamento, serviços e fotos.
2. **Perfil de profissionais:** especialidades, serviços com tarifa própria, jornada semanal e bloqueios.
3. **Agendamento:** horários livres, reserva sem conflito (409 para horário ocupado) e e-mails de confirmação e
   lembrete para o cliente e o profissional.
4. **Avaliações:** notas e comentário após o atendimento concluído, com média por estabelecimento e profissional.
5. **Busca:** por nome, cidade, bairro, serviço, categoria, nota, faixa de preço e disponibilidade, com paginação.
6. **Gestão de agendamentos:** confirmar, cancelar, reagendar, concluir e registrar não comparecimento, mais a agenda
   e o resumo do estabelecimento.
7. **Calendário:** feed iCalendar (`.ics`) por URL secreta, que o Google Calendar e o Outlook assinam.

Não há login. O usuário é identificado pelo cabeçalho `X-Usuario-Id` (UUID), e a posse (gestor do
estabelecimento, o próprio profissional, o cliente) é verificada em cada caso de uso.

## Requisitos

- Docker com Docker Compose.
- JDK 21, para rodar os testes fora do contêiner. O projeto usa o Maven Wrapper (`mvnw`), então não é preciso
  instalar o Maven.

## Rodar localmente

```bash
cp .env.example .env          # ajuste as portas se 8080, 5432, 8000, 1025 ou 8025 estiverem ocupadas
docker compose up --build
```

| Serviço | Endereço (portas padrão do `.env.example`) |
|---|---|
| API | http://localhost:8080/api/v1 |
| Swagger | http://localhost:8080/swagger-ui.html |
| Saúde | http://localhost:8080/actuator/health |
| E-mails enviados (Mailpit) | http://localhost:8025 |
| Depuração remota (JDWP) | `localhost:8000` |
| PostgreSQL | `localhost:5432` |

O Flyway cria o esquema na primeira subida. Um exemplo de uso:

```bash
curl -X POST http://localhost:8080/api/v1/estabelecimentos \
  -H "Content-Type: application/json" -H "X-Usuario-Id: 3f2b8c1e-0000-4000-8000-000000000001" \
  -d '{"nome":"Salao Exemplo","endereco":{"logradouro":"Rua A","numero":"1","bairro":"Centro","cidade":"Sao Paulo","uf":"SP","cep":"01001000"},"timezone":"America/Sao_Paulo","horarios":[{"diaSemana":"MONDAY","abreAs":"09:00","fechaAs":"18:00"}]}'
```

## Testes

Os testes de persistência, concorrência e BDD sobem um PostgreSQL com Testcontainers, então o **Docker precisa
estar rodando**. Os comandos rodam de dentro de `agendabeleza-api/`:

```bash
./mvnw verify                                  # tudo + verificação de cobertura do JaCoCo (igual ao CI)
./mvnw test -Dtest=RegrasArquiteturaTest       # regras de Clean Architecture (ArchUnit)
./mvnw test -Dtest=CucumberTest                # cenários BDD; relatório em target/cucumber-reports/
./mvnw javadoc:javadoc                         # Javadoc em target/reports/apidocs
```

No Windows sem Git Bash, use `mvnw.cmd`. O relatório de cobertura fica em `target/site/jacoco/index.html`.

**Testes de carga (Gatling):** projeto separado em [`agendabeleza-carga/`](agendabeleza-carga/README.md). Os
relatórios de referência estão em [`artefatos/carga/`](artefatos/carga).

## Deploy

- **Local:** Docker Compose, como acima.
- **Nuvem:** VPS Linux com os contêineres descritos em Terraform e HTTPS pelo Caddy. A cada push na `master` que
  muda a API, o GitHub Actions publica a imagem no GHCR e faz o deploy depois do CI verde. Detalhes em
  [`infra/terraform/README.md`](infra/terraform/README.md).

## Estrutura

```text
agendabeleza-api/     API (Spring Boot 4, Java 21): código, testes, Dockerfile e migrações Flyway
agendabeleza-carga/   testes de carga com Gatling
infra/terraform/      deploy na VPS (Terraform, Caddy, aplicar.sh)
docs/                 Documentação Técnica, Relatório Técnico e gerador do PDF de entrega
artefatos/            enunciado, planejamento, arquitetura, modelagem de dados, diário e relatórios de carga
.github/workflows/    CI, imagem, deploy e Javadoc
```

## Convenções

Código, mensagens, Javadoc, commits e documentação em português. Cada commit começa com `test:`, `feat:`, `fix:`,
`refactor:`, `doc:`, `chore:` ou `ci:` e um verbo no gerúndio. Os testes de cada funcionalidade entram num commit
`test:` antes do `feat:` correspondente, como evidência de TDD.
