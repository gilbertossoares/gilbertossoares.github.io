---
title: 'Engenharia de memória para agentes de IA: da teoria à hiperpersonalização no Azure'
description: 'Como projetar agentes que lembram, se adaptam e esquecem, usando Context Engineering, Microsoft Foundry Memory e Azure Cosmos DB Agent Memory Toolkit.'
pubDate: 'Dez 10 2026'
heroImage: '../../../../public/images/memory-engineering/cover-memory.jpeg'
lang: "pt-BR"
translationKey: "daily-context-engineering"
---


## Introdução

Imagine que você usa um agente de IA para ajudar no desenvolvimento de software. Na primeira conversa, você conta que prefere Flask para aplicações Python. Dias depois, abre uma conversa nova e pede uma API.

O agente vai considerar essa preferência?

Agora imagine que, meses depois, você troca Flask por FastAPI. O agente vai perceber a mudança, atualizar o que sabe sobre você e parar de sugerir Flask?

E se você pedir que ele não guarde mais essa informação?

Essas três perguntas resumem o problema de construir agentes que personalizam a experiência ao longo do tempo. LLMs podem processar grandes volumes de contexto, mas jogar o histórico de conversas no prompt não equivale a ter memória. Um sistema de memória precisa escolher o que guardar, decidir como representar, atualizar fatos que mudaram, recuperar o que for relevante e esquecer quando alguém pedir. Esse trabalho tem nome: engenharia de memória, ou *Memory Engineering*.

Para testar essas ideias na prática, desenvolvi o **Azure Agent Memory Lab**, um laboratório com cinco estratégias de memória. Nele você inspeciona o que cada estratégia gravou e o que ela entregou ao modelo na hora de responder. Duas dessas estratégias usam serviços do Azure: Microsoft Foundry Memory e Azure Cosmos DB Agent Memory Toolkit.

O objetivo não é eleger a tecnologia mais rápida. Quero mostrar como cada decisão de arquitetura muda o que o agente lembra, atualiza e esquece.

## 1. O papel da memória na hiperpersonalização

Quando você chama um LLM por uma API de inferência, normalmente envia instruções de sistema, a mensagem atual, o histórico da conversa, informações recuperadas de fontes externas e resultados de ferramentas. Esse pacote forma o contexto que o modelo usa para responder.

Uma chamada de inferência, por si só, não cria memória persistente sobre o usuário. A continuidade depende dos mecanismos de estado e memória da arquitetura, implementados pela aplicação ou delegados a um serviço gerenciado. Sem eles, você repete para o agente, toda semana, que usa FastAPI.

Com memória, o agente usa o que aprendeu em conversas anteriores para ajustar o comportamento. Isso serve para:

- Assistentes de desenvolvimento que conhecem a stack de cada usuário.
- Agentes de atendimento que consideram o histórico do cliente.
- Assistentes educacionais que acompanham a evolução do aluno.
- Agentes corporativos que conhecem processos, responsáveis e preferências operacionais.

A hiperpersonalização aparece quando o agente usa essas informações no momento certo, com contexto, de forma contínua e dentro dos limites de privacidade e autorização.

Nada disso exige retreinar o modelo. Você muda o conhecimento que entrega ao agente durante a inferência, não os parâmetros do LLM.

## 2. Os tipos de memória

As ciências cognitivas oferecem uma taxonomia útil para organizar a memória de agentes. Agentes não reproduzem a memória biológica; a classificação serve como abstração para orientar decisões de arquitetura.

### Memória de trabalho — Working Memory

Guarda o que o agente precisa para a tarefa em andamento: mensagens da conversa atual, instruções de sistema, estado da execução, resultados intermediários de ferramentas e documentos recuperados durante a interação. Parte dessas informações entra na janela de contexto do modelo; outra parte permanece no estado que a aplicação mantém durante a execução.

### Memória episódica — Episodic Memory

Guarda experiências anteriores. Num agente de IA, você a implementa armazenando conversas, eventos, ações executadas e resultados. Um exemplo:

> Em uma interação anterior, o usuário pediu uma API em Flask.

O registro descreve um acontecimento específico, preso a uma conversa passada.

### Memória semântica — Semantic Memory

Guarda fatos, conceitos e preferências extraídos de várias experiências. A partir de algumas conversas, o agente pode concluir:

> O usuário prefere Flask para aplicações Python.

O registro semântico representa o conhecimento extraído da conversa. A arquitetura ainda pode guardar o diálogo original separadamente, por exemplo, para rastrear a origem de uma preferência.

### Memória procedural — Procedural Memory

Guarda regras e formas de execução:

> Sempre que gerar uma aplicação Python, inclua testes automatizados e documentação das APIs.

Uma memória assim orienta o agente em tarefas futuras.

| Tipo de memória | Representação | Exemplo |
|---|---|---|
| Trabalho | Contexto e estado atual | Pedido para criar uma API |
| Episódica | Experiências anteriores | Conversa sobre um projeto Python |
| Semântica | Fatos e preferências | Preferência por FastAPI |
| Procedural | Regras e procedimentos | Sempre incluir testes automatizados |

Os quatro tipos podem coexistir na mesma arquitetura.

## 3. Memory Engineering e Context Engineering

Context Engineering vai além de escrever bons prompts: trata de gerenciar tudo o que chega ao modelo durante uma tarefa, como documentos selecionados, conhecimento recuperado, histórico, resultados de ferramentas e o tamanho do contexto. A engenharia de memória complementa essa prática, e a divisão de trabalho fica assim:

- **Memory Engineering** decide o que guardar, como representar, quando atualizar e quando esquecer.
- **Context Engineering** decide o que entregar ao modelo numa interação específica.

Sua aplicação pode ter milhares de informações sobre um usuário, e uma tarefa vai precisar de poucas. Se ele pede uma API, a preferência por FastAPI importa; o gosto musical dele, não. A seleção precisa considerar a relevância para a tarefa e as permissões de acesso à informação.

## 4. O ciclo de vida da memória

Memória persistente envolve mais etapas do que gravar e ler.

**Ingestão.** O sistema recebe informações das interações do usuário ou de outras fontes autorizadas.

**Extração.** O sistema identifica o que vale virar conhecimento persistente. Uma conversa longa pode conter uma única preferência que merece ser lembrada.

**Representação.** Você escolhe o formato: turnos originais, documentos com embeddings, resumos, fatos estruturados, perfis de usuário, grafos de conhecimento ou relações entre fatos.

**Consolidação.** O sistema trata redundâncias, mudanças de preferência e contradições. Uma informação nova pode complementar, substituir ou contradizer uma memória antiga.

**Recuperação.** O sistema seleciona as memórias relevantes para a interação, com busca semântica, filtros, busca textual ou estratégias híbridas.

**Utilização.** As memórias recuperadas entram no contexto do agente.

**Esquecimento.** O sistema remove, desativa ou restringe informações que não devem mais fazer parte da memória.

Governança, isolamento entre usuários, segurança, retenção e autorização atravessam todas as etapas.

![Ciclo de vida da memória.](../../../../public/images/memory-engineering/02-ciclo-de-vida.png)

Algumas arquiteturas priorizam a recuperação de experiências passadas; outras transformam essas experiências em conhecimento derivado.

## 5. Cinco estratégias de memória

O Azure Agent Memory Lab oferece cinco estratégias numa interface em Streamlit.

### 5.1. No Memory

A referência sem memória persistente do laboratório. O modelo recebe o necessário para a interação atual e nada de conversas anteriores. Serve para ver como o agente se comporta sem acesso às preferências que você já informou.

### 5.2. Full History

A forma mais simples de dar continuidade: guardar o histórico e reenviá-lo ao modelo. As conversas anteriores funcionam como memória episódica.

No playground, o modelo recebe os turnos anteriores da conversa atual em ordem. Se você menciona Flask e depois FastAPI na mesma conversa, cabe ao LLM interpretar a mudança. A arquitetura não consolida os registros, e uma nova conversa começa com histórico vazio.

### 5.3. FAISS Vector Memory

Em vez de reenviar o histórico inteiro, você recupera só os trechos parecidos com a pergunta atual. No laboratório, usei FAISS para buscar turnos históricos por similaridade, num padrão próximo de RAG. O playground usa embeddings lexicais e mantém a memória durante a sessão do navegador, inclusive entre conversas; o experimento arquivado usou embeddings semânticos.

A busca vetorial ajuda a selecionar informações relevantes, mas não distingue, por si só, uma preferência atual de uma antiga. "Prefiro Flask" e "agora uso FastAPI" são semanticamente próximos, e a similaridade não diz qual dos dois representa o estado atual.

Usei K=5 como configuração provisória. É uma escolha deste laboratório, não uma recomendação.

### 5.4. Microsoft Foundry Memory

O Foundry Memory extrai, persiste, recupera e atualiza memórias como serviço gerenciado. Em vez de turnos brutos, você trabalha com informações derivadas, como perfis e preferências. Ele se integra ao Foundry Agent Service ou funciona sozinho pelas APIs de Memory Store.

### 5.5. Azure Cosmos DB Agent Memory Toolkit

O toolkit oferece componentes para montar um sistema de memória sobre Azure Cosmos DB e modelos de IA. Além de armazenar, ele processa, extrai e recupera informações, e deixa com a aplicação o controle sobre armazenamento, infraestrutura e pipeline. No laboratório, rodei o processamento localmente em Python, conectado ao Cosmos DB e ao Azure OpenAI.

| Estratégia | Representação da memória |
|---|---|
| No Memory | Sem memória persistente |
| Full History | Histórico original de interações |
| FAISS Vector Memory | Turnos históricos indexados |
| Foundry Memory | Memórias derivadas gerenciadas pelo serviço |
| Cosmos DB Agent Memory Toolkit | Turnos, fatos derivados, resumos e relações |

No laboratório, a geração da resposta fica separada do processamento da memória. A estratégia selecionada recupera informações para o usuário e a sessão em questão; a aplicação monta o contexto para gerar a resposta. Por padrão, as três estratégias locais usam um simulador determinístico; a geração pelo Azure OpenAI é opcional. Assim, podemos inspecionar o que cada estratégia acrescenta à resposta sem confundir a representação da memória com o comportamento do modelo.

![Arquitetura do Azure Agent Memory Lab.](../../../../public/images/memory-engineering/03-arquitetura-laboratorio.png)

## 6. Memória com Microsoft Foundry

No Foundry Memory, o componente central é o Memory Store, que guarda as informações persistidas. Você associa cada conjunto de memórias a um escopo, o que separa usuários ou entidades. O serviço usa um modelo de linguagem e um modelo de embeddings para processar o conteúdo.

Na demonstração, usei:

- GPT-4.1-mini para processar as memórias.
- text-embedding-3-small para embeddings.
- Microsoft Entra ID para autenticação.
- Um escopo independente para cada usuário sintético.

### Integração nativa com Foundry Agent Service

Você pode associar um Memory Store a um agente no Foundry e deixar o serviço cuidar da memória dentro do fluxo de conversa. Ao validar pelo Playground do Foundry, vi o serviço criar um registro do tipo `user_profile` com a preferência consolidada do usuário. Essa integração tira da sua aplicação boa parte da lógica de gerenciamento de memória.

### Uso direto da Memory Store API

Também dá para chamar as APIs de Memory Store sem criar um agente no Foundry. Assim a aplicação controla explicitamente:

- O envio de informações para processamento.
- A recuperação e a inspeção de memórias.
- A exclusão de itens.
- O gerenciamento de escopos.

No Azure Agent Memory Lab, segui esse caminho para encaixar o Foundry Memory na minha própria geração de respostas. O exemplo standalone está em [`examples/foundry_memory_demo.py`](https://github.com/gilbertossoares/azure-agent-memory/blob/main/examples/foundry_memory_demo.py), e o repositório documenta configuração e autenticação.

Para executar o exemplo com um Memory Store já configurado, use os comandos abaixo na raiz do projeto. O primeiro verifica o acesso; o segundo processa dados sintéticos, recupera memórias, exclui o item selecionado e limpa os escopos criados pela demonstração.

```bash
uv run --locked python examples/foundry_memory_demo.py --check
uv run --locked python examples/foundry_memory_demo.py --live
```

Atenção às permissões: além do acesso do usuário ao projeto, verifique as permissões da identidade gerenciada do Foundry para acessar os recursos de inferência usados no processamento da memória.

## 7. Memória com Azure Cosmos DB Agent Memory Toolkit

Nesta abordagem, você integra o pipeline de processamento à aplicação e usa o Cosmos DB para persistir e recuperar as memórias. Na demonstração, usei a versão `0.4.1b1` com processamento local em Python, sobre:

- Azure Cosmos DB for NoSQL.
- GPT-4.1-mini para processamento.
- text-embedding-3-small para embeddings.
- Índices vetoriais e de texto completo.
- Chaves de partição hierárquicas por tenant e usuário nos containers principais.

Essa configuração dispensou Azure Functions e Durable Functions.

### Organização do armazenamento

O toolkit distribui as informações em containers:

| Container | Finalidade |
|---|---|
| `memories` | Memórias e fatos derivados |
| `memories_turns` | Turnos originais das interações |
| `memories_summaries` | Resumos derivados |
| `counter` | Controle do processamento |
| `leases` | Infraestrutura auxiliar do toolkit |

Com essa separação, você distingue o que o usuário disse do que o pipeline derivou. O toolkit também registra relações entre fatos, inclusive quando dois fatos se contradizem.

Como você acessa o Cosmos DB diretamente, também ajusta particionamento, indexação e capacidade. Isso atende aplicações com requisitos específicos de integração e customização, e em troca coloca mais operação nas suas mãos.

O exemplo standalone está em [`examples/cosmos_memory_demo.py`](https://github.com/gilbertossoares/azure-agent-memory/blob/main/examples/cosmos_memory_demo.py). O repositório documenta infraestrutura, dependências e autenticação.

No modo local, o toolkit recebe os turnos por `upsert_memory` e o exemplo aguarda explicitamente `process_now` para concluir o processamento. Com a conta e os containers já configurados conforme o [guia de configuração](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/cosmos-memory-mvp.md), os comandos para reproduzir a demonstração são:

```bash
uv sync --locked --extra cosmos
uv run --locked --extra cosmos python examples/cosmos_memory_demo.py --check
uv run --locked --extra cosmos python examples/cosmos_memory_demo.py --live
```

O `--check` verifica a conectividade sem chamar os modelos. O `--live` executa inferência e operações de dados no Azure, usando dois usuários sintéticos e limpeza restrita às partições criadas pela execução.

## 8. Azure Agent Memory Lab na prática

No playground em Streamlit, você escolhe a estratégia de memória, alterna entre usuários sintéticos, abre conversas novas e inspeciona o que foi gravado e o que foi recuperado.

Código-fonte: [Azure Agent Memory Lab](https://github.com/gilbertossoares/azure-agent-memory) O [README](https://github.com/gilbertossoares/azure-agent-memory/blob/main/README.md) e o [guia de pré-requisitos](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/prerequisites.md) explicam a configuração dos recursos Azure. Com Python 3.12 e uv, execute na raiz do repositório:

```bash
uv sync --locked --extra playground
uv run --locked --extra playground streamlit run app/streamlit_app.py
```

Abra `http://localhost:8501`. Para habilitar Cosmos DB, adicione `--extra cosmos` aos dois comandos. Configure as variáveis de ambiente antes de iniciar e habilite **Allow live Azure actions** para as estratégias gerenciadas. **Use Azure OpenAI for answers** habilita a geração de respostas pelo modelo configurado.

![Interface do Streamlit.](../../../../public/images/memory-engineering/04-Azure-Agent-Memory-Lab.png)

### Etapa 1 — Informe uma preferência

Selecione Reader A e a estratégia desejada. Para Foundry ou Cosmos, informe a preferência no campo **Preference to save** e clique em **Save preference**; nas estratégias locais, envie a mensagem pelo chat. Use:

> Para meus novos projetos Python, prefiro utilizar Flask como framework web.

Depois do processamento, abra a aba **Memory**. No Full History, você vê o turno original. Na memória vetorial, o mesmo turno indexado para busca por similaridade. No Foundry Memory e no Cosmos DB Toolkit, você vê representações derivadas da preferência.

### Etapa 2 — Recupere a preferência numa conversa nova

Clique em **New conversation**, mantenha o mesmo usuário e pergunte no chat:

> Qual framework web eu prefiro utilizar nos meus projetos Python?

Com No Memory, o modelo não recebe a preferência informada na conversa anterior. Full History também começa vazio em uma nova conversa; para demonstrar seu recall, repita a pergunta na conversa original. FAISS, Foundry e Cosmos recuperam informações dentro dos respectivos limites de persistência.

O playground permite inspecionar três camadas: o registro armazenado, o contexto recuperado e a resposta gerada. Com isso você separa três perguntas: a preferência foi persistida? Foi recuperada para esta interação? O modelo a usou corretamente? Uma resposta positiva a uma delas não garante a seguinte.

### Etapa 3 — Mude a preferência

Salve a nova preferência pelo mesmo mecanismo da etapa 1:

> Minha preferência mudou. Agora utilizo FastAPI em vez de Flask para meus novos projetos Python.

Usuários mudam de ideia o tempo todo, e o sistema de memória precisa acompanhar. Depois do processamento, abra a aba **Memory**, inicie outra conversa e repita a pergunta sobre o framework. Inspecione os registros e o contexto recuperado.

Repita com cada estratégia e seu próprio escopo. No Full History, faça a recuperação na mesma conversa em que registrou a atualização. Ao terminar, use **Reset memory** com confirmação para limpar cada combinação de usuário e estratégia gerenciada antes de fechar o navegador.

## 9. Consolidação versus registro explícito de conflitos

No Foundry Memory, a preferência inicial virou este registro semântico:

```text
User prefers Flask as the Python web framework for new projects.
```

Depois da mudança, o mesmo registro passou a dizer:

```text
User prefers FastAPI as their Python web framework instead of Flask.
```

O identificador da memória não mudou. O serviço reescreveu o registro existente em vez de criar outro.

O Cosmos DB Toolkit fez outra coisa. Manteve o primeiro fato:

```text
For new Python projects, the user's preferred web framework is Flask.
```

E criou um segundo:

```text
The user changed their preferred Python web framework from Flask to FastAPI and now prefers FastAPI for new projects.
```

O toolkit ainda ligou os dois pela propriedade `conflicts_with`, numa relação bidirecional classificada como `inconsistent`. Os dois fatos ficaram guardados, com a contradição marcada. Durante essa execução, o pipeline também registrou um aviso de referência a um turno não resolvida; o novo fato ainda foi persistido e recuperado. Não investiguei a causa do aviso.

![Consolidação versus Conflito.](../../../../public/images/memory-engineering/05-consolidacao-versus-conflito.png)

| Aspecto | Foundry Memory | Cosmos DB Toolkit |
|---|---|---|
| Preferência inicial | Flask | Flask |
| Atualização | FastAPI | FastAPI |
| Registro original | Atualizado | Preservado |
| Novo registro | Não criado nesse caso | Criado |
| Tratamento observado | Consolidação | Relação explícita de inconsistência |

Esses resultados valem para as configurações, os modelos e os cenários deste laboratório. Não provam que o Foundry sempre consolida nem que o Cosmos DB sempre preserva conflitos.

A consolidação simplifica a representação do estado atual do conhecimento, mas depende da interpretação correta das novas informações. Preservar fatos e suas relações favorece a rastreabilidade, mas exige uma estratégia para interpretar conflitos durante a recuperação e a construção do contexto. A aplicação pode, por exemplo, considerar a data de atualização e a natureza da relação entre os fatos antes de enviar uma preferência ao modelo.

## 10. Isolamento entre usuários

Uma resposta personalizada só pode usar informações que pertencem ao usuário autorizado. Para testar isso, criei um segundo usuário sintético com outra preferência:

> Para meus novos projetos Python, prefiro utilizar Django como framework web.

Selecione Reader B e salve a preferência por Django pelo mesmo mecanismo da etapa 1. Abra uma conversa nova com esse usuário, pergunte qual framework ele prefere e inspecione registros e contexto.

Nas demonstrações standalone, o Foundry Memory devolveu a preferência do segundo escopo, e o Cosmos DB Toolkit devolveu a da segunda partição. Nenhuma consulta do segundo usuário trouxe dados do primeiro.

Escopos e partições separam os dados, mas não substituem autenticação e autorização. Em produção, derive os identificadores de usuário e tenant de identidades autenticadas e autorize cada operação de memória. O playground usa usuários sintéticos só para demonstração.

## 11. O que significa esquecer?

Se o agente guarda uma preferência sua e você pede que ele a esqueça, o que deve acontecer?

Há pelo menos duas leituras. Na comportamental, o agente para de usar a informação nas respostas. Na de armazenamento, a informação sai dos registros. As duas não coincidem: você pode instruir o agente a ignorar um dado que continua no histórico ou em outra representação.

Para ver a diferença, executei exclusões explícitas nos registros.

### Exclusão no Foundry Memory

O Foundry tinha consolidado FastAPI no mesmo registro que antes dizia Flask. Excluí esse registro, o serviço confirmou a operação, e a consulta seguinte devolveu uma lista vazia.

### Exclusão no Cosmos DB Agent Memory Toolkit

No Cosmos DB, Flask e FastAPI eram fatos separados. Excluí o fato do FastAPI, e a consulta seguinte deixou de trazê-lo. O fato do Flask continuou lá.

| Operação | Foundry Memory | Cosmos DB Toolkit |
|---|---|---|
| Salvar Flask | Registro A: Flask | Fato A: Flask |
| Atualizar para FastAPI | Registro A: FastAPI em vez de Flask | Fato A: Flask e fato B: FastAPI |
| Tratamento observado da inconsistência | Consolidação no mesmo registro | Relação explícita `conflicts_with` (`inconsistent`) |
| Excluir a memória atualizada | Registro A excluído | Fato B excluído |
| Recuperar novamente | Lista vazia | Fato A: Flask |

*Resultados observados nas demonstrações standalone. Os identificadores A e B são abreviações ilustrativas dos registros reais.*

Ao apagar o fato sobre FastAPI, o Flask permaneceu recuperável e tornou-se o único fato retornado pela consulta. Sem uma política de tratamento de preferências desatualizadas, o agente poderia interpretar esse registro como a preferência atual, mesmo sem o usuário ter manifestado a intenção de voltar ao Flask.

Para reproduzir a exclusão individual, use os exemplos standalone do repositório. O playground oferece **Reset memory**, que limpa o escopo ou a partição sintética inteira, não um item individual.

Ao projetar o esquecimento, considere:

- Esquecimento comportamental.
- Exclusão de registros específicos.
- Remoção de fatos relacionados e de informações derivadas.
- Retenção de históricos e possibilidade de reprocessamento.
- Políticas de retenção e privacidade.

As demonstrações verificaram que as APIs reconheceram a exclusão e que as consultas seguintes mudaram. Não avaliei a eliminação física em backups ou em representações internas dos serviços, nem a chance de um reprocessamento recriar o fato. E o fato de uma memória não aparecer na busca, sozinho, não prova que o agente deixou de usá-la.

Antes de construir um agente que esquece, você precisa definir o que esquecer significa para a sua aplicação.

## 12. Escolhendo uma arquitetura de memória

Os requisitos decidem a arquitetura. Se a aplicação só precisa do que aconteceu recentemente, um histórico simples pode ser suficiente. Para selecionar experiências relevantes em um histórico longo, a busca vetorial é uma alternativa. Se precisa extrair preferências, consolidar conhecimento e gerenciar o ciclo de vida da memória, vale usar componentes especializados.

| Característica | Foundry Memory | Cosmos DB Agent Memory Toolkit |
|---|---|---|
| Abordagem | Serviço gerenciado | Toolkit integrado à aplicação |
| Processamento | Gerenciado pelo serviço | Local ou remoto, conforme arquitetura |
| Persistência | Abstraída pelo serviço | Azure Cosmos DB |
| Controle do armazenamento | Por meio das APIs disponíveis | Configuração direta da infraestrutura |
| Representação observada | Perfil consolidado | Fatos e relações |
| Customização | Conforme capacidades do serviço | Maior controle do pipeline |
| Responsabilidades operacionais | Parte abstraída pelo serviço | Maior participação da aplicação |
| Integração | Foundry Agent Service ou APIs diretas | Pipeline de memória integrado à aplicação |

O Foundry Memory atende quem quer memória gerenciada, principalmente dentro do Foundry Agent Service. O Cosmos DB Toolkit atende quem precisa controlar persistência, integração e processamento. Nada impede combinar os dois com armazenamento estruturado, busca vetorial ou outros componentes. A pergunta que importa é quais responsabilidades ficam com a sua aplicação e quais você delega a um serviço.

### Sobre a avaliação realizada

O Azure Agent Memory Lab é um ambiente demonstrativo. Exercitei as implementações com recursos reais do Azure, usuários sintéticos e cenários de recuperação, atualização, isolamento e exclusão.

Não fiz uma comparação controlada de desempenho. As duas arquiteturas usam pipelines e caminhos de processamento diferentes, e o Cosmos DB, por exemplo, admite várias estratégias de particionamento, indexação, throughput e processamento. Por isso a análise fica nas características de arquitetura e nos comportamentos observados. Os artefatos experimentais adicionais estão no repositório.

## 13. Governança: o outro lado da hiperpersonalização

Quando o agente passa a guardar informações sobre você, ele ganha continuidade e também passa a carregar dados pessoais. Uma arquitetura de produção precisa responder:

- O que pode virar memória e o que nunca deve virar.
- Quem acessa e modifica as memórias.
- Como o usuário inspeciona, corrige e exclui o que o agente sabe sobre ele.
- Como tratar informações vindas de fontes não confiáveis.
- Por quanto tempo guardar cada informação.

Uma memória recuperada também pode carregar instruções ou conteúdo não confiável. Não dê a ela a mesma autoridade das instruções de sistema. Isolamento, validação e controle de contexto reduzem o risco de memória contaminada, vazamento de dados e uso de preferências desatualizadas.

## Conclusão

Durante o desenvolvimento do Azure Agent Memory Lab, o que mais chamou minha atenção foi a forma como cada arquitetura tratou uma mudança de preferência. O Foundry Memory atualizou um registro existente; o Cosmos DB Agent Memory Toolkit preservou os dois fatos e registrou a inconsistência entre eles. Ao excluir a preferência por FastAPI, a consulta ao Foundry retornou vazia, enquanto o Cosmos DB ainda recuperava a preferência anterior por Flask.

Esse resultado mudou a forma como passei a olhar para arquiteturas de memória. Antes de escolher um mecanismo de armazenamento ou recuperação, precisamos definir como representar o conhecimento sobre o usuário, como tratar mudanças e quais informações devem permanecer acessíveis. Uma preferência desatualizada pode comprometer uma recomendação, assim como uma política inadequada de exclusão pode manter informações que o usuário esperava remover.

O Azure Agent Memory Lab permite reproduzir esses cenários, inspecionar o contexto enviado ao modelo e experimentar outras estratégias de memória no Azure.

## Código-fonte e referências

### Projeto

- Azure Agent Memory Lab — [https://github.com/gilbertossoares/azure-agent-memory](https://github.com/gilbertossoares/azure-agent-memory)
- [README](https://github.com/gilbertossoares/azure-agent-memory/blob/main/README.md) — instruções de instalação e execução.
- [Validação do Foundry Memory](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/foundry-memory-validation.md).
- [Configuração do Cosmos DB Memory](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/cosmos-memory-mvp.md).
- [Validação do Cosmos DB Memory](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/cosmos-memory-validation.md).
- [Exemplo standalone de Foundry Memory](https://github.com/gilbertossoares/azure-agent-memory/blob/main/examples/foundry_memory_demo.py).
- [Exemplo standalone de Cosmos DB Agent Memory Toolkit](https://github.com/gilbertossoares/azure-agent-memory/blob/main/examples/cosmos_memory_demo.py).
- [Playground interativo desenvolvido com Streamlit](https://github.com/gilbertossoares/azure-agent-memory/blob/main/app/streamlit_app.py).
- [Pré-requisitos e configuração](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/prerequisites.md).

### Documentação técnica

- [Microsoft Foundry Memory](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/memory-usage).
- [Azure Cosmos DB Agent Memory Toolkit](https://github.com/AzureCosmosDB/AgentMemoryToolkit).
- [Agent Memory Toolkit — versão 0.4.1b1](https://pypi.org/project/azure-cosmos-agent-memory/0.4.1b1/).
- [Vector Search in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/vector-search).
- [Azure Cosmos DB Indexing Policies](https://learn.microsoft.com/en-us/azure/cosmos-db/index-policy).
- [FAISS](https://github.com/facebookresearch/faiss).

### Tags

Artificial Intelligence, AI Agents, Memory Engineering, Context Engineering, Hyperpersonalization, Microsoft Foundry, Azure Cosmos DB, Azure OpenAI, RAG, Generative AI.
