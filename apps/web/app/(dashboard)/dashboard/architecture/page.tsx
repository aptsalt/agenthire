"use client";

import {
  Brain,
  Search,
  Target,
  FileText,
  MessageSquare,
  Zap,
  Server,
  Activity,
  TestTube,
  Eye,
  Database,
  ArrowRight,
  ArrowDown,
  Radio,
  Shield,
  GitBranch,
  Cpu,
} from "lucide-react";

const MCP_SERVERS = [
  {
    name: "Resume Parser",
    agent: "profile-analyst",
    icon: Brain,
    color: "text-accent-purple",
    bg: "bg-accent-purple/10",
    border: "border-accent-purple/30",
    description: "Parses resumes into structured profiles with skills, experience, and education extraction",
    tools: ["parse_resume", "extract_skills", "build_profile"],
    transport: "stdio",
  },
  {
    name: "Job Search",
    agent: "market-researcher",
    icon: Search,
    color: "text-accent-cyan",
    bg: "bg-accent-cyan/10",
    border: "border-accent-cyan/30",
    description: "Asks Claude for job listings, market trends and salary estimates. No job board is queried",
    tools: ["search_jobs", "analyze_market_trends", "get_salary_data"],
    transport: "stdio",
  },
  {
    name: "Match Scorer",
    agent: "match-scorer",
    icon: Target,
    color: "text-accent-green",
    bg: "bg-accent-green/10",
    border: "border-accent-green/30",
    description: "Scores profile-job matches across skills, experience, education, and culture fit",
    tools: ["score_match", "identify_gaps", "rank_jobs"],
    transport: "stdio",
  },
  {
    name: "Resume Tailor",
    agent: "resume-tailor",
    icon: FileText,
    color: "text-accent-blue",
    bg: "bg-accent-blue/10",
    border: "border-accent-blue/30",
    description: "Tailors resumes for specific job postings, optimizing keywords and structure for ATS",
    tools: ["tailor_resume", "optimize_keywords", "generate_summary"],
    transport: "stdio",
  },
  {
    name: "Interview Coach",
    agent: "interview-coach",
    icon: MessageSquare,
    color: "text-accent-orange",
    bg: "bg-accent-orange/10",
    border: "border-accent-orange/30",
    description: "Generates interview questions, provides STAR method coaching, evaluates answers",
    tools: ["generate_questions", "evaluate_answer", "suggest_improvements"],
    transport: "stdio",
  },
];

const PIPELINE_STEPS = [
  { label: "User Input", icon: Radio, color: "text-accent-blue", desc: "A chat message is sent to POST /api/orchestrate" },
  { label: "Orchestrator", icon: Zap, color: "text-accent-red", desc: "The API route runs five Ollama calls in a fixed order" },
  { label: "Profile Analysis", icon: Brain, color: "text-accent-purple", desc: "Summarizes skills, strengths and growth areas" },
  { label: "Job Search", icon: Search, color: "text-accent-cyan", desc: "The model suggests listings; no job board is queried" },
  { label: "Match Scoring", icon: Target, color: "text-accent-green", desc: "The model scores fit across 4 dimensions" },
  { label: "Resume Tailoring", icon: FileText, color: "text-accent-blue", desc: "Suggests resume changes for a target role" },
  { label: "Interview Prep", icon: MessageSquare, color: "text-accent-orange", desc: "Generates interview questions and tips" },
];

const INFRA_FEATURES = [
  {
    title: "MCP Protocol",
    icon: Server,
    color: "text-accent-blue",
    bg: "bg-accent-blue/10",
    items: [
      "Five agent servers plus a project-tools server",
      "Communicates over stdio transport",
      "Tools registered via ListTools/CallTool schemas",
      "Input validation with Zod schemas",
      "Agent servers call the Anthropic API; the web app does not use them",
    ],
  },
  {
    title: "Observability",
    icon: Eye,
    color: "text-accent-green",
    bg: "bg-accent-green/10",
    items: [
      "OpenTelemetry spans around the LangGraph agent nodes",
      "llm.* and agent.tool.* metric instruments are defined, not yet recorded",
      "Structured logging with pino",
      "Used by the graph and eval packages, not the web app",
    ],
  },
  {
    title: "Eval Framework",
    icon: TestTube,
    color: "text-accent-purple",
    bg: "bg-accent-purple/10",
    items: [
      "JSON fixtures for test cases",
      "5 scorer types: llm-judge, heuristic, exact-match, regex, schema-validation",
      "Pass threshold: 70% by default",
      "npm run eval calls the Anthropic API (needs a key)",
      "Results stored as JSON in eval-results/",
    ],
  },
  {
    title: "Data Layer",
    icon: Database,
    color: "text-accent-orange",
    bg: "bg-accent-orange/10",
    items: [
      "The web app stores data in the browser's localStorage",
      "A Supabase SQL migration and client stub exist but are not connected",
      "The schema has vector(1536) columns; no embeddings are generated",
      "The schema enables Row Level Security",
    ],
  },
];

function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-lg font-bold text-text-primary">{title}</h2>
      <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>
    </div>
  );
}

export default function ArchitecturePage() {
  return (
    <div className="space-y-10">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Architecture</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Visual overview of AgentHire&apos;s multi-agent MCP infrastructure
        </p>
      </div>

      {/* System Overview Diagram */}
      <section>
        <SectionHeader
          title="System Overview"
          subtitle="The web app pipeline. The MCP servers and LangGraph graph below are separate from it"
        />
        <div className="overflow-x-auto rounded-xl border border-border-primary bg-bg-card p-6">
          <div className="flex items-center gap-3 min-w-[800px]">
            {PIPELINE_STEPS.map((step, index) => (
              <div key={step.label} className="flex items-center gap-3">
                <div className="flex flex-col items-center gap-2">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-xl border border-border-secondary bg-bg-tertiary`}>
                    <step.icon className={`h-5 w-5 ${step.color}`} />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-semibold text-text-primary">{step.label}</p>
                    <p className="mt-0.5 max-w-[120px] text-[10px] leading-tight text-text-muted">{step.desc}</p>
                  </div>
                </div>
                {index < PIPELINE_STEPS.length - 1 && (
                  <ArrowRight className="h-4 w-4 shrink-0 text-border-secondary" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MCP Servers */}
      <section>
        <SectionHeader
          title="MCP Servers"
          subtitle="Separate stdio servers for MCP clients. They call Claude and need ANTHROPIC_API_KEY"
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MCP_SERVERS.map((server) => (
            <div
              key={server.name}
              className={`rounded-xl border ${server.border} bg-bg-card p-5 transition-all duration-200 hover:bg-bg-card-hover`}
            >
              <div className="flex items-center gap-3">
                <div className={`rounded-lg p-2 ${server.bg}`}>
                  <server.icon className={`h-5 w-5 ${server.color}`} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    {server.name}
                  </h3>
                  <p className="text-[10px] font-medium text-text-muted">
                    MCP Server &middot; {server.transport}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-text-secondary">
                {server.description}
              </p>
              <div className="mt-3 border-t border-border-primary pt-3">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                  Tools
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {server.tools.map((tool) => (
                    <span
                      key={tool}
                      className="rounded-md bg-bg-tertiary px-2 py-0.5 font-mono text-[10px] text-text-secondary"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Orchestrator Detail */}
      <section>
        <SectionHeader
          title="LangGraph Orchestrator"
          subtitle="A separate package with conditional routing between agents. The web app does not call it"
        />
        <div className="rounded-xl border border-border-primary bg-bg-card p-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Left: Architecture description */}
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-accent-red/10 p-2">
                  <GitBranch className="h-5 w-5 text-accent-red" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    State Graph Design
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    Built with LangGraph&apos;s Annotation.Root with typed reducers. A
                    router node asks the model which agent runs next, and a
                    conditional edge dispatches on state.currentAgent.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-accent-blue/10 p-2">
                  <Radio className="h-5 w-5 text-accent-blue" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    SSE Streaming
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    The web app&apos;s API route streams events named agent:type. The
                    orchestrator package also has a createSSEStream() helper with
                    push and close controls.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-accent-purple/10 p-2">
                  <Shield className="h-5 w-5 text-accent-purple" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    Human-in-the-Loop
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    When the router asks for approval the graph pauses with
                    interrupt() and resumes with Command(&#123; resume &#125;). The
                    web app has no approval step.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-accent-green/10 p-2">
                  <Cpu className="h-5 w-5 text-accent-green" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    Local LLM Support
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                    The web app, and the graph by default, call Ollama
                    (qwen2.5-coder:14b). The web app switches to a demo simulation
                    when the request to its API fails.
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Visual pipeline flow */}
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-secondary bg-bg-secondary/50 p-6">
              <div className="space-y-3 w-full max-w-[240px]">
                {[
                  { label: "Router Node", color: "border-accent-red/50 text-accent-red", icon: Zap },
                  { label: "Approval Pause (optional)", color: "border-accent-green/50 text-accent-green", icon: Shield },
                  { label: "Agent Node", color: "border-accent-blue/50 text-accent-blue", icon: Brain },
                  { label: "State Update", color: "border-accent-purple/50 text-accent-purple", icon: Activity },
                ].map((node, index) => (
                  <div key={node.label}>
                    <div className={`flex items-center gap-3 rounded-lg border ${node.color.split(" ")[0]} bg-bg-card px-4 py-2.5`}>
                      <node.icon className={`h-4 w-4 ${node.color.split(" ")[1]}`} />
                      <span className="text-xs font-medium text-text-primary">{node.label}</span>
                    </div>
                    {index < 3 && (
                      <div className="flex justify-center py-1">
                        <ArrowDown className="h-3.5 w-3.5 text-border-secondary" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Infrastructure Features */}
      <section>
        <SectionHeader
          title="Infrastructure"
          subtitle="Supporting systems for observability, evaluation, and data management"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {INFRA_FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="rounded-xl border border-border-primary bg-bg-card p-5"
            >
              <div className="mb-4 flex items-center gap-3">
                <div className={`rounded-lg p-2 ${feature.bg}`}>
                  <feature.icon className={`h-5 w-5 ${feature.color}`} />
                </div>
                <h3 className="text-sm font-semibold text-text-primary">
                  {feature.title}
                </h3>
              </div>
              <ul className="space-y-2">
                {feature.items.map((item, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-2 text-xs text-text-secondary"
                  >
                    <span className="mt-1 block h-1 w-1 shrink-0 rounded-full bg-text-muted" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Monorepo Structure */}
      <section>
        <SectionHeader
          title="Monorepo Structure"
          subtitle="11 workspace packages in a Turborepo monorepo, plus SQL migrations"
        />
        <div className="rounded-xl border border-border-primary bg-bg-card p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { name: "@agenthire/shared", desc: "Types, Zod schemas, LLM client, BaseMcpAgent", color: "text-accent-blue" },
              { name: "@agenthire/observability", desc: "OpenTelemetry tracing, metrics, pino logging", color: "text-accent-green" },
              { name: "@agenthire/orchestrator", desc: "LangGraph state graph, routing, SSE streaming", color: "text-accent-red" },
              { name: "@agenthire/evals", desc: "Eval runner CLI, scorers, fixtures, reporter", color: "text-accent-purple" },
              { name: "mcp/resume-parser", desc: "Parse resumes into structured profiles", color: "text-accent-purple" },
              { name: "mcp/job-search", desc: "Search and filter job postings", color: "text-accent-cyan" },
              { name: "mcp/match-scorer", desc: "Score profile-job matches, identify gaps", color: "text-accent-green" },
              { name: "mcp/resume-tailor", desc: "Tailor resumes for specific jobs", color: "text-accent-blue" },
              { name: "mcp/interview-coach", desc: "Generate questions, evaluate answers", color: "text-accent-orange" },
              { name: "mcp/project-tools", desc: "Read-only project information tools", color: "text-accent-red" },
              { name: "apps/web", desc: "Next.js 16 frontend with Tailwind CSS 4", color: "text-accent-blue" },
              { name: "supabase/migrations", desc: "SQL migrations for all database tables", color: "text-accent-orange" },
            ].map((pkg) => (
              <div
                key={pkg.name}
                className="rounded-lg border border-border-primary bg-bg-tertiary px-4 py-3"
              >
                <p className={`font-mono text-xs font-semibold ${pkg.color}`}>
                  {pkg.name}
                </p>
                <p className="mt-1 text-[11px] text-text-muted">{pkg.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tech Stack */}
      <section>
        <SectionHeader
          title="Tech Stack"
          subtitle="Key technologies powering the platform"
        />
        <div className="flex flex-wrap gap-2">
          {[
            "Next.js 16",
            "TypeScript (Strict)",
            "Tailwind CSS 4",
            "Zustand",
            "LangGraph",
            "MCP SDK",
            "Ollama",
            "OpenTelemetry",
            "Pino",
            "Zod",
            "Vitest",
            "Turborepo",
            "React Flow",
            "SSE",
          ].map((tech) => (
            <span
              key={tech}
              className="rounded-full border border-border-secondary bg-bg-tertiary px-3 py-1.5 text-xs font-medium text-text-secondary"
            >
              {tech}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
