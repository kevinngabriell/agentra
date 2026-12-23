// Both environments are defined here so `pm2 start ecosystem.config.js` on a server can never start
// the wrong app by accident. Each server only starts the app it deploys (CI uses --only <name>).
// The prod port defaults to Next's own 3000; override with PORT_PROD if the reverse proxy points elsewhere.
module.exports = {
  apps: [
    {
      name: "agentra",
      cwd: __dirname,
      script: "node_modules/.bin/next",
      args: `start -p ${process.env.PORT_PROD || 3000}`,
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
