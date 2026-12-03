import { getHandler } from '../dist/serverless.js';

export default async function handler(req, res) {
  const app = await getHandler();
  return app(req, res);
}
