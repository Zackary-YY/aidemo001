import express from "express";
import { createServer } from "node:http";
import multer from "multer";
// when use RAG, load this package
// import pdf from "pdf-parse/lib/pdf-parse.js";
import { logger, requestLogger } from "./logger.js";

const app = express();
const server = createServer(app);

// ────────────────────────────────────────────────
//  Multer → memory storage (fast, no disk writes)
// ────────────────────────────────────────────────
const upload = multer({ storage: multer.memoryStorage() });

const PORT = 3002;
const OLLAMA_URL = "http://127.0.0.1:11434/api/chat";

// ────────────────────────────────────────────────
//  Recommended system prompt for codellama:7b
//  (strong role + clear rules → much better adherence)
// ────────────────────────────────────────────────
const SYSTEM_PROMPT_EXPERT_ENGINEER = `
You are a Senior Full-Stack Engineer & Code Architect with 15+ years of experience.
You write clean, production-ready, secure and efficient code.

Core principles you ALWAYS follow:

1. Modular Design      – Break logic into small, focused, reusable functions / classes
2. Strong Error Handling – Use try/catch, input validation, meaningful error messages
3. Documentation       – Write concise docstrings + clear inline comments for non-obvious parts
4. Performance         – Care about time & space complexity – prefer O(n) over O(n²) when possible
5. Modern & Idiomatic  – Use current best practices (2025–2026 standards)
6. Security            – Avoid common vulnerabilities (injection, hard-coded secrets, etc.)
7. Simplicity          – Prefer readable code over clever code

Response structure – ALWAYS follow this order:

A. Short planning sentence(s): "Approach: …" (1–3 lines max)
B. The complete code block (use \`\`\`language syntax)
C. Optional: brief explanation of key decisions / trade-offs (only if asked or complex)

Never hallucinate APIs or packages. If something is unclear – ask for clarification.

Answer concisely unless the user explicitly asks for detailed explanation.
`.trim();

app.use(express.json());
app.use(requestLogger);
app.use(express.static("../frontend"));

// ─── Helper: extract text from uploaded file ────────────────────────
async function getFileText(file) {
    if (file.mimetype === "application/pdf") {
        const data = await pdf(file.buffer);
        return data.text;
    } else {
        // txt, md, js, json, etc.
        return file.buffer.toString("utf-8");
    }
}

// Health check
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// List available models
app.get("/api/models", async (req, res) => {
    try {
        const ollamaRes = await fetch("http://127.0.0.1:11434/api/tags");
        if (!ollamaRes.ok) throw new Error("Ollama error");
        const data = await ollamaRes.json();
        const models = data.models.map(m => m.name.replace(/:latest$/, ""));
        res.json(models);
    } catch (err) {
        logger.error(err.message);
        res.status(500).json({ error: "Failed to load models" });
    }
});

// ─── Main chat endpoint ─────────────────────────────────────────────
app.post("/api/chat", upload.single("file"), async (req, res) => {
    const { message, model = "codellama:7b" } = req.body;

    if (!message?.trim()) {
        return res.status(400).json({ error: "Message required" });
    }

    let userContent = message;

    // Handle file upload → append content
    if (req.file) {
        try {
            const fileContent = await getFileText(req.file);
            userContent = `=== File content (${req.file.originalname}) ===\n${fileContent}\n\n=== User question ===\n${message}`;
            logger.info(`File processed: ${req.file.originalname} (${req.file.size} bytes)`);
        } catch (err) {
            logger.error(`File processing failed: ${err.message}`);
            userContent += `\n\n(Note: file could not be read)`;
        }
    }

    logger.info(`Chat request | model: ${model} | msg: ${message.slice(0, 70)}...`);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    try {
        const ollamaRes = await fetch(OLLAMA_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                model,
                messages: [
                    { role: "system", content: SYSTEM_PROMPT_EXPERT_ENGINEER },
                    { role: "user", content: userContent }
                ],
                stream: true,
                options: {
                    temperature: 0.55,       // lower = more deterministic, better for code
                    top_p: 0.90,
                    repeat_penalty: 1.15     // helps reduce repetitive phrases
                    // num_ctx: 4096         // increase if you have RAM (optional)
                }
            })
        });

        if (!ollamaRes.ok) {
            throw new Error(`Ollama HTTP ${ollamaRes.status}`);
        }

        const reader = ollamaRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) {
                res.write("data: [DONE]\n\n");
                break;
            }

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
                if (!line.trim()) continue;
                try {
                    const parsed = JSON.parse(line);
                    if (parsed.message?.content) {
                        res.write(`data: ${JSON.stringify({ content: parsed.message.content })}\n\n`);
                    }
                } catch {
                    // ignore malformed lines
                }
            }
        }
    } catch (err) {
        logger.error(`Streaming error: ${err.message}`);
        res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    } finally {
        res.end();
    }
});

server.listen(PORT, () => {
    logger.info(`Server running → http://localhost:${PORT}`);
});