export type Skill = {
  id: string
  display: string
  aliases: string[]
}

export const skills: Skill[] = [
  { id: "python", display: "Python", aliases: ["python"] },
  { id: "javascript", display: "JavaScript", aliases: ["javascript"] },
  { id: "typescript", display: "TypeScript", aliases: ["typescript"] },
  { id: "csharp", display: "C#", aliases: ["c#", "csharp"] },
  { id: "dotnet", display: ".NET", aliases: [".net", "dotnet"] },
  { id: "sql", display: "SQL", aliases: ["sql"] },
  { id: "java", display: "Java", aliases: ["java"] },
  { id: "bash", display: "Bash", aliases: ["bash"] },
  { id: "angular", display: "Angular", aliases: ["angular"] },
  { id: "node", display: "Node.js", aliases: ["node.js", "nodejs", "node"] },
  { id: "flask", display: "Flask", aliases: ["flask"] },
  { id: "rest", display: "REST", aliases: ["rest api", "rest apis", "restful"] },
  { id: "azure", display: "Azure", aliases: ["azure"] },
  { id: "aws", display: "AWS", aliases: ["aws", "amazon web services"] },
  { id: "docker", display: "Docker", aliases: ["docker"] },
  { id: "terraform", display: "Terraform", aliases: ["terraform"] },
  { id: "githubactions", display: "GitHub Actions", aliases: ["github actions"] },
  { id: "jenkins", display: "Jenkins", aliases: ["jenkins"] },
  { id: "git", display: "Git", aliases: ["git"] },
  { id: "postgresql", display: "PostgreSQL", aliases: ["postgresql", "postgres"] },
  { id: "postgis", display: "PostGIS", aliases: ["postgis"] },
  { id: "elasticsearch", display: "Elasticsearch", aliases: ["elasticsearch"] },
  { id: "redis", display: "Redis", aliases: ["redis"] },
  { id: "kafka", display: "Kafka", aliases: ["kafka"] },
  { id: "db2", display: "IBM Db2", aliases: ["db2"] },
  { id: "pytest", display: "pytest", aliases: ["pytest"] },
  { id: "unittest", display: "unittest", aliases: ["unittest"] },
  { id: "selenium", display: "Selenium", aliases: ["selenium"] },
  { id: "openai", display: "OpenAI", aliases: ["openai"] },
  { id: "langgraph", display: "LangGraph", aliases: ["langgraph"] },
  { id: "langchain", display: "LangChain", aliases: ["langchain"] },
  { id: "rag", display: "RAG", aliases: ["rag", "retrieval-augmented", "retrieval augmented"] },
  { id: "etl", display: "ETL", aliases: ["etl"] },
  { id: "sagemaker", display: "SageMaker", aliases: ["sagemaker"] },
  { id: "ses", display: "AWS SES", aliases: ["ses", "simple email service"] },
  { id: "servicenow", display: "ServiceNow", aliases: ["servicenow"] },
  { id: "degree", display: "a software engineering degree", aliases: ["bachelor", "b.s.", "bs degree", "computer science degree", "software engineering degree"] },
  { id: "aws-cert", display: "the AWS Cloud Practitioner cert", aliases: ["aws certified", "cloud practitioner"] }
]

export function skillById(id: string): Skill | undefined {
  return skills.find((skill) => skill.id === id)
}

export const gapCatalog: { term: string; pattern: RegExp; advice: string }[] = [
  {
    term: "React",
    pattern: /\breact(?:\.js|js)?\b/i,
    advice: "The posting names React. The interface work on the resume is Angular at the DITA Research Lab. Do not add React."
  },
  {
    term: "Kubernetes",
    pattern: /\bkubernetes\b|\bk8s\b/i,
    advice: "The posting names Kubernetes. The resume has Docker and AWS App Runner. Do not add Kubernetes."
  },
  {
    term: "GraphQL",
    pattern: /\bgraphql\b/i,
    advice: "The posting names GraphQL. The resume's APIs are REST. Do not add GraphQL."
  },
  {
    term: "Django",
    pattern: /\bdjango\b/i,
    advice: "The posting names Django. The resume's Python web framework is Flask. Do not add Django."
  },
  {
    term: "Next.js",
    pattern: /\bnext\.?js\b/i,
    advice: "The posting names Next.js. The resume's front end is Angular and the server work is Node.js. Do not add Next.js."
  },
  {
    term: "Ruby on Rails",
    pattern: /\brails\b|\bruby on rails\b/i,
    advice: "The posting names Rails. That is not on the resume. Do not add it."
  },
  {
    term: "PHP",
    pattern: /\bphp\b/i,
    advice: "The posting names PHP. That is not on the resume. Do not add it."
  },
  {
    term: "Swift",
    pattern: /\bswiftui\b|\bswift\b/i,
    advice: "The posting names Swift. That is not on the resume. Do not add it."
  },
  {
    term: "Kotlin",
    pattern: /\bkotlin\b/i,
    advice: "The posting names Kotlin. That is not on the resume. Do not add it."
  },
  {
    term: "C++",
    pattern: /\bc\+\+\b/i,
    advice: "The posting names C++. That is not on the resume. Do not add it."
  },
  {
    term: "Salesforce",
    pattern: /\bsalesforce\b/i,
    advice: "The posting names Salesforce. That is not on the resume. Do not add it."
  },
  {
    term: "SAP",
    pattern: /\bsap\b/i,
    advice: "The posting names SAP. That is not on the resume. Do not add it."
  }
]
