---
title: 'Memory Engineering for AI Agents: From Theory to Hyperpersonalization on Azure'
description: 'How to design agents that remember, adapt, and forget using Context Engineering, Microsoft Foundry Memory, and Azure Cosmos DB Agent Memory Toolkit.'
pubDate: 'Dec 10 2026'
heroImage: '../../../../public/images/memory-engineering/cover-memory.jpeg'
lang: "en-US"
translationKey: "daily-context-engineering"
---


## Introduction

Imagine using an AI agent to help with software development. In your first conversation, you tell it that you prefer Flask for Python applications. A few days later, you start a new conversation and ask it to build an API.

Will the agent take that preference into account?

Now imagine that, months later, you switch from Flask to FastAPI. Will the agent recognize the change, update what it knows about you, and stop suggesting Flask?

And what if you ask it to stop storing that information altogether?

These three questions capture the challenge of building agents that personalize the experience over time. LLMs can process large amounts of context, but dumping conversation history into a prompt is not the same as having memory. A memory system needs to decide what to keep, how to represent it, how to update facts that have changed, how to retrieve relevant information, and how to forget when asked. This work has a name: *Memory Engineering*.

To put these ideas into practice, I developed the **Azure Agent Memory Lab**, a lab with five memory strategies. You can inspect what each strategy stores and what it passes to the model when generating a response. Two of these strategies use Azure services: Microsoft Foundry Memory and Azure Cosmos DB Agent Memory Toolkit.

The goal is not to determine which technology is fastest. I want to show how architectural decisions affect what an agent remembers, updates, and forgets.

## 1. The Role of Memory in Hyperpersonalization

When you call an LLM through an inference API, you typically send system instructions, the current message, conversation history, information retrieved from external sources, and tool results. Together, these inputs form the context the model uses to respond.

An inference call alone does not create persistent memory about a user. Continuity depends on the architecture's state and memory mechanisms, whether implemented by the application or delegated to a managed service. Without them, you find yourself telling the agent every week that you use FastAPI.

With memory, the agent draws on what it learned in previous conversations to adapt its behavior. Examples include:

- Coding assistants that know each user's technology stack.
- Customer service agents that take previous customer interactions into account.
- Educational assistants that track a student's progress.
- Enterprise agents that know business processes, their owners, and operational preferences.

Hyperpersonalization emerges when the agent uses this information at the right time, in the right context, and consistently over time, within privacy and authorization boundaries.

None of this requires retraining the model. You change the knowledge available to the agent during inference, not the LLM's parameters.

## 2. Types of Memory

Cognitive science offers a useful taxonomy for organizing agent memory. AI agents do not reproduce biological memory; the classification provides an abstraction for guiding architectural decisions.

### Working Memory

Working memory holds what the agent needs for the task at hand: messages from the current conversation, system instructions, execution state, intermediate tool results, and documents retrieved during the interaction. Some of this information enters the model's context window, while the rest remains in the state maintained by the application during execution.

### Episodic Memory

Episodic memory stores past experiences. In an AI agent, you implement it by recording conversations, events, actions, and outcomes. For example:

> In a previous interaction, the user requested an API built with Flask.

The record describes a specific event tied to a past conversation.

### Semantic Memory

Semantic memory stores facts, concepts, and preferences extracted from multiple experiences. After a few conversations, an agent might conclude:

> The user prefers Flask for Python applications.

The semantic record represents knowledge extracted from the conversation. The architecture can still retain the original dialogue separately, for example, to trace a preference back to its source.

### Procedural Memory

Procedural memory stores rules and ways of carrying out tasks:

> Whenever you generate a Python application, include automated tests and API documentation.

This kind of memory guides the agent in future tasks.

| Memory type | Representation | Example |
|---|---|---|
| Working | Current context and state | Request to build an API |
| Episodic | Past experiences | Conversation about a Python project |
| Semantic | Facts and preferences | Preference for FastAPI |
| Procedural | Rules and procedures | Always include automated tests |

All four types can coexist in the same architecture.

## 3. Memory Engineering and Context Engineering

Context Engineering goes beyond writing effective prompts. It involves managing everything the model receives during a task, including selected documents, retrieved knowledge, conversation history, tool results, and context size. Memory Engineering complements this practice, with a division of responsibilities:

- **Memory Engineering** determines what to store, how to represent it, when to update it, and when to forget it.
- **Context Engineering** determines what to pass to the model for a particular interaction.

Your application might hold thousands of pieces of information about a user, but a given task will need only a few. If the user asks for an API, their preference for FastAPI matters; their taste in music does not. Selection must account for both relevance to the task and permission to access the information.

## 4. The Memory Lifecycle

Persistent memory involves more than writing and reading data.

**Ingestion.** The system receives information from user interactions or other authorized sources.

**Extraction.** The system identifies what is worth turning into persistent knowledge. A lengthy conversation might contain just one preference worth remembering.

**Representation.** You choose the format: original conversation turns, documents with embeddings, summaries, structured facts, user profiles, knowledge graphs, or relationships between facts.

**Consolidation.** The system handles redundancy, changing preferences, and contradictions. New information can complement, replace, or contradict an existing memory.

**Retrieval.** The system selects memories relevant to the interaction through semantic search, filters, text search, or hybrid strategies.

**Use.** Retrieved memories become part of the agent's context.

**Forgetting.** The system removes, deactivates, or restricts information that should no longer be part of its memory.

Governance, user isolation, security, retention, and authorization apply throughout the lifecycle.

![Memory lifecycle.](../../../../public/images/memory-engineering/02-memory-lifecycle.png)

Some architectures prioritize retrieving past experiences; others transform those experiences into derived knowledge.

## 5. Five Memory Strategies

The Azure Agent Memory Lab offers five strategies through a Streamlit interface.

### 5.1. No Memory

The lab's baseline without persistent memory. The model receives what it needs for the current interaction and nothing from previous conversations. This helps you see how an agent behaves without access to preferences you have already shared.

### 5.2. Full History

The simplest way to provide continuity is to store the history and send it back to the model. Previous interactions serve as episodic memory.

In the playground, the model receives the earlier turns of the current conversation in order. If you mention Flask and then FastAPI in the same conversation, it is up to the LLM to interpret the change. The architecture does not consolidate records, and a new conversation starts with an empty history.

### 5.3. FAISS Vector Memory

Instead of sending the entire history again, you retrieve only the passages similar to the current question. In the lab, I used FAISS to retrieve historical turns by similarity, following a pattern similar to RAG. The playground uses lexical embeddings and retains memory throughout the browser session, including across conversations; the archived experiment used semantic embeddings.

Vector search helps select relevant information, but on its own it cannot distinguish a current preference from an old one. "I prefer Flask" and "I now use FastAPI" are semantically similar, and similarity does not tell you which statement reflects the current state.

I used K=5 as a provisional setting. It is a choice for this lab, not a general recommendation.

### 5.4. Microsoft Foundry Memory

Foundry Memory extracts, persists, retrieves, and updates memories as a managed service. Instead of raw conversation turns, you work with derived information such as profiles and preferences. It integrates with Foundry Agent Service or operates independently through the Memory Store APIs.

### 5.5. Azure Cosmos DB Agent Memory Toolkit

The toolkit provides components for building a memory system on Azure Cosmos DB and AI models. Alongside storage, it handles processing, extraction, and retrieval, while leaving the application in control of storage, infrastructure, and the pipeline. In the lab, I ran the processing locally in Python, connected to Cosmos DB and Azure OpenAI.

| Strategy | Memory representation |
|---|---|
| No Memory | No persistent memory |
| Full History | Original interaction history |
| FAISS Vector Memory | Indexed historical turns |
| Foundry Memory | Derived memories managed by the service |
| Cosmos DB Agent Memory Toolkit | Turns, derived facts, summaries, and relationships |

In the lab, response generation is separate from memory processing. The selected strategy retrieves information for the relevant user and session, and the application constructs the context for generating a response. By default, the three local strategies use a deterministic simulator; Azure OpenAI generation is optional. This lets us inspect what each strategy contributes to the response without conflating memory representation with model behavior.

![Azure Agent Memory Lab architecture.](../../../../public/images/memory-engineering/03-lab-architecture.png)

## 6. Memory with Microsoft Foundry

The central component of Foundry Memory is the Memory Store, which holds persistent information. You associate each set of memories with a scope, separating users or entities. The service uses a language model and an embedding model to process the content.

For the demonstration, I used:

- GPT-4.1-mini for memory processing.
- text-embedding-3-small for embeddings.
- Microsoft Entra ID for authentication.
- An independent scope for each synthetic user.

### Native Integration with Foundry Agent Service

You can associate a Memory Store with an agent in Foundry and let the service manage memory as part of the conversation flow. When validating the integration in the Foundry Playground, I saw the service create a `user_profile` record containing the user's consolidated preference. This integration removes much of the memory management logic from your application.

### Direct Use of the Memory Store API

You can also call the Memory Store APIs without creating an agent in Foundry. This gives the application explicit control over:

- Submitting information for processing.
- Retrieving and inspecting memories.
- Deleting items.
- Managing scopes.

In the Azure Agent Memory Lab, I took this approach to integrate Foundry Memory with my own response generation pipeline. The standalone example is available in [`examples/foundry_memory_demo.py`](https://github.com/gilbertossoares/azure-agent-memory/blob/main/examples/foundry_memory_demo.py), and the repository documents configuration and authentication.

To run the example with an existing, configured Memory Store, use the commands below from the project root. The first checks access; the second processes synthetic data, retrieves memories, deletes the selected item, and cleans up the scopes created by the demonstration.

```bash
uv run --locked python examples/foundry_memory_demo.py --check
uv run --locked python examples/foundry_memory_demo.py --live
```

Pay attention to permissions: in addition to the user's access to the project, check the Foundry managed identity's permissions to access the inference resources used for memory processing.

## 7. Memory with Azure Cosmos DB Agent Memory Toolkit

With this approach, you integrate the processing pipeline into the application and use Cosmos DB to persist and retrieve memories. For the demonstration, I used version `0.4.1b1` with local Python processing, backed by:

- Azure Cosmos DB for NoSQL.
- GPT-4.1-mini for processing.
- text-embedding-3-small for embeddings.
- Vector and full-text indexes.
- Hierarchical partition keys by tenant and user in the main containers.

This configuration did not require Azure Functions or Durable Functions.

### Storage Organization

The toolkit distributes information across several containers:

| Container | Purpose |
|---|---|
| `memories` | Memories and derived facts |
| `memories_turns` | Original interaction turns |
| `memories_summaries` | Derived summaries |
| `counter` | Processing control |
| `leases` | Supporting toolkit infrastructure |

This separation lets you distinguish what the user said from what the pipeline derived. The toolkit also records relationships between facts, including when two facts contradict each other.

Because you access Cosmos DB directly, you can also configure partitioning, indexing, and capacity. This accommodates applications with specific integration and customization requirements, while putting more operational responsibility in your hands.

The standalone example is available in [`examples/cosmos_memory_demo.py`](https://github.com/gilbertossoares/azure-agent-memory/blob/main/examples/cosmos_memory_demo.py). The repository documents infrastructure, dependencies, and authentication.

In local mode, the toolkit receives turns through `upsert_memory`, and the example explicitly awaits `process_now` to complete processing. Once the account and containers are configured according to the [setup guide](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/cosmos-memory-mvp.md), use these commands to reproduce the demonstration:

```bash
uv sync --locked --extra cosmos
uv run --locked --extra cosmos python examples/cosmos_memory_demo.py --check
uv run --locked --extra cosmos python examples/cosmos_memory_demo.py --live
```

The `--check` command verifies connectivity without calling the models. The `--live` command runs inference and data operations on Azure, using two synthetic users and restricting cleanup to the partitions created by that run.

## 8. Azure Agent Memory Lab in Practice

In the Streamlit playground, you can select a memory strategy, switch between synthetic users, start new conversations, and inspect what was stored and retrieved.

Source code: [Azure Agent Memory Lab](https://github.com/gilbertossoares/azure-agent-memory). The [README](https://github.com/gilbertossoares/azure-agent-memory/blob/main/README.md) and [prerequisites guide](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/prerequisites.md) explain how to configure the Azure resources. With Python 3.12 and uv, run the following from the repository root:

```bash
uv sync --locked --extra playground
uv run --locked --extra playground streamlit run app/streamlit_app.py
```

Open `http://localhost:8501`. To enable Cosmos DB, add `--extra cosmos` to both commands. Set the environment variables before starting the application and enable **Allow live Azure actions** for the managed strategies. **Use Azure OpenAI for answers** enables response generation through the configured model.

![Streamlit interface.](../../../../public/images/memory-engineering/04-Azure-Agent-Memory-Lab.png)

### Step 1 — Set a Preference

Select Reader A and the desired strategy. For Foundry or Cosmos, enter the preference in the **Preference to save** field and click **Save preference**; for the local strategies, send the message through the chat. Use:

> For my new Python projects, I prefer Flask as my web framework.

After processing, open the **Memory** tab. In Full History, you see the original turn. In vector memory, you see the same turn indexed for similarity search. In Foundry Memory and the Cosmos DB Toolkit, you see representations derived from the preference.

### Step 2 — Retrieve the Preference in a New Conversation

Click **New conversation**, keep the same user selected, and ask in the chat:

> Which web framework do I prefer for my Python projects?

With No Memory, the model does not receive the preference shared in the previous conversation. Full History also starts empty in a new conversation; to demonstrate its recall, repeat the question in the original conversation. FAISS, Foundry, and Cosmos retrieve information within their respective persistence boundaries.

The playground lets you inspect three layers: the stored record, the retrieved context, and the generated response. This separates three questions: Was the preference persisted? Was it retrieved for this interaction? Did the model use it correctly? A positive answer to one does not guarantee a positive answer to the next.

### Step 3 — Change the Preference

Save the new preference using the same mechanism as in Step 1:

> My preference has changed. I now use FastAPI instead of Flask for my new Python projects.

Users change their minds all the time, and the memory system needs to keep up. After processing, open the **Memory** tab, start another conversation, and repeat the question about the framework. Inspect the records and the retrieved context.

Repeat this with each strategy in its own scope. For Full History, retrieve the preference in the same conversation where you recorded the update. When you are finished, use **Reset memory** with confirmation to clear each user and managed strategy combination before closing the browser.

## 9. Consolidation vs. Explicit Conflict Representation

In Foundry Memory, the initial preference became this semantic record:

```text
User prefers Flask as the Python web framework for new projects.
```

After the change, the same record read:

```text
User prefers FastAPI as their Python web framework instead of Flask.
```

The memory ID did not change. The service rewrote the existing record rather than creating another one.

The Cosmos DB Toolkit took a different approach. It retained the first fact:

```text
For new Python projects, the user's preferred web framework is Flask.
```

And created a second one:

```text
The user changed their preferred Python web framework from Flask to FastAPI and now prefers FastAPI for new projects.
```

The toolkit also linked the two through the `conflicts_with` property, establishing a bidirectional relationship classified as `inconsistent`. Both facts remained stored, with the contradiction explicitly marked. During this run, the pipeline also logged a warning about an unresolved turn reference; the new fact was still persisted and retrieved. I did not investigate the cause of the warning.

![Consolidation vs. conflict.](../../../../public/images/memory-engineering/05-consolidation-vs-conflict.png)

| Aspect | Foundry Memory | Cosmos DB Toolkit |
|---|---|---|
| Initial preference | Flask | Flask |
| Update | FastAPI | FastAPI |
| Original record | Updated | Preserved |
| New record | Not created in this case | Created |
| Observed behavior | Consolidation | Explicit inconsistency relationship |

These results apply to the configurations, models, and scenarios in this lab. They do not establish that Foundry always consolidates memories or that Cosmos DB always preserves conflicts.

Consolidation simplifies the representation of the current state of knowledge, but depends on correctly interpreting new information. Preserving facts and their relationships supports traceability, but requires a strategy for interpreting conflicts during retrieval and context construction. For example, the application could consider the update timestamp and the nature of the relationship between facts before passing a preference to the model.

## 10. User Isolation

A personalized response should use only information belonging to the authorized user. To test this, I created a second synthetic user with a different preference:

> For my new Python projects, I prefer Django as my web framework.

Select Reader B and save the Django preference using the same mechanism as in Step 1. Start a new conversation with this user, ask which framework they prefer, and inspect the records and context.

In the standalone demonstrations, Foundry Memory returned the preference from the second scope, while the Cosmos DB Toolkit returned the preference from the second partition. None of the second user's queries returned data belonging to the first user.

Scopes and partitions separate data, but they do not replace authentication and authorization. In production, derive user and tenant identifiers from authenticated identities and authorize each memory operation. The playground uses synthetic users for demonstration purposes only.

## 11. What Does It Mean to Forget?

If an agent stores one of your preferences and you ask it to forget that preference, what should happen?

There are at least two interpretations. From a behavioral perspective, the agent stops using the information in its responses. From a storage perspective, the information is removed from the records. These are not equivalent: you can instruct an agent to ignore information that remains in its history or in another representation.

To see the difference, I performed explicit record deletions.

### Deletion in Foundry Memory

Foundry had consolidated FastAPI into the same record that originally specified Flask. I deleted that record, the service acknowledged the operation, and the next query returned an empty list.

### Deletion in Azure Cosmos DB Agent Memory Toolkit

In Cosmos DB, Flask and FastAPI were separate facts. I deleted the FastAPI fact, and the next query no longer returned it. The Flask fact remained.

| Operation | Foundry Memory | Cosmos DB Toolkit |
|---|---|---|
| Save Flask | Record A: Flask | Fact A: Flask |
| Update to FastAPI | Record A: FastAPI instead of Flask | Fact A: Flask and fact B: FastAPI |
| Observed handling of inconsistency | Consolidation within the same record | Explicit `conflicts_with` relationship (`inconsistent`) |
| Delete the updated memory | Record A deleted | Fact B deleted |
| Retrieve again | Empty list | Fact A: Flask |

*Results observed in the standalone demonstrations. Identifiers A and B are illustrative shorthand for the actual records.*

After I deleted the FastAPI fact, Flask remained retrievable and became the only fact returned by the query. Without a policy for handling outdated preferences, the agent could interpret that record as the user's current preference, even though the user never expressed an intention to switch back to Flask.

To reproduce individual item deletion, use the standalone examples in the repository. The playground offers **Reset memory**, which clears the entire synthetic scope or partition rather than an individual item.

When designing forgetting mechanisms, consider:

- Behavioral forgetting.
- Deletion of specific records.
- Removal of related facts and derived information.
- Retention of conversation history and the possibility of reprocessing.
- Retention and privacy policies.

The demonstrations verified that the APIs acknowledged deletion and that the subsequent query results changed. I did not evaluate physical deletion from backups or internal service representations, or whether reprocessing could recreate a fact. And the absence of a memory from search results alone does not prove that the agent has stopped using it.

Before building an agent that forgets, you need to define what forgetting means for your application.

## 12. Choosing a Memory Architecture

Requirements determine the architecture. If the application only needs recent interactions, a simple history may be enough. To select relevant experiences from a long history, vector search is an option. If you need to extract preferences, consolidate knowledge, and manage the memory lifecycle, specialized components are worth considering.

| Characteristic | Foundry Memory | Cosmos DB Agent Memory Toolkit |
|---|---|---|
| Approach | Managed service | Toolkit integrated into the application |
| Processing | Managed by the service | Local or remote, depending on the architecture |
| Persistence | Abstracted by the service | Azure Cosmos DB |
| Storage control | Through the available APIs | Direct infrastructure configuration |
| Observed representation | Consolidated profile | Facts and relationships |
| Customization | Within the service's capabilities | Greater control over the pipeline |
| Operational responsibilities | Partly abstracted by the service | Greater application involvement |
| Integration | Foundry Agent Service or direct APIs | Memory pipeline integrated into the application |

Foundry Memory suits applications that need managed memory, particularly within Foundry Agent Service. The Cosmos DB Toolkit suits applications that need control over persistence, integration, and processing. You can also combine the two with structured storage, vector search, or other components. The key question is which responsibilities remain with your application and which you delegate to a service.

### About the Evaluation

The Azure Agent Memory Lab is a demonstration environment. I exercised the implementations using real Azure resources, synthetic users, and scenarios covering retrieval, updates, isolation, and deletion.

I did not conduct a controlled performance comparison. The two architectures use different pipelines and processing paths, and Cosmos DB, for example, supports various partitioning, indexing, throughput, and processing strategies. The analysis therefore focuses on architectural characteristics and observed behaviors. Additional experimental artifacts are available in the repository.

## 13. Governance: The Other Side of Hyperpersonalization

When an agent starts storing information about you, it gains continuity but also begins handling personal data. A production architecture needs to address:

- What can become memory and what should never become memory.
- Who can access and modify memories.
- How users can inspect, correct, and delete what the agent knows about them.
- How to handle information from untrusted sources.
- How long to retain each piece of information.

Retrieved memory can also contain untrusted instructions or content. Do not give it the same authority as system instructions. Isolation, validation, and context controls reduce the risks of memory contamination, data leakage, and the use of outdated preferences.

## Conclusion

While developing the Azure Agent Memory Lab, what stood out to me most was how each architecture handled a change in preference. Foundry Memory updated an existing record; the Azure Cosmos DB Agent Memory Toolkit preserved both facts and recorded the inconsistency between them. When I deleted the FastAPI preference, the Foundry query returned an empty list, while Cosmos DB still retrieved the earlier Flask preference.

This result changed how I think about memory architectures. Before choosing a storage or retrieval mechanism, we need to define how to represent knowledge about a user, how to handle changes, and what information should remain accessible. An outdated preference can undermine a recommendation, just as an inadequate deletion policy can retain information the user expected to remove.

The Azure Agent Memory Lab lets you reproduce these scenarios, inspect the context passed to the model, and experiment with other memory strategies on Azure.

## Source Code and References

### Project

- Azure Agent Memory Lab — [https://github.com/gilbertossoares/azure-agent-memory](https://github.com/gilbertossoares/azure-agent-memory)
- [README](https://github.com/gilbertossoares/azure-agent-memory/blob/main/README.md) — installation and execution instructions.
- [Foundry Memory validation](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/foundry-memory-validation.md).
- [Cosmos DB Memory setup](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/cosmos-memory-mvp.md).
- [Cosmos DB Memory validation](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/cosmos-memory-validation.md).
- [Foundry Memory standalone example](https://github.com/gilbertossoares/azure-agent-memory/blob/main/examples/foundry_memory_demo.py).
- [Cosmos DB Agent Memory Toolkit standalone example](https://github.com/gilbertossoares/azure-agent-memory/blob/main/examples/cosmos_memory_demo.py).
- [Interactive Streamlit playground](https://github.com/gilbertossoares/azure-agent-memory/blob/main/app/streamlit_app.py).
- [Prerequisites and configuration](https://github.com/gilbertossoares/azure-agent-memory/blob/main/docs/prerequisites.md).

### Technical Documentation

- [Microsoft Foundry Memory](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/memory-usage).
- [Azure Cosmos DB Agent Memory Toolkit](https://github.com/AzureCosmosDB/AgentMemoryToolkit).
- [Agent Memory Toolkit — version 0.4.1b1](https://pypi.org/project/azure-cosmos-agent-memory/0.4.1b1/).
- [Vector Search in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/vector-search).
- [Azure Cosmos DB Indexing Policies](https://learn.microsoft.com/en-us/azure/cosmos-db/index-policy).
- [FAISS](https://github.com/facebookresearch/faiss).

### Tags

Artificial Intelligence, AI Agents, Memory Engineering, Context Engineering, Hyperpersonalization, Microsoft Foundry, Azure Cosmos DB, Azure OpenAI, RAG, Generative AI.
