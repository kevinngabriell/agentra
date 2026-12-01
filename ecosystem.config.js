module.exports = {
  apps: [
    {
      name: "agentra-dev",
      cwd: "/home/ubuntu/apps/agentra-dev",
      script: "node_modules/.bin/next",
      args: "start -p 3002",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
