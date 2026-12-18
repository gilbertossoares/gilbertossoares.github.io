---
title: 'Engenharia de Retrieval: além da busca vetorial — padrões e arquiteturas RAG no Azure'
description: 'Como escolher mecanismos, representações e orquestração de retrieval para RAG no Azure, da busca híbrida ao GraphRAG, SQL e recuperação agêntica.'
pubDate: '2026-12-18'
heroImage: '../../../../public/images/retrieval/cover-Retrieval.png'
lang: "pt-BR"
translationKey: "daily-retrieval-engineering"
---

Ao projetar um assistente corporativo para consultar contratos, normas internas e indicadores financeiros, é natural começar pela busca vetorial: extrair o texto dos documentos, dividi-lo em chunks, gerar embeddings e recuperar os fragmentos mais próximos da pergunta.

Esse desenho funciona bem para localizar uma cláusula contratual ou explicar um procedimento. Mas o que acontece quando a pergunta é sobre o valor total pago a fornecedores em determinado trimestre? Ou quando precisamos identificar todos os sistemas dependentes de uma infraestrutura indisponível? E quando a resposta depende de um gráfico presente em um relatório digitalizado?

As três perguntas exigem conhecimento externo, mas não necessariamente o mesmo mecanismo de recuperação. Para a primeira, uma agregação sobre dados estruturados é o caminho natural. Para a segunda, uma representação de relacionamentos facilita a investigação. Na terceira, a resposta depende da preservação da informação visual.

É nesse ponto que uma implementação de Retrieval-Augmented Generation (RAG) deixa de ser apenas uma integração entre um modelo de linguagem e um banco vetorial e passa a ser um problema de engenharia de recuperação de informação.

Minha proposta é partir da necessidade de informação e evoluir a arquitetura conforme os problemas aparecem. Para cada estratégia, apresento uma implementação de referência no Azure, seus componentes e trade-offs. Uso os artigos científicos como fundamento conceitual; as arquiteturas são propostas de adaptação, ainda sem validação experimental.

## 1. O que estamos projetando quando construímos um RAG?

Desde a [proposta original de RAG](https://arxiv.org/abs/2005.11401), publicada em 2020, o princípio é combinar o conhecimento do modelo com informações recuperadas de uma fonte externa.

Nas aplicações atuais, o conceito costuma ser empregado em sentido mais amplo: uma aplicação recupera evidências externas e as utiliza para fundamentar a geração. Esse uso é mais amplo que o método de treinamento original.

Uma maneira de entender o problema é separar três elementos: a necessidade de informação do usuário, as evidências disponíveis e o processo utilizado para selecionar essas evidências. Uma pergunta pode ser semanticamente próxima de um documento sem que o documento contenha a resposta. Da mesma forma, uma resposta pode ser fiel aos fragmentos recuperados e ainda estar incorreta porque faltou uma fonte relevante.

Essa separação também ajuda a entender por que aumentar o tamanho da janela de contexto não elimina o problema de retrieval. Mesmo quando o modelo consegue receber milhares de páginas, permanecem questões de autorização, atualização, seleção, proveniência e custo. Disponibilizar mais informação não garante que a informação necessária será identificada ou interpretada corretamente.

A evolução de Naive para Advanced e Modular RAG, descrita neste [survey sobre arquiteturas RAG](https://arxiv.org/abs/2312.10997), mostra como os pipelines se tornaram mais flexíveis. Na prática, busca híbrida, hierarquia de documentos e recuperação agêntica são escolhas que coexistem na mesma solução.

## 2. Uma taxonomia para engenharia de retrieval

Para organizar essas escolhas, utilizo seis dimensões. É uma classificação que proponho para orientar o desenho de soluções, não uma taxonomia oficial.

![Figura 1 — As seis dimensões da engenharia de retrieval](../../../../public/images/retrieval/01-retrieval-taxonomy-pt.png)

*Figura 1. Seis dimensões complementares da engenharia de retrieval. Segurança, governança e avaliação atravessam todas elas.*

| Dimensão | Pergunta arquitetural | Exemplos |
|---|---|---|
| Fontes de conhecimento | Onde está a informação? | Documentos, tabelas, APIs, mídia |
| Representação | Como ela é organizada? | Chunks, árvores, grafos, ontologias |
| Mecanismo | Como localizar evidências? | Sparse, dense, hybrid, SQL, graph traversal |
| Otimização da consulta | Como expressar melhor a necessidade? | Rewriting, multi-query, HyDE, decomposition |
| Otimização do contexto | O que deve chegar ao modelo? | Reranking, deduplicação, compressão, parent-child |
| Orquestração | Como controlar a recuperação? | Estática, adaptativa, corretiva, agêntica |

A distribuição das fontes é um atributo adicional: tanto um fluxo determinístico quanto um agente conseguem executar uma busca federada. Granularidade, atualização, autonomia e segurança também atravessam as dimensões. Filtros de metadados podem melhorar a relevância, mas filtros de autorização são requisitos de elegibilidade, não etapas opcionais de otimização.

Considere um assistente que consulta normas e indicadores financeiros. Ele pode usar documentos representados por chunks, busca híbrida sobre esses documentos, consultas SQL para valores agregados e decomposição da pergunta em duas necessidades de informação. Após recuperar as evidências, seleciona os trechos necessários e gera uma resposta com citações. Nenhuma dessas decisões exige que as demais sejam substituídas.

Essa visão permite avaliar e evoluir os componentes da arquitetura separadamente.

## 3. Recuperação lexical, densa e híbrida

Em novembro de 2026, [Azure AI Search passou a se chamar Foundry IQ](https://learn.microsoft.com/en-us/azure/search/whats-new), sem alteração do serviço ou dos endpoints. Neste artigo, uso Azure AI Search para as APIs diretas de indexação e busca, e Foundry IQ para as APIs de recuperação gerenciada com knowledge sources e knowledge bases. É uma distinção entre camadas de acesso ao mesmo serviço.

### Recuperação esparsa (*sparse retrieval*)

Uma das abordagens clássicas de recuperação esparsa é a busca lexical, que explora correspondências entre termos da consulta e do documento. O BM25 pondera fatores como frequência dos termos, raridade na coleção e comprimento do documento. É especialmente interessante quando a identidade literal de um termo importa: códigos de erro, identificadores de contratos, nomes de produtos e referências normativas.

Se a pergunta menciona o contrato CT-2026-047, recuperar documentos sobre contratos semanticamente semelhantes pode ser menos útil que localizar exatamente esse identificador. Ainda assim, tokenização, analisadores e configuração dos campos influenciam a correspondência. Um campo destinado a identificadores pode precisar de tratamento diferente de um campo de texto livre.

Recuperação esparsa não se limita ao BM25. [SPLADE](https://arxiv.org/abs/2107.05720) utiliza representações esparsas aprendidas, incluindo expansão e ponderação de termos. É uma distinção relevante: nem toda recuperação neural depende de vetores densos.

### Recuperação densa (*dense retrieval*)

Na recuperação densa, consultas e documentos são codificados em representações vetoriais compatíveis. O trabalho [Dense Passage Retrieval (DPR)](https://arxiv.org/abs/2004.04906) exemplifica esse paradigma. A similaridade entre representações pode localizar passagens que utilizam vocabulários diferentes, mas expressam conceitos relacionados.

Distingo o modelo de embeddings do algoritmo de busca. O primeiro produz a representação; o segundo localiza candidatos. [HNSW](https://arxiv.org/abs/1603.09320), por exemplo, é uma técnica de busca aproximada de vizinhos, não um modelo de embeddings. A busca exaustiva serve como referência para medir perdas de recuperação introduzidas pela aproximação, embora seu custo dependa da escala.

Também existem arquiteturas neurais que utilizam múltiplos vetores por documento ou passagem. [ColBERT](https://arxiv.org/abs/2004.12832) utiliza interação tardia entre representações contextualizadas de tokens. Seu mecanismo de scoring não deve ser confundido com a comparação de dois embeddings únicos.

### Busca híbrida (*hybrid retrieval*) e reranking

A busca híbrida combina mecanismos complementares, normalmente lexical e vetorial. No Azure AI Search, a busca híbrida utiliza Reciprocal Rank Fusion (RRF) para combinar os rankings ([documentação do Azure](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking)). Para uma evidência d presente em uma ou mais listas, uma formulação típica é:

`RRF(d) = Σ 1 / (c + rank_i(d))`

O RRF utiliza as posições dos documentos nas listas, evitando combinar diretamente pontuações produzidas em escalas distintas. Uso a constante `c` para distingui-la do parâmetro `k` da consulta vetorial; `c` controla a influência das posições, não o tamanho do contexto.

O [Semantic Ranker](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview) reordena até 50 candidatos com sinais adicionais de relevância textual. RRF e reranking cumprem funções distintas: o primeiro combina listas; o segundo refina os candidatos. Se a evidência correta ficou fora da lista inicial, a reordenação não vai recuperá-la.

Em uma consulta híbrida com ranking semântico, recomendo começar com `k: 50`. Em APIs de preview, como a `2026-11-01-preview`, `hybridSearch.maxTextRecallSize` permite controlar quantos resultados lexicais participam do RRF. O total de candidatos distintos e elegíveis depende das listas e dos filtros.

O orçamento final de contexto é outra decisão: o modelo não precisa receber os 50 candidatos. A [documentação de consultas híbridas](https://learn.microsoft.com/en-us/azure/search/hybrid-search-how-to-query) detalha a configuração.

### Arquitetura de referência no Azure

A arquitetura clássica utiliza Azure Blob Storage ou ADLS Gen2 como fonte documental. Para a ingestão, recomendo usar indexadores e skills do Azure AI Search ou um pipeline customizado em Azure Functions ou Container Apps Jobs. O texto é fragmentado e, quando necessário, transformado em embeddings por um modelo disponibilizado no Microsoft Foundry.

O índice mantém campos textuais, vetoriais, identificadores de origem, versões e metadados de autorização. Durante a inferência, um backend em Azure Container Apps aplica as restrições de acesso, executa a consulta e seleciona as evidências que serão enviadas ao modelo generativo.

![Figura 2 — Classic e Advanced RAG no Azure](../../../../public/images/retrieval/02-classic-advanced-rag-pt.png)

*Figura 2. Pipeline de indexação e recuperação clássica ou avançada no Azure, ilustrado com busca híbrida. Transformações e reranking são opcionais; os caminhos lexical e vetorial também podem ser executados isoladamente.*

Essa arquitetura oferece uma base simples para comparar BM25, recuperação densa, busca híbrida e busca híbrida com ranking semântico. Ela não depende de um agente para funcionar. Antes de adicionar novas camadas, vale identificar se os problemas observados estão na extração, no chunking, na consulta, na recuperação ou na geração.

### Exemplo: consulta híbrida com filtro de segurança

A consulta abaixo procura uma cláusula contratual com busca textual e vetorial, ranking semântico e restrição de acesso por grupos. Uso a API REST estável `2026-10-01` e a vetorização integrada para evitar a necessidade de inserir um array de embeddings no exemplo.

`POST https://<search-service>.search.windows.net/indexes/contratos/docs/search?api-version=2026-10-01`

```json
{
  "search": "cláusulas de penalidade por atraso na entrega",
  "vectorQueries": [
    {
      "kind": "text",
      "text": "cláusulas de penalidade por atraso na entrega",
      "fields": "contentVector",
      "k": 50
    }
  ],
  "queryType": "semantic",
  "semanticConfiguration": "contratos-semantic",
  "filter": "allowedGroupIds/any(g: search.in(g, 'grupo-auditoria,grupo-contratos'))",
  "vectorFilterMode": "preFilter",
  "select": "chunkId,content,documentId,sourcePage",
  "top": 10
}
```

Para executar, o índice precisa de um perfil vetorial com vetorizador compatível com os embeddings indexados, configuração semântica e campos recuperáveis conforme o exemplo. `allowedGroupIds` é uma coleção de strings marcada como `filterable`; os identificadores representam grupos fictícios.

- `k: 50` define a recuperação vetorial de candidatos; `top: 10` limita os resultados retornados à aplicação.
- `preFilter` restringe a seleção de candidatos vetoriais antes da busca; o filtro global também restringe a parte textual.
- A aplicação autentica o usuário e constrói o filtro com os grupos efetivamente autorizados, sem aceitar uma lista enviada pelo cliente ou pelo LLM. Se não houver autorização resolvida, a operação deve falhar de forma fechada, sem remover o filtro.

Exemplo estático de [vetorização integrada](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-query) e [filtro de segurança gerenciado pela aplicação](https://learn.microsoft.com/en-us/azure/search/search-security-trimming-for-azure-search); o filtro não substitui a autenticação do serviço nem implementa a ACL nativa.

**Quando evoluir:** se a busca híbrida retorna documentos relevantes, mas a pergunta é ambígua ou as evidências chegam incompletas ao modelo, o próximo passo pode ser melhorar a consulta e o contexto, sem trocar o índice.

## 4. Otimizando a consulta e o contexto

Uma consulta formulada em linguagem natural nem sempre é a melhor representação da necessidade de informação para um mecanismo de busca. A pergunta pode incluir referências a mensagens anteriores, termos vagos ou diferentes objetivos em uma mesma frase.

**[Reescrita de consulta (*query rewriting*)](https://aclanthology.org/2023.emnlp-main.322/)** reformula a consulta preservando sua intenção. Em uma conversa, por exemplo, “e quais são as exceções?” precisa se tornar uma pergunta explícita sobre a norma discutida anteriormente. Sem essa transformação, o buscador pode nem saber qual norma procurar.

**Múltiplas consultas (*multi-query*)** utilizam diferentes formulações de uma mesma necessidade de informação. Para uma pergunta sobre irregularidades contratuais, proponho gerar consultas sobre penalidades, descumprimento de cláusulas e relatórios de fiscalização. Os resultados precisam ser consolidados, com deduplicação e um mecanismo de ranking apropriado. Essas transformações de consulta também são discutidas no [Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval).

[HyDE](https://aclanthology.org/2023.acl-long.99/) utiliza outra transformação: gerar um documento hipotético e convertê-lo em uma representação utilizada para recuperar documentos reais. O texto hipotético pode conter erros; por isso, não deve ser apresentado ao usuário como evidência. Sua função é orientar a busca.

**Decomposição de consulta (*query decomposition*)** é especialmente útil quando a pergunta contém necessidades complementares. Para identificar fornecedores com irregularidades e calcular o impacto financeiro, uma etapa pode descobrir os contratos afetados e outra consultar os valores associados. Se a segunda etapa depende dos identificadores produzidos pela primeira, executar todas as consultas em paralelo não resolve o problema. [IRCoT](https://arxiv.org/abs/2212.10509) oferece uma referência para pensar na interação entre raciocínio e recuperação em múltiplas etapas.

Essas técnicas podem ser implementadas com Foundry Models e um backend responsável por consultar os índices e outras fontes. O Foundry IQ também oferece planejamento e decomposição gerenciados na API REST estável `2026-10-01`, com modelo configurado e esforço `low` ou `medium` ([documentação](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview)).

Depois da recuperação, a questão muda: quais evidências merecem ocupar a janela de contexto? Além do reranking, vale remover duplicatas, expandir fragmentos para incluir sua seção de origem ou aplicar compressão. Parent-child retrieval, por exemplo, permite recuperar uma passagem pequena e incorporar sua seção maior. Uma relação entre seção e fragmento já é suficiente para esse padrão.

Técnicas de compressão, como [LongLLMLingua](https://arxiv.org/abs/2310.06839), ajudam a reduzir o volume de contexto. Em aplicações corporativas, é preciso preservar datas, negações, unidades, exceções e referências. Uma cláusula que afirma que um procedimento é obrigatório, exceto em determinada condição, pode mudar completamente de significado se a exceção desaparecer.

O benefício econômico também precisa ser medido considerando o custo da própria otimização. Economizar tokens na geração pode não compensar uma etapa de compressão que exige chamadas adicionais a modelos. Essa relação depende do volume de informação, do modelo e da frequência das consultas.

**Quando evoluir:** se reformular a pergunta e reordenar os resultados não resolve questões que dependem de relações ou de uma visão do corpus inteiro, vale reconsiderar a representação do conhecimento.

## 5. Quando a representação do conhecimento precisa mudar

O pipeline clássico pressupõe que fragmentos relativamente independentes sejam unidades adequadas para recuperação. Essa hipótese funciona para muitas perguntas factuais, mas pode dificultar a identificação de temas distribuídos por centenas de documentos ou de relações indiretas entre entidades.

### RAG hierárquico (*hierarchical RAG*)

Uma alternativa consiste em organizar o corpus em diferentes níveis de abstração. O [RAPTOR](https://arxiv.org/abs/2401.18059) propõe uma árvore construída por agrupamento e sumarização recursiva. A árvore permite recuperar tanto os fragmentos originais quanto os nós resumidos, em diferentes níveis de abstração.

Imagine um conjunto de relatórios de auditoria produzidos durante cinco anos. Para uma pergunta sobre recomendações de um relatório específico, o ponto de partida são os fragmentos individuais. Uma pergunta sobre problemas recorrentes em toda a organização exige uma visão mais ampla. Resumos intermediários ajudam nessa segunda tarefa quando representam adequadamente o corpus.

Nesta arquitetura, Container Apps Jobs executam o agrupamento, a sumarização com Foundry Models e a geração de embeddings. O índice no Azure AI Search armazena nós com identificadores, níveis hierárquicos e referências aos documentos originais. O algoritmo que constrói a hierarquia é customizado; o serviço de busca fornece a infraestrutura de indexação e consulta.

O custo dessa representação não está apenas na construção inicial. Alterar documentos pode exigir recalcular resumos e dependências. Também é necessário testar se informações relevantes, especialmente fatos pouco frequentes, sobrevivem às sumarizações. Resumos construídos com documentos sujeitos a permissões diferentes não podem ser indiscriminadamente compartilhados.

### GraphRAG

Uma representação baseada em grafos permite explorar entidades e relacionamentos. No exemplo corporativo, conectar fornecedores, contratos, unidades administrativas e ocorrências facilita perguntas relacionais.

O [Microsoft GraphRAG](https://arxiv.org/abs/2404.16130) constrói uma representação de conhecimento a partir de um corpus documental e explora comunidades de entidades para apoiar consultas. O projeto disponibiliza estratégias como Local Search, Global Search e DRIFT Search ([documentação](https://microsoft.github.io/graphrag/)). A busca local explora informações relacionadas a entidades; a global utiliza relatórios de comunidades para questões abrangentes; DRIFT combina elementos dessas abordagens para refinar a investigação.

Uma implantação proposta utiliza Azure Storage para documentos e artefatos, Container Apps Jobs para indexação e modelos do Foundry para as operações de extração e sumarização. A recuperação de evidências utiliza um armazenamento vetorial compatível com a versão do projeto. O Microsoft GraphRAG funciona sem um banco de grafos dedicado.

Extrair uma relação por meio de um LLM não a transforma automaticamente em fato verificado. A arquitetura precisa manter referências aos trechos que sustentam cada relação, registrar versões e lidar com ambiguidades na identificação de entidades. O custo de indexação também pode ser expressivo quando a extração exige múltiplas chamadas ao modelo.

### RAG baseado em ontologia (*ontology-based RAG*)

Uma ontologia organiza conceitos e relações de um domínio e permite formalizar restrições e axiomas. A recomendação [OWL 2 do W3C](https://www.w3.org/TR/owl2-overview/) fundamenta esse conceito. Aqui, o ponto de partida são entidades modeladas explicitamente, como contrato, fornecedor, pagamento e unidade administrativa.

Essa representação permite formular perguntas cuja interpretação depende da semântica de negócio. Por exemplo, identificar sistemas afetados pela indisponibilidade de um componente exige saber o significado da relação de dependência, sua direção e, eventualmente, o período de validade.

No ecossistema Microsoft, Fabric Ontology oferece uma camada de conhecimento sobre dados corporativos, com integração ao Foundry IQ por uma [knowledge source documentada como preview](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-how-to-fabric-ontology). Uma alternativa é expor consultas a uma ontologia ou grafo por ferramentas customizadas. A disponibilidade da integração não elimina a necessidade de modelar corretamente as entidades e autorizar as consultas.

![Figura 3 — Representações hierárquicas, grafos e ontologias](../../../../public/images/retrieval/03-knowledge-representations-pt.png)

*Figura 3. Representações alternativas e complementares: hierarquia, grafo extraído e ontologia de domínio.*

Esses caminhos são complementares. O grafo extraído ajuda a descobrir relações ainda não formalizadas, enquanto a ontologia representa conceitos validados pelo domínio. Grafos também admitem modelagem manual, e ontologias, extração parcial de fontes existentes. Para dependências operacionais, travessias exatas ou relações com validade temporal, prefiro um grafo de domínio consultável por ferramentas tipadas. GraphRAG sobre documentos tem outro papel: explorar e sintetizar evidências distribuídas no corpus.

**Quando mudar de caminho:** se a fonte já oferece operações confiáveis sobre dados estruturados, não é necessário construir uma hierarquia ou um grafo apenas para recuperar uma agregação.

## 6. Recuperando informação sem transformar tudo em chunks

### Dados estruturados

Considere a pergunta: “Qual foi o total pago a fornecedores de infraestrutura no último trimestre?”. Se os pagamentos estão registrados em uma base transacional, recuperar fragmentos de relatórios financeiros pode trazer valores isolados, sem garantir que a soma represente todos os registros pertinentes.

Uma ferramenta de consulta estruturada executa a agregação diretamente sobre a fonte. O resultado, acompanhado dos filtros, período e unidade monetária, serve de evidência para o modelo generativo. Trabalhos como [DIN-SQL](https://arxiv.org/abs/2304.11015) exploram a decomposição e a correção de consultas geradas a partir de linguagem natural.

Uma opção é implementar ferramentas tipadas em Container Apps ou Functions que consultem Azure SQL Database. Para dados analíticos, Fabric Data Agent é outra possibilidade, inclusive mediante sua [integração em preview como fonte do Foundry IQ](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-how-to-fabric-data-agent). Em ambos os casos, a arquitetura deve respeitar o esquema autorizado e as regras de negócio.

Quando possível, prefiro oferecer operações parametrizadas, como `get_total_payments(category, start_date, end_date)`, em vez de permitir que o modelo gere qualquer comando SQL. Quando text-to-SQL for necessário, recomendo validar a estrutura da consulta, restringir os objetos acessíveis, utilizar uma identidade somente leitura, aplicar controles de acesso aos dados e limitar tempo e volume de execução.

Uma consulta sintaticamente válida ainda pode produzir uma resposta incorreta. Três exemplos: utilizar a data de emissão em vez da data de pagamento, contar registros duplicados ou ignorar cancelamentos. A avaliação deve comparar o resultado com a semântica esperada, e não apenas verificar se a execução terminou sem erro.

### RAG multimodal (*multimodal RAG*)

Informações relevantes também estão em fotografias, tabelas, diagramas, páginas digitalizadas, áudios e vídeos. Converter todo esse material em texto é uma possibilidade, mas não é a única.

Há três caminhos úteis para documentos visuais: extrair texto por OCR e análise de layout; gerar descrições textuais de imagens usando um modelo multimodal; ou recuperar diretamente representações visuais. [MuRAG](https://aclanthology.org/2022.emnlp-main.375/) explora memória multimodal para geração, enquanto [ColPali](https://arxiv.org/abs/2407.01449) utiliza representações multivetoriais de imagens de páginas para recuperação de documentos visuais.

Minha proposta usa Blob Storage para preservar o material original, Content Understanding para extração e segmentação, e Azure AI Search para indexar as representações compatíveis. Quando a interpretação depender do elemento visual, a aplicação envia a imagem original a um modelo que aceite esse tipo de entrada. Em áudio e vídeo, transcrições e referências temporais ajudam a localizar os segmentos relevantes.

O suporte nativo à busca multimodal no Azure AI Search concentra-se em documentos com texto e imagens. Para áudio e vídeo, o Content Understanding oferece extração; a segmentação, a representação e a recuperação precisam ser projetadas conforme o caso. O uso de embeddings multimodais exige compatibilidade entre as representações de consulta e documento. Uma implementação de ColPali, por exemplo, exige scoring apropriado para seus múltiplos vetores; não é suficiente armazenar um vetor genérico por página e assumir equivalência ao método original.

![Figura 4 — Recuperação estruturada e multimodal](../../../../public/images/retrieval/04-structured-multimodal-pt.png)

*Figura 4. Recuperação estruturada e multimodal, preservando evidências e proveniência.*

**Quando evoluir:** se a aplicação precisa alternar entre essas fontes ou encadear consultas dependentes, a próxima decisão é sobre o controle da recuperação.

## 7. Da recuperação estática à recuperação adaptativa e agêntica

Até aqui, tratamos principalmente de mecanismos e representações. Outra decisão diz respeito ao controle do pipeline: quem determina quais operações executar, quando repetir uma busca e quando interromper a recuperação?

### RAG adaptativo (*adaptive RAG*)

Na recuperação adaptativa, a aplicação seleciona a estratégia conforme a necessidade de informação. O [Adaptive-RAG](https://arxiv.org/abs/2403.14403) investiga essa seleção a partir da complexidade das perguntas, incluindo caminhos sem recuperação, com recuperação em uma etapa ou em múltiplas etapas.

Em um ambiente corporativo, o roteador também pode considerar natureza da fonte, exigência de atualização e sensibilidade da informação. Uma pergunta sobre uma política interna vigente não deveria seguir um caminho sem recuperação apenas porque parece simples. A necessidade de fundamentação é uma restrição de negócio.

Proponho um roteador com regras, um classificador ou um modelo do Foundry que produza uma decisão estruturada. Os mecanismos de recuperação permanecem independentes, permitindo avaliar a qualidade da decisão sem alterar todos os componentes.

### RAG corretivo (*corrective RAG*) e Self-RAG

Selecionar a estratégia inicial não garante que as evidências serão suficientes. [Corrective RAG (CRAG)](https://arxiv.org/abs/2401.15884) introduz um avaliador da relevância dos documentos recuperados, recorre à busca na web quando necessário e utiliza decomposição e recomposição da informação recuperada. No ambiente corporativo, a busca complementar se restringe a fontes autorizadas, e as ações corretivas, como reformular a consulta ou trocar de estratégia, ficam definidas antes da execução. Se o orçamento de tentativas se esgotar, deve ser possível informar que faltam evidências.

[Self-RAG](https://arxiv.org/abs/2310.11511) apresenta uma abordagem diferente, baseada em treinamento especializado e tokens de reflexão para controlar recuperação e geração. Um pipeline que pede a um LLM para avaliar sua própria resposta pode ser inspirado nesse trabalho, mas não reproduz o método original.

Scores de relevância, avaliações de modelos e sinais de confiança precisam ser calibrados empiricamente. Um score alto em um índice não significa que a afirmação recuperada seja verdadeira, atual ou suficiente para responder à pergunta.

### RAG federado e agêntico

A busca federada antecede os LLMs. Seu objetivo é localizar e combinar informações de coleções ou fontes diferentes. Uma aplicação que executa consultas predefinidas em paralelo já realiza busca federada, sem autonomia agêntica.

O RAG agêntico (*agentic RAG*) acrescenta planejamento e seleção de ferramentas, intercalando recuperação e decisões sobre os próximos passos. O trabalho [ReAct](https://react-lm.github.io/) oferece uma referência para essa interação entre raciocínio e ações externas.

Considero dois caminhos de implementação:

- **Recuperação gerenciada:** Foundry IQ, com fontes de conhecimento (*knowledge sources*) e bases de conhecimento (*knowledge bases*) que coordenam planejamento, recuperação e consolidação de evidências.
- **Orquestração customizada:** Foundry Agent Service, Microsoft Agent Framework ou um backend próprio coordenam ferramentas de busca, consultas estruturadas e APIs.

As abordagens coexistem. Recomendo definir a responsabilidade pelo planejamento para evitar trabalho duplicado: a knowledge base retorna evidências, referências e registros de atividade, ou sintetiza a resposta quando configurada. O agente consumidor coordena as etapas adicionais e ferramentas de negócio.

Na API REST estável `2026-10-01`, estão disponíveis o planejamento baseado em modelo, a síntese de respostas e os níveis de esforço `minimal`, `low` e `medium`. O planejamento por modelo requer `low` ou `medium` e um modelo compatível configurado. A API anterior, `2026-04-01`, tem um contrato de recuperação mais restrito, centrado em intenções e recuperação extrativa no esforço mínimo. Já integrações com Fabric Data Agent e Fabric Ontology permanecem em preview, com exemplos na `2026-11-01-preview`.

Esses limites são do contrato REST; SDKs e portal têm ciclos próprios de disponibilidade ([recuperação agêntica](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview), [fontes de conhecimento](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-overview) e [API de recuperação](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-retrieve)).

![Figura 5 — Orquestração adaptativa, corretiva, federada e agêntica](../../../../public/images/retrieval/05-retrieval-orchestration-pt.png)

*Figura 5. Controle adaptativo e corretivo sobre fontes autorizadas. O planejamento pode ser determinístico ou agêntico.*

Retomando o cenário de contratos, imagine uma pergunta que solicita identificar fornecedores com ocorrências graves, calcular os valores envolvidos e explicar as regras aplicáveis. Nesse fluxo, a recuperação localiza ocorrências em documentos, extrai identificadores, consulta pagamentos e recupera normas. A resposta final combina evidências de naturezas diferentes. Se a fonte financeira estiver indisponível, a aplicação deve distinguir falha de acesso de ausência de registros e declarar que essa parte da análise não pôde ser concluída.

## 8. Como escolher uma arquitetura

Não existe uma sequência obrigatória que leve de busca vetorial até agentes. A escolha começa pelas perguntas que o sistema precisa responder e pelas fontes que contêm as evidências.

| Necessidade predominante | Estratégia candidata | Implementação de referência |
|---|---|---|
| Códigos, nomes e identificadores | Recuperação esparsa ou híbrida | Azure AI Search |
| Conceitos expressos com vocabulário variado | Recuperação densa ou híbrida | Azure AI Search + embeddings |
| Consultas ambíguas ou compostas | Transformação de consulta + reranking | Foundry Models + backend + Azure AI Search |
| Temas em diferentes níveis de abstração | RAG hierárquico | Container Apps Jobs + modelos + índices |
| Relações e temas distribuídos em um corpus documental | GraphRAG | Microsoft GraphRAG + artefatos e índices |
| Dependências operacionais e consultas exatas sobre relações | Grafo ou ontologia de domínio | Fabric Ontology ou grafo consultável por ferramentas tipadas |
| Cálculos e agregações | Recuperação estruturada | Azure SQL ou Fabric Data Agent |
| Evidências visuais | RAG multimodal | Content Understanding + Azure AI Search + modelo multimodal |
| Perguntas de naturezas distintas | RAG adaptativo | Roteador + provedores |
| Recuperação insuficiente | RAG corretivo | Avaliador + política de correção |
| Múltiplas fontes e etapas dependentes | RAG federado ou agêntico | Foundry IQ ou ferramentas customizadas |

A tabela apresenta candidatos, não garantias de desempenho. Uma estratégia mais sofisticada pode introduzir mais pontos de falha, dependências, custo de atualização e latência. O baseline clássico costuma ser um ponto de partida útil para perguntas documentais, enquanto uma fonte estruturada ou visual pode justificar outro baseline desde o início.

Uma forma prática de aplicar a matriz é começar por um conjunto de perguntas reais, identificar as evidências necessárias e implementar o caminho mais simples para cada categoria. Para problemas de recuperação de identificadores, recomendo ajustar campos e analisadores; para relações, investigar grafos; para agregações, consultar a fonte estruturada. O agente entra quando há uma necessidade concreta de seleção ou encadeamento de ferramentas, e não como requisito de toda solução RAG.

## 9. Segurança, governança e operação

A autorização precisa fazer parte do processo de recuperação. Um documento que não pode ser acessado pelo usuário também não pode aparecer indiretamente em um resumo hierárquico, uma relação de grafo ou um cache compartilhado. Controlar apenas o acesso ao serviço não substitui a autorização sobre o conteúdo. As restrições devem ser aplicadas antes de disponibilizar evidências ao modelo ou ao usuário; artefatos derivados precisam preservar restrições compatíveis com suas fontes, o que não é garantido automaticamente pela simples adoção de índices, grafos ou resumos.

Microsoft Entra ID, identidades gerenciadas quando suportadas, RBAC, filtros de segurança e controles de acesso por documento compõem essa camada, conforme o cenário ([documentação](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)).

Integrações com fontes remotas podem exigir delegação da identidade do usuário. Nas knowledge sources de Fabric Data Agent e Fabric Ontology, atualmente em preview, o mecanismo usa delegação on-behalf-of (OBO) com o token do usuário para acessar o Fabric; uma identidade gerenciada do backend, isoladamente, não substitui essa delegação. Essas fontes exigem nível de esforço `low` ou `medium`, não `minimal` ([requisitos de autenticação](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-retrieve)).

Endpoints privados e Key Vault complementam o isolamento conforme a arquitetura e o suporte dos serviços. Microsoft Purview auxilia a governança quando aplicável.

A proveniência deve acompanhar cada evidência. Em um fragmento textual, isso pode significar documento, versão e página. Em uma consulta estruturada, fonte, período, filtros e unidade. Em um grafo, entidades, relações e referências aos documentos originais. Em vídeo, um intervalo temporal. A interface de recuperação deve normalizar esses metadados sem assumir que todas as modalidades têm o mesmo tipo de score.

Outro risco é o prompt injection indireto: conteúdo recuperado pode conter instruções que tentam alterar o comportamento do agente. Evidências devem ser tratadas como dados, não como autorização para executar ferramentas. Políticas de acesso, limites e operações permitidas precisam ser controlados fora do texto recuperado.

Para observar cada etapa, recomendo Application Insights, Azure Monitor e OpenTelemetry. O registro inclui estratégia selecionada, duração, quantidade de evidências, chamadas a modelos e falhas, sem inserir indiscriminadamente conteúdo sensível nos logs.

## 10. Avaliando a engenharia de retrieval

Antes de trocar a arquitetura, precisamos saber onde ela falha. Um sistema que recupera boas evidências pode gerar uma resposta ruim; um modelo pode acertar sem utilizar a evidência correta. Por isso, proponho avaliar recuperação e geração separadamente, seguindo a distinção discutida no [survey de avaliação de RAG](https://arxiv.org/abs/2405.07437).

Para uma futura avaliação experimental, proponho um corpus versionado, perguntas classificadas por necessidade de informação, referências esperadas e casos sem resposta. A unidade de relevância deve ser definida antes da comparação: passagem, documento, entidade, página ou resultado de consulta. Quando possível, manter o mesmo gerador e orçamento de contexto ajuda a isolar os efeitos da recuperação.

| Dimensão | Métricas candidatas |
|---|---|
| Recuperação | Recall@K, Precision@K, MRR, nDCG, cobertura das evidências necessárias |
| Geração | Correção factual, fidelidade e relevância |
| Proveniência | Precisão de citações e cobertura de afirmações |
| Consultas estruturadas | Exatidão semântica do resultado |
| Robustez | Abstenção correta e tratamento de falhas |
| Eficiência | Tokens, chamadas, latência P50/P95 e custo |
| Indexação | Tempo, armazenamento, atualização e custo |
| Segurança | Recuperações não autorizadas e vazamentos |

Recall@K mede a fração das evidências relevantes presentes nos K resultados. Precision@K mede a proporção dos K resultados julgados relevantes. MRR considera a posição da primeira evidência relevante, enquanto nDCG avalia a ordenação considerando graus de relevância. Essas métricas pressupõem julgamentos de relevância e unidades comparáveis. Julgamentos incompletos podem levar à classificação de evidências válidas como não relevantes. O denominador do Recall@K depende da completude do conjunto conhecido de evidências relevantes, o que limita a confiabilidade da métrica.

Para perguntas que exigem múltiplas evidências, proponho medir também a cobertura dos elementos necessários à resposta, incluindo a recuperação conjunta de todas as evidências. Defino fidelidade operacionalmente: cada afirmação material da resposta deve ser sustentada pelas evidências apresentadas, independentemente da correção factual externa. Para consultas SQL, prefiro comparar o resultado com a referência semântica em vez de priorizar um ranking de fragmentos.

Além do custo por consulta, proponho medir o custo por resposta correta:

`CPCA = custo total das execuções / número de respostas corretas`

O numerador inclui também as execuções malsucedidas. Quando não há respostas corretas, a métrica não é definida. O custo de indexação pode ser reportado separadamente ou amortizado sobre um horizonte explícito, evitando favorecer arquiteturas que deslocam trabalho para o processamento offline.

Imagine duas configurações hipotéticas executadas sobre mil perguntas. A primeira custa US$ 10 e responde corretamente a 500; a segunda custa US$ 15 e responde corretamente a 900. Embora a segunda tenha custo por consulta maior, seu custo por resposta correta é aproximadamente US$ 0,0167, contra US$ 0,0200 da primeira. Essa ilustração não representa preços do Azure nem resultados experimentais. Ela mostra por que a eficiência deve ser analisada em conjunto com qualidade.

Também é importante avaliar por categoria de pergunta. Uma média global pode ocultar que um mecanismo é adequado para identificadores, mas insuficiente para perguntas relacionais. A revisão humana de amostras ajuda a verificar julgamentos automáticos, especialmente em questões com múltiplas respostas defensáveis.

## Conclusão

Projetar um RAG é decidir que conhecimento recuperar, como representá-lo, quais operações localizam as evidências necessárias e quanto contexto entregar ao modelo. O banco vetorial vem depois.

O Azure oferece componentes gerenciados e ferramentas para implementar essas estratégias, desde busca híbrida até recuperação estruturada, relacional e agêntica. A taxonomia proposta permite evoluir cada dimensão separadamente, comparar mecanismos e diagnosticar falhas.

Se fosse começar um projeto hoje, definiria primeiro as perguntas que a aplicação deve responder, construiria o baseline mais simples compatível com as fontes e mediria suas falhas antes de acrescentar novas estratégias. Procuro a arquitetura que recupera as evidências necessárias com qualidade, segurança e custo aceitáveis, mesmo que seja a mais simples. A avaliação experimental dessas combinações é a continuidade natural deste trabalho.

## Para aprofundar: referências científicas

Os trabalhos abaixo fundamentam os mecanismos discutidos e ficam reunidos para quem quiser explorar os algoritmos originais.

- Lewis et al. (NeurIPS 2020). [Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401).
- Gao et al. (preprint de 2023, revisado em 2024). [Retrieval-Augmented Generation for Large Language Models: A Survey](https://arxiv.org/abs/2312.10997).
- Robertson e Zaragoza (2009). [The Probabilistic Relevance Framework: BM25 and Beyond](https://doi.org/10.1561/1500000019).
- Formal et al. (SIGIR 2021). [SPLADE: Sparse Lexical and Expansion Model for First Stage Ranking](https://arxiv.org/abs/2107.05720).
- Karpukhin et al. (EMNLP 2020). [Dense Passage Retrieval for Open-Domain Question Answering](https://arxiv.org/abs/2004.04906).
- Malkov e Yashunin (preprint de 2016). [Efficient and Robust Approximate Nearest Neighbor Search Using Hierarchical Navigable Small World Graphs](https://arxiv.org/abs/1603.09320).
- Khattab e Zaharia (SIGIR 2020). [ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT](https://arxiv.org/abs/2004.12832).
- Cormack et al. (SIGIR 2009). [Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods](https://doi.org/10.1145/1571941.1572114) ([PDF dos autores](https://cormack.uwaterloo.ca/cormack/cormacksigir09-rrf.pdf)).
- Ma et al. (EMNLP 2023). [Query Rewriting in Retrieval-Augmented Large Language Models](https://aclanthology.org/2023.emnlp-main.322/).
- Gao et al. (ACL 2023). [Precise Zero-Shot Dense Retrieval without Relevance Labels](https://aclanthology.org/2023.acl-long.99/).
- Trivedi et al. (ACL 2023). [Interleaving Retrieval with Chain-of-Thought Reasoning for Knowledge-Intensive Multi-Step Questions](https://arxiv.org/abs/2212.10509).
- Jiang et al. (ACL 2024). [LongLLMLingua: Accelerating and Enhancing LLMs in Long Context Scenarios via Prompt Compression](https://arxiv.org/abs/2310.06839).
- Sarthi et al. (ICLR 2024). [RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval](https://arxiv.org/abs/2401.18059).
- Edge et al. (preprint de 2024, revisado em 2025). [From Local to Global: A Graph RAG Approach to Query-Focused Summarization](https://arxiv.org/abs/2404.16130).
- Pourreza e Rafiei (NeurIPS 2023). [DIN-SQL: Decomposed In-Context Learning of Text-to-SQL with Self-Correction](https://arxiv.org/abs/2304.11015).
- Chen et al. (EMNLP 2022). [MuRAG: Multimodal Retrieval-Augmented Generator for Open Question Answering over Images and Text](https://aclanthology.org/2022.emnlp-main.375/).
- Faysse et al. (preprint de 2024; ICLR 2025). [ColPali: Efficient Document Retrieval with Vision Language Models](https://arxiv.org/abs/2407.01449).
- Jeong et al. (NAACL 2024). [Adaptive-RAG: Learning to Adapt Retrieval-Augmented Large Language Models through Question Complexity](https://arxiv.org/abs/2403.14403).
- Yan et al. (preprint de 2024). [Corrective Retrieval Augmented Generation](https://arxiv.org/abs/2401.15884).
- Asai et al. (preprint de 2023; ICLR 2024). [Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection](https://arxiv.org/abs/2310.11511).
- Shokouhi e Si (2011). [Federated Search](https://docs.lib.purdue.edu/ccpubs/402/).
- Yao et al. (preprint de 2022; ICLR 2023). [ReAct: Synergizing Reasoning and Acting in Language Models](https://react-lm.github.io/).
- Yu et al. (preprint de 2024). [Evaluation of Retrieval-Augmented Generation: A Survey](https://arxiv.org/abs/2405.07437).

## Padrões e documentação técnica para implementação

- W3C (2012). [OWL 2 Web Ontology Language — Document Overview (Second Edition)](https://www.w3.org/TR/owl2-overview/).

- Microsoft Learn. [What's new in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/whats-new).
- Microsoft Learn. [Hybrid Search Scoring (RRF)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking).
- Microsoft Learn. [Create a vector query](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-query).
- Microsoft Learn. [Security filter pattern](https://learn.microsoft.com/en-us/azure/search/search-security-trimming-for-azure-search).
- Microsoft Learn. [Create a hybrid query](https://learn.microsoft.com/en-us/azure/search/hybrid-search-how-to-query).
- Microsoft Learn. [Semantic Ranking Overview](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview).
- Microsoft Learn. [Agentic Retrieval Overview](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview).
- Microsoft Research. [GraphRAG](https://microsoft.github.io/graphrag/).
- Microsoft Learn. [Knowledge Sources](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-overview).
- Microsoft Learn. [Fabric Data Agent knowledge source](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-how-to-fabric-data-agent).
- Microsoft Learn. [Fabric Ontology knowledge source](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-how-to-fabric-ontology).
- Microsoft Learn. [Retrieve from a knowledge base](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-retrieve).
- Microsoft Learn. [Document-level access control](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview).
- Azure Architecture Center. [Information retrieval phase](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval).
- Microsoft Learn. [Multimodal search](https://learn.microsoft.com/en-us/azure/search/multimodal-search-overview).
- Microsoft Learn. [Content Understanding](https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/overview).

---
