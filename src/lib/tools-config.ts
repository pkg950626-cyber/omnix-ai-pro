export type ToolId = "writer" | "story" | "code" | "translate" | "summarize" | "prompt" | "enhance" | "voice";

export type ToolDef = {
  id: ToolId;
  name: string;
  blurb: string;
  inputLabel: string;
  placeholder: string;
  options?: { key: string; label: string; choices: string[] }[];
};

export const TEXT_TOOLS: ToolDef[] = [
  { id: "writer", name: "AI Writing Assistant", blurb: "Articles, emails, posts and copy in any tone.", inputLabel: "What should I write?", placeholder: "A launch announcement for our new mobile app…", options: [{ key: "format", label: "Format", choices: ["Blog post", "Email", "Social post", "Product description", "Essay"] }, { key: "tone", label: "Tone", choices: ["Professional", "Friendly", "Persuasive", "Casual", "Formal"] }] },
  { id: "story", name: "AI Story Generator", blurb: "Original stories from a single idea.", inputLabel: "Story idea", placeholder: "A lighthouse keeper discovers the light is calling to something in the sea…", options: [{ key: "genre", label: "Genre", choices: ["Fantasy", "Sci-fi", "Mystery", "Romance", "Horror", "Adventure"] }, { key: "length", label: "Length", choices: ["Short", "Medium", "Long"] }] },
  { id: "code", name: "AI Coding Assistant", blurb: "Write, explain, debug and refactor code.", inputLabel: "Describe the task or paste code", placeholder: "Write a TypeScript function that debounces another function…", options: [{ key: "task", label: "Task", choices: ["Write code", "Explain code", "Find bugs", "Refactor", "Write tests"] }] },
  { id: "translate", name: "AI Translator", blurb: "Natural translations across 30+ languages.", inputLabel: "Text to translate", placeholder: "Paste text here…", options: [{ key: "language", label: "Into", choices: ["English", "Urdu", "Arabic", "Spanish", "French", "German", "Hindi", "Chinese", "Japanese", "Turkish", "Portuguese", "Russian"] }] },
  { id: "summarize", name: "AI Summarizer", blurb: "Turn long text into clear summaries.", inputLabel: "Text to summarize", placeholder: "Paste an article, transcript or document…", options: [{ key: "style", label: "Style", choices: ["Bullet points", "Short paragraph", "Key takeaways", "TL;DR"] }] },
  { id: "prompt", name: "AI Prompt Generator", blurb: "Craft powerful prompts for chat, image and video AI.", inputLabel: "What do you want to create?", placeholder: "An epic poster of a dragon over a futuristic city…", options: [{ key: "target", label: "For", choices: ["Image generator", "Video generator", "Chat assistant"] }] },
];

export const ALL_TOOLS = [
  ...TEXT_TOOLS,
  { id: "enhance" as const, name: "AI Image Enhancer", blurb: "Upscale detail, fix lighting and sharpen your photos.", inputLabel: "Image", placeholder: "" },
  { id: "voice" as const, name: "AI Voice Generator", blurb: "Natural speech from text in multiple voices.", inputLabel: "Text to speak", placeholder: "Welcome to OMNIX AI…" },
];

export const VOICES = ["Kore", "Puck", "Charon", "Fenrir", "Aoede", "Leda", "Orus", "Zephyr"];
