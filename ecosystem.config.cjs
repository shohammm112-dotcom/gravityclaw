module.exports = {
  apps: [
    {
      name: "gravityclaw",
      script: "npx",
      args: "tsx src/index.ts",
      cwd: "/home/ai/ai-lab/projects/gravityclaw",
      watch: false,
      autorestart: true,
      restart_delay: 5000,
      max_restarts: 50,
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
