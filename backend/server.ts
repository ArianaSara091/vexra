import { config } from './config';
import { createBackendApp } from './app';

const app = createBackendApp();
const port = Number(process.env.PORT || 8080);

app.listen(port, '0.0.0.0', () => {
  console.log(`[vexra-backend] Listening on port ${port}`);
});
