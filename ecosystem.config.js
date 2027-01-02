// Both environments are defined here so `pm2 start ecosystem.config.js` on a server can never start
// the wrong app by accident. Each server only starts the app it deploys (CI uses --only <name>).
// The prod port defaults to 3012, the upstream nginx uses for agentra.getmovira.com. Port 3000 belongs to
// movira on the prod server, so agentra must not fall back to it. Override with PORT_PROD if the proxy changes.
module.exports = {
  apps: [
    {
      name: "agentra",
      cwd: __dirname,
      script: "node_modules/.bin/next",
      args: `start -p ${process.env.PORT_PROD || 3012}`,
      env: { NODE_ENV: "production" },
    },
    {
      name: "agentra-dev",
      cwd: __dirname,
      script: "node_modules/.bin/next",
      args: `start -p ${process.env.PORT_DEV || 3002}`,
      env: { NODE_ENV: "production" },
    },
  ],
};
