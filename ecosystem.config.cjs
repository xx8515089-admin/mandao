module.exports = {
  apps: [
    {
      name: 'mando-web',
      cwd: __dirname,
      script: './.output/server/index.mjs',
      node_args: '--env-file=.env',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      restart_delay: 3000,
      time: true,
      env: {
        NODE_ENV: 'production',
        NITRO_HOST: '127.0.0.1',
        NITRO_PORT: '3000',
      },
    },
  ],
}
