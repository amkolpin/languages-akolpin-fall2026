const { createPool, migrate } = require('./db');
const { createApp } = require('./app');

const PORT = process.env.PORT || 3000;

async function main() {
  const pool = createPool();
  await migrate(pool);
  createApp(pool).listen(PORT, () => console.log(`Flower pots running at http://localhost:${PORT}`));
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
