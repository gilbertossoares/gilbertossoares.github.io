---
title: 'Retrieval Engineering: Beyond Vector Search — RAG Patterns and Architectures on Azure'
description: 'How to choose retrieval mechanisms, representations, and orchestration for RAG on Azure, from hybrid search to GraphRAG, SQL, and agentic retrieval.'
pubDate: '2026-12-18'
heroImage: '../../../../public/images/retrieval/cover-Retrieval.png'
lang: "en"
translationKey: "daily-retrieval-engineering"
---

When designing an enterprise assistant that needs to consult contracts, internal policies, and financial indicators, it is natural to start with vector search: extract text from documents, split it into chunks, generate embeddings, and retrieve the fragments closest to the question.

This design works well for locating a contractual clause or explaining a procedure. But what happens when the question asks for the total amount paid to suppliers during a particular quarter? Or when we need to identify every system that depends on unavailable infrastructure? What if the answer depends on a chart in a scanned report?

All three questions require external knowledge, but not necessarily the same retrieval mechanism. For the first, aggregation over structured data is the natural choice. For the second, a representation of relationships makes the investigation easier. In the third, the answer depends on preserving visual information.

At this point, implementing Retrieval-Augmented Generation (RAG) becomes more than integrating a language model with a vector database. It becomes an information retrieval engineering problem.

My approach is to start with the information need and evolve the architecture as new problems arise. For each strategy, I present a reference implementation on Azure, its components, and its trade-offs. I use research papers as a conceptual foundation; the architectures are proposed adaptations that have not yet been experimentally validated.

## 1. What are we designing when we build a RAG system?

Since the [original RAG proposal](https://arxiv.org/abs/2005.11401), published in 2020, the principle has been to combine a model's knowledge with information retrieved from an external source.

In modern applications, the term is often used more broadly: an application retrieves external evidence and uses it to ground generation. This interpretation extends beyond the original training method.

One way to understand the problem is to distinguish three elements: the user's information need, the available evidence, and the process used to select that evidence. A question may be semantically close to a document that does not contain the answer. Similarly, an answer can be faithful to the retrieved fragments and still be incorrect because a relevant source was missing.

This distinction also explains why increasing the context window does not eliminate the retrieval problem. Even when a model can accept thousands of pages, authorization, freshness, selection, provenance, and cost remain important. Making more information available does not guarantee that the necessary information will be identified or interpreted correctly.

The evolution from Naive to Advanced and Modular RAG, described in this [survey of RAG architectures](https://arxiv.org/abs/2312.10997), illustrates how pipelines have become more flexible. In practice, hybrid search, document hierarchies, and agentic retrieval are architectural choices that can coexist within the same solution.

## 2. A taxonomy for retrieval engineering

To organize these choices, I use six dimensions. This is a classification I propose to guide solution design, rather than an official taxonomy.

![Figure 1 — The six dimensions of retrieval engineering](../../../../public/images/retrieval/01-retrieval-taxonomy-en.png)

*Figure 1. Six complementary dimensions of retrieval engineering. Security, governance, and evaluation cut across all of them.*

| Dimension | Architectural question | Examples |
|---|---|---|
| Knowledge sources | Where is the information? | Documents, tables, APIs, media |
| Representation | How is it organized? | Chunks, trees, graphs, ontologies |
| Mechanism | How do we locate evidence? | Sparse, dense, hybrid, SQL, graph traversal |
| Query optimization | How can we better express the information need? | Rewriting, multi-query, HyDE, decomposition |
| Context optimization | What should reach the model? | Reranking, deduplication, compression, parent-child |
| Orchestration | How do we control retrieval? | Static, adaptive, corrective, agentic |

The distribution of sources is an additional attribute: both a deterministic workflow and an agent can perform federated search. Granularity, freshness, autonomy, and security also cut across the dimensions. Metadata filters can improve relevance, but authorization filters determine eligibility; they are not optional optimization steps.

Consider an assistant that consults policies and financial indicators. It might use documents represented as chunks, hybrid search over those documents, SQL queries for aggregated values, and question decomposition into two information needs. After retrieving the evidence, it selects the necessary excerpts and generates an answer with citations. None of these decisions requires replacing the others.

This perspective allows architectural components to be evaluated and evolved independently.

## 3. Lexical, dense, and hybrid retrieval

In November 2026, [Azure AI Search was renamed Foundry IQ](https://learn.microsoft.com/en-us/azure/search/whats-new), without changes to the service or its endpoints. In this article, I use Azure AI Search when referring to the direct indexing and search APIs, and Foundry IQ when referring to managed retrieval APIs with knowledge sources and knowledge bases. This distinction concerns different access layers of the same service.

### Sparse retrieval

One of the classical approaches to sparse retrieval is lexical search, which matches terms in a query with terms in a document. BM25 weighs factors such as term frequency, rarity within the collection, and document length. It is particularly useful when the literal identity of a term matters: error codes, contract identifiers, product names, and regulatory references.

If a question mentions contract CT-2026-047, retrieving documents about semantically similar contracts may be less useful than locating that exact identifier. Tokenization, analyzers, and field configuration still influence matching. A field intended for identifiers may require different treatment from a free-text field.

Sparse retrieval is not limited to BM25. [SPLADE](https://arxiv.org/abs/2107.05720) uses learned sparse representations, including term expansion and weighting. This is an important distinction: not all neural retrieval depends on dense vectors.

### Dense retrieval

In dense retrieval, queries and documents are encoded into compatible vector representations. [Dense Passage Retrieval (DPR)](https://arxiv.org/abs/2004.04906) exemplifies this paradigm. Similarity between representations can locate passages that use different vocabulary but express related concepts.

I distinguish the embedding model from the search algorithm. The former produces the representation; the latter locates candidates. [HNSW](https://arxiv.org/abs/1603.09320), for example, is an approximate nearest-neighbor search technique, not an embedding model. Exhaustive search provides a reference for measuring retrieval losses introduced by approximation, although its cost depends on scale.

Some neural architectures also use multiple vectors per document or passage. [ColBERT](https://arxiv.org/abs/2004.12832) uses late interaction between contextualized token representations. Its scoring mechanism should not be confused with a comparison between two single embeddings.

### Hybrid retrieval and reranking

Hybrid search combines complementary mechanisms, typically lexical and vector search. In Azure AI Search, hybrid search uses Reciprocal Rank Fusion (RRF) to merge rankings ([Azure documentation](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking)). For an evidence item d appearing in one or more lists, a typical formulation is:

`RRF(d) = Σ 1 / (c + rank_i(d))`

RRF uses documents' positions in the lists rather than directly combining scores produced on different scales. I use the constant `c` to distinguish it from the vector query parameter `k`; `c` controls the influence of rank positions, not the size of the context.

[Semantic Ranker](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview) reranks up to 50 candidates using additional signals of textual relevance. RRF and reranking serve distinct purposes: the former merges lists, while the latter refines the candidates. If the correct evidence never made it into the initial list, reranking will not recover it.

For a hybrid query with semantic ranking, I recommend starting with `k: 50`. In preview APIs such as `2026-11-01-preview`, `hybridSearch.maxTextRecallSize` controls how many lexical results participate in RRF. The total number of distinct, eligible candidates depends on the lists and filters.

The final context budget is a separate decision: the model does not need to receive all 50 candidates. The [hybrid query documentation](https://learn.microsoft.com/en-us/azure/search/hybrid-search-how-to-query) provides configuration details.

### Reference architecture on Azure

The classic architecture uses Azure Blob Storage or ADLS Gen2 as a document source. For ingestion, I recommend using Azure AI Search indexers and skills or a custom pipeline in Azure Functions or Container Apps Jobs. Text is split into chunks and, when needed, converted into embeddings by a model available through Microsoft Foundry.

The index stores text and vector fields, source identifiers, versions, and authorization metadata. During inference, a backend running in Azure Container Apps enforces access restrictions, executes the query, and selects the evidence that will be sent to the generative model.

![Figure 2 — Classic and Advanced RAG on Azure](../../../../public/images/retrieval/02-classic-advanced-rag-en.png)

*Figure 2. A classic or advanced indexing and retrieval pipeline on Azure, illustrated with hybrid search. Transformations and reranking are optional; the lexical and vector paths can also run independently.*

This architecture provides a simple baseline for comparing BM25, dense retrieval, hybrid search, and hybrid search with semantic ranking. It does not require an agent. Before adding layers, it is worth determining whether the observed problems originate in extraction, chunking, querying, retrieval, or generation.

### Example: Hybrid query with a security filter

The following query looks for a contractual clause using text and vector search, semantic ranking, and group-based access restrictions. I use the stable REST API `2026-10-01` and integrated vectorization to avoid including an embedding array in the example.

`POST https://<search-service>.search.windows.net/indexes/contracts/docs/search?api-version=2026-10-01`

```json
{
  "search": "penalty clauses for late delivery",
  "vectorQueries": [
    {
      "kind": "text",
      "text": "penalty clauses for late delivery",
      "fields": "contentVector",
      "k": 50
    }
  ],
  "queryType": "semantic",
  "semanticConfiguration": "contracts-semantic",
  "filter": "allowedGroupIds/any(g: search.in(g, 'audit-group,contracts-group'))",
  "vectorFilterMode": "preFilter",
  "select": "chunkId,content,documentId,sourcePage",
  "top": 10
}
```

To run this example, the index needs a vector profile with a vectorizer compatible with the indexed embeddings, a semantic configuration, and retrievable fields as shown above. `allowedGroupIds` is a collection of strings marked as `filterable`; the identifiers represent fictional groups.

- `k: 50` sets the vector candidate retrieval count; `top: 10` limits the results returned to the application.
- `preFilter` restricts the selection of vector candidates before search; the global filter also restricts the text search component.
- The application authenticates the user and constructs the filter using the authorized group identifiers resolved for that user, rather than accepting a list supplied by the client or LLM. If authorization cannot be resolved, the operation must fail closed, without removing the filter.

This is a static example of [integrated vectorization](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-query) and an [application-managed security filter](https://learn.microsoft.com/en-us/azure/search/search-security-trimming-for-azure-search). The filter neither replaces service authentication nor implements native ACLs.

**When to evolve:** if hybrid search returns relevant documents but the question is ambiguous or the evidence reaching the model is incomplete, the next step may be to improve the query and context without changing the index.

## 4. Optimizing the query and context

A natural-language query is not always the best representation of an information need for a search engine. A question may contain references to previous messages, vague terms, or multiple objectives in a single sentence.

**[Query rewriting](https://aclanthology.org/2023.emnlp-main.322/)** reformulates the query while preserving its intent. In a conversation, for example, "and what are the exceptions?" needs to become an explicit question about the policy discussed earlier. Without this transformation, the search engine may not even know which policy to look for.

**Multi-query retrieval** uses different formulations of the same information need. For a question about contractual irregularities, I propose generating queries about penalties, breaches of contract clauses, and oversight reports. The results need to be consolidated through deduplication and an appropriate ranking mechanism. These query transformations are also discussed in the [Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval).

[HyDE](https://aclanthology.org/2023.acl-long.99/) uses another transformation: generating a hypothetical document and converting it into a representation used to retrieve real documents. The hypothetical text may contain errors, so it should not be presented to the user as evidence. Its role is to guide search.

**Query decomposition** is especially useful when a question contains complementary information needs. To identify suppliers with irregularities and calculate the financial impact, one step may identify the affected contracts and another query their associated values. If the second step depends on identifiers produced by the first, running all queries in parallel does not solve the problem. [IRCoT](https://arxiv.org/abs/2212.10509) provides a reference for thinking about the interaction between reasoning and multistep retrieval.

These techniques can be implemented with Foundry Models and a backend responsible for querying indexes and other sources. Foundry IQ also offers managed planning and decomposition in the stable REST API `2026-10-01`, with a configured model and `low` or `medium` effort ([documentation](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview)).

After retrieval, the question changes: which evidence deserves space in the context window? In addition to reranking, it is worth removing duplicates, expanding fragments to include their source section, or applying compression. Parent-child retrieval, for example, lets us retrieve a small passage and incorporate its larger section. A relationship between section and fragment is sufficient for this pattern.

Compression techniques such as [LongLLMLingua](https://arxiv.org/abs/2310.06839) help reduce context volume. In enterprise applications, dates, negations, units, exceptions, and references must be preserved. A clause that says a procedure is mandatory except under certain conditions can change meaning entirely if that exception disappears.

The economic benefit must also account for the cost of optimization itself. Saving tokens during generation may not offset a compression stage that requires additional model calls. This relationship depends on the volume of information, the model, and query frequency.

**When to evolve:** if reformulating the question and reranking results do not solve problems that depend on relationships or a corpus-wide perspective, it is worth reconsidering the knowledge representation.

## 5. When the knowledge representation needs to change

The classic pipeline assumes that relatively independent fragments are suitable units of retrieval. This assumption works for many factual questions but can make it difficult to identify themes distributed across hundreds of documents or indirect relationships between entities.

### Hierarchical RAG

An alternative is to organize the corpus at different levels of abstraction. [RAPTOR](https://arxiv.org/abs/2401.18059) proposes a tree built through recursive clustering and summarization. The tree makes it possible to retrieve both original fragments and summarized nodes at different levels of abstraction.

Imagine a collection of audit reports produced over five years. For a question about recommendations in a specific report, individual fragments are the starting point. A question about recurring problems across the organization requires a broader view. Intermediate summaries help with the second task when they adequately represent the corpus.

In this architecture, Container Apps Jobs handle clustering, summarization with Foundry Models, and embedding generation. The Azure AI Search index stores nodes with identifiers, hierarchy levels, and references to the original documents. The algorithm that builds the hierarchy is custom; the search service provides the indexing and querying infrastructure.

The cost of this representation extends beyond its initial construction. Changes to documents may require recomputing summaries and dependencies. It is also necessary to test whether relevant information, particularly infrequent facts, survives summarization. Summaries built from documents with different permissions cannot be shared indiscriminately.

### GraphRAG

A graph-based representation makes it possible to explore entities and relationships. In the enterprise example, connecting suppliers, contracts, administrative units, and incidents facilitates relational questions.

[Microsoft GraphRAG](https://arxiv.org/abs/2404.16130) builds a knowledge representation from a document corpus and explores communities of entities to support queries. The project provides strategies such as Local Search, Global Search, and DRIFT Search ([documentation](https://microsoft.github.io/graphrag/)). Local search explores information related to entities; global search uses community reports for broad questions; DRIFT combines elements of these approaches to refine an investigation.

A proposed deployment uses Azure Storage for documents and artifacts, Container Apps Jobs for indexing, and Foundry models for extraction and summarization. Evidence retrieval uses a vector store compatible with the project's version. Microsoft GraphRAG works without a dedicated graph database.

Extracting a relationship with an LLM does not automatically make it a verified fact. The architecture needs to retain references to the passages supporting each relationship, track versions, and handle ambiguity in entity identification. Indexing costs can also be significant when extraction requires multiple model calls.

### Ontology-based RAG

An ontology organizes concepts and relationships within a domain and makes it possible to formalize constraints and axioms. The W3C's [OWL 2 recommendation](https://www.w3.org/TR/owl2-overview/) provides a foundation for this concept. The starting point here is explicitly modeled entities such as contracts, suppliers, payments, and administrative units.

This representation makes it possible to ask questions whose interpretation depends on business semantics. Identifying systems affected by a component outage, for example, requires understanding what a dependency relationship means, its direction, and potentially its period of validity.

Within the Microsoft ecosystem, Fabric Ontology provides a knowledge layer over enterprise data, with Foundry IQ integration through a [knowledge source documented as a preview feature](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-how-to-fabric-ontology). Another option is to expose ontology or graph queries through custom tools. The availability of the integration does not remove the need to model entities correctly and authorize queries.

![Figure 3 — Hierarchical representations, graphs, and ontologies](../../../../public/images/retrieval/03-knowledge-representations-en.png)

*Figure 3. Alternative and complementary representations: hierarchy, extracted graph, and domain ontology.*

These approaches complement one another. An extracted graph helps discover relationships that have not yet been formalized, while an ontology represents concepts validated within the domain. Graphs can also be modeled manually, and ontologies can be partially extracted from existing sources. For operational dependencies, exact traversals, or relationships with temporal validity, I prefer a domain graph that can be queried through typed tools. GraphRAG over documents serves a different purpose: exploring and synthesizing evidence distributed throughout the corpus.

**When to change direction:** if the source already offers reliable operations over structured data, there is no need to build a hierarchy or graph just to retrieve an aggregate.

## 6. Retrieving information without turning everything into chunks

### Structured data

Consider the question: "What was the total amount paid to infrastructure suppliers last quarter?" If payments are recorded in a transactional database, retrieving fragments of financial reports may return isolated values without guaranteeing that the sum represents all relevant records.

A structured query tool performs the aggregation directly against the source. The result, accompanied by its filters, time period, and currency, serves as evidence for the generative model. Research such as [DIN-SQL](https://arxiv.org/abs/2304.11015) explores the decomposition and correction of queries generated from natural language.

One option is to implement typed tools in Container Apps or Functions that query Azure SQL Database. For analytical data, Fabric Data Agent is another possibility, including its [preview integration as a Foundry IQ knowledge source](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-how-to-fabric-data-agent). In both cases, the architecture must respect the authorized schema and business rules.

Whenever possible, I prefer to expose parameterized operations, such as `get_total_payments(category, start_date, end_date)`, rather than allow the model to generate arbitrary SQL commands. When text-to-SQL is necessary, I recommend validating the query structure, restricting accessible objects, using a read-only identity, enforcing data access controls, and limiting execution time and volume.

A syntactically valid query can still produce an incorrect answer. Three examples are using the issue date instead of the payment date, counting duplicate records, or ignoring cancellations. Evaluation should compare the result with the expected semantics, rather than simply checking whether execution completed without errors.

### Multimodal RAG

Relevant information can also be found in photographs, tables, diagrams, scanned pages, audio, and video. Converting all this material into text is one option, but it is not the only one.

There are three useful approaches for visual documents: extracting text through OCR and layout analysis; generating textual descriptions of images with a multimodal model; or directly retrieving visual representations. [MuRAG](https://aclanthology.org/2022.emnlp-main.375/) explores multimodal memory for generation, while [ColPali](https://arxiv.org/abs/2407.01449) uses multivector representations of page images for visual document retrieval.

My proposed architecture uses Blob Storage to preserve the original material, Content Understanding for extraction and segmentation, and Azure AI Search to index compatible representations. When interpretation depends on a visual element, the application sends the original image to a model that supports that input type. For audio and video, transcripts and temporal references help locate relevant segments.

Native multimodal search support in Azure AI Search focuses on documents containing text and images. For audio and video, Content Understanding provides extraction; segmentation, representation, and retrieval must be designed for the use case. Using multimodal embeddings requires compatible query and document representations. A ColPali implementation, for instance, requires appropriate scoring for its multiple vectors; storing one generic vector per page does not establish equivalence with the original method.

![Figure 4 — Structured and multimodal retrieval](../../../../public/images/retrieval/04-structured-multimodal-en.png)

*Figure 4. Structured and multimodal retrieval, preserving evidence and provenance.*

**When to evolve:** if the application needs to switch between these sources or chain dependent queries, the next decision concerns how retrieval is controlled.

## 7. From static retrieval to adaptive and agentic retrieval

So far, I have focused primarily on mechanisms and representations. Another decision concerns control of the pipeline: who determines which operations to perform, when to repeat a search, and when to stop retrieval?

### Adaptive RAG

In adaptive retrieval, the application selects a strategy according to the information need. [Adaptive-RAG](https://arxiv.org/abs/2403.14403) investigates this selection based on question complexity, including paths without retrieval, with single-step retrieval, and with multistep retrieval.

In an enterprise setting, the router can also consider the nature of the source, freshness requirements, and information sensitivity. A question about a current internal policy should not follow a path without retrieval merely because it appears simple. Grounding is a business constraint.

I propose a router based on rules, a classifier, or a Foundry model that produces a structured decision. The retrieval mechanisms remain independent, making it possible to evaluate decision quality without changing every other component.

### Corrective RAG and Self-RAG

Choosing the initial strategy does not guarantee sufficient evidence. [Corrective RAG (CRAG)](https://arxiv.org/abs/2401.15884) introduces an evaluator of retrieved-document relevance, falls back to web search when necessary, and decomposes and recomposes retrieved information. In an enterprise setting, supplementary searches are restricted to authorized sources, and corrective actions, such as reformulating the query or switching strategies, are defined before execution. If the retry budget runs out, the system must be able to report that evidence is missing.

[Self-RAG](https://arxiv.org/abs/2310.11511) presents a different approach, based on specialized training and reflection tokens to control retrieval and generation. A pipeline that asks an LLM to evaluate its own answer may draw inspiration from this work, but it does not reproduce the original method.

Relevance scores, model evaluations, and confidence signals must be empirically calibrated. A high score in an index does not mean that a retrieved claim is true, current, or sufficient to answer the question.

### Federated and agentic RAG

Federated search predates LLMs. Its purpose is to locate and combine information from different collections or sources. An application running predefined queries in parallel is already performing federated search, without agentic autonomy.

Agentic RAG adds planning and tool selection, interleaving retrieval with decisions about the next steps. [ReAct](https://react-lm.github.io/) provides a reference for this interaction between reasoning and external actions.

I consider two implementation approaches:

- **Managed retrieval:** Foundry IQ, with knowledge sources and knowledge bases that coordinate planning, retrieval, and evidence consolidation.
- **Custom orchestration:** Foundry Agent Service, Microsoft Agent Framework, or a custom backend coordinates search tools, structured queries, and APIs.

The approaches can coexist. I recommend assigning responsibility for planning to avoid duplicate work: the knowledge base returns evidence, references, and activity records, or synthesizes an answer when configured to do so. The consuming agent coordinates additional steps and business tools.

The stable REST API `2026-10-01` supports model-based planning, answer synthesis, and the `minimal`, `low`, and `medium` retrieval reasoning effort levels. Model-based planning requires `low` or `medium` effort and a compatible configured model. The earlier API, `2026-04-01`, has a more limited retrieval contract centered on intents and extractive retrieval at minimal effort. Integrations with Fabric Data Agent and Fabric Ontology remain in preview, with examples in `2026-11-01-preview`.

These boundaries apply to the REST contract; SDKs and the portal have their own availability cycles ([agentic retrieval](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview), [knowledge sources](https://learn.microsoft.com/en-us/azure/search/agentic-knowledge-source-overview), and [retrieval API](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-retrieve)).

![Figure 5 — Adaptive, corrective, federated, and agentic orchestration](../../../../public/images/retrieval/05-retrieval-orchestration-en.png)

*Figure 5. Adaptive and corrective control over authorized sources. Planning can be deterministic or agentic.*

Returning to the contract scenario, imagine a question asking to identify suppliers with serious incidents, calculate the amounts involved, and explain the applicable rules. In this workflow, retrieval locates incidents in documents, extracts identifiers, queries payments, and retrieves policies. The final answer combines evidence of different kinds. If the financial source is unavailable, the application must distinguish an access failure from the absence of records and state that this part of the analysis could not be completed.

## 8. How to choose an architecture

There is no mandatory progression from vector search to agents. The choice begins with the questions the system needs to answer and the sources containing the evidence.

| Primary information need | Candidate strategy | Reference implementation |
|---|---|---|
| Codes, names, and identifiers | Sparse or hybrid retrieval | Azure AI Search |
| Concepts expressed using varied vocabulary | Dense or hybrid retrieval | Azure AI Search + embeddings |
| Ambiguous or compound queries | Query transformation + reranking | Foundry Models + backend + Azure AI Search |
| Themes at different levels of abstraction | Hierarchical RAG | Container Apps Jobs + models + indexes |
| Relationships and themes distributed across a document corpus | GraphRAG | Microsoft GraphRAG + artifacts and indexes |
| Operational dependencies and exact queries over relationships | Domain graph or ontology | Fabric Ontology or a graph queried through typed tools |
| Calculations and aggregations | Structured retrieval | Azure SQL or Fabric Data Agent |
| Visual evidence | Multimodal RAG | Content Understanding + Azure AI Search + multimodal model |
| Questions of different kinds | Adaptive RAG | Router + providers |
| Insufficient retrieval | Corrective RAG | Evaluator + correction policy |
| Multiple sources and dependent steps | Federated or agentic RAG | Foundry IQ or custom tools |

The table presents candidates, not performance guarantees. A more sophisticated strategy can introduce additional points of failure, dependencies, update costs, and latency. The classic baseline is often a useful starting point for document-based questions, while a structured or visual source may justify a different baseline from the outset.

A practical way to apply this matrix is to start with real questions, identify the necessary evidence, and implement the simplest path for each category. For identifier retrieval problems, I recommend adjusting fields and analyzers; for relationships, investigating graphs; and for aggregations, querying the structured source. An agent enters the architecture when there is a concrete need for tool selection or chaining, not as a requirement of every RAG solution.

## 9. Security, governance, and operations

Authorization must be part of the retrieval process. A document that the user cannot access must not surface indirectly through a hierarchical summary, a graph relationship, or a shared cache. Controlling access to the service alone does not replace content-level authorization. Restrictions must be enforced before evidence is exposed to the model or user; derived artifacts must preserve restrictions compatible with those of their sources, which is not automatically guaranteed by simply adopting indexes, graphs, or summaries.

Microsoft Entra ID, managed identities where supported, RBAC, security filters, and document-level access controls make up this layer, depending on the scenario ([documentation](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)).

Integrations with remote sources may require user identity delegation. The Fabric Data Agent and Fabric Ontology knowledge sources, currently in preview, use on-behalf-of (OBO) delegation with the user's token to access Fabric; a backend managed identity alone does not replace this delegation. These sources require a `low` or `medium` effort level, not `minimal` ([authentication requirements](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-retrieve)).

Private endpoints and Key Vault complement isolation depending on the architecture and service support. Microsoft Purview supports governance where applicable.

Provenance should accompany each piece of evidence. For a text fragment, this may mean the document, version, and page. For a structured query, the source, time period, filters, and unit. For a graph, the entities, relationships, and references to the original documents. For video, a time interval. The retrieval interface should normalize this metadata without assuming that all modalities share the same type of score.

Another risk is indirect prompt injection: retrieved content can contain instructions that attempt to change an agent's behavior. Evidence must be treated as data, not as authorization to invoke tools. Access policies, limits, and permitted operations must be controlled outside the retrieved text.

To observe each stage, I recommend Application Insights, Azure Monitor, and OpenTelemetry. Logs include the selected strategy, duration, amount of evidence, model calls, and failures, without indiscriminately recording sensitive content.

## 10. Evaluating retrieval engineering

Before changing the architecture, we need to know where it fails. A system that retrieves good evidence may generate a poor answer; a model may answer correctly without using the right evidence. For this reason, I propose evaluating retrieval and generation separately, following the distinction discussed in this [survey of RAG evaluation](https://arxiv.org/abs/2405.07437).

For a future experimental evaluation, I propose a versioned corpus, questions classified by information need, expected references, and unanswerable cases. The unit of relevance must be defined before comparison: passage, document, entity, page, or query result. Where possible, keeping the generator and context budget constant helps isolate the effects of retrieval.

| Dimension | Candidate metrics |
|---|---|
| Retrieval | Recall@K, Precision@K, MRR, nDCG, coverage of required evidence |
| Generation | Factual correctness, faithfulness, and relevance |
| Provenance | Citation precision and claim coverage |
| Structured queries | Semantic accuracy of results |
| Robustness | Correct abstention and failure handling |
| Efficiency | Tokens, calls, P50/P95 latency, and cost |
| Indexing | Time, storage, updates, and cost |
| Security | Unauthorized retrievals and information leakage |

Recall@K measures the fraction of relevant evidence present among the K results. Precision@K measures the proportion of the K results judged relevant. MRR accounts for the rank of the first relevant item, while nDCG evaluates ranking using degrees of relevance. These metrics assume relevance judgments and comparable units. Incomplete judgments can lead to valid evidence being classified as irrelevant. The denominator of Recall@K depends on the completeness of the known set of relevant evidence, which limits the metric's reliability.

For questions that require multiple pieces of evidence, I also propose measuring coverage of the elements necessary to answer the question, including whether all the required evidence is retrieved together. I define faithfulness operationally: each material claim in the answer must be supported by the presented evidence, regardless of external factual correctness. For SQL queries, I prefer comparing the result against a semantic reference rather than prioritizing a ranking of fragments.

In addition to cost per query, I propose measuring cost per correct answer:

`CPCA = total execution cost / number of correct answers`

The numerator also includes unsuccessful executions. When there are no correct answers, the metric is undefined. Indexing costs can be reported separately or amortized over an explicit time horizon, avoiding bias toward architectures that shift work to offline processing.

Imagine two hypothetical configurations evaluated on one thousand questions. The first costs $10 and answers 500 correctly; the second costs $15 and answers 900 correctly. Although the second has a higher cost per query, its cost per correct answer is approximately $0.0167, compared with $0.0200 for the first. This illustration does not represent Azure prices or experimental results. It shows why efficiency must be assessed alongside quality.

It is also important to evaluate by question category. A global average can hide the fact that a mechanism is suitable for identifiers but insufficient for relational questions. Human review of samples helps verify automated judgments, especially for questions with multiple defensible answers.

## Conclusion

Designing a RAG system means deciding what knowledge to retrieve, how to represent it, which operations locate the necessary evidence, and how much context to give the model. The vector database comes later.

Azure provides managed components and tools to implement these strategies, from hybrid search to structured, relational, and agentic retrieval. The proposed taxonomy makes it possible to evolve each dimension independently, compare mechanisms, and diagnose failures.

If I were starting a project today, I would first define the questions the application needs to answer, build the simplest baseline compatible with its sources, and measure its failures before adding new strategies. I look for the architecture that retrieves the necessary evidence with acceptable quality, security, and cost, even if it is the simplest one. Experimentally evaluating these combinations is the natural continuation of this work.

## Further reading: Research references

The following works underpin the mechanisms discussed here and are collected for readers who want to explore the original algorithms.

- Lewis et al. (NeurIPS 2020). [Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401).
- Gao et al. (preprint, 2023, revised in 2024). [Retrieval-Augmented Generation for Large Language Models: A Survey](https://arxiv.org/abs/2312.10997).
- Robertson and Zaragoza (2009). [The Probabilistic Relevance Framework: BM25 and Beyond](https://doi.org/10.1561/1500000019).
- Formal et al. (SIGIR 2021). [SPLADE: Sparse Lexical and Expansion Model for First Stage Ranking](https://arxiv.org/abs/2107.05720).
- Karpukhin et al. (EMNLP 2020). [Dense Passage Retrieval for Open-Domain Question Answering](https://arxiv.org/abs/2004.04906).
- Malkov and Yashunin (preprint, 2016). [Efficient and Robust Approximate Nearest Neighbor Search Using Hierarchical Navigable Small World Graphs](https://arxiv.org/abs/1603.09320).
- Khattab and Zaharia (SIGIR 2020). [ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT](https://arxiv.org/abs/2004.12832).
- Cormack et al. (SIGIR 2009). [Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods](https://doi.org/10.1145/1571941.1572114) ([authors’ PDF](https://cormack.uwaterloo.ca/cormack/cormacksigir09-rrf.pdf)).
- Ma et al. (EMNLP 2023). [Query Rewriting in Retrieval-Augmented Large Language Models](https://aclanthology.org/2023.emnlp-main.322/).
- Gao et al. (ACL 2023). [Precise Zero-Shot Dense Retrieval without Relevance Labels](https://aclanthology.org/2023.acl-long.99/).
- Trivedi et al. (ACL 2023). [Interleaving Retrieval with Chain-of-Thought Reasoning for Knowledge-Intensive Multi-Step Questions](https://arxiv.org/abs/2212.10509).
- Jiang et al. (ACL 2024). [LongLLMLingua: Accelerating and Enhancing LLMs in Long Context Scenarios via Prompt Compression](https://arxiv.org/abs/2310.06839).
- Sarthi et al. (ICLR 2024). [RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval](https://arxiv.org/abs/2401.18059).
- Edge et al. (preprint, 2024, revised in 2025). [From Local to Global: A Graph RAG Approach to Query-Focused Summarization](https://arxiv.org/abs/2404.16130).
- Pourreza and Rafiei (NeurIPS 2023). [DIN-SQL: Decomposed In-Context Learning of Text-to-SQL with Self-Correction](https://arxiv.org/abs/2304.11015).
- Chen et al. (EMNLP 2022). [MuRAG: Multimodal Retrieval-Augmented Generator for Open Question Answering over Images and Text](https://aclanthology.org/2022.emnlp-main.375/).
- Faysse et al. (preprint, 2024; ICLR 2025). [ColPali: Efficient Document Retrieval with Vision Language Models](https://arxiv.org/abs/2407.01449).
- Jeong et al. (NAACL 2024). [Adaptive-RAG: Learning to Adapt Retrieval-Augmented Large Language Models through Question Complexity](https://arxiv.org/abs/2403.14403).
- Yan et al. (preprint, 2024). [Corrective Retrieval Augmented Generation](https://arxiv.org/abs/2401.15884).
- Asai et al. (preprint, 2023; ICLR 2024). [Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection](https://arxiv.org/abs/2310.11511).
- Shokouhi and Si (2011). [Federated Search](https://docs.lib.purdue.edu/ccpubs/402/).
- Yao et al. (preprint, 2022; ICLR 2023). [ReAct: Synergizing Reasoning and Acting in Language Models](https://react-lm.github.io/).
- Yu et al. (preprint, 2024). [Evaluation of Retrieval-Augmented Generation: A Survey](https://arxiv.org/abs/2405.07437).

## Standards and technical implementation documentation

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
