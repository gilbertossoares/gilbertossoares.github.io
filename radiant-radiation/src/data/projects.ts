export type SiteLanguage = 'en' | 'pt-BR';

export interface Project {
	id: string;
	number: string;
	repository: string;
	signal: string;
	visual: 'privacy' | 'agents' | 'benchmark';
	copy: Record<SiteLanguage, {
		title: string;
		category: string;
		summary: string;
		approach: string;
		tags: string[];
	}>;
}

export const projects: Project[] = [
	{
		id: 'anonimizer',
		number: '01',
		repository: 'https://github.com/gilbertossoares/anonimizer',
		signal: 'PII',
		visual: 'privacy',
		copy: {
			en: {
				title: 'Anonimizer',
				category: 'Document privacy',
				summary: 'A web application for detecting and removing personally identifiable information from documents with Azure AI services.',
				approach: 'Document upload, PII processing and a web interface connect applied AI to a concrete privacy workflow.',
				tags: ['Azure AI', 'PII', 'Python', 'Flask'],
			},
			'pt-BR': {
				title: 'Anonimizer',
				category: 'Privacidade documental',
				summary: 'Uma aplicação web para detectar e remover informações de identificação pessoal de documentos com serviços do Azure AI.',
				approach: 'Upload, processamento de PII e interface web conectam IA aplicada a um fluxo concreto de privacidade.',
				tags: ['Azure AI', 'PII', 'Python', 'Flask'],
			},
		},
	},
	{
		id: 'ai-foundry-workshop',
		number: '02',
		repository: 'https://github.com/gilbertossoares/ai-foundry-workshop',
		signal: 'RAG',
		visual: 'agents',
		copy: {
			en: {
				title: 'Azure AI Foundry Workshop',
				category: 'Technical enablement',
				summary: 'Hands-on labs and code examples for exploring Azure OpenAI, AI services, prompt engineering, agents and RAG.',
				approach: 'A practical learning path through Semantic Kernel, AutoGen and retrieval with Azure AI Search.',
				tags: ['AI Foundry', 'Azure OpenAI', 'RAG', 'Agents'],
			},
			'pt-BR': {
				title: 'Azure AI Foundry Workshop',
				category: 'Capacitação técnica',
				summary: 'Laboratórios práticos e exemplos de código para explorar Azure OpenAI, serviços de IA, engenharia de prompt, agentes e RAG.',
				approach: 'Uma jornada prática por Semantic Kernel, AutoGen e recuperação com Azure AI Search.',
				tags: ['AI Foundry', 'Azure OpenAI', 'RAG', 'Agents'],
			},
		},
	},
	{
		id: 'vector-azure-benchmark',
		number: '03',
		repository: 'https://github.com/gilbertossoares/demo-vector-benchmark',
		signal: 'P95',
		visual: 'benchmark',
		copy: {
			en: {
				title: 'Vector Azure Benchmark',
				category: 'Architecture evidence',
				summary: 'A benchmark suite for comparing vector search performance across Azure, Databricks and Microsoft Fabric.',
				approach: 'Latency, throughput, consistency and percentiles such as P95 and P99 turn infrastructure choices into measurable trade-offs.',
				tags: ['Vector Search', 'Azure', 'Databricks', 'Fabric'],
			},
			'pt-BR': {
				title: 'Vector Azure Benchmark',
				category: 'Evidência para arquitetura',
				summary: 'Um conjunto de benchmarks para comparar performance de busca vetorial entre Azure, Databricks e Microsoft Fabric.',
				approach: 'Latência, throughput, consistência e percentis como P95 e P99 transformam escolhas de infraestrutura em trade-offs mensuráveis.',
				tags: ['Vector Search', 'Azure', 'Databricks', 'Fabric'],
			},
		},
	},
	{
		id: 'azure-agent-memory',
		number: '04',
		repository: 'https://github.com/gilbertossoares/azure-agent-memory',
		signal: 'MEM',
		visual: 'agents',
		copy: {
			en: {
				title: 'Azure Agent Memory Lab',
				category: 'Memory engineering',
				summary: 'A Streamlit playground for comparing five agent memory strategies, from local history and FAISS to Microsoft Foundry and Azure Cosmos DB.',
				approach: 'Reproducible demos expose what each strategy stores, retrieves and removes, with offline controls and optional live Azure integrations.',
				tags: ['Foundry Memory', 'Cosmos DB', 'FAISS', 'Streamlit'],
			},
			'pt-BR': {
				title: 'Azure Agent Memory Lab',
				category: 'Engenharia de memória',
				summary: 'Um playground em Streamlit para comparar cinco estratégias de memória de agentes, do histórico local e FAISS ao Microsoft Foundry e Azure Cosmos DB.',
				approach: 'Demonstrações reproduzíveis mostram o que cada estratégia armazena, recupera e remove, com controles offline e integrações opcionais com o Azure.',
				tags: ['Foundry Memory', 'Cosmos DB', 'FAISS', 'Streamlit'],
			},
		},
	},
];
