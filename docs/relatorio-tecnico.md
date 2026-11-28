# Relatório Técnico — AgendaBeleza API

Tech Challenge Java, Fase 3 (Substitutiva), FIAP. Repositório: https://github.com/c-nnett/prova-sub-fase-3

Este relatório descreve as tecnologias e ferramentas usadas, as decisões tomadas, os desafios encontrados e as
soluções adotadas. A ênfase está em Clean Architecture e na qualidade do software. O diário completo, dia a dia,
está em `artefatos/relatorio-de-desenvolvimento.md`.

## 1. Resultado

As **sete funcionalidades** do enunciado estão implementadas, testadas e publicadas:

| # | Funcionalidade | Como foi atendida |
|---|---|---|
| 1 | Cadastro de estabelecimentos | Dados, endereço, fuso, horários de funcionamento, serviços e fotos (URL) |
| 2 | Perfil de profissionais | Especialidades, serviços com tarifa própria, jornada semanal, bloqueios e horários livres |
| 3 | Agendamento, confirmações e lembretes | Reserva sem conflito (409) e e-mails para cliente e profissional por outbox |
| 4 | Avaliações e comentários | Notas de 1 a 5 e comentário após o atendimento concluído, com médias exatas |
| 5 | Busca e filtragem | Nome, cidade, bairro, serviço, categoria, nota, faixa de preço e disponibilidade, paginada |
| 6 | Gerenciamento de agendamentos | Confirmar, cancelar, reagendar, concluir, não comparecimento, agenda e resumo |
| 7 | Integração com calendários | Feed iCalendar por URL secreta, assinado no Google Calendar e compatível com o Outlook |

| Indicador | Valor |
|---|---|
| Testes automatizados | **737**, todos passando (`./mvnw verify`) |
| Cobertura de linhas (JaCoCo) | **98,9%** no total; ≥ 94,6% em cada pacote `domain` e `application` (mínimo exigido no build: 80%) |
| SonarCloud | Quality gate **aprovado**: 0 bugs, 0 vulnerabilidades, 1 code smell, 0,3% de duplicação, notas A |
| Regras de arquitetura | 8 regras ArchUnit, sem violações |
| Cenários BDD | 13 cenários Cucumber, em 3 features, contra a API real |
| Carga | 4 simulações Gatling dentro das metas; 100 reservas simultâneas no mesmo horário → exatamente 1 aceita |
| Deploy | Local (Docker Compose) e nuvem (VPS com Terraform, HTTPS e deploy automático) |

## 2. Tecnologias e ferramentas

| Finalidade | Escolha | Por quê |
|---|---|---|
| Linguagem e framework | Java 21, Spring Boot 4.1.2 | Records, `switch` com padrões e a versão atual do Spring |
| Persistência | Spring Data JPA, PostgreSQL 16, Flyway | `EXCLUDE` com `btree_gist` e travas consultivas resolvem a concorrência no próprio banco |
| API | Spring Web, Bean Validation, springdoc-openapi 3.2 (Swagger) | Contrato documentado e testável no navegador |
| E-mail | Spring Mail; Mailpit (local) e GreenMail (testes) | SMTP real em desenvolvimento, sem enviar nada para fora |
| Testes unitários | JUnit 5, AssertJ | Domínio e casos de uso sem Spring nem banco |
| Testes integrados | Testcontainers (postgres:16-alpine) | As restrições e travas do PostgreSQL só são testadas de verdade num PostgreSQL |
| Controllers | MockMvc | Contrato HTTP, validação e códigos de erro |
| BDD | Cucumber 8 (Gherkin em português), RestAssured 6 | Cenários legíveis contra a API real |
| Arquitetura | ArchUnit 1.5 | As regras de Clean Architecture quebram o build |
| Cobertura | JaCoCo 0.8 | Mínimo de 80% por pacote `domain`/`application` na fase `verify` |
| Análise estática | SonarCloud | Bugs, vulnerabilidades, code smells e duplicação a cada push |
| Carga | Gatling 3.16 (Java DSL), em projeto Maven separado | Não mistura as versões de Netty e Jackson do Gatling com as do Boot 4 |
| Contêineres | Docker (build multiestágio), Docker Compose | Mesma imagem em desenvolvimento e produção, com alvos diferentes |
| Infraestrutura como código | Terraform (provider `kreuzwerker/docker`) | Os contêineres da VPS descritos e versionados |
| Proxy e HTTPS | Caddy 2 | Certificado Let's Encrypt emitido e renovado sozinho |
| CI/CD | GitHub Actions, GitHub Container Registry, GitHub Pages | Build, análise, imagem, deploy e Javadoc a cada push |

## 3. Decisões e mudanças de escopo

O planejamento foi revisado em 20/11 para caber no prazo sem deixar de lado nenhum critério avaliado. Cada troca
atende ao enunciado:

| Antes | Depois | Motivo |
|---|---|---|
| OAuth2 e sincronização com a API do Google Calendar | Feed iCalendar (`.ics`) por URL secreta | Google Calendar **e** Outlook assinam o mesmo feed, sem OAuth, tokens de terceiros ou projeto no Google Cloud |
| Login com JWT e papéis | Usuário no cabeçalho `X-Usuario-Id`, com a posse verificada nos casos de uso | Autenticação não é critério de avaliação; registrada como limitação |
| AWS ECS com ALB, CloudFront e RDS | VPS Linux com Docker, Terraform e Caddy | Sem custo nem hibernação de plano gratuito, mantendo a infraestrutura como código e o HTTPS |
| Fotos no S3/MinIO | Fotos como URL | Remove o armazenamento de objetos sem perder a funcionalidade |
| Busca com `pg_trgm` e raio de distância | JPA Specification com filtros combinados | Atende o item 5 sem extensão nem geolocalização |
| E-mail enviado depois do commit, em memória | Outbox gravada na transação da reserva | Não perde e-mail se a aplicação cair e permite novas tentativas (revisto em 25/11) |

**Monolito modular.** Um único deployable, com as fronteiras entre módulos garantidas por pacotes e ArchUnit.
O enunciado não exige distribuição, e um monolito bem dividido permite extrair módulos depois.

**Concorrência no banco.** A regra mais crítica, dois clientes no mesmo horário, é garantida pelo PostgreSQL (uma
restrição `EXCLUDE`) e não só pela aplicação. Assim, a regra vale mesmo com várias instâncias.

## 4. Clean Architecture na prática

**Camadas e dependências.** Cada módulo tem `domain`, `application` (`port` e `usecase`), `adapters` (`in/web` e
`out/persistence`) e `infrastructure`. As dependências apontam só para dentro, e o ArchUnit verifica oito regras a
cada build: camadas, núcleo sem frameworks, acesso entre módulos só por contratos, `compartilhado` independente,
controllers sem repositórios e `@Entity` só na persistência.

**Domínio puro.** As entidades (`Agendamento`, `Estabelecimento`, `Profissional`, `Avaliacao`) têm construtor
privado, uma fábrica com as regras (`Agendamento.reservar`) e `reconstituir` para o adaptador. As regras de agenda
estão em `AgendaProfissional`: `(jornada ∩ funcionamento) − bloqueios − agendamentos ativos`, em passos de 15
minutos. O diagrama de status fica em `StatusAgendamento.podeIrPara`. Nada disso conhece Spring, JPA ou HTTP, e é
testado com JUnit puro.

**Entidade de domínio separada da JPA.** As classes `*JpaEntity` ficam no adaptador, que converte nos dois
sentidos. Há mais código, mas o domínio não carrega anotações nem é moldado pelo ORM.

**Casos de uso sem Spring.** Classes Java comuns (`CriarAgendamentoUseCase.executar(Comando)`), registradas como
`@Bean` nas classes `*Config`. Como o ArchUnit proíbe o Spring no núcleo, não há `@Transactional`. A transação e a
trava ficam atrás da porta `ExecucaoSerializada`, implementada por `ExecucaoSerializadaPostgres` com
`pg_advisory_xact_lock`. Nos testes de caso de uso, `ExecucaoSerializadaDireta` e repositórios em memória
(`*RepositoryEmMemoria`) substituem o banco.

**Inversão entre módulos.** Quando a dependência natural seria circular, ela é invertida por uma porta:
`profissionais` pergunta pelos agendamentos ativos com a porta `AgendamentosAtivos`, implementada por
`agendamentos`; `agendamentos` avisa a reserva pela porta `AvisosDoAgendamento`, implementada por `notificacoes`.
O módulo `busca` é um modelo de leitura com entidades `@Immutable` próprias sobre as mesmas tabelas, para não usar
os adaptadores de outros módulos.

**Tempo e fusos.** O `Clock` é injetado, e o domínio recebe `agora` por parâmetro, o que torna as regras de
"no futuro" e de lembretes testáveis. Instantes ficam em UTC, horários recorrentes no fuso do estabelecimento, e
todo intervalo é semiaberto, `[inicio, fim)`.

## 5. Qualidade de software

### 5.1 TDD e testes unitários

O ciclo aparece no histórico: **42 commits `test:`** precedem os **34 commits `feat:`** correspondentes. Cada
funcionalidade começou por testes de domínio e de caso de uso, que falhavam antes da implementação.

| Pacote | Cobertura de linhas |
|---|---|
| `agendamentos.domain` / `application.usecase` | 99,5% / 99,2% |
| `avaliacoes.domain` / `application.usecase` | 100% / 100% |
| `busca.domain` / `application.usecase` | 100% / 100% |
| `calendario.domain` / `application.usecase` | 94,6% / 96,9% |
| `compartilhado.domain` | 100% |
| `estabelecimentos.domain` / `application.usecase` | 100% / 100% |
| `notificacoes.domain` / `application.usecase` | 100% / 100% |
| `profissionais.domain` / `application.usecase` | 100% / 98,3% |
| **Total do projeto** | **98,9%** |

O JaCoCo faz o build falhar se qualquer pacote `domain` ou `application` ficar abaixo de 80%.

### 5.2 Testes integrados e análise estática

- **Persistência com Testcontainers:** os testes `*PersistenciaTest` rodam num PostgreSQL 16 real e verificam
  o mapeamento, as migrações, a restrição `EXCLUDE` (dupla reserva vira 409), a versão otimista, o histórico e as
  consultas da busca.
- **Concorrência:** o `ConcorrenciaAgendaTest` dispara reserva × reserva, reserva × bloqueio e cinco reservas
  simultâneas. Exatamente uma vence, e só a vencedora deixa notificações na outbox.
- **SonarCloud:** análise a cada push no CI, com quality gate aprovado. 7.784 linhas analisadas, com 0 bugs,
  0 vulnerabilidades, 1 code smell e notas A em confiabilidade, segurança e manutenibilidade.

### 5.3 Controllers, CI e BDD

- **Controllers:** testes MockMvc por controller cobrem validação (400), permissões (403), inexistentes (404),
  conflitos (409) e regras (422), além do formato `problem+json`.
- **BDD:** 13 cenários Cucumber, em Gherkin português, em três features (cadastro de estabelecimento, agendamento
  e avaliação do atendimento). Os passos chamam a API real com RestAssured. Na disputa pelo mesmo horário, duas
  threads presas numa `CyclicBarrier` disparam juntas, e o cenário exige exatamente um 201 e um 409.
- **CI:** o GitHub Actions roda `./mvnw verify` a cada push e pull request (unitários, Testcontainers, BDD,
  ArchUnit e JaCoCo) e, em seguida, a análise do SonarCloud.

### 5.4 Testes não funcionais: carga e concorrência

O projeto `agendabeleza-carga/` tem quatro simulações Gatling. Os relatórios HTML estão em `artefatos/carga/`.

| Cenário | Carga | Meta | Resultado |
|---|---|---|---|
| Disputa pelo mesmo horário | 100 reservas simultâneas | Exatamente 1 × 201 e 99 × 409 | **1 × 201 e 99 × 409**; o painel confirma um só agendamento |
| Reservas em horários distintos | 30 reservas/s por 60 s (1.800) | p95 < 800 ms, erros < 1% | p95 **32 ms**, 0 erros |
| Busca com filtros | 100 usuários por 2 min (12.270 requisições) | p95 < 500 ms, erros < 1% | p95 **24 ms**, 0 erros |
| Horários livres | 100 usuários por 2 min (12.178 requisições) | p95 < 500 ms, erros < 1% | p95 **32 ms**, 0 erros |

Na disputa, as 99 reservas perdedoras esperam a trava do profissional, e o 409 sai com mediana de 820 ms. Esse é o
custo da serialização por profissional: com profissionais diferentes, não há fila, como mostram os 32 ms das
reservas distintas.

## 6. Deploy

- **Local:** `docker compose up --build` sobe API (com depuração remota), PostgreSQL e Mailpit. A configuração vem
  do `.env`, fora do Git.
- **Nuvem:** VPS Linux com os contêineres `caddy` (HTTPS), `agendabeleza-api`, `postgres` e `mailpit`, descritos em
  Terraform. Sem domínio próprio, o endereço `143-95-161-158.sslip.io` resolve para o IP da VPS e permite o
  certificado Let's Encrypt.
- **Configuração por ambiente:** perfis `dev` e `production` para o que é fixo de cada ambiente; endereços e
  senhas por variáveis de ambiente. A senha do banco é gerada pelo Terraform e fica só no estado, na VPS.
- **Entrega contínua:** um push na `master` que muda a API publica a imagem no GHCR. Depois do CI verde, o
  workflow `Deploy` entra na VPS por SSH, com um usuário dedicado, e roda o Terraform, que troca só o contêiner da
  API e confere `/actuator/health`.

**Integração com calendários verificada na nuvem.** A agenda de uma profissional de demonstração foi assinada no
Google Calendar pela URL gerada no endereço público. Os agendamentos apareceram com o serviço, o horário no fuso de
Brasília e o endereço do salão. Os eventos pessoais, o nome e a foto da conta foram tarjados.

![Agenda da profissional assinada no Google Calendar](../artefatos/evidencias-google-calendar.png)

## 7. Desafios e soluções

| Desafio | Solução |
|---|---|
| **Dupla reserva sob concorrência.** Verificar e depois gravar deixa duas reservas simultâneas passarem. | Restrição `EXCLUDE USING gist` sobre profissional e intervalo dos agendamentos ativos. A violação `23P01` vira `HorarioIndisponivelException` (409). |
| **Reserva × bloqueio no mesmo instante.** O `EXCLUDE` só compara agendamento com agendamento. | Porta `ExecucaoSerializada` com `pg_advisory_xact_lock` por profissional: verificação e gravação na mesma transação, sem bloquear outros profissionais. |
| **Transação sem Spring no núcleo.** O ArchUnit proíbe `@Transactional` nos casos de uso. | A mesma porta abre a transação; nos testes de caso de uso, `ExecucaoSerializadaDireta` executa em memória. |
| **E-mail que não pode atrasar nem desfazer a reserva.** Enviar na transação prende a reserva ao SMTP, e enviar depois do commit pode perder o e-mail. | Outbox gravada na transação da reserva e enviada por um job com novas tentativas. Rollback da reserva leva junto as notificações. |
| **Histórico duplicado.** Salvar duas vezes o mesmo objeto gravaria as alterações de novo. | `salvar` devolve uma cópia com a nova versão e sem alterações pendentes; o código segue sempre com o objeto retornado. |
| **Médias de avaliação exatas e concorrentes.** Média incremental acumula arredondamento, e duas avaliações simultâneas se sobrescrevem. | `NotaMedia` recalcula da soma e da contagem, dentro da trava do estabelecimento. As colunas de nota só mudam por `update` próprio. |
| **Busca sem quebrar as fronteiras.** A busca lê dados de vários módulos. | Modelo de leitura com entidades `@Immutable` próprias e `Specification`; a disponibilidade é um `EXISTS` com comparações de intervalos semiabertos. |
| **Calendário sem cabeçalho de usuário.** O Google e o Outlook buscam a URL sem enviar `X-Usuario-Id`. | Token de 256 bits na URL, só o SHA-256 no banco, o mesmo 404 para qualquer token inválido; revogar é emitir outro. |
| **iCalendar sem biblioteca.** O RFC 5545 dobra linhas em 75 octetos, e acentos ocupam mais de um byte. | O adaptador percorre por code point e soma os octetos UTF-8; o teste confere limite e reversão da dobra. |
| **URL errada atrás do proxy.** O feed era montado com `http://` e o endereço interno. | `server.forward-headers-strategy=framework` com os cabeçalhos `X-Forwarded-*` do Caddy. |
| **Gatling e Spring Boot 4 no mesmo classpath.** As versões de Netty e Jackson conflitam. | Projeto Maven separado, rodado pelo mesmo `mvnw`, sem afetar o build nem o CI da API. |
| **Provar "exatamente um" na carga.** O Gatling conta requisições, não regras. | Asserções de 1 sucesso e 99 falhas esperadas e uma conferência final no painel do gestor. |
| **HTTPS sem domínio.** O Let's Encrypt não emite certificado comum para IP. | Nome `143-95-161-158.sslip.io`, um DNS público que resolve para o IP. |
| **Deploy automático sem expor a VPS.** O Actions precisaria do estado do Terraform e de acesso root. | Estado migrado para a VPS, Terraform em contêiner pelo socket local, usuário `deploy` com chave só do Actions e chave do servidor fixada. |

## 8. Limitações conhecidas

- **Sem autenticação:** qualquer cliente pode se passar por outro informando o UUID no cabeçalho. A troca por JWT
  ficaria na borda (filtro) e não mudaria os casos de uso, que já recebem o usuário como parâmetro.
- **Vazão da outbox:** o job envia 50 e-mails por minuto. Sob carga de 30 reservas por segundo, as confirmações
  atrasam, mas a reserva não é afetada. Escalar exigiria lotes maiores ou envio paralelo com `SKIP LOCKED`.
- **Disponibilidade na busca simplificada:** a busca diz se o salão atende no horário pedido, sem descontar
  agendamentos e bloqueios. Os horários livres exatos ficam na rota própria.
- **Atualização do Google Calendar:** o Google busca agendas assinadas a cada várias horas e ignora o intervalo
  pedido pelo feed.
- **Instância única na nuvem:** sem alta disponibilidade, e com backup manual do banco (`pg_dump`).

## 9. Conclusão

O projeto entrega as sete funcionalidades com o núcleo de negócio independente de framework, verificado pelo
ArchUnit, e com as regras críticas garantidas onde não podem falhar: a dupla reserva é impedida no banco, e as
corridas entre operações da mesma agenda são serializadas por uma trava. A qualidade é sustentada por TDD
visível no histórico, 737 testes, cobertura de 98,9%, análise estática aprovada, BDD contra a API real e carga
medida. O deploy local e em nuvem roda a mesma imagem, e cada versão da `master` chega à produção depois do CI
verde.
