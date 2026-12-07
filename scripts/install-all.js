const { execSync } = require('child_process');
const path = require('path');

const dirs = [
  'services/api-gateway',
  'services/auth-service',
  'services/user-service',
  'services/product-service',
  'services/order-service',
  'services/category-service',
  'frontend',
];

const env = { ...process.env };
for (const k of Object.keys(env)) {
  if (k.toLowerCase().startsWith('npm_config_allow_scripts')) delete env[k];
}

for (const dir of dirs) {
  const cwd = path.join(__dirname, '..', dir);
  console.log(`\n==> installing ${dir}`);
  execSync('npm install', { cwd, stdio: 'inherit', shell: true, env });
}
