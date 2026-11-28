# Documentação Técnica — AgendaBeleza API

Sistema de agendamento e gerenciamento para serviços de beleza e bem-estar. Tech Challenge Java, Fase 3
(Substitutiva), FIAP.

| | |
|---|---|
| Repositório | https://github.com/c-nnett/prova-sub-fase-3 |
| API em produção | https://143-95-161-158.sslip.io/api/v1 |
| Swagger (OpenAPI) | https://143-95-161-158.sslip.io/swagger-ui.html · especificação em `/v3/api-docs` |
| Javadoc | https://c-nnett.github.io/prova-sub-fase-3/ |

## 1. Visão geral

A AgendaBeleza é um **monolito modular** em Java 21 e Spring Boot 4.1, organizado em Clean Architecture. Cada
funcionalidade do enunciado é um módulo de negócio com as mesmas quatro camadas, e as regras de dependência entre
camadas e módulos são verificadas no build pelo ArchUnit.

| Módulo | Responsabilidade | Funcionalidade |
|---|---|---|
| `estabelecimentos` | Cadastro, endereço, fuso, horários de funcionamento, serviços e fotos | 1 |
| `profissionais` | Perfil, especialidades, serviços com tarifa, jornada semanal e bloqueios | 2 |
| `agendamentos` | Horários livres, reserva, ciclo de status, gestão, agenda e resumo do estabelecimento | 3 e 6 |
| `notificacoes` | Outbox e envio das confirmações e lembretes por e-mail | 3 |
| `avaliacoes` | Avaliação do atendimento concluído e médias | 4 |
| `busca` | Consulta de estabelecimentos com filtros combinados e paginação | 5 |
| `calendario` | Feed iCalendar (`.ics`) por URL secreta, para profissional e cliente | 7 |
| `compartilhado` | Exceções de negócio, `Intervalo`, `Validacoes`, paginação, relógio e a porta `ExecucaoSerializada` | Apoio |
| `identidade` | Reservado; hoje vazio, porque a autenticação ficou fora do escopo | — |

**Identificação do usuário:** não há login. O usuário chega no cabeçalho `X-Usuario-Id` (UUID). A posse ("gestor
do estabelecimento", "o próprio profissional", "o cliente do agendamento") é verificada no caso de uso, que lança
`AcessoNegadoException` (403) quando o usuário não tem permissão.

## 2. Arquitetura

### 2.1 Camadas

```mermaid
flowchart LR
    infra["infrastructure<br/>Config: casos de uso como @Bean, jobs"]
    adapters["adapters<br/>in/web: controllers e DTOs<br/>out/persistence: JPA"]
    application["application<br/>usecase e port"]
    domain["domain<br/>entidades e regras"]
    infra --> adapters --> application --> domain
```

| Camada | Conteúdo | Pode depender de |
|---|---|---|
| `domain` | Entidades e regras puras, como `Agendamento`, `StatusAgendamento`, `AgendaProfissional` e `NotaMedia` | Só `java.*` e o próprio `domain` |
| `application/port` | Interfaces de saída, como `AgendamentoRepository` e `NotificacaoGateway` | `domain` |
| `application/usecase` | Um caso de uso por classe, `XxxUseCase.executar(Comando)`, em Java comum | `domain` e `port` |
| `adapters/in/web` | Controllers REST e DTOs com Bean Validation e anotações OpenAPI | `application` |
| `adapters/out/persistence` | `*JpaEntity`, `*JpaRepository` e `*JpaAdapter`, que implementa a porta | `application`, Spring Data |
| `infrastructure` | `*Config`, que registra os casos de uso como `@Bean`, e o job `@Scheduled` | Tudo do módulo |

### 2.2 Regras verificadas pelo ArchUnit

As oito regras de `RegrasArquiteturaTest` quebram o build se forem violadas:

1. As camadas só dependem para dentro: `infrastructure` → `adapters` → `application` → `domain`.
2. `application` depende somente de `domain` e da biblioteca padrão.
3. `domain` depende somente de `domain` e da biblioteca padrão.
4. `domain` e `application` não importam Spring, JPA nem `com.google.api`. Por isso não há `@Transactional` nos
   casos de uso.
5. Um módulo só usa de outro o `application` (portas e casos de uso) ou o `domain`, nunca os adaptadores.
6. `compartilhado` não depende de módulo de negócio.
7. Controllers não acessam repositórios.
8. `@Entity` só existe em `adapters.out.persistence`.

**Dependência invertida entre módulos.** Quando um módulo precisa de outro que já depende dele, a dependência é
invertida com uma porta:
- `profissionais` declara `AgendamentosAtivos`, e `agendamentos` implementa e registra essa porta.
- `agendamentos` declara `AvisosDoAgendamento`, e `notificacoes` implementa essa porta gravando a outbox.

**Transação e trava atrás de porta.** Como o núcleo não conhece o Spring, a transação com trava fica na porta
`compartilhado/application/port/ExecucaoSerializada`. A implementação `ExecucaoSerializadaPostgres` abre a transação
e pega um `pg_advisory_xact_lock` pela chave informada (o id do profissional ou do estabelecimento). Nos testes de
caso de uso, `ExecucaoSerializadaDireta` executa sem banco.

### 2.3 Padrões do código

- **Entidade de domínio separada da JPA:** construtor privado, fábrica com a regra (`Agendamento.reservar(...)`) e
  `reconstituir(...)`, usada pelo adaptador. Os acessores não têm `get` (`id()`, `inicio()`).
- **Tempo:** o `Clock` é injetado (`RelogioConfig`), e o domínio recebe `agora` como parâmetro. Não há
  `Instant.now()` no código.
- **Intervalos semiabertos** `[inicio, fim)` em `compartilhado/domain/Intervalo`. Instantes ficam em UTC
  (`timestamptz`), e horários recorrentes em `time`, no fuso do estabelecimento (`Estabelecimento.timezone()`).
- **Salvar não altera o objeto recebido:** `AgendamentoRepository.salvar` devolve uma cópia com a nova `versao` e
  sem alterações pendentes. As alterações de cada mutação (`alteracoesPendentes()`) viram linhas de
  `agendamento_historico`.

## 3. Modelo de dados

PostgreSQL 16, com o esquema criado pelo Flyway. O Hibernate roda com `ddl-auto=validate`.

| Tabela | Módulo | Conteúdo |
|---|---|---|
| `estabelecimento`, `horario_funcionamento`, `foto_estabelecimento`, `servico` | estabelecimentos | Cadastro, fuso, horários, fotos (URL) e serviços |
| `profissional`, `especialidade`, `profissional_especialidade`, `profissional_servico`, `disponibilidade_profissional`, `bloqueio_agenda` | profissionais | Perfil, catálogo, tarifas, jornada semanal e ausências |
| `agendamento`, `agendamento_historico` | agendamentos | Reservas com status e versão, e o histórico de cada alteração |
| `notificacao` | notificacoes | Outbox de confirmações e lembretes |
| `avaliacao` | avaliacoes | Notas e comentário por agendamento concluído |
| `assinatura_calendario` | calendario | SHA-256 do token de cada feed |

**Dupla reserva impossível no banco.** A restrição `EXCLUDE USING gist` `agendamento_sem_conflito` (com
`btree_gist`) impede dois agendamentos `AGENDADO` ou `CONFIRMADO` do mesmo profissional com intervalos
sobrepostos. A violação (SQLState `23P01`) é convertida em `HorarioIndisponivelException`, que vira 409.

**Migrações** (`agendabeleza-api/src/main/resources/db/migration`), nomeadas `V1_<epoch ms>__<descricao>.sql` para
não colidir entre branches:

| Migração | Conteúdo |
|---|---|
| `V1_1795218166967__criar_tabelas_estabelecimentos` | Estabelecimentos, horários, fotos e serviços |
| `V1_1795282023552__criar_tabelas_profissionais` | Profissionais, catálogo de especialidades, tarifas, jornada e bloqueios |
| `V1_1795476613832__criar_tabelas_agendamentos` | Agendamentos, histórico e a restrição `EXCLUDE` |
| `V1_1795485921750__criar_indice_ocupacoes_agendamento` | Índice das ocupações por profissional |
| `V1_1795618800000__criar_tabela_notificacao` | Outbox de notificações |
| `V1_1795657196611__criar_tabela_avaliacao` | Avaliações e colunas de média |
| `V1_1795662281145__criar_indices_busca` | Índices da busca |
| `V1_1795709428698__criar_tabela_assinatura_calendario` | Assinaturas do feed `.ics` |

## 4. API REST

### 4.1 Convenções

- **Base:** `/api/v1`. JSON em UTF-8. Datas e horas em ISO 8601. Os instantes de entrada aceitam fuso
  (`2030-03-04T10:00:00-03:00`), e os de saída vêm em UTC.
- **Usuário:** cabeçalho `X-Usuario-Id` (UUID) nas rotas que dependem de quem chama.
- **Erros:** `application/problem+json` (RFC 9457), gerados pelo `TratadorDeErros`:

| Código | Quando | Origem |
|---|---|---|
| 400 | Corpo, parâmetro ou cabeçalho inválido ou ausente | Bean Validation e conversão |
| 403 | O usuário não tem permissão sobre o recurso | `AcessoNegadoException` |
| 404 | Recurso inexistente | `RecursoNaoEncontradoException` |
| 409 | **Só conflito de horário ou de versão:** horário ocupado, bloqueio sobre agendamento, edição concorrente | `ConflitoException`, violação de integridade, `OptimisticLockingFailureException` |
| 422 | Regra de negócio violada, inclusive transição de status inválida | `RegraNegocioException` |

Cada rota descreve no Swagger os códigos que pode devolver.

### 4.2 Rotas

| Grupo | Método e rota | O que faz |
|---|---|---|
| Estabelecimentos | `POST /estabelecimentos` | Cadastra; quem chama vira o gestor |
| | `GET /estabelecimentos/{id}` | Detalhes, com horários, fotos e média |
| | `PUT /estabelecimentos/{id}` | Atualiza os dados cadastrais |
| | `PUT /estabelecimentos/{id}/horarios` | Define os horários de funcionamento |
| | `POST /estabelecimentos/{id}/fotos` · `DELETE .../fotos/{fotoId}` | Adiciona ou remove foto (URL) |
| Serviços | `POST/GET /estabelecimentos/{id}/servicos` · `PUT .../servicos/{servicoId}` | Cadastra, lista e atualiza |
| Profissionais | `POST/GET /estabelecimentos/{id}/profissionais` | Cadastra e lista |
| | `GET/PUT /profissionais/{id}` | Consulta e atualiza o perfil |
| | `PUT /profissionais/{id}/especialidades` · `/servicos` · `/disponibilidades` | Especialidades, tarifas e jornada |
| | `GET /especialidades` | Catálogo |
| Bloqueios | `POST/GET /profissionais/{id}/bloqueios` · `DELETE .../{bloqueioId}` | Ausências pontuais |
| Agendamentos | `GET /profissionais/{id}/horarios-livres?servicoId&data` | Inícios livres, em passos de 15 minutos |
| | `POST /agendamentos` | Reserva (201; 409 se ocupado; 422 fora do atendimento) |
| | `GET /agendamentos/meus` · `GET /agendamentos/{id}` | Agendamentos do cliente e consulta |
| Gestão | `POST /agendamentos/{id}/confirmar` · `/cancelar` · `/reagendar` · `/concluir` · `/nao-comparecimento` | Ciclo de status |
| Painel | `GET /estabelecimentos/{id}/agendamentos?de&ate&status&profissionalId` | Agenda do período |
| | `GET /estabelecimentos/{id}/painel/resumo?de&ate&profissionalId` | Totais por status e receitas |
| Avaliações | `POST /agendamentos/{id}/avaliacao` | Avalia o atendimento concluído |
| | `GET /estabelecimentos/{id}/avaliacoes` · `GET /profissionais/{id}/avaliacoes` | Avaliações publicadas |
| Busca | `GET /busca/estabelecimentos` | Filtros: `nome`, `cidade`, `bairro`, `servico`, `categoria`, `notaMinima`, `precoMinimo`, `precoMaximo`, `data`, `horaInicio`, `horaFim`; `pagina`, `tamanho` (até 50) e `ordem` |
| Calendário | `POST /calendario/assinaturas/profissionais/{id}` · `POST /calendario/assinaturas/cliente` | Gera a URL secreta do feed |
| | `GET /calendario/feeds/{token}.ics` | Feed iCalendar (`text/calendar`) |

Também ficam expostos `/actuator/health` (saúde, usada pelo healthcheck do contêiner), `/swagger-ui.html` e
`/v3/api-docs`.

### 4.3 Ciclo de status do agendamento

```mermaid
stateDiagram-v2
    [*] --> AGENDADO: reservar
    AGENDADO --> AGENDADO: reagendar
    AGENDADO --> CONFIRMADO: confirmar
    AGENDADO --> CANCELADO: cancelar
    CONFIRMADO --> AGENDADO: reagendar
    CONFIRMADO --> CANCELADO: cancelar
    CONFIRMADO --> CONCLUIDO: concluir
    CONFIRMADO --> NAO_COMPARECEU: registrar falta
    CONCLUIDO --> [*]
    CANCELADO --> [*]
    NAO_COMPARECEU --> [*]
```

Só `AGENDADO` e `CONFIRMADO` ocupam o horário. Uma transição fora do diagrama responde 422, e uma alteração
concorrente sobre a mesma versão responde 409.

## 5. Fluxos principais

### 5.1 Reserva sem conflito

```mermaid
sequenceDiagram
    actor C as Cliente
    participant API as AgendamentoController
    participant UC as CriarAgendamentoUseCase
    participant EX as ExecucaoSerializada
    participant DB as PostgreSQL

    C->>API: POST /agendamentos (X-Usuario-Id)
    API->>UC: executar(Comando)
    UC->>EX: executar(profissionalId, ...)
    EX->>DB: BEGIN + pg_advisory_xact_lock(profissional)
    UC->>DB: jornada, funcionamento, bloqueios e agendamentos ativos
    UC->>UC: AgendaProfissional.estaLivre(intervalo)
    UC->>DB: INSERT agendamento + histórico + notificações (outbox)
    DB-->>EX: COMMIT (EXCLUDE recusa sobreposição: 23P01 → 409)
    API-->>C: 201 Location /agendamentos/{id}
```

Os horários livres são `(jornada ∩ funcionamento) − bloqueios − agendamentos ativos`, calculados em passos de 15
minutos por `AgendaProfissional`. A trava por profissional serializa reserva, bloqueio, reagendamento e
cancelamento da mesma agenda, sem bloquear profissionais diferentes. O `ConcorrenciaAgendaTest` comprova esse
comportamento.

### 5.2 Confirmações e lembretes (outbox)

A reserva grava, na mesma transação, quatro notificações em `notificacao`: confirmação para o cliente e para o
profissional, e um lembrete para cada um. O job `EnvioDeNotificacoesAgendado` (`@Scheduled`) envia as pendentes por
SMTP pela porta `NotificacaoGateway`, com novas tentativas em caso de falha. Os lembretes só saem perto do horário,
e cancelar o agendamento cancela as notificações pendentes. Se o servidor de e-mail estiver fora do ar, a reserva
continua sendo aceita.

### 5.3 Feed do calendário

A URL do feed leva um token de 256 bits, e o banco guarda só o SHA-256 dele. O `CalendarioIcsAdapter` escreve o
RFC 5545 (CRLF, escape e dobra em 75 octetos) a partir de um `FeedDoCalendario` montado no núcleo. Emitir outra
URL revoga a anterior. A integração foi verificada assinando o feed no Google Calendar pelo endereço público.

## 6. Configuração por ambiente

| Item | Local (Docker Compose) | Nuvem (VPS) |
|---|---|---|
| Perfil Spring | padrão + `dev` (alvo `development` do Dockerfile, com JDWP) | `production` (logs INFO sem cores, saúde sem detalhes) |
| Banco | PostgreSQL 16 em contêiner | PostgreSQL 16 em contêiner, sem porta pública |
| E-mail | Mailpit, com interface em `:8025` | Mailpit interno, aberto só por túnel SSH |
| Segredos | `.env` fora do Git | Senha gerada pelo Terraform e guardada no estado, na VPS |
| HTTPS | Não | Caddy com Let's Encrypt |

Endereços e senhas chegam por variáveis de ambiente (`SPRING_DATASOURCE_*`, `SPRING_MAIL_*`). Os arquivos
`application-*.properties` trazem só o que é fixo de cada ambiente.

## 7. Deploy e CI/CD

```mermaid
flowchart LR
    push["Push"] --> ci["CI: mvnw verify + SonarCloud"]
    push --> img["Imagem: build production → GHCR"]
    img --> dep{"master e CI verde?"}
    ci -.-> dep
    dep -->|"sim"| vps["Deploy: SSH → aplicar.sh &lt;sha&gt; → smoke test"]
    push --> jd["Javadoc → GitHub Pages"]
```

- **CI (`ci.yml`):** `./mvnw verify` (unitários, Testcontainers, BDD, ArchUnit e JaCoCo com mínimo de 80%) e
  análise no SonarCloud.
- **Imagem (`imagem.yml`):** alvo `production` do Dockerfile publicado em `ghcr.io/c-nnett/agendabeleza-api:<sha>`.
- **Deploy (`deploy.yml`):** depois da imagem e do CI verde na `master`, entra por SSH com um usuário dedicado e
  roda `infra/terraform/aplicar.sh <sha>` na VPS. O Terraform, em contêiner, recria só a API. Banco, certificados
  e dados ficam.
- **Infraestrutura:** contêineres `caddy` (80/443), `agendabeleza-api` (768 MB), `postgres` e `mailpit` numa rede
  Docker própria, descritos em `infra/terraform/`.
- **Javadoc (`javadoc.yml`):** publicado no GitHub Pages.

## 8. Como executar

```bash
cp .env.example .env && docker compose up --build       # API em http://localhost:8080
cd agendabeleza-api && ./mvnw verify                     # testes (Docker ligado, por causa do Testcontainers)
```

Os detalhes estão no [README](../README.md), em `agendabeleza-carga/README.md` (carga) e em
`infra/terraform/README.md` (deploy).
