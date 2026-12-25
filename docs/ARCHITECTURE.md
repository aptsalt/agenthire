# Architecture

## The two-minute version

AgentHire is a job-search assistant: you type a request in a chat, and five agents (profile analyst, market researcher, match scorer, resume tailor, interview coach) answer in turn. In the web app those five are plain sequential calls to a local Ollama model, streamed to the browser as server-sent events, and three of them return JSON that fills the Jobs, Matches and Interview Prep pages. The repo also holds a LangGraph graph and five MCP servers for the same roles, plus a sixth MCP server that describes the project itself; the web app calls none of them.

### Request path (web app)

```mermaid
flowchart TD
    A["Chat panel<br/>chat-panel.tsx"] -->|"POST /api/orchestrate<br/>message + stored profile"| B["route.ts<br/>body checked with Zod, 400 if no message"]
    B --> C["For each of 5 steps, in a fixed order"]
    C -->|"system prompt + earlier answers"| D["Ollama /api/chat<br/>stream: false, temperature 0.3"]
    D -->|"full reply + token counts"| E{"JSON step?"}
    E -->|"yes: extractJSON"| F["summary as chat text,<br/>parsed object as metadata.structuredData"]
    E -->|"no"| G["raw text as chat text"]
    F --> H["SSE: agent:status-change, agent:thought, agent:message"]
    G --> H
    H --> C
    H --> I["handleSSEStream in chat-panel.tsx"]
    I --> J["Zustand store, persisted to localStorage"]
    J --> K["Jobs, Matches, Interview Prep pages"]
    D -.->|"Ollama down or error"| L["SSE error event:<br/>chat shows the message, agent marked failed"]
    A -.->|"fetch fails, non-2xx, or the stream drops<br/>(the static demo has no API)"| M["demo-simulation.ts<br/>sample events through the same store path"]
    M --> J
```

Each step's reply is one complete Ollama response, so the stream delivers whole agent messages one after another, not tokens.

### The files that matter

- `apps/web/app/api/orchestrate/route.ts`: owns the pipeline. The five prompts, their order, what each step is given from earlier steps, the Ollama call and the SSE event stream.
- `apps/web/lib/pipeline.ts`: owns the pure helpers the route and the chat share: profile-to-prompt formatting (contact details left out), `extractJSON`, and classifying a stream payload as an event or an error.
- `apps/web/components/chat/chat-panel.tsx`: owns the client side of a run. Sends the request, reads the stream, turns `structuredData` into jobs, matches and interview topics, and falls back to the simulation when the request fails or the stream drops.
- `apps/web/lib/store.ts`: owns all client state (Zustand). Chat sessions (capped at 10), jobs, matches, interview topics and the profile are persisted to localStorage; agent statuses and the event log are not.
- `packages/orchestrator/src/graph.ts` and `nodes.ts`: own the LangGraph version. A router node asks the model which agent runs next, each agent returns to the router, and a human-approval node pauses the run with `interrupt()`.
- `packages/shared/src/llm-client.ts`: owns the shared model calls. The graph and the evals use `callLLM()`, which picks Ollama or the Anthropic API from its config; the five agent MCP servers call `callAnthropicAPI()` directly. The web route uses neither and has its own Ollama call.

### Design decisions and what each one cost

- **A fixed five-step loop in the web route, not the LangGraph graph.** The order is hard-coded, so a run is predictable and the route is testable against a stubbed Ollama. The cost: every request runs all five agents whatever was asked, and the graph's model-chosen routing and human-approval pause are not available in the UI.
- **Local Ollama for the web app.** No API key and no per-request bill. The cost: it needs a machine running Ollama, so the public demo on GitHub Pages cannot run a model at all and shows a simulation.
- **Whole replies, not token streaming.** Ollama is called with `stream: false`, which makes JSON extraction a single parse of a complete reply. The cost: nothing appears for a step until that step's whole reply is back.
- **JSON by prompt, extracted leniently.** Three steps are told to reply with JSON; `extractJSON` tries a fenced block, then the outermost braces. No model-side schema enforcement is used. The cost: when the parse fails the raw text goes to the chat and that page is simply not updated, and fields are not validated against the shared Zod schemas (the client fills defaults for missing ones).
- **Browser localStorage as the only persistence.** No backend state, no accounts, and the static demo works. The cost: data lives in one browser, and the Supabase migration and client in the tree are not connected to anything.
- **Simulation as the fallback for a failed request, but not for a failed model.** If `/api/orchestrate` cannot be reached, returns a non-2xx status or drops mid-stream, sample events run through the same store path, labelled "Running in demo mode" in the chat. If the route is up and Ollama is not, the user gets the real error instead. The cost: two event sources to keep in step, and a connection lost mid-run replaces real results with sample ones.
- **MCP servers as separate stdio processes.** Any MCP client can use them without the web app. The cost: the five agent servers call the Anthropic API, so they need `ANTHROPIC_API_KEY`, are billed, and carry their own prompts, separate from the web route's.

### Not built, not measured

- Job listings, match scores and interview questions are model output. Nothing queries a job board or any other live data source.
- No authentication, no server-side storage, no rate limiting on the two API routes.
- The LangGraph graph is exercised only by its tests; no app or route invokes it. Its default checkpointer is in memory, so a paused run does not survive a restart.
- The OpenTelemetry counters and histograms in `packages/observability` are defined but nothing records to them.
- No eval results are in the repo: `eval-results/` is git-ignored, and `npm run eval` needs an Anthropic key. The eval suites use their own prompts and the Anthropic API, so they do not score the Ollama pipeline the web app runs.
- No latency, throughput, cost or output-quality numbers have been recorded for the web pipeline. The route attaches Ollama's token counts, duration and tokens per second to each agent's message. The chat shows them and they stay in that browser's localStorage with the session, but nothing collects or aggregates them across runs.
- Tests (eight files, no model or key needed) cover the route against a stubbed Ollama, the pipeline helpers, graph routing and approval pause, the LLM client's default config, the eval CLI, the tracing wrapper, and that two of the six MCP servers start and list their tools. There are no browser or end-to-end tests, and no test runs a real model.
- No embeddings are generated, although the SQL migration declares pgvector columns.

---

## Detailed reference

The rest of this page is the longer reference. It describes the web app unless a section says otherwise.

---

## System Overview

```
Next.js frontend (App Router)
      |
      |  POST /api/orchestrate
      v
SSE route (route.ts): five Ollama calls in a fixed order
      |
      |  SSE events            (if the request itself fails: client-side demo simulation)
      v
Zustand store (persist middleware)
      |
      +--> Jobs page, Matches page, Interview Prep page

Not used by the web app:
  packages/orchestrator   LangGraph graph (Ollama by default, Anthropic if LLM_PROVIDER=anthropic)
  packages/mcp-servers    stdio MCP servers (the five agent servers call the Anthropic API)
```

---

## Package Responsibilities

### `apps/web` — Next.js 16 Frontend

The only application. Handles user interaction, the five-step pipeline and data presentation.

| Directory | Responsibility |
|-----------|---------------|
| `app/` | Page routes (App Router), API routes, layouts, global CSS |
| `app/api/orchestrate/route.ts` | SSE streaming endpoint — runs 5-agent pipeline against Ollama, streams events |
| `components/chat/chat-panel.tsx` | Chat UI, session management, structured data dispatch |
| `components/agent-flow/agent-graph.tsx` | React Flow visualization of agent orchestration |
| `components/profile/profile-card.tsx` | Profile display with skills and experience |
| `lib/store.ts` | Zustand store with persist middleware — single source of truth for all state |
| `lib/demo-simulation.ts` | Simulation used when the API request fails (static demo) |
| `lib/supabase.ts` | Supabase client stub (not used by any page or route) |

### `packages/shared` — Shared Types and Utilities

Foundation package used by the other packages. Its only runtime dependency is Zod.

| File | Exports |
|------|---------|
| `schemas/agent.ts` | `AgentName`, `AgentStatus`, `AgentEvent`, `Conversation` types |
| `schemas/profile.ts` | `Profile`, `Skill`, `Experience`, `Education` types |
| `schemas/job.ts` | `Job` type with full job posting schema |
| `schemas/match.ts` | `MatchScore`, `SkillGap` types |
| `llm-client.ts` | `callLLM()`: routes to Ollama or Anthropic (used by the graph and evals); `callAnthropicAPI()`: called directly by the agent MCP servers |
| `mcp-base.ts` | `BaseMcpAgent` abstract class (the current servers do not extend it) |
| `demo/sample-data.ts` | `DEMO_PROFILE`, `DEMO_JOBS`, `DEMO_MATCHES` sample data |

### `packages/orchestrator` — LangGraph Orchestrator

Defines the agent state graph. A router node asks the model which agent runs next. If it asks for human approval, the graph pauses with `interrupt()`; resume the same `thread_id` with `new Command({ resume: "approved" })`, any other value rejects and ends the run. The default checkpointer is in memory, so a paused run does not survive a process restart.

| File | Exports |
|------|---------|
| `state.ts` | `GraphState` using LangGraph `Annotation.Root` with typed reducers |
| `graph.ts` | `createAgentGraph()` — builds the `StateGraph` with conditional routing |
| `nodes.ts` | Individual agent node functions + `routerNode` for dispatch |
| `sse.ts` | `createSSEStream()`, `formatSSE()`, `agentEventToSSE()` streaming utilities |

### `packages/observability` — OpenTelemetry + Logging

| File | Purpose |
|------|---------|
| `setup.ts` | OTel SDK initialization |
| `tracer.ts` | Distributed tracing spans |
| `metrics.ts` | Counter and histogram definitions (`llm.*`, `agent.tool.*`); nothing records them yet |
| `logger.ts` | Pino structured logging with agent-scoped loggers |

### `packages/evals` — Evaluation Framework

| File | Purpose |
|------|---------|
| `src/cli.ts` | `npm run eval`: loads the fixtures, runs the suites, writes `eval-results/` |
| `src/runner.ts` | Runs test cases against Claude and collects scores |
| `src/scorers.ts` | 5 scorer types: `llm-judge`, `heuristic`, `exact-match`, `regex`, `schema-validation` |
| `fixtures/` | JSON test cases per agent |
| `reporters/cli.ts` | `npm run eval:report`: prints the saved results |

`npm run eval` calls the Anthropic API, so it needs `ANTHROPIC_API_KEY` and is billed.

### `packages/mcp-servers/*` — MCP Agent Servers

Each MCP server is a standalone process communicating over stdio:

| Server | Tools |
|--------|-------|
| `resume-parser` | `parse_resume`, `extract_skills`, `build_profile` |
| `job-search` | `search_jobs`, `analyze_market_trends`, `get_salary_data` |
| `match-scorer` | `score_match`, `identify_gaps`, `rank_jobs` |
| `resume-tailor` | `tailor_resume`, `optimize_keywords`, `generate_summary` |
| `interview-coach` | `generate_questions`, `evaluate_answer`, `suggest_improvements` |
| `project-tools` | `get_agent_status`, `get_project_structure`, `get_agent_tools`, `get_eval_fixtures`, `get_schema_info` |

All servers use `@modelcontextprotocol/sdk` with `StdioServerTransport`, register tools via `ListToolsRequestSchema` / `CallToolRequestSchema`, and validate input with Zod.

---

## Data Flow

### Pipeline Execution Flow

```
1. User types message in ChatPanel
        |
2. ChatPanel.handleSubmit()
   - Creates/ensures chat session in store
   - Adds user message to store
   - POSTs to /api/orchestrate
        |
3. route.ts POST handler
   - Creates ReadableStream for SSE
   - Runs 5 agents sequentially:
     a. Profile Analyst  (free-text)
     b. Market Researcher (JSON → extractJSON → structuredData)
     c. Match Scorer     (JSON → extractJSON → structuredData)
     d. Resume Tailor    (free-text)
     e. Interview Coach  (JSON → extractJSON → structuredData)
   - Each agent: thinking → executing → message → complete
   - Streams AgentEvent objects as SSE
        |
4. ChatPanel.handleSSEStream()
   - Reads SSE events from response body
   - Adds events to store (addEvent)
   - Adds agent messages to chat session (addChatMessage)
   - On "message" events with metadata:
     calls processStructuredData(agentName, metadata)
        |
5. processStructuredData()
   - market-researcher → constructs Job[] → store.setJobs()
   - match-scorer → constructs MatchScore[] → store.setMatches()
   - interview-coach → constructs InterviewTopic[] → store.setInterviewTopics()
        |
6. Pages reactively read from store
   - Jobs page reads store.jobs
   - Matches page reads store.matches
   - Interview Prep page reads store.interviewTopics
```

### Demo Mode Fallback

When the `/api/orchestrate` request itself fails (static build with no API, network error). If the route is up but Ollama is not, the stream carries an error and no simulation runs.

```
1. ChatPanel catches fetch error
2. Adds "Running in demo mode" system message
3. Calls runDemoMode() which iterates runDemoSimulation()
4. Demo events include structuredData in metadata
5. Same processStructuredData() dispatch populates pages
6. Pages show demo data identically to live data
```

### Persistence Flow

```
Store action called (setJobs, addChatMessage, etc.)
        |
Zustand middleware chain: set() → persist()
        |
persist middleware serializes partialState to JSON
        |
localStorage.setItem("agenthire-store", serialized)
        |
On page load: persist middleware reads localStorage
        |
Store hydrates with persisted state
        |
Pages render with hydrated data (brief empty flash before hydration)
```

---

## Agent Communication Protocol

### SSE Event Format

```
event: agent:<type>
data: <JSON AgentEvent>

```

Where `<type>` is one of: `status-change`, `thought`, `message`, `error`, `tool-call`, `tool-result`, `human-request`.

### AgentEvent Schema

```typescript
{
  id: string;                    // UUID
  agentName: AgentName;          // "profile-analyst" | "market-researcher" | ...
  type: EventType;               // "message" | "thought" | "status-change" | ...
  content: string;               // Display text
  metadata?: Record<string, unknown>;  // Inference stats, structuredData, status
  timestamp: string;             // ISO 8601
}
```

### Status Lifecycle

Each agent progresses through:

```
idle → thinking → executing → complete
                              (or error)
```

Status changes are communicated via `type: "status-change"` events with `metadata.status`.

---

## Store Architecture

### Zustand with Persist Middleware

```typescript
create<AppState>()(
  persist(
    (set) => ({ ... }),
    {
      name: "agenthire-store",
      partialize: (state) => ({
        chatSessions,     // Up to 10 sessions
        activeChatId,     // Current session ID
        jobs,             // Job[] from pipeline
        matches,          // MatchScore[] from pipeline
        interviewTopics,  // InterviewTopic[] from pipeline
        profile,          // Profile | null
      }),
    },
  ),
);
```

### State Shape

| Category | Fields | Persisted |
|----------|--------|-----------|
| Agent Status | `agentStatuses: Record<AgentName, AgentStatus>` | No |
| Events | `events: AgentEvent[]` | No |
| Profile | `profile: Profile \| null` | Yes |
| Jobs | `jobs: Job[]` | Yes |
| Matches | `matches: MatchScore[]` | Yes |
| Chat | `chatSessions: ChatSession[]`, `activeChatId: string \| null` | Yes |
| Interview | `interviewTopics: InterviewTopic[]` | Yes |

### Custom Types (defined in store.ts)

```typescript
interface ChatMessage {
  id: string;
  role: "user" | "agent" | "system";
  content: string;
  agentName?: string;
  timestamp: string;  // ISO
  metadata?: Record<string, unknown>;
}

interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;  // ISO
}

interface InterviewTopic {
  id: string;
  title: string;
  category: string;   // behavioral | technical | situational | company
  difficulty: string;  // easy | medium | hard
  questions: { question: string; tip: string }[];
}
```

---

## JSON Agent Design

Three agents output structured JSON alongside chat text:

### Server-Side (route.ts)

1. System prompt instructs agent to respond with JSON matching a specific schema
2. `callOllama()` sends the prompt with `num_predict: 2048`
3. `extractJSON(content)` attempts to parse the response:
   - First tries ` ```json ... ``` ` fenced blocks
   - Then tries outermost `{ ... }` braces
   - Returns `null` on failure (fallback: raw text shown in chat)
4. If JSON parsed, `summary` field becomes chat display text
5. Full parsed JSON attached as `metadata.structuredData` on the SSE event
6. Full raw content stored in `previousResponses` for downstream agents

### Client-Side (chat-panel.tsx)

`processStructuredData(agentName, metadata)` runs on every "message" event:

- Checks for `metadata.structuredData`
- Based on `agentName`, constructs typed objects with safe defaults for missing fields
- Calls the appropriate store setter
- Match scorer does case-insensitive `jobTitle` → `jobId` lookup against current store jobs

---

## Design Token System

Defined in `globals.css` using Tailwind CSS 4 `@theme` directive:

| Token | Value | Usage |
|-------|-------|-------|
| `bg-primary` | `#0a0a0f` | Page background |
| `bg-secondary` | `#111118` | Sidebar |
| `bg-tertiary` | `#1a1a24` | Hover surfaces |
| `bg-card` | `#15151f` | Card backgrounds |
| `text-primary` | `#f0f0f5` | Main text |
| `text-secondary` | `#b0b0c5` | Secondary text |
| `text-muted` | `#7e7e96` | Muted text |
| `accent-blue` | `#3b82f6` | Primary accent, links, active states |
| `accent-purple` | `#8b5cf6` | Agent messages, profile |
| `accent-cyan` | `#06b6d4` | Market researcher |
| `accent-green` | `#10b981` | Success, complete, matches |
| `accent-orange` | `#f59e0b` | Warnings, thinking state |
| `accent-red` | `#ef4444` | Errors, cancel |

Agent status colors: `agent-idle`, `agent-thinking`, `agent-executing`, `agent-waiting`, `agent-error`, `agent-complete`.

---

## Build System

### Turborepo

`turbo.json` defines task dependencies:

- `build`: depends on `^build` (packages build before apps)
- `dev`: no cache, persistent (live reload)
- `test`: depends on `build`
- `type-check`: depends on `^build`
- `lint`: depends on `^build`
- `eval`: depends on `build`, not cached, passes `ANTHROPIC_API_KEY` through

### TypeScript Configuration

- `strict: true` with `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`
- ESM only: `"type": "module"`, `"module": "ESNext"`, `"moduleResolution": "bundler"`
- `.js` import extensions for ESM compatibility

### Next.js Configuration

```typescript
const nextConfig: NextConfig = {
  transpilePackages: ["@agenthire/shared", "@agenthire/orchestrator"],
};
```

With `GITHUB_PAGES=true` the config switches to a static export under `/agenthire`.

---

## Database Schema (Supabase)

The migration in `supabase/migrations/` is not connected to the app: nothing reads or writes these tables and no embeddings are generated.

### Tables

| Table | Key Columns | Notes |
|-------|-------------|-------|
| `profiles` | `id`, `user_id`, `name`, `email`, `skills`, `experience`, `embedding vector(1536)` | pgvector for semantic search |
| `jobs` | `id`, `title`, `company`, `skills`, `salary_min`, `salary_max`, `embedding vector(1536)` | IVFFlat index on embedding |
| `match_scores` | `id`, `profile_id`, `job_id`, `overall_score`, skill breakdown | Unique on `(profile_id, job_id)` |
| `conversations` | `id`, `user_id`, `title`, `status`, `events[]` | `updated_at` trigger |
| `agent_events` | `id`, `conversation_id`, `agent_name`, `type`, `content` | Append-only event log |
| `human_approvals` | `id`, `conversation_id`, `agent_name`, `status` | Human-in-the-loop checkpoints |
| `agent_metrics` | `id`, `agent_name`, `latency_ms`, `tokens`, `cost`, `cache_hit` | Per-request telemetry |

### Security

- Row Level Security (RLS) enabled on all tables
- Policies scoped to `auth.uid()` for user isolation
- Service role key for server-side operations only

---

## Edge Cases and Error Handling

| Scenario | Behavior |
|----------|----------|
| Ollama unavailable (route running) | The stream reports an error in the chat |
| API route unreachable | Demo simulation runs and fills the same pages with sample data |
| JSON parse failure | `extractJSON()` returns null → full raw text shown in chat, no store update |
| Partial JSON fields | `processStructuredData()` uses safe defaults (empty arrays, "mid" for experienceLevel, etc.) |
| localStorage full | Zustand persist silently fails → state works in-memory but won't survive refresh |
| Session cap exceeded | `createChatSession()` drops oldest session when >10 |
| Job title mismatch | Match scorer `jobTitle` lookup is case-insensitive; missing → fresh UUID, match card shows without full job details |
| SSE connection drop | Fetch throws → caught in handleSubmit → falls back to demo mode |
| Abort/cancel | AbortController cancels fetch, `cancelledRef` stops demo simulation |
