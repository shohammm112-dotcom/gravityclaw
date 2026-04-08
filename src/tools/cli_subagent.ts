import { spawn, spawnSync } from "node:child_process";

// ─── Types ───────────────────────────────────────────────────────────────────

type SubagentTool = "opencode" | "kilocode" | "auto";

interface SubagentConfig {
  cmd: string;
  args: (task: string) => string[];
  name: string;
}

// ─── Tool Registry ───────────────────────────────────────────────────────────

const SUBAGENT_REGISTRY: Record<Exclude<SubagentTool, "auto">, SubagentConfig> = {
  opencode: {
    // opencode is installed via curl to ~/.opencode/bin, sourced via .bashrc
    cmd: "opencode",
    args: (task) => ["run", task],
    name: "OpenCode (opencode-ai)",
  },
  kilocode: {
    // kilo is installed globally via 'sudo npm install -g @kilocode/cli'
    cmd: "kilo",
    args: (task) => ["run", task],
    name: "Kilocode (@kilocode/cli)",
  },
};

// ─── Tool Definition ─────────────────────────────────────────────────────────

export const definition = {
  name: "cli_subagent",
  description:
    "Delegates a complex coding task to a local CLI subagent. Supports 'opencode' (opencode-ai package) and 'kilocode' (@kilocode/cli package). Automatically picks whichever is installed. Use this for significant codebase modifications, complex refactoring, or multi-file creation tasks. This preserves Gemini API tokens by offloading heavy work to local tools.",
  input_schema: {
    type: "object",
    properties: {
      task: {
        type: "string",
        description:
          "The detailed coding task or objective for the subagent to complete. Be specific — include file paths, desired behavior, and any constraints.",
      },
      directory: {
        type: "string",
        description:
          "The absolute path of the directory to run the subagent in. Defaults to the gravityclaw project root.",
      },
      preferred_tool: {
        type: "string",
        enum: ["opencode", "kilocode", "auto"],
        description:
          "Which CLI subagent to use. 'auto' (default) picks whichever is installed, preferring opencode.",
      },
    },
    required: ["task"],
  },
};

export const openaiDefinition = {
  type: "function" as const,
  function: {
    name: "cli_subagent",
    description: definition.description,
    parameters: definition.input_schema,
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isToolInstalled(cmd: string): boolean {
  try {
    // Use bash -i to source .bashrc so PATH includes ~/.opencode/bin etc.
    const result = spawnSync("bash", ["-i", "-c", `which ${cmd}`], {
      encoding: "utf8",
      shell: false,
    });
    return result.status === 0 && result.stdout.trim().length > 0;
  } catch {
    return false;
  }
}

function resolveSubagent(preferred: SubagentTool): SubagentConfig | null {
  if (preferred !== "auto") {
    const config = SUBAGENT_REGISTRY[preferred];
    if (isToolInstalled(config.cmd)) return config;
    console.warn(`⚠️  Preferred subagent '${preferred}' (${config.cmd}) not found. Falling back to auto.`);
  }

  // Auto: try opencode first, then kilocode
  for (const key of ["opencode", "kilocode"] as const) {
    const config = SUBAGENT_REGISTRY[key];
    if (isToolInstalled(config.cmd)) {
      console.log(`✅ Auto-selected subagent: ${config.name}`);
      return config;
    }
  }

  return null;
}

// ─── Executor ────────────────────────────────────────────────────────────────

export async function execute(input: Record<string, unknown>): Promise<string> {
  const task = typeof input.task === "string" ? input.task : "";
  const directory =
    typeof input.directory === "string"
      ? input.directory
      : "/home/ai/ai-lab/projects/gravityclaw";
  const preferredTool =
    (input.preferred_tool as SubagentTool) ?? "auto";

  if (!task.trim()) {
    return JSON.stringify({ error: "Task description is required." });
  }

  const subagent = resolveSubagent(preferredTool);

  if (!subagent) {
    return JSON.stringify({
      error:
        "No CLI subagent found. Please install one: 'sudo npm install -g opencode-ai' or 'sudo npm install -g @kilocode/cli'",
      installCommands: {
        opencode: "sudo npm install -g opencode-ai",
        kilocode: "sudo npm install -g @kilocode/cli",
      },
    });
  }

  return new Promise((resolve) => {
    console.log(`🤖 Launching ${subagent.name} in ${directory}...`);
    console.log(`📋 Task: ${task.slice(0, 120)}${task.length > 120 ? "..." : ""}`);

    // Use 'bash -i -c' to source .bashrc so ~/.opencode/bin is on PATH
    const taskCmd = `${subagent.cmd} ${subagent.args(task).map(a => JSON.stringify(a)).join(" ")}`;
    const child = spawn("bash", ["-i", "-c", taskCmd], {
      cwd: directory,
      shell: false,
      env: { ...process.env },
    });

    let output = "";
    let errorOutput = "";

    child.stdout.on("data", (data) => {
      const str = data.toString();
      output += str;
      process.stdout.write(str);
      if (output.length > 500_000) output = output.slice(-500_000);
    });

    child.stderr.on("data", (data) => {
      const str = data.toString();
      errorOutput += str;
      process.stderr.write(str);
      if (errorOutput.length > 500_000) errorOutput = errorOutput.slice(-500_000);
    });

    child.on("close", (code) => {
      console.log(`🤖 ${subagent.name} finished with exit code ${code}.`);
      if (code === 0) {
        resolve(
          JSON.stringify({
            subagent: subagent.name,
            status: "success",
            stdout: output.slice(-3000),
          })
        );
      } else {
        resolve(
          JSON.stringify({
            subagent: subagent.name,
            status: "failed",
            exitCode: code,
            stdout: output.slice(-3000),
            stderr: errorOutput.slice(-2000),
          })
        );
      }
    });

    child.on("error", (err) => {
      console.error(`🤖 Subagent spawn error:`, err);
      resolve(
        JSON.stringify({
          error: "Failed to start subagent.",
          subagent: subagent.name,
          details: err.message,
        })
      );
    });
  });
}
